import { clamp } from './routes.js';

const names = ['car', 'head', 'sky', 'ufo', 'wheel', 'grass', 'grass2', 'grass3', 'grass4', 'grass5', 'grass6'];
const starCount = 166;
const hash = n => {
  const value = Math.sin(n * 17.147 + .381) * 43758.5453;
  return value - Math.floor(value);
};

export function loadSprites() {
  return Promise.all(names.map(name => new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve([name, img]);
    img.onerror = () => resolve([name, null]);
    img.src = new URL('../../assets/sprites/' + name + '.png', import.meta.url).href;
  }))).then(Object.fromEntries);
}

export function fit(canvas, raster = false) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: raster });
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height };
}

function sprite(ctx, image, x, y, width, height, fallback = '#b8eb9a') {
  if (image) ctx.drawImage(image, x, y, width, height);
  else {
    ctx.fillStyle = fallback;
    ctx.fillRect(x, y, width, height);
  }
}

export function pilotArt(ctx, head, pilot, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.lineWidth = .065;
  ctx.strokeStyle = pilot.color;
  ctx.fillStyle = pilot.shell;
  ctx.beginPath();
  ctx.moveTo(-.33, .46);
  ctx.lineTo(-.23, .19);
  ctx.lineTo(.28, .19);
  ctx.lineTo(.42, .46);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -.08, .41, .34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  sprite(ctx, head, -.28, -.35, .62, .57);
  ctx.restore();
  ctx.fillStyle = pilot.color;
  ctx.beginPath();
  switch (pilot.style) {
    case 'antenna':
      ctx.moveTo(-.2, -.35);
      ctx.lineTo(-.32, -.60);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-.32, -.60, .072, 0, Math.PI * 2);
      break;
    case 'crest':
      ctx.moveTo(-.37, -.26);
      ctx.lineTo(-.15, -.63);
      ctx.lineTo(.21, -.40);
      ctx.lineTo(.07, -.29);
      break;
    case 'earmuffs':
      ctx.rect(-.47, -.24, .15, .33);
      ctx.rect(.33, -.24, .12, .28);
      break;
    case 'horns':
      ctx.moveTo(-.33, -.27);
      ctx.lineTo(-.43, -.57);
      ctx.lineTo(-.15, -.40);
      ctx.moveTo(.17, -.39);
      ctx.lineTo(.44, -.56);
      ctx.lineTo(.34, -.24);
      break;
    case 'visor':
      ctx.rect(-.28, -.23, .62, .095);
      ctx.rect(.02, -.14, .28, .055);
      break;
    case 'cap':
      ctx.rect(-.30, -.46, .53, .14);
      ctx.rect(-.34, -.37, .78, .09);
      break;
  }
  ctx.fill();
  ctx.restore();
}

function drawCar(ctx, car, scale, sprites, pilot) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.scale(scale, scale);
  const axes = [-.88, .88];
  for (let index = 0; index < axes.length; index++) {
    const axle = axes[index];
    const y = car.wheels[index];
    ctx.strokeStyle = '#9a99aa';
    ctx.lineWidth = .065;
    ctx.beginPath();
    ctx.moveTo(axle - .15, .05);
    ctx.lineTo(axle, y);
    ctx.stroke();
    ctx.save();
    ctx.translate(axle, y);
    ctx.rotate(car.spin[index]);
    sprite(ctx, sprites.wheel, -.36, -.36, .72, .72);
    ctx.restore();
  }
  pilotArt(ctx, sprites.head, pilot, -.10, -.69, .56);
  sprite(ctx, sprites.car, -1.38, -1.04, 2.74, 1.59, '#504baf');
  ctx.fillStyle = pilot.color;
  ctx.fillRect(-.18, -.03, .24, .035);
  ctx.restore();
}

function drawScout(ctx, scout, scale, image, beam) {
  ctx.save();
  ctx.translate(scout.x, scout.y);
  ctx.rotate(scout.bank);
  const size = scale * (scout.mode === 'Inspecting' ? 2.77 : 2.45);
  if (beam) {
    const light = ctx.createLinearGradient(0, 0, 0, size * 1.65);
    light.addColorStop(0, '#dbf5a66b');
    light.addColorStop(1, '#dbf5a600');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(-size * .12, size * .20);
    ctx.lineTo(size * .12, size * .20);
    ctx.lineTo(size * .83, size * 1.65);
    ctx.lineTo(-size * .83, size * 1.65);
    ctx.fill();
  }
  sprite(ctx, image, -size / 2, -size * .38, size, size * .735);
  ctx.restore();
}

function ridge(ctx, width, height, base, amplitude, phase, color, camera, sharp) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x <= width + 10; x += 10) {
    const t = x / width + phase;
    const wave = Math.sin(t * 9.8) * .34 + Math.cos(t * 19.8) * .21;
    const teeth = (hash(Math.floor(t * 19)) - .5) * sharp;
    const y = base + (wave + teeth) * amplitude + Math.sin(x * .044 + camera) * amplitude * .022;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width + 10, height);
  ctx.closePath();
  ctx.fill();
}

