import { clamp, createTerrain, wrapAngle } from './routes.js';

export const STEP = 1 / 120;
const axles = [-.88, .88];
const radius = .34;
const rest = .59;
const travel = .31;
const inertia = .96;
const rider = [-.10, -.74];
const hull = [[-1.18, -.10], [-1.16, .25], [.03, .29], [1.18, .23], [1.21, -.13]];

function approach(current, target, rate, dt) {
  return current + clamp(target - current, -rate * dt, rate * dt);
}

function offset(x, y, c, s) {
  return { x: x * c - y * s, y: x * s + y * c };
}

export class VehicleRun {
  constructor(route) {
    this.route = route;
    this.terrain = createTerrain(route);
    this.time = 0;
    this.distance = 0;
    this.maxSpeed = 0;
    this.airtime = 0;
    this.longestAir = 0;
    this.flips = 0;
    this.airRotation = 0;
    this.airTrim = 0;
    this.car = {
      x: 0, y: -rest - radius + route.gravity / 176, vx: 0, vy: 0, angle: 0, omega: 0,
      gas: 0, brake: 0, wheels: [rest, rest], spin: [0, 0], contacts: 2, slip: 0,
    };
  }

  step(input, dt = STEP) {
    if (this.crash || this.finished) return;
    const car = this.car;
    const { terrain, route } = this;
    this.time += dt;
    car.gas = approach(car.gas, input.gas, input.gas > car.gas ? 3.8 : 8, dt);
    car.brake = approach(car.brake, input.brake, input.brake > car.brake ? 6 : 9, dt);
    const c = Math.cos(car.angle);
    const s = Math.sin(car.angle);
    const wasAirborne = car.contacts === 0;
    const pedal = car.gas * (1 - car.brake);
    let fx = -car.vx * (.07 + (route.drag || 0));
    let fy = route.gravity - car.vy * .045;
    let torque = -car.omega * .33;
    let contacts = 0;
    let slip = 0;

    for (let i = 0; i < axles.length; i++) {
      const hub = offset(axles[i], rest, c, s);
      const x = car.x + hub.x;
      const y = car.y + hub.y;
      const slope = terrain.slope(x);
      const length = Math.hypot(1, slope);
      const tx = 1 / length;
      const ty = slope / length;
      const nx = ty;
      const ny = -tx;
      const compression = (y + radius * length - terrain.height(x)) / length;
      const wheelVX = car.vx - car.omega * hub.y;
      const wheelVY = car.vy + car.omega * hub.x;
      const normalSpeed = wheelVX * nx + wheelVY * ny;
      const tangentSpeed = wheelVX * tx + wheelVY * ty;
      car.wheels[i] = rest - clamp(compression / Math.max(.55, c * tx - s * nx), 0, travel);

      if (compression > 0 && c * tx - s * nx > .27) {
        contacts++;
        const normal = clamp(88 * compression - 8.2 * normalSpeed + Math.max(0, compression - travel) * 100, 0, 94);
        const engine = pedal * (i === 0 ? 9.8 : 5.2) / (1 + Math.max(0, tangentSpeed) ** 2 / 96);
        const brake = car.brake * (tangentSpeed > .3 ? -clamp(tangentSpeed * 15, 0, 14) : -2.8 / (1 + tangentSpeed ** 2 / 8));
        const requested = engine + brake - tangentSpeed * .075;
        const friction = clamp(requested, -normal * route.grip, normal * route.grip);
        const contactX = normal * nx + friction * tx;
        const contactY = normal * ny + friction * ty;
        fx += contactX;
        fy += contactY;
        torque += hub.x * contactY - hub.y * contactX * .78;
        slip = Math.max(slip, Math.abs(requested - friction));
        car.spin[i] += (tangentSpeed + (requested - friction) * .35) / radius * dt;
      } else {
        car.spin[i] += (car.vx + pedal * 2 - car.brake) / radius * dt;
      }
    }

    if (contacts > 0) {
      const pitchError = wrapAngle(car.angle - Math.atan(terrain.slope(car.x)));
      torque -= 8.1 * pitchError + 2.8 * car.omega;
    }

    if (contacts === 0) {
      this.airtime += dt;
      this.airRotation += car.omega * dt;
      this.airTrim += (car.gas - car.brake) * dt;
      torque += -4.1 * car.gas + 4.7 * car.brake - car.omega * .72;
    } else if (wasAirborne) {
      if (this.airtime > .16) {
        const tilt = wrapAngle(car.angle - Math.atan(terrain.slope(car.x)));
        this.landing = { time: this.time, airtime: this.airtime, tilt, trim: this.airTrim / this.airtime };
        this.longestAir = Math.max(this.longestAir, this.airtime);
        if (Math.abs(tilt) < .46 && Math.abs(this.airRotation) > 5.6) {
          this.flips += Math.round(Math.abs(this.airRotation) / (Math.PI * 2));
        }
      }
      this.airtime = 0;
      this.airRotation = 0;
      this.airTrim = 0;
    }

    car.contacts = contacts;
    car.slip = slip;
    car.vx = clamp(car.vx + fx * dt, -7, 28);
    car.vy = clamp(car.vy + fy * dt, -32, 36);
    car.omega = clamp(car.omega + torque * dt / inertia, -8, 8);
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.angle = wrapAngle(car.angle + car.omega * dt);
    if (car.x < -6) {
      car.x = -6;
      car.vx = Math.max(0, car.vx);
    }
    this.distance = Math.max(this.distance, Math.min(route.distance, car.x));
    this.maxSpeed = Math.max(this.maxSpeed, Math.abs(car.vx) * 3.6);
    this.checkContact();
    this.finished = !this.crash && car.x >= route.distance;
  }

  checkContact() {
    const car = this.car;
    const c = Math.cos(car.angle);
    const s = Math.sin(car.angle);
    const points = [
      { kind: 'helmet', point: rider, buffer: .17 },
      ...hull.map((point, index) => ({ kind: index >= 3 ? 'nose' : index < 2 ? 'rear' : 'chassis', point, buffer: 0 })),
    ];
    for (const { kind, point, buffer } of points) {
      const arm = offset(...point, c, s);
      const x = car.x + arm.x;
      const y = car.y + arm.y;
      const slope = this.terrain.slope(x);
      const length = Math.hypot(1, slope);
      const penetration = (y - this.terrain.height(x)) / length + buffer;
      if (penetration < 0) continue;
      const vx = car.vx - arm.y * car.omega;
      const vy = car.vy + arm.x * car.omega;
      const severity = (vy - vx * slope) / length;
      if (kind === 'helmet' || severity > 5.3 || (Math.abs(car.angle) > 1.32 && penetration > .07)) {
        this.crash = { kind, x, y: this.terrain.height(x), severity: Math.max(0, severity) };
        return;
      }
      // Resolve gentle bottoming out without turning it into a crash.
      car.y -= Math.min(.09, penetration * length * .55);
      if (severity > 0) {
        car.vx += severity * slope / length * .3;
        car.vy -= severity / length * .35;
        car.omega *= .87;
      }
    }
  }

  sample() {
    const car = this.car;
    const slope = this.terrain.slope(car.x);
    return {
      ...car, wheels: [...car.wheels], spin: [...car.spin], time: this.time,
      speed: Math.abs(car.vx) * 3.6, slope, tilt: wrapAngle(car.angle - Math.atan(slope)),
      section: this.terrain.section(car.x), airtime: this.airtime, landing: this.landing,
      grip: this.route.grip,
    };
  }
}
