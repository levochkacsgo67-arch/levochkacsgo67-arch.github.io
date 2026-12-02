const canvas = document.querySelector('.cursor-trail');
const contact = null;
const motion = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)');
const lifetime = 445;
const lengthLimit = 178;
const radius = 3.2;
const pulseDuration = 370;
const points = [];
const pulses = [];

let context;
let pointer;
let target;
let frame = 0;
let lastFrame = 0;
let scrollY = window.scrollY;
let lastBounds;
let contactBounds;
let contactMoved = true;
let sizeChanged = true;
let width;

function clearStroke() {
  if (!lastBounds) return;
  const { left, top, right, bottom } = lastBounds;
  const pad = radius * 1.62 + 2;
  context.clearRect(left - pad, top - pad, right - left + 2 * pad, bottom - top + 2 * pad);
  lastBounds = undefined;
}

function stop() {
  cancelAnimationFrame(frame);
  frame = 0;
  target = undefined;
  points.length = 0;
  pulses.length = 0;
  clearStroke();
  delete canvas.dataset.active;
}

function fitCanvas() {
  width = canvas.clientWidth;
  const scale = Math.min(1.5, devicePixelRatio);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(canvas.clientHeight * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  contactMoved = true;
  sizeChanged = false;
}

function wake() {
  context ??= canvas.getContext('2d');
  if (!context) return false;
  if (sizeChanged) fitCanvas();
  if (!frame) {
    lastFrame = performance.now();
    contactMoved = true;
    frame = requestAnimationFrame(render);
  }
  return true;
}

function rememberPointer(event) {
  pointer = { x: event.clientX, y: event.clientY };
}

function followPointer(event) {
  if (!acceptsMouse(event)) return;
  rememberPointer(event);
  follow(pointer);
}

function acceptsMouse(event) {
  return event.pointerType === 'mouse' && motion.matches && !document.hidden;
}

function follow(position) {
  if (!wake()) return;
  target = position;
  if (points.length === 0) points.push({ ...position, time: performance.now(), distance: 0 });
}

function paintClick(event) {
  if (!acceptsMouse(event) || event.button !== 0) return;
  rememberPointer(event);
  follow(pointer);
  if (!frame) return;
  if (pulses.length === 4) pulses.shift();
  pulses.push({ ...pointer, time: performance.now() });
}

function followScroll() {
  const current = window.scrollY;
  const delta = current - scrollY;
  scrollY = current;
  contactMoved = true;
  if (!delta || !pointer || !motion.matches || document.hidden) return;
  follow(pointer);
  // A stationary pointer leaves its previous position on the moving background.
  const travel = Math.max(-54, Math.min(54, delta));
  for (const point of points) point.y -= travel;
  for (const pulse of pulses) pulse.y -= travel;
}

function render(now) {
  const previous = points.at(-1);
  if (target && previous) {
    const blend = 1 - Math.exp(-Math.max(0, now - lastFrame) / 42);
    const dx = (target.x - previous.x) * blend;
    const dy = (target.y - previous.y) * blend;
    const step = Math.hypot(dx, dy);
    if (step >= .55) {
      points.push({ x: previous.x + dx, y: previous.y + dy, time: now, distance: previous.distance + step });
    }
  }
  lastFrame = now;

  const distance = points.at(-1)?.distance ?? 0;
  while (points.length && (now - points[0].time >= lifetime || distance - points[0].distance >= lengthLimit)) {
    points.shift();
  }
  while (pulses.length && now - pulses[0].time >= pulseDuration) pulses.shift();
  if (points.length === 0 && pulses.length === 0) {
    stop();
    return;
  }

  clearStroke();
  if (contactMoved) {
    contactBounds = contact?.getBoundingClientRect();
    contactMoved = false;
  }
  if (points.length > 2) paintTrail(now, distance);
  for (const pulse of pulses) paintRipple(now, pulse);
  if ((points.length > 2 || pulses.length) && !canvas.hasAttribute('data-active')) canvas.dataset.active = '';
  if (points.length <= 2 && !pulses.length) delete canvas.dataset.active;
  frame = requestAnimationFrame(render);
}

function paintTrail(now, distance) {
  const left = [];
  const right = [];
  const bounds = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  const newestPulse = pulses.at(-1);
  const wave = newestPulse ? Math.max(0, (now - newestPulse.time) / pulseDuration) : 1;

  points.forEach((point, index) => {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(points.length - 1, index + 1)];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const tangent = Math.hypot(dx, dy) || 1;
    const back = distance - point.distance;
    const strength = Math.min(1 - (now - point.time) / lifetime, 1 - back / lengthLimit);
    const endTaper = Math.min(1, back / 15, (point.distance - points[0].distance) / 18);
    const swell = 1 + .62 * (1 - wave) * Math.exp(-Math.abs(back - wave * 124) / 22);
    const half = radius * strength ** .72 * endTaper * swell;
    const nx = -dy / tangent * half;
    const ny = dx / tangent * half;
    left.push({ x: point.x + nx, y: point.y + ny });
    right.push({ x: point.x - nx, y: point.y - ny });
    bounds.left = Math.min(bounds.left, point.x);
    bounds.right = Math.max(bounds.right, point.x);
    bounds.top = Math.min(bounds.top, point.y);
    bounds.bottom = Math.max(bounds.bottom, point.y);
  });

  const path = new Path2D();
  path.moveTo(left[0].x, left[0].y);
  traceEdge(path, left);
  traceEdge(path, right.reverse());
  path.closePath();
  paintOnBackground(bounds.top - 6, bounds.bottom + 6, (color) => {
    context.fillStyle = color;
    context.fill(path);
  });
  rememberBounds(bounds);
}

