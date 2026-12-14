import { diagnose, Scout, Telemetry } from './game/coach.js';
import { captureInput, formatTime, MAX_TICKS, playbackInput, recordInput } from './game/ranked.js';
import { fit, loadSprites, pilotArt, Scene } from './game/render.js';
import { pilots, routes } from './game/routes.js';
import { STEP, VehicleRun } from './game/vehicle.js';
import { Input } from './ui/input.js';
import { routePlot, tracePlot } from './ui/plots.js';
import { onlineRankings } from './ui/leaderboard.js';
import { preferences } from './ui/storage.js';

const byId = id => document.getElementById(id);
let storage;
try { storage = window.localStorage; } catch { /* browser blocks storage */ }
const playerPreferences = preferences(storage, location.search);
const selection = playerPreferences.state;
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
let rankedDriver = null;
let tape;
let recordedTicks;
let bestRequest = 0;
let pendingFinish;
let onlineAvailable = true;
const online = onlineRankings({ routes, launch, profileChanged });

function profileChanged() {
  onlineAvailable = true;
  setText('race-status', online.profile ? 'Ranked as @' + online.profile.username : '');
  refreshBest();
}

async function refreshBest() {
  const requestId = ++bestRequest;
  setText('route-best', '—');
  if (!online.profile) return;
  try {
    const best = await online.personal(routes[selection.route].id);
    if (best && requestId === bestRequest) setText('route-best', formatTime(best.timeMs));
  } catch { /* The leaderboard itself exposes the retry and error state. */ }
}

function setText(id, text) {
  const element = byId(id);
  if (element.textContent !== text) element.textContent = text;
}

function selectRoute(index) {
  selection.route = (index + routes.length) % routes.length;
  const route = routes[selection.route];
  setText('route-index', String(selection.route + 1).padStart(2, '0') + ' / ' + String(routes.length).padStart(2, '0'));
  setText('route-name', route.name);
  setText('route-difficulty', route.difficulty);
  setText('route-description', route.description);
  setText('route-distance', route.distance + ' m');
  setText('route-surface', route.surface);
  refreshBest();
  dotButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(selection.route === i)));
  routePlot(routeCanvas, route);
  playerPreferences.save();
}

function selectPilot(index) {
  selection.pilot = index;
  pilotButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
  playerPreferences.save();
}

function refreshPilots() {
  for (const [index, button] of pilotButtons.entries()) {
    const { ctx, width, height } = fit(button.firstElementChild, true);
    if (!width || !height) continue;
    ctx.clearRect(0, 0, width, height);
    pilotArt(ctx, sprites.head, pilots[index], width * .5, height * .54, Math.min(width, height) * .77);
  }
}

function launch(driver = rankedDriver) {
  rankedDriver = driver;
  tape = driver ? [] : null;
  recordedTicks = 0;
  pendingFinish = null;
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
  setText('drive-route', run.route.name + (rankedDriver ? ' · Ranked' : ' · Practice'));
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
  setText('result-title', complete ? 'Route complete' : 'Run ended');
  const summary = complete
    ? [run.route.name, formatTime(Math.round(run.time * 1000)), 'Top speed ' + Math.round(run.maxSpeed) + ' km/h']
    : [run.route.name, Math.floor(run.distance) + ' / ' + run.route.distance + ' m'];
  if (complete && run.longestAir >= .45) summary.push('Longest jump ' + run.longestAir.toFixed(1) + ' s');
  if (complete && run.flips) summary.push(run.flips + (run.flips === 1 ? ' clean flip' : ' clean flips'));
  setText('result-score', summary.join(' · '));
  byId('crash-report').hidden = complete;
  byId('result-leaderboard').hidden = !complete;
  byId('result-save').hidden = true;
  setText('result-ranking', '');
  byId('result-ranking').dataset.error = 'false';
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
  else if (!rankedDriver) setText('result-ranking', 'Practice finish · Unranked');
  else if (!tape) setText('result-ranking', 'This run exceeded the 10-minute ranked time limit.');
  else {
    pendingFinish = { route: run.route.id, driver: rankedDriver, tape };
    saveFinish();
  }
}

async function saveFinish() {
  const attempt = pendingFinish;
  if (!attempt) return;
  const retry = byId('result-save');
  retry.hidden = true;
  byId('result-ranking').dataset.error = 'false';
  setText('result-ranking', 'Verifying your finish…');
  try {
    const submitted = await online.finish(attempt.route, attempt.driver, attempt.tape);
    if (pendingFinish !== attempt || view !== 'result') return;
    pendingFinish = null;
    const best = submitted.personal;
    setText('result-ranking', (submitted.improved ? 'New personal best' : 'Personal best') +
      ' · Rank #' + best.rank + ' · ' + formatTime(best.timeMs));
  } catch (error) {
    if (pendingFinish !== attempt || view !== 'result') return;
    byId('result-ranking').dataset.error = 'true';
    setText('result-ranking', error.message);
    retry.hidden = Number.isInteger(error.status) && error.status < 500;
  }
}

function nextRoute() {
  if (selection.route >= routes.length - 1) return;
  selectRoute(selection.route + 1);
  launch();
}

