import { createTerrain } from '../game/routes.js';
import { fit } from '../game/render.js';

export function routePlot(canvas, route) {
  const { ctx, width, height } = fit(canvas, true);
  if (!width || !height) return;
  const palette = route.colors;
  const terrain = createTerrain(route);
  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = palette[2] + '35';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 17) {
    ctx.beginPath();
    ctx.moveTo(x + .5, 0);
    ctx.lineTo(x + .5, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 15) {
    ctx.beginPath();
    ctx.moveTo(0, y + .5);
    ctx.lineTo(width, y + .5);
    ctx.stroke();
  }
  const points = [];
  for (let x = 0; x <= width + 2; x += 2) {
    points.push([x, height * .57 + terrain.height(x / width * route.distance) * height * .13]);
  }
  function trace() {
    ctx.beginPath();
    points.forEach(([x, y], index) => index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
  }
  trace();
  ctx.lineTo(width + 2, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  const shade = ctx.createLinearGradient(0, height * .34, 0, height);
  shade.addColorStop(0, palette[5] + '75');
  shade.addColorStop(1, palette[5] + '0d');
  ctx.fillStyle = shade;
  ctx.fill();
  trace();
  ctx.strokeStyle = palette[5];
  ctx.lineWidth = 1.7;
  ctx.stroke();
}