function atmosphere(ctx, width, height, route, sky, travel, launch = false) {
  const [top, middle, mist, far, near] = route.colors;
  const backdrop = ctx.createLinearGradient(0, 0, 0, height);
  backdrop.addColorStop(0, '#101122');
  backdrop.addColorStop(.56, top);
  backdrop.addColorStop(.86, middle);
  backdrop.addColorStop(1, top);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);
  if (sky) {
    ctx.globalAlpha = .10;
    ctx.globalCompositeOperation = 'soft-light';
    ctx.drawImage(sky, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  for (let i = 0; i < starCount; i++) {
    const x = ((hash(i * 2) * width - travel * .7) % width + width) % width;
    const y = hash(i * 2 + 1) * height * .74;
    ctx.fillStyle = i % 9 === 0 ? '#eae5f28f' : '#e1d8ef48';
    ctx.fillRect(x, y, i % 11 === 0 ? 2 : 1, i % 11 === 0 ? 2 : 1);
  }

  const px = width * (launch ? .59 : .69);
  const py = height * (launch ? .38 : .32);
  const radius = Math.min(width * (launch ? .20 : .17), height * .29);
  const glow = ctx.createRadialGradient(px, py, radius * .78, px, py, radius * 1.62);
  glow.addColorStop(0, mist + '31');
  glow.addColorStop(1, mist + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(px - radius * 2, py - radius * 2, radius * 4, radius * 4);

  const planet = ctx.createLinearGradient(px - radius, py - radius, px + radius * .45, py + radius);
  planet.addColorStop(0, mist);
  planet.addColorStop(.27, middle);
  planet.addColorStop(.71, top);
  planet.addColorStop(1, '#151425');
  ctx.fillStyle = planet;
  ctx.strokeStyle = mist + '75';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 26; i++) {
    const y = py - radius + i * radius / 12;
    ctx.strokeStyle = i % 4 ? mist + '13' : mist + '28';
    ctx.lineWidth = i % 3 === 0 ? 2.3 : 1;
    ctx.beginPath();
    ctx.moveTo(px - radius * 1.1, y);
    ctx.bezierCurveTo(px - radius * .45, y + radius * .27, px + radius * .45, y + radius * .1, px + radius, y - radius * .17);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = mist + '55';
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(px, py + radius * .18, radius * (1.62 + i * .10), radius * (.20 + i * .045),
      -.29, Math.PI * .05, Math.PI * 1.03);
    ctx.stroke();
  }

  ridge(ctx, width, height, height * .66, height * .25, travel * .006 + .71, far, travel, .37);
  ridge(ctx, width, height, height * .73, height * .28, travel * .009 + .36, near, travel, .26);
}

function drawTerrain(ctx, terrain, route, width, height, camera, scale, sprites, launch) {
  const left = camera.x - 1;
  const right = camera.x + width / scale + 1;
  const getY = x => (terrain.height(x) - camera.y) * scale;
  const getX = x => (x - camera.x) * scale;
  const [, , , , , edge, soil, base] = route.colors;
  const surface = ctx.createLinearGradient(0, height * .47, 0, height);
  surface.addColorStop(0, soil);
  surface.addColorStop(1, base);
  const spacing = .22;
  const firstX = getX(left);
  const pixelSpacing = spacing * scale;
  const pointCount = Math.ceil((right - left) / spacing) + 1;
  const heights = Array.from({ length: pointCount }, (_, i) => getY(left + i * spacing));
  function trace(depth) {
    ctx.beginPath();
    ctx.moveTo(firstX, heights[0] + depth);
    for (let i = 1; i < pointCount; i++) {
      const x = firstX + i * pixelSpacing;
      const drift = Math.sin(x * .023 + camera.x + depth) * depth * .12;
      ctx.lineTo(x, heights[i] + depth + drift);
    }
  }
  function close() {
    ctx.lineTo(width + scale * 2, height + 400);
    ctx.lineTo(-scale * 2, height + 400);
    ctx.closePath();
  }
  trace(0);
  close();
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let depth = 8; depth < 110; depth += depth * .43 + 4) {
    trace(depth);
    ctx.strokeStyle = edge + (depth < 27 ? '2c' : '15');
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const first = Math.floor(left * 9);
  for (let i = first; i < right * 9; i++) {
    const x = i / 9 + hash(i) * .12;
    const depth = 7 + hash(i * 3 + 74) * 150;
    ctx.fillStyle = i % 4 === 0 ? edge + '37' : base + 'ad';
    ctx.fillRect(getX(x), getY(x) + depth, 1 + hash(i + 9) * 3, 1 + hash(i + 8) * 2);
  }
  ctx.restore();
  trace(0);
  ctx.strokeStyle = edge;
  ctx.lineWidth = launch ? 2 : 1.7;
  ctx.stroke();
  const grasses = names.slice(5);
  for (let i = Math.floor(left * 1.3); i < right * 1.3; i++) {
    if (hash(i * 2 + 8) < .38) continue;
    const x = (i + hash(i)) / 1.3;
    const image = sprites[grasses[Math.floor(hash(i + 31) * grasses.length)]];
    const size = scale * (.22 + hash(i - 3) * .33);
    if (route.id === 'moss' && image) {
      ctx.drawImage(image, getX(x) - size / 2, getY(x) - size * .64, size, size * .73);
    } else {
      ctx.fillStyle = edge + 'ab';
      ctx.beginPath();
      ctx.moveTo(getX(x) - size * .36, getY(x));
      ctx.lineTo(getX(x), getY(x) - size * .39);
      ctx.lineTo(getX(x) + size * .26, getY(x));
      ctx.fill();
    }
  }
}

export class Scene {
  constructor(canvas, sprites) {
    this.canvas = canvas;
    this.layer = document.createElement('canvas');
    this.sprites = sprites;
    this.smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  background(ctx, width, height, route, travel, launch) {
    const offset = launch || !this.smooth ? 0 : Math.floor(travel / 1.4) * 1.4;
    const key = [width, height, window.devicePixelRatio, route.id, offset, launch].join('/');
    if (key !== this.backdrop) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.ceil(width * ratio);
      const pixelHeight = Math.ceil(height * ratio);
      if (this.layer.width !== pixelWidth || this.layer.height !== pixelHeight) {
        this.layer.width = pixelWidth;
        this.layer.height = pixelHeight;
      }
      const layer = this.layer.getContext('2d');
      layer.setTransform(ratio, 0, 0, ratio, 0, 0);
      atmosphere(layer, width, height, route, this.sprites.sky, offset, launch);
      this.backdrop = key;
    }
    ctx.drawImage(this.layer, 0, 0, width, height);
  }

  launch(route, pilot, elapsed) {
    const { ctx, width, height } = fit(this.canvas);
    if (!width || !height) return;
    this.background(ctx, width, height, route, 0, true);
    const scale = clamp(width / 23, 33, 76);
    const carX = width * (width < 760 ? .67 : .515);
    const groundY = height * (width < 760 ? .83 : .81);
    const terrain = { height(x) { return -.78 * Math.sin(x * .32) + .34 * Math.sin(x * .69) + .028 * x; } };
    const camera = { x: -carX / scale, y: -groundY / scale };
    drawTerrain(ctx, terrain, route, width, height, camera, scale, this.sprites, true);
    const frame = this.smooth ? elapsed : 0;
    drawScout(ctx, { x: carX + scale * 1.03, y: groundY - scale * 2.91 + Math.sin(frame * 1.9) * 5,
      bank: -.09 + Math.sin(frame) * .048 }, scale * .81, this.sprites.ufo, true);
    drawCar(ctx, { x: carX, y: groundY - scale * .84, angle: -.10, wheels: [.54, .58], spin: [.3, .7] }, scale, this.sprites, pilot);
  }

  render(run, pilot, scout, dt, frame = run.car, replay = false) {
    const { ctx, width, height } = fit(this.canvas);
    if (!width || !height) return;
    const scale = clamp(Math.min(width / 13, height / 9.8), 23, 77);
    const lead = (run.crash && !replay ? 0 : clamp(frame.vx * .29, -1.3, 3.7));
    const tx = frame.x + lead - width * (width < 600 ? .35 : .37) / scale;
    const ty = frame.y - height * .60 / scale;
    const factor = this.smooth ? 1 - Math.exp(-dt * 7) : 1;
    if (!this.camera || replay) this.camera = { x: tx, y: ty };
    this.camera.x += (tx - this.camera.x) * factor;
    this.camera.y += (ty - this.camera.y) * factor;
    const { x, y } = this.camera;
    const screen = entity => ({ ...entity, x: (entity.x - x) * scale, y: (entity.y - y) * scale });
    this.background(ctx, width, height, run.route, x);
    drawTerrain(ctx, run.terrain, run.route, width, height, this.camera, scale, this.sprites, false);
    this.flag(ctx, run.route.distance, run.terrain, scale, width);
    if (scout) drawScout(ctx, screen(scout), scale, this.sprites.ufo, scout.mode !== 'Escort');
    drawCar(ctx, screen(frame), scale, this.sprites, pilot);
    if (replay && run.crash && frame.time === run.time) {
      const contact = screen(run.crash);
      ctx.beginPath();
      ctx.arc(contact.x, contact.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#f1a193';
      ctx.strokeStyle = '#1d1727';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }
  }

  flag(ctx, finish, terrain, scale, width) {
    const x = (finish - this.camera.x) * scale;
    if (x < -30 || x > width + 30) return;
    const y = (terrain.height(finish) - this.camera.y) * scale;
    const cell = .19 * scale;
    ctx.fillStyle = '#e8ead7';
    ctx.fillRect(x, y - scale * 2.4, .044 * scale, scale * 2.4);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = (i + Math.floor(i / 4)) % 2 === 0 ? '#e8ead7' : '#293141';
      ctx.fillRect(x + (i % 4) * cell, y - 2.4 * scale + Math.floor(i / 4) * cell, cell, cell);
    }
  }
}
