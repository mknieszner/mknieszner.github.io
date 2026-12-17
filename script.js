'use strict';

function initializeSignal() {
  const root = document.documentElement;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const motionButton = document.getElementById('motion-toggle');
  const motionLabel = document.getElementById('motion-label');
  const canvas = document.getElementById('signal-canvas');
  const hero = document.querySelector('.hero');
  const context = canvas.getContext('2d', { alpha: true });
  const TAU = Math.PI * 2;
  let preferredMotion = true;
  let visible = true;
  let frame = 0;
  let lastTime = 0;
  let time = 0;
  let width = 0;
  let height = 0;
  let pointer = { x: 0, y: 0 };
  let camera = { x: 0, y: 0 };

  const readStorage = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  const saveStorage = (key, value) => { try { localStorage.setItem(key, value); } catch (_) {} };
  preferredMotion = readStorage('signal-motion') !== 'off';

  function canAnimate() { return preferredMotion && !motionQuery.matches && visible && !document.hidden; }

  function applyMotion() {
    const enabled = preferredMotion && !motionQuery.matches;
    root.dataset.motion = enabled ? 'on' : 'off';
    motionButton.disabled = motionQuery.matches;
    motionButton.setAttribute('aria-pressed', String(!enabled));
    motionButton.setAttribute('aria-label', motionQuery.matches ? 'Animations disabled by your reduced motion preference' : enabled ? 'Pause animations' : 'Resume animations');
    motionLabel.textContent = motionQuery.matches ? 'Reduced motion' : enabled ? 'Pause motion' : 'Play motion';
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    draw();
    if (context && canAnimate()) frame = requestAnimationFrame(tick);
  }

  // Parametric surface with a fixed screen-space light gradient.
  const rows = 88;
  const columns = 32;
  const tube = .31;
  const mesh = Array.from({ length: rows * columns }, (_, i) => {
    const angle = (i % columns) * TAU / columns;
    return { cos: Math.cos(angle), sin: Math.sin(angle), x: 0, y: 0, facing: 0 };
  });

  function glow(x, y, size, color, strength) {
    const light = context.createRadialGradient(x, y, 0, x, y, size);
    light.addColorStop(0, color);
    light.addColorStop(.28, color + '60');
    light.addColorStop(1, color + '00');
    context.fillStyle = light;
    context.globalAlpha = strength;
    context.fillRect(x - size, y - size, size * 2, size * 2);
  }

  function draw() {
    if (!context || width < 2 || height < 2) return;
    context.clearRect(0, 0, width, height);
    const cx = width * .52;
    const cy = height * .48;
    const radius = Math.min(width * .36, height * .368);
    const pitch = 1.04 + .085 * Math.sin(time * .39) + camera.y * .09;
    const roll = .68 + .065 * Math.sin(time * .31) + camera.x * .09;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const spin = time * .115;
    const lime = '#c6ff32', aqua = '#16ffed';
    const gradient = context.createLinearGradient(cx - radius, cy, cx + radius, cy);
    gradient.addColorStop(0, lime);
    gradient.addColorStop(.44, '#9dfa59');
    gradient.addColorStop(.84, '#24fdd2');
    gradient.addColorStop(1, aqua);
    context.globalCompositeOperation = 'lighter';
    context.save();
    context.translate(cx, cy + radius * .99);
    context.rotate(.16);
    context.scale(1, .19);
    glow(-radius * .13, 0, radius * .86, lime, .28);
    glow(radius * .32, 0, radius * .67, aqua, .2);
    context.restore();

    function project(point, ca, sa) {
      const ring = 1 + tube * point.cos;
      const x = ring * ca;
      const y = ring * sa * cp - tube * point.sin * sp;
      point.x = cx + radius * (x * cr - y * sr);
      point.y = cy + radius * (x * sr + y * cr);
      point.facing = point.cos * sa * sp + point.sin * cp;
    }

    for (let row = 0; row < rows; row++) {
      const angle = row * TAU / rows + spin;
      const ca = Math.cos(angle), sa = Math.sin(angle);
      for (let col = 0; col < columns; col++) {
        project(mesh[row * columns + col], ca, sa);
      }
    }

    context.strokeStyle = gradient;
    context.fillStyle = gradient;
    context.lineWidth = .58;
    const scale = Math.min(1.3, radius / 105);
    // Batch the grid and particles by orientation to keep the back face translucent.
    for (let layer = 0; layer < 3; layer++) {
      const min = [-2, 0, .56][layer];
      const max = [0, .56, 2][layer];
      context.beginPath();
      for (let i = 0; i < mesh.length; i++) {
        const p = mesh[i];
        if (p.facing < min || p.facing >= max) continue;
        const next = mesh[(i + columns) % mesh.length];
        context.moveTo(next.x, next.y);
        context.lineTo(p.x, p.y);
        if (Math.floor(i / columns) % 2 === 0) {
          const across = mesh[i % columns === columns - 1 ? i - columns + 1 : i + 1];
          context.lineTo(across.x, across.y);
        }
      }
      context.globalAlpha = [.04, .18, .28][layer];
      context.stroke();
      context.beginPath();
      for (const p of mesh) {
        if (p.facing < min || p.facing >= max) continue;
        const size = scale * (.55 + .4 * Math.max(0, p.facing));
        context.moveTo(p.x + size, p.y);
        context.arc(p.x, p.y, size, 0, TAU);
      }
      context.globalAlpha = [.15, .66, .96][layer];
      context.fill();
    }

    // Light runs along the same surface as the wireframe.
    for (let i = 0; i < 5; i++) {
      const angle = i * TAU / 5 + time * .43 + .19;
      const b = (i % 2 ? .18 : 1.62) + .36 * Math.sin(time * .6 + i);
      const p = { cos: Math.cos(b), sin: Math.sin(b) };
      project(p, Math.cos(angle), Math.sin(angle));
      const strength = Math.min(1, Math.max(.08, .58 + p.facing));
      const color = p.x < cx ? lime : aqua;
      glow(p.x, p.y, radius * .48, color, strength * .38);
      glow(p.x, p.y, radius * .13, color, strength);
      context.fillStyle = '#ffffff';
      context.globalAlpha = strength;
      context.beginPath();
      context.arc(p.x, p.y, 2.25 * scale, 0, TAU);
      context.fill();
      context.beginPath();
      context.moveTo(p.x, p.y);
      for (let j = 1; j <= 12; j++) {
        const a = angle - j * .019;
        project(p, Math.cos(a), Math.sin(a));
        context.lineTo(p.x, p.y);
      }
      context.lineWidth = 1.2;
      context.strokeStyle = color;
      context.globalAlpha = strength * .7;
      context.stroke();
    }
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
    if (root.dataset.renderer !== 'canvas') root.dataset.renderer = 'canvas';
  }

  function tick(now) {
    frame = 0;
    if (!canAnimate()) { lastTime = 0; return; }
    if (!lastTime) lastTime = now;
    const delta = now - lastTime;
    // A 30 fps cap and clamped elapsed time keep the animation quiet and inexpensive.
    if (delta >= 1000 / 30) {
      time += Math.min(delta, 70) / 1000;
      camera.x += (pointer.x - camera.x) * .075;
      camera.y += (pointer.y - camera.y) * .075;
      draw();
      lastTime = now - delta % (1000 / 30);
    }
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    if (!context) return;
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * resolution);
    canvas.height = Math.round(height * resolution);
    context.setTransform(resolution, 0, 0, resolution, 0, 0);
    draw();
  }

  motionButton.addEventListener('click', () => {
    if (motionQuery.matches) return;
    preferredMotion = !preferredMotion;
    saveStorage('signal-motion', preferredMotion ? 'on' : 'off');
    applyMotion();
  });
  motionQuery.addEventListener('change', applyMotion);
  document.addEventListener('visibilitychange', () => {
    root.dataset.suspended = String(document.hidden);
    applyMotion();
  });
  hero.addEventListener('pointermove', event => {
    if (!finePointer.matches || !canAnimate()) return;
    const bounds = hero.getBoundingClientRect();
    pointer = { x: (event.clientX - bounds.left) / bounds.width * 2 - 1, y: (event.clientY - bounds.top) / bounds.height * 2 - 1 };
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { pointer = { x: 0, y: 0 }; });
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize, { passive: true });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; applyMotion(); }, { threshold: 0 }).observe(hero);
  }
  resize();
  applyMotion();
  document.querySelector('.preferences').hidden = false;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeSignal, { once: true });
} else {
  initializeSignal();
}
