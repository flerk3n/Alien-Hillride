import assert from 'node:assert/strict';
import test from 'node:test';
import { clamp, routes, wrapAngle } from '../src/game/routes.js';
import { VehicleRun } from '../src/game/vehicle.js';

const gas = { gas: 1, brake: 0 };
const brake = { gas: 0, brake: 1 };

function simulate(run, limit, control) {
  for (let step = 0; step < limit * 120 && !run.crash && !run.finished; step++) {
    run.step(control(run));
  }
}

function controlledDrive(run) {
  const { car, terrain } = run;
  if (!car.contacts) {
    const target = Math.atan(terrain.slope(car.x + Math.max(.5, car.vx * .24)));
    const trim = clamp(wrapAngle(car.angle - target) * 1.5 + car.omega * .45, -1, 1);
    return { gas: Math.max(0, trim), brake: Math.max(0, -trim) };
  }
  const grade = terrain.slope(car.x + 1.75);
  const target = grade < -.19 ? 27 : grade > .24 ? 18 : 21;
  const speed = car.vx * 3.6;
  return { gas: speed < target ? 1 : 0, brake: speed > target + 3 ? .55 : 0 };
}

test('each route has a repeatable finish under controlled driving', () => {
  for (const route of routes) {
    const run = new VehicleRun(route);
    const retry = new VehicleRun(route);
    simulate(run, 115, controlledDrive);
    simulate(retry, 115, controlledDrive);
    assert.equal(run.finished, true, route.name);
    assert.equal(run.distance, route.distance);
    assert.deepEqual(run.sample(), retry.sample(), route.name);
  }
});

test('pedals accelerate, slow and reverse, and pitch the rover in the air', () => {
  const run = new VehicleRun(routes[0]);
  simulate(run, 1.1, () => gas);
  assert.ok(run.car.vx > 4);
  const beforeBrake = run.car.vx;
  simulate(run, .5, () => brake);
  assert.ok(run.car.vx < beforeBrake);
  simulate(run, 1.7, () => brake);
  assert.ok(run.car.vx < 0);

  const rise = new VehicleRun(routes[0]);
  const dive = new VehicleRun(routes[0]);
  rise.car.y = dive.car.y = -5;
  simulate(rise, .35, () => gas);
  simulate(dive, .35, () => brake);
  assert.ok(rise.car.angle < -.10);
  assert.ok(dive.car.angle > .10);
});