function button(id, action) { byId(id).addEventListener('click', action); }
button('route-prev', () => selectRoute(selection.route - 1));
button('route-next', () => selectRoute(selection.route + 1));
button('launch-button', () => online.start());
button('leaderboard-open', () => online.open(routes[selection.route].id));
button('result-leaderboard', () => online.open(run.route.id));
button('result-save', saveFinish);
button('help-open', () => help.showModal());
button('help-close', () => help.close());
button('pause', pause);
button('resume', resume);
button('pause-retry', () => launch());
button('pause-hangar', goHangar);
button('result-retry', () => launch());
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

window.addEventListener('keydown', (event) => {
  if (event.altKey || event.metaKey || event.ctrlKey || byId('leaderboard').open) return;
  if (input.keyDown(event.code)) { event.preventDefault(); return; }
  if (event.repeat) return;
  if (event.code === 'KeyR' && ['drive', 'paused', 'result'].includes(view)) launch();
  if ((event.code === 'Escape' || event.code === 'KeyP') && view === 'drive') {
    event.preventDefault();
    pause();
  } else if (event.code === 'KeyP' && view === 'paused') resume();
  if (event.code === 'KeyN' && view === 'result' && run.finished) nextRoute();
});
window.addEventListener('keyup', event => input.keyUp(event.code));
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('resize', () => {
  if (view === 'hangar') {
    routePlot(routeCanvas, routes[selection.route]);
    refreshPilots();
  }
  if (view === 'result' && report) setReplayIndex(replayIndex);
});

function controller(edges) {
  if (!edges.size || online.handleController(edges)) return;
  if (help.open) {
    if (edges.has(1)) help.close();
    return;
  }
  if (view === 'hangar') {
    if (edges.has(14)) selectRoute(selection.route - 1);
    if (edges.has(15)) selectRoute(selection.route + 1);
    if (edges.has(0)) {
      if (onlineAvailable) online.start();
      else launch(null);
    }
  } else if (view === 'drive' && edges.has(9)) pause();
  else if (view === 'paused' && (edges.has(9) || edges.has(0))) resume();
  else if ((view === 'result' || view === 'paused') && edges.has(1)) goHangar();
  else if (view === 'result' && edges.has(0)) {
    if (run.finished && selection.route < routes.length - 1) nextRoute();
    else launch();
  }
}

function updateDrive(dt) {
  accumulator += dt;
  const inputState = input.read();
  const captured = tape ? captureInput(inputState) : null;
  const pedals = captured ? playbackInput(...captured) : inputState;
  while (accumulator >= STEP) {
    if (tape && ++recordedTicks > MAX_TICKS) tape = null;
    if (tape) recordInput(tape, ...captured);
    run.step(pedals);
    const sample = run.sample();
    const ending = !!run.crash || run.finished;
    if (run.time - telemetry.frames[telemetry.frames.length - 1].time >= .049 || ending) {
      telemetry.record(sample, ending);
    }
    scout.update(sample, STEP, run.crash);
    accumulator -= STEP;
    if (run.crash) {
      view = 'impact';
      input.allowed = false;
      input.clear();
      crashWait = 0;
      refreshHud();
      break;
    }
    if (run.finished) {
      refreshHud();
      showResult();
      break;
    }
  }
  if (run.time - lastHud >= .075) {
    lastHud = run.time;
    refreshHud();
  }
}

function tick(time) {
  const dt = Math.max(0, Math.min(.08, (time - previousTime) / 1000));
  previousTime = time;
  controller(input.poll());
  if (view === 'hangar') {
    const key = [selection.route, selection.pilot, innerWidth, innerHeight, devicePixelRatio].join('/');
    if (key !== launchKey || (launchScene.smooth && time - paintedAt >= 29)) {
      launchScene.launch(routes[selection.route], pilots[selection.pilot], time / 1000);
      launchKey = key;
      paintedAt = time;
    }
  } else {
    if (view === 'drive') updateDrive(dt);
    if (view === 'impact') {
      crashWait += dt;
      scout.update(run.sample(), dt, run.crash);
      if (crashWait >= (driveScene.smooth ? .68 : .12)) showResult();
    }
    launchKey = '';
    const elapsed = time - paintedAt;
    if (view !== 'result' && (elapsed >= 15 || !driveScene.camera)) {
      driveScene.render(run, pilots[selection.pilot], scout, Math.min(.08, elapsed / 1000));
      paintedAt = time;
    }
    if (view === 'result' && replayAt !== null) {
      replayAt += dt * .67;
      const until = telemetry.frames.findIndex(frame => frame.time >= replayAt);
      if (until < 0) {
        setReplayIndex(telemetry.frames.length - 1);
        replayAt = null;
        markReplay(false);
      } else if (until !== replayIndex) setReplayIndex(until);
    }
  }
  requestAnimationFrame(tick);
}

selectRoute(selection.route);
selectPilot(selection.pilot);
refreshPilots();
setText('launch-label', 'Start run');
launchButton.disabled = false;
online.initialize().then(available => {
  onlineAvailable = available;
  if (!available) setText('race-status', 'Online rankings unavailable · Practice runs available');
});
requestAnimationFrame(tick);
