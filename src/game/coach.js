import { clamp } from './routes.js';

const degrees = radians => Math.round(radians * 180 / Math.PI);
const percent = value => Math.round(value * 100) + '%';
const average = (frames, key) => frames.reduce((sum, frame) => sum + frame[key], 0) / Math.max(1, frames.length);
const contactNames = { helmet: 'Helmet', nose: 'Front bumper', rear: 'Rear bumper', chassis: 'Underbody' };

export class Telemetry {
  constructor(sample) {
    this.frames = [sample];
  }

  record(sample, force = false) {
    const last = this.frames[this.frames.length - 1];
    if (sample.time - last.time < .049 && !force) return;
    if (sample.time === last.time) this.frames.pop();
    this.frames.push(sample);
    while (this.frames[0].time < sample.time - 4.02) this.frames.shift();
  }
}

export function diagnose(crash, frames) {
  const hit = frames[frames.length - 1];
  const before = frames.filter(frame => frame.time > hit.time - 1.6);
  const lead = frames.filter(frame => frame.time >= hit.time - 2.1 && frame.time < hit.time - .45);
  const landing = hit.landing && hit.time - hit.landing.time < .43 ? hit.landing : null;
  const lastGround = [...before].reverse().find(frame => frame.contacts > 0 && frame.time < hit.time - .14);
  const airtime = Math.max(hit.airtime, landing?.airtime || 0);
  const tilt = landing?.tilt ?? hit.tilt;
  const tilted = Math.abs(degrees(tilt));
  const approachSpeed = Math.max(0, ...before.map(frame => frame.speed));
  const location = (lastGround || hit).section;
  const overlap = lead.length >= 6 ? lead.filter(frame => frame.gas > .45 && frame.brake > .45).length / lead.length : 0;
  const airInput = frames.filter(frame => frame.airtime > .10 && frame.time >= hit.time - airtime - .45);
  const airGas = average(airInput, 'gas');
  const airBrake = average(airInput, 'brake');
  const trim = landing?.trim ?? airGas - airBrake;
  const confidence = hit.time < .55 ? 'Limited evidence' : 'Likely cause';
  const candidates = [];

  function add(score, title, why, next, moment = hit.time) {
    candidates.push({ score, title, why, next, moment });
  }

  if (airtime > .22 && tilted > 24 && tilt > 0) {
    add(83, 'Nose-first landing',
      `After ${airtime.toFixed(1)} s in the air, the rover was ${tilted}° nose-down relative to the landing.` +
      (trim < -.27 ? ' Brake led the air inputs and pushed the nose down.' : ''),
      'Ease off before the lip. If the nose drops in the air, tap throttle, then release once both wheels line up with the slope.',
      landing?.time ?? hit.time);
  }
  if (airtime > .22 && tilted > 24 && tilt < 0) {
    add(83, 'Rear-first landing',
      `After ${airtime.toFixed(1)} s in the air, the rover was ${tilted}° nose-up relative to the landing.` +
      (trim > .27 ? ' Throttle led the air inputs and lifted the nose.' : ''),
      'Lift off as the wheels leave the crest. Tap brake in the air if the nose stays high, then release before landing.',
      landing?.time ?? hit.time);
  }
  if (airtime > .27 && approachSpeed > 31 && tilted <= 28 && crash.severity > 5.3) {
    add(75, 'Hard landing',
      `The rover approached at up to ${Math.round(approachSpeed)} km/h and spent ${airtime.toFixed(1)} s airborne. The suspension could not absorb the impact.`,
      'Brake while the wheels still have grip, before the crest. Take the next jump slower and match the angle of the landing.');
  }
  const uphill = before.find(frame => frame.slope < -.40 && frame.gas > .40 && frame.tilt < -.30 && frame.vx >= -1);
  if (uphill && hit.angle < -.85 && airtime < .3) {
    add(89, 'Backflip on the climb',
      `The nose lifted on a ${degrees(Math.atan(-uphill.slope))}° climb with ${percent(uphill.gas)} throttle. The rover kept rotating backward.`,
      'Build speed on the flats, then feather throttle as the front wheel gets light. A short brake tap in the air brings the nose back down.',
      uphill.time);
  }
  const rollback = before.find(frame => frame.vx < -1.1 && frame.slope < -.30 && frame.gas < .45);
  if (rollback && airtime < .3 && crash.kind !== 'nose') {
    add(88, 'Lost the climb and rolled back',
      `The rover was moving backward at ${Math.round(rollback.speed)} km/h on a ${degrees(Math.atan(-rollback.slope))}° slope.`,
      'Carry more speed from the approach. If you stall, reverse to flatter ground and take another run at the hill.',
      rollback.time);
  }
  const descent = before.find(frame => frame.slope > .30 && frame.speed > 28 && frame.brake < .27 && frame.contacts);
  if (descent && airtime < .44 && ['nose', 'helmet', 'chassis'].includes(crash.kind)) {
    add(78, 'Too much speed down the slope',
      `The rover entered a ${degrees(Math.atan(descent.slope))}° descent at ${Math.round(descent.speed)} km/h with ${percent(descent.brake)} brake.`,
      'Brake on the approach where both tyres can grip. Ease off in the dip so the suspension can settle.',
      descent.time);
  }
  const skid = before.find(frame => frame.brake > .5 && frame.slip > 2.8 && frame.slope > .25 && frame.grip < .9 && frame.speed > 21);
  if (skid && airtime < .36) {
    add(81, 'Ran out of grip',
      `At ${Math.round(skid.speed)} km/h on the descent, the brakes asked for more grip than the tyres had.`,
      'Start braking farther up the slope. Use short brake pulses to slow down before the steepest section.',
      skid.time);
  }
  if (overlap > .55 && approachSpeed < 20 && airtime < .2) {
    add(62, 'Both pedals stayed down',
      `Throttle and brake overlapped for ${percent(overlap)} of the approach. Braking cuts engine torque when both pedals are held.`,
      'Release the brake before adding throttle for the climb. Use one pedal at a time on the next attempt.');
  }

  candidates.sort((a, b) => b.score - a.score);
  const result = candidates[0] || {
    title: crash.kind === 'helmet' ? 'Rover overturned' : 'The rover hit the terrain',
    why: `${contactNames[crash.kind]} contact ended the run at ${Math.round(hit.speed)} km/h, ${Math.abs(degrees(hit.tilt))}° off the slope.`,
    next: hit.tilt > .3
      ? 'On the next approach, release throttle before the drop and tap throttle in the air if the nose falls.'
      : 'Approach the same spot more slowly. Use a brief brake tap if the nose lifts in the air, then coast into the landing.',
    moment: hit.time,
  };

  return {
    ...result, confidence: candidates.length ? confidence : 'Contact confirmed',
    evidence: [
      ['Speed', Math.round(hit.speed) + ' km/h'],
      ['Contact', contactNames[crash.kind]],
      ['Tilt', `${Math.abs(degrees(hit.tilt))}°${Math.abs(degrees(hit.tilt)) > 0 ? (hit.tilt > 0 ? ' down' : ' up') : ''}`],
    ],
    location,
  };
}

