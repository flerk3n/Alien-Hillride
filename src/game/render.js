const names = ['car', 'head', 'sky', 'ufo', 'wheel', 'grass', 'grass2', 'grass3', 'grass4', 'grass5', 'grass6'];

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
