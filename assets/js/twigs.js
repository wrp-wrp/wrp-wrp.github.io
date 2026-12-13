// Use the same seeded drawing in the blog and in the script-free Studio frame.
function paintTwigs(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const zoom = Math.max(1, canvas.clientWidth / 1440, canvas.clientHeight / 1200);
  const width = canvas.clientWidth / zoom;
  const height = canvas.clientHeight / zoom;
  if (!width || !height) return;
  const scale = Math.min((window.devicePixelRatio || 1) * zoom, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);
  let seed = 4187;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  ctx.strokeStyle = '#969696';
  ctx.lineCap = 'round';
  const span = Math.min(width, height * 1.55);
  function branch(x, y, angle, length, depth) {
    const steps = Math.ceil(length / 4);
    const stride = length / steps;
    let heading = angle;
    for (let i = 0; i < steps; i++) {
      heading += (random() - 0.5) * 0.52 + (angle - heading) * 0.095;
      const nx = x + Math.cos(heading) * stride;
      const ny = y + Math.sin(heading) * stride;
      ctx.lineWidth = 0.48 + depth * 0.15;
      ctx.globalAlpha = (0.22 + random() * 0.47) * (1 - (0.66 * i) / steps);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      if (depth > 0 && random() < 0.32) {
        const sign = random() < 0.5 ? 1 : -1;
        const reach = length * (0.11 + random() * 0.23) * (1 - (0.56 * i) / steps);
        branch(nx, ny, heading + sign * (0.23 + random() * 0.66), reach, depth - 1);
      }
      x = nx;
      y = ny;
    }
  }
  const base = width + 5;
  branch(base, height * 0.26, -2.83, span * 0.31, 3);
  branch(base, height * 0.26, 1.98, span * 0.41, 3);
  branch(base, height * 0.57, 2.66, span * 0.52, 3);
  branch(width * 0.77, height + 4, -2.08, span * 0.27, 3);
  branch(-6, height * 0.48, -0.64, span * 0.24, 3);
  branch(-6, height * 0.48, 1.15, span * 0.24, 3);
}

(() => {
  const canvas = document.querySelector('body > .twigs');
  if (!canvas || document.documentElement.dataset.design !== 'timeline') return;
  paintTwigs(canvas);
  let timer;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => paintTwigs(canvas), 160);
  });
})();
