function radiusAlong(body, nx, ny) {
  return Math.hypot(body.radiusX * nx, body.radiusY * ny);
}

function impact(body, nx, ny, speed, depth) {
  const strength = Math.min(.19, .044 + speed * .24 + depth * .002);
  if (strength < body.state.squeeze) return;
  body.state.squeeze = strength;
  body.state.normalX = nx;
  body.state.normalY = ny;
}

function move(body, x, y) {
  body.x += x;
  body.y += y;
  body.state.x += x;
  body.state.y += y;
}

function collidePair(a, b, correction) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  const nx = distance > .01 ? dx / distance : 1;
  const ny = distance > .01 ? dy / distance : 0;
  const depth = radiusAlong(a, nx, ny) + radiusAlong(b, nx, ny) - distance;
  if (depth <= 0) return;

  const separation = correction(Math.max(0, depth - 1) * .5);
  move(a, -separation * nx, -separation * ny);
  move(b, separation * nx, separation * ny);

  const closing = (a.state.vx - b.state.vx) * nx + (a.state.vy - b.state.vy) * ny;
  if (closing <= .018) return;

  const impulse = closing * .86;
  a.state.vx -= impulse * nx;
  a.state.vy -= impulse * ny;
  b.state.vx += impulse * nx;
  b.state.vy += impulse * ny;
  impact(a, nx, ny, closing, depth);
  impact(b, nx, ny, closing, depth);
}

function measureTextContact(body, text) {
  const x = Math.max(text.left, Math.min(text.right, body.x));
  const y = Math.max(text.top, Math.min(text.bottom, body.y));
  const dx = body.x - x;
  const dy = body.y - y;
  const distance = Math.hypot(dx, dy);
  let nx;
  let ny;
  let depth;

  if (distance > .01) {
    nx = dx / distance;
    ny = dy / distance;
    depth = radiusAlong(body, nx, ny) - distance;
  } else {
    nx = 0;
    ny = body.y < (text.top + text.bottom) / 2 ? -1 : 1;
    depth = body.radiusY + (ny < 0 ? body.y - text.top : text.bottom - body.y);
  }
  return { nx, ny, depth };
}

function collideText(body, words, onWordImpact, correction) {
  let target;
  let contact;
  for (const word of words) {
    const candidate = measureTextContact(body, word.bounds);
    if (candidate.depth > (contact?.depth ?? 0)) {
      contact = candidate;
      target = word;
    }
  }
  if (!contact) return;

  const { nx, ny, depth } = contact;
  const separation = correction(depth);
  move(body, separation * nx, separation * ny);
  const closing = -(body.state.vx * nx + body.state.vy * ny);
  if (closing <= .018) return;

  body.state.vx += closing * 1.76 * nx;
  body.state.vy += closing * 1.76 * ny;
  impact(body, nx, ny, closing, depth);
  onWordImpact(target.target, nx, ny, closing, body);
}

export function resolveLetterContacts(bodies, words, onWordImpact, elapsed, strength) {
  // Spread positional corrections across frames instead of teleporting overlapping letters.
  const ease = (1 - Math.exp(-elapsed / 55)) * strength;
  const correction = (depth) => Math.min(depth * ease, elapsed * .15 * strength);
  for (let index = 0; index < bodies.length; index++) {
    for (let other = index + 1; other < bodies.length; other++) {
      collidePair(bodies[index], bodies[other], correction);
    }
  }
  for (const body of bodies) collideText(body, words, onWordImpact, correction);
}
