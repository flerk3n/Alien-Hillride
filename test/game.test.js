import assert from 'node:assert/strict';
import test from 'node:test';
import { diagnose, Scout, Telemetry } from '../src/game/coach.js';
import { clamp, routes, wrapAngle } from '../src/game/routes.js';
import { VehicleRun } from '../src/game/vehicle.js';
import { progressStore } from '../src/ui/storage.js';

const gas = { gas: 1, brake: 0 };
const brake = { gas: 0, brake: 1 };
const coast = { gas: 0, brake: 0 };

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

test('a real crash retains the final frame and produces an actionable debrief', () => {
  const run = new VehicleRun(routes[0]);
  const window = new Telemetry(run.sample());
  const scout = new Scout(run.car, run.terrain);
  for (let i = 0; i < 4000 && !run.crash; i++) {
    run.step(gas);
    const frame = run.sample();
    window.record(frame, !!run.crash);
    scout.update(frame, 1 / 120, run.crash);
  }
  assert.ok(run.crash);
  assert.equal(window.frames.at(-1).time, run.time);
  assert.ok(run.time - window.frames[0].time <= 4.02);
  assert.ok(window.frames.length > 70 && window.frames.length < 85);
  assert.equal(scout.mode, 'Inspecting');
  const report = diagnose(run.crash, window.frames);
  assert.match(report.title, /Rear-first landing/);
  assert.match(report.why, /° nose-up/);
  assert.match(report.next, /Tap brake/);
  assert.ok(report.moment >= window.frames[0].time && report.moment <= run.time);
  const before = run.sample();
  run.step(coast);
  assert.deepEqual(run.sample(), before);
});

test('crash rules distinguish a brake-heavy nose drop and a low-grip skid', () => {
  const base = { time: 10, contacts: 2, speed: 30, vx: 8, angle: .1, slope: .37, tilt: .1,
    slip: 4, grip: .55, section: 'Descent', gas: 0, brake: .8, airtime: 0 };
  const frames = Array.from({ length: 30 }, (_, i) => ({ ...base, time: 10 + i / 20 }));
  assert.equal(diagnose({ kind: 'nose', severity: 7 }, frames).title, 'Ran out of grip');
  const last = frames.at(-1);
  last.landing = { time: last.time - .06, tilt: .71, airtime: .58, trim: -.74 };
  const analysis = diagnose({ kind: 'nose', severity: 7 }, frames);
  assert.equal(analysis.title, 'Nose-first landing');
  assert.match(analysis.why, /Brake led the air inputs/);
  assert.match(analysis.next, /tap throttle/);
});

test('scout leads a moving rover, stays above terrain and approaches a crash', () => {
  const run = new VehicleRun(routes[2]);
  const scout = new Scout(run.car, run.terrain);
  simulate(run, 3, current => {
    scout.update(current.sample(), 1 / 120);
    return gas;
  });
  assert.ok(scout.x > run.car.x + 3);
  assert.ok(scout.y < run.terrain.height(scout.x) - 1.7);
  const impact = { x: run.car.x, y: run.terrain.height(run.car.x) };
  for (let i = 0; i < 240; i++) scout.update(run.sample(), 1 / 120, impact);
  assert.ok(Math.abs(scout.x - impact.x - 1.2) < .3);
  assert.equal(scout.mode, 'Inspecting');
});

test('progress merges valid old scores and keeps best finish times', () => {
  const saved = new Map([['levelBestScores', '[20,32]'], ['bestScore_level_0', '4237'],
    ['bestScore_level_3', 'NaN'], ['hillClimbCurrentLevel', '2']]);
  const storage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const progress = progressStore(storage, '?continue=true');
  assert.equal(progress.state.route, 2);
  assert.equal(progress.get(routes[0]).best, 42.37);
  assert.equal(progress.get(routes[1]).best, 32);
  assert.equal(progress.get(routes[3]).best, 0);
  progress.record(routes[0], 100, 17);
  progress.record(routes[0], 100, 22);
  progress.record(routes[0], 25, 4);
  progress.state.pilot = 3;
  progress.save();
  const reopened = progressStore(storage);
  assert.equal(reopened.state.pilot, 3);
  assert.deepEqual(reopened.get(routes[0]), { best: 100, time: 17 });
  const blocked = { getItem() { throw Error(); }, setItem() { throw Error(); } };
  assert.equal(progressStore(blocked).record(routes[0], 22, null).best, 22);
});
