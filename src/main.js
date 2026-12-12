import { fit, loadSprites, pilotArt, Scene } from './game/render.js';
import { pilots, routes } from './game/routes.js';
import { routePlot } from './ui/plots.js';
import { progressStore } from './ui/storage.js';

const byId = id => document.getElementById(id);
let storage;
try { storage = window.localStorage; } catch { /* browser blocks storage */ }
const progress = progressStore(storage, location.search);
const selection = progress.state;
const help = byId('controls');
const routeCanvas = byId('route-profile');
const sprites = await loadSprites();
const dotButtons = [];
const pilotButtons = [];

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

function button(id, action) { byId(id).addEventListener('click', action); }
button('route-prev', () => selectRoute(selection.route - 1));
button('route-next', () => selectRoute(selection.route + 1));
button('help-open', () => help.showModal());
button('help-close', () => help.close());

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
