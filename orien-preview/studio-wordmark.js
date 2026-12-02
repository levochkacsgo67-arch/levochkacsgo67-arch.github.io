const JOINED = 435;
const IMPACT = 740;
const SPREAD = 925;
const REST = 1480;
const TILT = [-.29, .21, -.14, .24, .32];
const RISE = [2, 0, 3, 1, 2];

const mix = (start, end, t) => start + (end - start) * t;
const progress = (time, duration) => Math.max(0, Math.min(1, time / duration));
const smooth = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - (1 - t) ** 3;

export function mountWordmarkMorph(mark) {
  const canvas = mark.querySelector('canvas');
  const canHover = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)');
  let frame = 0;
  let context;

  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) stop();
  });

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    visibility.unobserve(mark);
    delete mark.dataset.morph;
  }

  mark.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse' || !canHover.matches || frame || document.hidden) return;
    context ??= canvas.getContext('2d');
    if (!context) return;

    const scene = measureScene(mark, canvas, context);
    if (!scene) return;

    mark.dataset.morph = drawScene(context, scene, 0);
    visibility.observe(mark);
    const started = performance.now();
    frame = requestAnimationFrame(function tick(now) {
      const elapsed = now - started;
      if (elapsed >= REST) {
        stop();
        return;
      }
      const phase = drawScene(context, scene, elapsed);
      if (mark.dataset.morph !== phase) mark.dataset.morph = phase;
      frame = requestAnimationFrame(tick);
    });
  });

  canHover.addEventListener('change', stop);
  window.addEventListener('resize', stop);
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
}

function measureScene(mark, canvas, context) {
  const view = mark.getBoundingClientRect();
  const style = getComputedStyle(mark);
  const size = parseFloat(style.fontSize);
  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const text = mark.firstChild;
  if (!view.width || !document.fonts.check(font, text.data)) return null;

  const padX = size * .52;
  const padTop = size * 2.2;
  const width = view.width + 2 * padX;
  const height = padTop + view.height + size * .45;
  const scale = Math.min(2, devicePixelRatio);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.style.left = `${-padX}px`;
  canvas.style.top = `${-padTop}px`;

  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  context.font = font;
  context.textBaseline = 'alphabetic';
  context.fillStyle = style.color;

  const range = document.createRange();
  const glyphs = Array.from(text.data, (letter, index) => {
    range.setStart(text, index);
    range.setEnd(text, index + 1);
    const bounds = range.getBoundingClientRect();
    return { letter, x: padX + bounds.left - view.left, width: bounds.width };
  });
  const baseline = mark.querySelector('.studio-wordmark-baseline').getBoundingClientRect().bottom - view.top + padTop;

  return { width, height, size, baseline, glyphs, wordWidth: view.width, center: width / 2 };
}

function drawScene(context, scene, time) {
  const { width, height, size, baseline, wordWidth, center } = scene;
  const glyphHeight = size * .37;
  const airY = baseline - size * 1.57;
  const contactY = baseline + size * .035;
  const dropX = size * .31;
  const dropY = size * .47;
  const poolX = wordWidth * .475;
  const poolY = size * .132;
  context.clearRect(0, 0, width, height);

  if (time < JOINED) {
    const seed = smooth(progress(time - 235, JOINED - 235));
    if (seed > 0) drawDrop(context, scene, center, airY, dropX * seed, dropY * seed, 0, seed);

    scene.glyphs.forEach((glyph, index) => {
      const t = progress(time - index * 15, JOINED - 60);
      const gather = smooth(t);
      const squash = smooth(progress(t - .27, .73));
      const arc = Math.sin(Math.PI * t);
      const x = mix(glyph.x + glyph.width / 2, center + (index - 2) * size * .031, gather);
      const y = mix(baseline - glyphHeight, airY + (index % 2 ? -.035 : .035) * size, easeOut(t)) - arc * size * .13;
      drawGlyph(context, glyph, glyphHeight, x, y, mix(1, .16, squash), mix(1, .19, squash), arc * TILT[index]);
    });
    return 'gather';
  }

  if (time < IMPACT) {
    const t = progress(time - JOINED, IMPACT - JOINED);
    const stretch = Math.sin(t * Math.PI);
    const x = center + size * .085 * stretch;
    const y = mix(airY, contactY - dropY, t * t);
    drawDrop(context, scene, x, y, dropX * (1 - .16 * stretch), dropY * (1 + .15 * stretch), 0, 1 - t);
    return 'fall';
  }

  if (time < SPREAD) {
    const t = easeOut(progress(time - IMPACT, SPREAD - IMPACT));
    const ry = mix(dropY, poolY, t);
    drawDrop(context, scene, center, contactY - ry, mix(dropX, poolX, t), ry, t, 0);
    return 'splash';
  }

  const t = progress(time - SPREAD, REST - SPREAD);
  const clear = smooth(progress(t - .10, .62));
  if (clear < 1) {
    const ry = poolY * (1 - clear) ** 1.45;
    drawDrop(context, scene, center, contactY - ry, poolX * (1 - .16 * clear), ry, 1, 0);
  }

  scene.glyphs.forEach((glyph, index) => {
    const emerge = easeOut(progress(t - RISE[index] * .048, .82));
    if (emerge <= 0) return;
    const scaleY = emerge;
    const home = glyph.x + glyph.width / 2;
    const x = mix(center + (home - center) * .93, home, emerge);
    const y = mix(contactY, baseline, emerge) - glyphHeight * scaleY;
    drawGlyph(context, glyph, glyphHeight, x, y, mix(.87, 1, emerge), scaleY, 0);
  });
  return 'reform';
}

function drawGlyph(context, glyph, glyphHeight, x, y, scaleX, scaleY, tilt) {
  context.save();
  context.translate(x, y);
  context.rotate(tilt);
  context.scale(scaleX, scaleY);
  context.fillText(glyph.letter, -glyph.width / 2, glyphHeight);
  context.restore();
}

export function traceDrop(context, x, y, rx, ry, spread) {
  const shoulder = rx * mix(.16, .57, spread);
  const side = ry * mix(.25, .02, spread);
  context.beginPath();
  context.moveTo(x, y - ry);
  context.bezierCurveTo(x + shoulder, y - ry, x + rx, y - ry * .26, x + rx, y + side);
  context.bezierCurveTo(x + rx, y + ry * .79, x + rx * .53, y + ry, x, y + ry);
  context.bezierCurveTo(x - rx * .62, y + ry, x - rx, y + ry * .71, x - rx, y + side);
  context.bezierCurveTo(x - rx, y - ry * .24, x - shoulder, y - ry, x, y - ry);
}

function drawDrop(context, scene, x, y, rx, ry, spread, highlight) {
  traceDrop(context, x, y, rx, ry, spread);
  context.fill();

  if (highlight > .06) {
    context.save();
    context.globalAlpha = highlight * .72;
    context.strokeStyle = '#ffd0bf';
    context.lineWidth = scene.size * .042;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x - rx * .41, y - ry * .14);
    context.quadraticCurveTo(x - rx * .33, y - ry * .43, x - rx * .12, y - ry * .62);
    context.stroke();
    context.restore();
  }
}
