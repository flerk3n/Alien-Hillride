import { diagnose, Scout, Telemetry } from './game/coach.js';
import { fit, loadSprites, pilotArt, Scene } from './game/render.js';
import { pilots, routes } from './game/routes.js';
import { STEP, VehicleRun } from './game/vehicle.js';
import { Input } from './ui/input.js';
import { routePlot, tracePlot } from './ui/plots.js';
import { progressStore } from './ui/storage.js';

const byId = id => document.getElementById(id);
let storage;
try { storage = window.localStorage; } catch { /* browser blocks storage */ }
const progress = progressStore(storage, location.search);
const selection = progress.state;
const hangar = byId('hangar');
const drive = byId('drive');
const help = byId('controls');
const pauseDialog = byId('paused');
const result = byId('result');
const gas = byId('gas');
const brake = byId('brake');
const input = new Input(gas, brake);
const launchButton = byId('launch-button');
const replaySlider = byId('replay-position');
const replayPlay = byId('replay-play');
const replayCanvas = byId('replay-scene');
const trace = byId('trace-chart');
const routeCanvas = byId('route-profile');
const hudProgress = byId('drive-progress');
const sprites = await loadSprites();
const launchScene = new Scene(byId('launch-scene'), sprites);
const driveScene = new Scene(byId('drive-scene'), sprites);
const replayScene = new Scene(replayCanvas, sprites);
const dotButtons = [];
const pilotButtons = [];
let view = 'hangar';
let run;
let scout;
let telemetry;
let report;
let replayAt = null;
let replayIndex = 0;
let crashWait = 0;
let accumulator = 0;
let previousTime = performance.now();
let lastHud = -Infinity;
let paintedAt = 0;
let launchKey = '';

function setText(id, text) {
  const element = byId(id);
  if (element.textContent !== text) element.textContent = text;
}

function selectRoute(index) {
  selection.route = (index + routes.length) % routes.length;
  const route = routes[selection.route];
  const record = progress.get(route);
  setText('route-index', String(selection.route + 1).padStart(2, '0') + ' / ' + String(routes.length).padStart(2, '0'));
  setText('route-name', route.name);
  setText('route-difficulty', route.difficulty);
  setText('route-description', route.description);
  setText('route-distance', route.distance + ' m');
  setText('route-surface', route.surface);
  setText('route-best-label', record.time ? 'Best time' : 'Best run');
  setText('route-best', record.time ? record.time.toFixed(1) + ' s' : record.best > 0 ? Math.floor(record.best) + ' m' : '—');
  dotButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(selection.route === i)));
  routePlot(routeCanvas, route);
  progress.save();
}

function selectPilot(index) {
  selection.pilot = index;
  pilotButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
  progress.save();
}

function refreshPilots() {
  for (const [index, button] of pilotButtons.entries()) {
    const { ctx, width, height } = fit(button.firstElementChild, true);
    if (!width || !height) continue;
    ctx.clearRect(0, 0, width, height);
    pilotArt(ctx, sprites.head, pilots[index], width * .5, height * .54, Math.min(width, height) * .77);
  }
}

function launch() {
  if (pauseDialog.open) pauseDialog.close();
  if (result.open) result.close();
  hangar.hidden = true;
  drive.hidden = false;
  view = 'drive';
  run = new VehicleRun(routes[selection.route]);
  scout = new Scout(run.car, run.terrain);
  telemetry = new Telemetry(run.sample());
  report = null;
  replayAt = null;
  driveScene.camera = null;
  accumulator = 0;
  lastHud = -Infinity;
  input.clear();
  input.allowed = true;
  setText('drive-route', run.route.name);
  hudProgress.setAttribute('aria-valuemax', run.route.distance);
  refreshHud();
  byId('drive-tip').hidden = false;
  byId('pause').focus({ preventScroll: true });
}

function goHangar() {
  if (pauseDialog.open) pauseDialog.close();
  if (result.open) result.close();
  input.allowed = false;
  input.clear();
  view = 'hangar';
  replayAt = null;
  drive.hidden = true;
  hangar.hidden = false;
  selectRoute(selection.route);
  refreshPilots();
  launchButton.focus({ preventScroll: true });
}

function pause() {
  if (view !== 'drive') return;
  view = 'paused';
  input.allowed = false;
  input.clear();
  pauseDialog.showModal();
  byId('resume').focus();
}

function resume() {
  if (view !== 'paused') return;
  pauseDialog.close();
  accumulator = 0;
  view = 'drive';
  input.allowed = true;
  byId('pause').focus({ preventScroll: true });
}

function refreshHud() {
  const { car, distance, route, time } = run;
  setText('drive-speed', String(Math.round(Math.abs(car.vx) * 3.6)));
  setText('drive-distance', Math.floor(distance) + ' / ' + route.distance + ' m');
  hudProgress.setAttribute('aria-valuenow', String(Math.floor(distance)));
  hudProgress.firstElementChild.style.width = (distance / route.distance * 100) + '%';
  setText('scout-state', scout.mode);
  setText('scout-cue', view === 'impact' ? 'Impact detected. Reviewing the run.' : scout.cue);
  for (const [pedal, amount] of [[gas, car.gas], [brake, car.brake]]) {
    pedal.dataset.active = String(amount > .05 && view === 'drive');
    pedal.style.setProperty('--pedal', (amount * 100).toFixed(1) + '%');
  }
  if (time > 7) byId('drive-tip').hidden = true;
}

