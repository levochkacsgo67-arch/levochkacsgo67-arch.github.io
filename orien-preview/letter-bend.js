const padding = .14;
const maxImageDimension = 360;

function smooth(start, end, value) {
  const unit = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return unit * unit * (3 - 2 * unit);
}

function sourceRowForMouth(x, y, amount) {
  if (x < .28) return y;

  const upperLip = .701 - .288 * x;
  const bend = smooth(.36, .43, x);
  const lowerLip = (.624 + (x - .30) * .51) * (1 - bend) + (.75 - .177 * x) * bend;
  const gap = lowerLip - upperLip;
  if (gap <= 0) return y;

  const upperAnchor = upperLip - .17;
  const lowerAnchor = lowerLip + .20;
  if (y <= upperAnchor || y >= lowerAnchor) return y;

  // The top, bottom and corner stay fixed. Only the paper next to the opening flexes.
  const closing = gap * .985 * smooth(.28, .49, x) * amount;
  const upperEdge = upperLip + closing * .40;
  const lowerEdge = lowerLip - closing * .60;
  if (y < upperEdge) {
    return upperAnchor + (y - upperAnchor) * (upperLip - upperAnchor) / (upperEdge - upperAnchor);
  }
  if (y < lowerEdge) {
    return upperLip + (y - upperEdge) * gap / (lowerEdge - upperEdge);
  }
  return lowerLip + (y - lowerEdge) * (lowerAnchor - lowerLip) / (lowerAnchor - lowerEdge);
}

function bendAmount(name, progress) {
  if (name === 'heron') {
    return smooth(0, .35, progress) * (1 - smooth(.53, 1, progress));
  }
  const anticipation = smooth(0, .12, progress) * (1 - smooth(.12, .29, progress));
  const close = smooth(.10, .41, progress) * (1 - smooth(.56, 1, progress));
  return close - anticipation * .10;
}

export function samplePixel(source, width, height, x, y, output, offset) {
  if (x < 0 || y < 0 || x >= width - 1 || y >= height - 1) return;

  const left = Math.floor(x);
  const top = Math.floor(y);
  const horizontal = x - left;
  const vertical = y - top;
  const pixel = (top * width + left) * 4;
  const below = pixel + width * 4;
  const a = (1 - horizontal) * (1 - vertical) * source[pixel + 3];
  const b = horizontal * (1 - vertical) * source[pixel + 7];
  const c = (1 - horizontal) * vertical * source[below + 3];
  const d = horizontal * vertical * source[below + 7];
  const alpha = a + b + c + d;
  if (alpha < 1) return;

  for (let channel = 0; channel < 3; channel++) {
    output[offset + channel] = (source[pixel + channel] * a + source[pixel + 4 + channel] * b +
      source[below + channel] * c + source[below + 4 + channel] * d) / alpha;
  }
  output[offset + 3] = alpha;
}

function makeRenderer(letter) {
  const image = letter.querySelector('.letter-image');
  const ratio = Math.min(1, maxImageDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.round(image.naturalWidth * ratio);
  const height = Math.round(image.naturalHeight * ratio);
  if (!width || !height) return;

  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = width;
  sourceCanvas.height = height;
  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!sourceContext) return;
  sourceContext.drawImage(image, 0, 0, width, height);
  const source = sourceContext.getImageData(0, 0, width, height).data;

  const canvas = document.createElement('canvas');
  canvas.className = 'letter-bend';
  canvas.setAttribute('aria-hidden', 'true');
  const xPadding = Math.round(width * padding);
  const yPadding = Math.round(height * padding);
  canvas.width = width + xPadding * 2;
  canvas.height = height + yPadding * 2;
  canvas.hidden = true;
  const context = canvas.getContext('2d');
  if (!context) return;
  letter.append(canvas);

  const frame = context.createImageData(canvas.width, canvas.height);
  const pivotX = width * .63;
  const pivotY = height * .30;

  function draw(name, amount) {
    const pixels = frame.data;
    pixels.fill(0);
    for (let row = 0; row < canvas.height; row++) {
      const y = row - yPadding;
      const turn = name === 'heron' ? .285 * amount * (1 - smooth(.08, .39, y / height)) : 0;
      const cosine = Math.cos(turn);
      const sine = Math.sin(turn);
      const py = y - pivotY;
      for (let column = 0; column < canvas.width; column++) {
        const x = column - xPadding;
        let sourceX = x;
        let sourceY = y;
        if (name === 'heron') {
          const px = x - pivotX;
          sourceX = pivotX + cosine * px + sine * py;
          sourceY = pivotY - sine * px + cosine * py;
        } else {
          sourceY = height * sourceRowForMouth(x / width, y / height, amount);
        }
        samplePixel(source, width, height, sourceX, sourceY, pixels, (row * canvas.width + column) * 4);
      }
    }
    context.putImageData(frame, 0, 0);
  }

  return { canvas, draw };
}

export function createLetterBends() {
  const renderers = new WeakMap();
  const running = new Map();

  function stopLetter(letter) {
    const animation = running.get(letter);
    if (!animation) return;
    cancelAnimationFrame(animation.frame);
    animation.renderer.canvas.hidden = true;
    letter.classList.remove('is-bending');
    running.delete(letter);
  }

  function play(letter, name) {
    if (running.has(letter)) return;

    const renderer = renderers.get(letter) ?? makeRenderer(letter);
    if (!renderer) return;
    renderers.set(letter, renderer);

    const duration = name === 'heron' ? 610 : 590;
    const animation = { renderer, frame: 0 };
    let start;
    running.set(letter, animation);

    function tick(now) {
      start ??= now;
      const progress = (now - start) / duration;
      if (progress >= 1) {
        stopLetter(letter);
        return;
      }
      const amount = bendAmount(name, progress);
      renderer.draw(name, amount);
      renderer.canvas.hidden = false;
      letter.classList.add('is-bending');
      animation.frame = requestAnimationFrame(tick);
    }

    animation.frame = requestAnimationFrame(tick);
  }

  return { play, stop: () => running.forEach((_, letter) => stopLetter(letter)) };
}
