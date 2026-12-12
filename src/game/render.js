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