function setReplayIndex(index) {
  const frames = telemetry.frames;
  replayIndex = Math.max(0, Math.min(index, frames.length - 1));
  const frame = frames[replayIndex];
  const seconds = frames[frames.length - 1].time - frame.time;
  replaySlider.value = replayIndex;
  replaySlider.setAttribute('aria-valuetext', seconds < .01 ? 'Impact' : seconds.toFixed(2) + ' seconds before impact');
  setText('replay-time', seconds < .01 ? 'Impact' : '−' + seconds.toFixed(2) + ' s');
  const tilt = Math.round(frame.tilt * 180 / Math.PI);
  setText('replay-data', [
    'Speed ' + Math.round(frame.speed) + ' km/h',
    'Throttle ' + Math.round(frame.gas * 100) + '%',
    'Brake ' + Math.round(frame.brake * 100) + '%',
    'Tilt ' + Math.abs(tilt) + '°' + (tilt ? (tilt > 0 ? ' down' : ' up') : ''),
    frame.contacts === 0 ? 'Airborne' : frame.contacts + (frame.contacts === 1 ? ' tyre down' : ' tyres down'),
  ].join(' · '));
  replayScene.render(run, pilots[selection.pilot], null, 0, frame, true);
  tracePlot(trace, frames, replayIndex, report.moment);
}

function markReplay(playing) {
  replayPlay.setAttribute('aria-label', playing ? 'Pause replay' : 'Play replay');
  replayPlay.querySelector('use').setAttribute('href', playing ? '#icon-pause' : '#icon-play');
}

function showResult() {
  view = 'result';
  input.allowed = false;
  input.clear();
  const complete = run.finished;
  const record = progress.record(run.route, run.distance, complete ? run.time : null);
  setText('result-title', complete ? 'Route complete' : 'Run ended');
  const summary = complete
    ? [run.route.name, run.time.toFixed(1) + ' s', 'Best ' + record.time.toFixed(1) + ' s', 'Top speed ' + Math.round(run.maxSpeed) + ' km/h']
    : [run.route.name, Math.floor(run.distance) + ' / ' + run.route.distance + ' m', 'Best ' + Math.floor(record.best) + ' m'];
  if (complete && run.longestAir >= .45) summary.push('Longest jump ' + run.longestAir.toFixed(1) + ' s');
  if (complete && run.flips) summary.push(run.flips + (run.flips === 1 ? ' clean flip' : ' clean flips'));
  setText('result-score', summary.join(' · '));
  byId('crash-report').hidden = complete;
  const hasNext = complete && selection.route < routes.length - 1;
  const next = byId('result-next');
  const retry = byId('result-retry');
  next.hidden = !hasNext;
  retry.classList.toggle('quiet-button', hasNext);
  retry.classList.toggle('primary', !hasNext);
  if (!complete) {
    report = diagnose(run.crash, telemetry.frames);
    setText('confidence', report.confidence + ' · ' + report.location);
    setText('diagnosis-title', report.title);
    setText('diagnosis-why', report.why);
    setText('diagnosis-next', report.next);
    const readings = report.evidence.map(([name, value]) => {
      const pair = document.createElement('div');
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = name;
      definition.textContent = value;
      pair.append(term, definition);
      return pair;
    });
    byId('evidence').replaceChildren(...readings);
    replaySlider.max = telemetry.frames.length - 1;
    replayAt = null;
    markReplay(false);
  }
  result.showModal();
  (complete ? (hasNext ? next : retry) : byId('result-title')).focus({ preventScroll: true });
  result.scrollTop = 0;
  if (!complete) setReplayIndex(telemetry.frames.length - 1);
}

function nextRoute() {
  if (selection.route >= routes.length - 1) return;
  selectRoute(selection.route + 1);
  launch();
}

function button(id, action) { byId(id).addEventListener('click', action); }
button('route-prev', () => selectRoute(selection.route - 1));
button('route-next', () => selectRoute(selection.route + 1));
button('launch-button', launch);
button('help-open', () => help.showModal());
button('help-close', () => help.close());
button('pause', pause);
button('resume', resume);
button('pause-retry', launch);
button('pause-hangar', goHangar);
button('result-retry', launch);
button('result-next', nextRoute);
button('result-hangar', goHangar);
button('replay-cause', () => {
  replayAt = null;
  markReplay(false);
  const nearest = telemetry.frames.findIndex(frame => frame.time >= report.moment);
  setReplayIndex(nearest < 0 ? telemetry.frames.length - 1 : nearest);
});
button('replay-play', () => {
  if (replayAt !== null) {
    replayAt = null;
    markReplay(false);
    return;
  }
  if (replayIndex >= telemetry.frames.length - 1) setReplayIndex(0);
  replayAt = telemetry.frames[replayIndex].time;
  markReplay(true);
});
replaySlider.addEventListener('input', () => {
  replayAt = null;
  markReplay(false);
  setReplayIndex(Number(replaySlider.value));
});
pauseDialog.addEventListener('cancel', event => { event.preventDefault(); resume(); });
result.addEventListener('cancel', event => { event.preventDefault(); goHangar(); });

for (const [index, route] of routes.entries()) {
  const dot = document.createElement('button');
  dot.type = 'button';
  dot.setAttribute('aria-label', route.name);
  dot.addEventListener('click', () => selectRoute(index));
  byId('route-dots').append(dot);
  dotButtons.push(dot);
}

for (const [index, pilot] of pilots.entries()) {
  const pilotButton = document.createElement('button');
  const canvas = document.createElement('canvas');
  pilotButton.type = 'button';
  pilotButton.className = 'pilot';
  canvas.setAttribute('aria-hidden', 'true');
  pilotButton.append(canvas, pilot.name);
  pilotButton.addEventListener('click', () => selectPilot(index));
  byId('pilots').append(pilotButton);
  pilotButtons.push(pilotButton);
}