function paintRipple(now, pulse) {
  const t = Math.max(0, (now - pulse.time) / pulseDuration);
  const spread = 5 + 23 * (1 - (1 - t) ** 3);
  const path = new Path2D();
  path.arc(pulse.x, pulse.y, spread, 0, 2 * Math.PI);
  context.globalAlpha = (1 - t) ** 1.42;
  context.lineWidth = 1.65 - .75 * t;
  paintOnBackground(pulse.y - spread - 1, pulse.y + spread + 1, (color) => {
    context.strokeStyle = color;
    context.stroke(path);
  });
  context.globalAlpha = 1;
  rememberBounds({left: pulse.x - spread, top: pulse.y - spread, right: pulse.x + spread, bottom: pulse.y + spread});
}

function paintOnBackground(top, bottom, draw) {
  draw('rgba(255, 117, 97, .47)');
  if (contactBounds && bottom > contactBounds.top && top < contactBounds.bottom) {
    context.save();
    const clip = new Path2D();
    clip.rect(0, contactBounds.top, width, contactBounds.height);
    context.clip(clip);
    draw('rgba(48, 22, 29, .34)');
    context.restore();
  }
}

function rememberBounds(bounds) {
  if (!lastBounds) {
    lastBounds = bounds;
    return;
  }
  lastBounds.left = Math.min(lastBounds.left, bounds.left);
  lastBounds.top = Math.min(lastBounds.top, bounds.top);
  lastBounds.right = Math.max(lastBounds.right, bounds.right);
  lastBounds.bottom = Math.max(lastBounds.bottom, bounds.bottom);
}

function traceEdge(path, edge) {
  for (let i = 0; i < edge.length - 1; i++) {
    const point = edge[i];
    const next = edge[i + 1];
    path.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  }
  const tip = edge.at(-1);
  path.lineTo(tip.x, tip.y);
}

function leaveWindow() {
  pointer = undefined;
  stop();
}

window.addEventListener('pointermove', followPointer, { passive: true });
window.addEventListener('pointerdown', paintClick, { capture: true, passive: true });
window.addEventListener('wheel', (event) => {
  if (motion.matches && !document.hidden) rememberPointer(event);
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => {
  pointer = undefined;
  target = undefined;
});
window.addEventListener('scroll', followScroll, { passive: true });
window.addEventListener('resize', () => {
  stop();
  sizeChanged = true;
});
window.addEventListener('blur', leaveWindow);
window.addEventListener('pagehide', leaveWindow);
motion.addEventListener('change', leaveWindow);
document.addEventListener('visibilitychange', () => { if (document.hidden) leaveWindow(); });