export class Scout {
  constructor(car, terrain) {
    this.x = car.x + 4.8;
    this.y = car.y - 3.2;
    this.vx = 0;
    this.vy = 0;
    this.bank = 0;
    this.mode = 'Escort';
    this.cue = '';
    this.nextCue = 0;
    this.terrain = terrain;
  }

  update(sample, dt, crash) {
    const look = clamp(sample.vx * .40, -3.4, 9);
    const ahead = sample.x + look;
    const grade = this.terrain.slope(ahead);
    const crest = this.terrain.slope(ahead + 1.4) - this.terrain.slope(ahead - 1.4);
    this.mode = crash ? 'Inspecting' : sample.airtime > .17 ? 'Tracking' :
      Math.abs(grade) > .43 || crest > .43 ? 'Scanning' : 'Escort';
    const tx = crash ? crash.x + 1.2 : sample.x + 3.5 + look;
    const clearGround = Math.min(this.terrain.height(tx), this.terrain.height(tx + 1), this.terrain.height(tx - 1));
    const hover = Math.sin(sample.time * 2.8) * .16;
    const ty = Math.min(clearGround - (crash ? 2.6 : 3.5), sample.y - (crash ? 1.9 : 2.8)) + hover;
    const followSpeed = clamp((tx - this.x) * 4.4, -28, 34) + (crash ? 0 : sample.vx * .43);
    this.vx += clamp((followSpeed - this.vx) * 7, -58, 58) * dt;
    this.vy += clamp((ty - this.y) * 27 - this.vy * 9, -65, 65) * dt;
    this.x += this.vx * dt;
    this.y = Math.min(this.y + this.vy * dt, this.terrain.height(this.x) - 1.8);
    this.bank += (clamp((followSpeed - this.vx) * .028 + this.vx * .009, -.26, .26) - this.bank) * Math.min(1, dt * 6);

    if (crash || sample.time < this.nextCue) return;
    if (sample.airtime > .23 && sample.tilt > .36) this.cue = 'Nose dropping. Tap throttle.';
    else if (sample.airtime > .23 && sample.tilt < -.36) this.cue = 'Nose high. Tap brake.';
    else if (crest > .45 && sample.speed > 30 && sample.contacts) this.cue = 'Crest ahead. Lift early.';
    else if (grade > .49 && sample.speed > 28 && sample.contacts) this.cue = 'Steep descent. Brake before the drop.';
    else if (sample.gas > .45 && sample.brake > .45 && sample.contacts) this.cue = 'Release one pedal for more control.';
    else this.cue = '';
    if (this.cue) this.nextCue = sample.time + 2.4;
  }
}
