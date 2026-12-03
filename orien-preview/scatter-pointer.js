import { resolveLetterContacts } from './letter-contacts.js?v=hero-contacts';

const restThreshold = .15;

function keepInside(offset, velocity, low, high) {
  if (low > high) return { offset: (low + high) / 2, velocity: 0 };
  if (offset < low) return { offset: low, velocity: Math.abs(velocity) * .52 };
  if (offset > high) return { offset: high, velocity: -Math.abs(velocity) * .52 };
  return { offset, velocity };
}

function returnAxis(position, velocity, elapsed) {
  const response = .014;
  const spring = velocity + response * position;
  const fade = Math.exp(-response * elapsed);
  return {
    position: (position + spring * elapsed) * fade,
    velocity: (velocity - response * spring * elapsed) * fade,
  };
}

function springSurface(nx, ny, speed) {
  const distance = Math.min(8, 2.5 + speed * 12);
  const pose = (travel) => `${-nx * distance * travel}px ${-ny * distance * travel}px`;
  return [
    { translate: 'none', easing: 'cubic-bezier(.2,.75,.3,1)' },
    { translate: pose(1), offset: .20, easing: 'cubic-bezier(.22,.72,.28,1)' },
    { translate: pose(-.34), offset: .59, easing: 'cubic-bezier(.2,.7,.3,1)' },
    { translate: 'none' },
  ];
}

export function createScatterPointer(stage, letters) {
  const flight = letters.map(() => ({
    x: 0, y: 0, vx: 0, vy: 0, squeeze: 0, normalX: 0, normalY: 0,
  }));
  const surfaces = letters.map((letter) => letter.querySelector('.letter-surface'));
  const targets = [...stage.querySelectorAll('.caption-word, .hero-tag')].map((element) => ({
    element, ink: element.matches('.caption-word') ? element.firstElementChild : element,
    motion: undefined,
  }));
  let approach;
  let bounceOffText;
  let pointer;
  let canFly;
  let launchTime;
  let frame = 0;
  let previousTime;

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function update(now) {
    frame = 0;
    const elapsed = Math.min(34, Math.max(1, now - (previousTime ?? (now - 16))));
    previousTime = now;
    const flying = canFly?.(now);
    const bounds = flying ? stage.getBoundingClientRect() : null;
    const rects = flying ? letters.map((letter) => letter.getBoundingClientRect()) : null;
    const launchRamp = Math.min(1, Math.max(0, (now - launchTime - 115) / 190));
    const driftAge = Math.max(0, now - launchTime - 850);
    const driftRamp = Math.min(1, driftAge / 650);
    const targetBoxes = flying && launchRamp > 0 && bounceOffText
      ? targets.map((target) => ({ bounds: target.element.getBoundingClientRect(), target }))
      : [];
    const impactFade = Math.exp(-elapsed / 80);
    const bodies = [];

    letters.forEach((letter, index) => {
      const state = flight[index];
      state.squeeze *= impactFade;

      if (flying) {
        const rect = rects[index];
        const damping = Math.exp(-elapsed / 430);
        state.vx *= damping;
        state.vy *= damping;

        let driftStrength = driftRamp;
        if (pointer) {
          const dx = rect.left + rect.width / 2 - pointer.x;
          const dy = rect.top + rect.height / 2 - pointer.y;
          const distance = Math.hypot(dx, dy);
          const angle = distance > 2 ? Math.atan2(dy, dx) : index * 2.4 - 1.57;
          const nx = Math.cos(angle);
          const ny = Math.sin(angle);
          const edge = 1 / Math.hypot(nx / Math.max(1, rect.width * .45),
            ny / Math.max(1, rect.height * .45));
          const reach = Math.max(22, Math.min(48, edge * .65));
          const proximity = Math.max(0, 1 - Math.max(0, distance - edge) / reach);
          const freshness = Math.exp(-Math.max(0, now - pointer.time) / 70);
          driftStrength *= 1 - proximity * freshness;
          const approach = Math.max(0, (pointer.vx - state.vx) * nx + (pointer.vy - state.vy) * ny);
          const mass = Math.max(.65, Math.min(1.5, Math.sqrt(rect.width * rect.height) / 100));
          const acceleration = (.0015 + Math.min(2.2, approach) * freshness * .005)
            * proximity ** 2 / mass;
          const impulse = acceleration * elapsed * launchRamp;
          state.vx += nx * impulse;
          state.vy += ny * impulse;
        }

        const phase = index * 2.4;
        const drift = driftStrength * elapsed * .00009;
        state.vx += Math.cos(driftAge / (720 + index * 43) + phase) * drift;
        state.vy += Math.sin(driftAge / (970 + index * 31) + phase) * drift;

        const speed = Math.hypot(state.vx, state.vy);
        if (speed > .57) {
          state.vx *= .57 / speed;
          state.vy *= .57 / speed;
        }

        const baseLeft = rect.left - state.x;
        const baseTop = rect.top - state.y;
        state.x += state.vx * elapsed * launchRamp;
        state.y += state.vy * elapsed * launchRamp;
        bodies.push({
          state, rect, baseLeft, baseTop,
          x: baseLeft + rect.width / 2 + state.x,
          y: baseTop + rect.height / 2 + state.y,
          radiusX: rect.width * .40,
          radiusY: rect.height * .40,
        });
      } else {
        const horizontal = returnAxis(state.x, state.vx, elapsed);
        const vertical = returnAxis(state.y, state.vy, elapsed);
        state.x = horizontal.position;
        state.vx = horizontal.velocity;
        state.y = vertical.position;
        state.vy = vertical.velocity;
      }

    });

    if (flying) {
      if (targetBoxes.length) {
        // A short, staggered approach makes contacts possible without mouse input.
        const beat = Math.floor(driftAge / 2200);
        const phase = driftAge % 2200;
        if (driftAge > 0 && approach?.beat !== beat) {
          const { bounds } = targetBoxes[(beat * 3) % targetBoxes.length];
          const x = (bounds.left + bounds.right) / 2;
          const y = (bounds.top + bounds.bottom) / 2;
          const distances = bodies.map((body) => Math.hypot(x - body.x, y - body.y));
          approach = { beat, index: distances.indexOf(Math.min(...distances)), hit: false };
        }
        if (approach && !approach.hit && phase < 1150) {
          const body = bodies[approach.index];
          const { bounds } = targetBoxes[(beat * 3) % targetBoxes.length];
          const dx = (bounds.left + bounds.right) / 2 - body.x;
          const dy = (bounds.top + bounds.bottom) / 2 - body.y;
          const distance = Math.max(1, Math.hypot(dx, dy));
          const nudge = elapsed * .00095;
          body.state.vx += dx / distance * nudge;
          body.state.vy += dy / distance * nudge;
        }
      }
      if (launchRamp > 0) {
        resolveLetterContacts(bodies, targetBoxes, (target, nx, ny, speed, body) => {
          if (approach && bodies[approach.index] === body) approach.hit = true;
          if (target.motion?.playState === 'running') return;
          target.motion = target.ink.animate(springSurface(nx, ny, speed), 340);
        }, elapsed, launchRamp);
      }
      for (const { state, rect, baseLeft, baseTop } of bodies) {
        const horizontal = keepInside(state.x, state.vx,
          bounds.left + 8 - baseLeft, bounds.right - 8 - baseLeft - rect.width);
        const vertical = keepInside(state.y, state.vy,
          bounds.top + 8 - baseTop, bounds.bottom - 8 - baseTop - rect.height);
        state.x = horizontal.offset;
        state.vx = horizontal.velocity;
        state.y = vertical.offset;
        state.vy = vertical.velocity;
      }
    }

    let displaced = false;
    letters.forEach((letter, index) => {
      const state = flight[index];
      if (!flying && Math.hypot(state.x, state.y) < restThreshold &&
          Math.hypot(state.vx, state.vy) < .005) {
        state.x = state.y = state.vx = state.vy = 0;
      }

      if (state.x || state.y) {
        displaced = true;
        letter.style.translate = `${state.x}px ${state.y}px`;
      } else {
        letter.style.removeProperty('translate');
      }

      const surface = surfaces[index];
      if (state.squeeze > .004) {
        displaced = true;
        const stretch = state.squeeze * .32;
        const sx = 1 + stretch - (state.squeeze + stretch) * state.normalX ** 2;
        const sy = 1 + stretch - (state.squeeze + stretch) * state.normalY ** 2;
        surface.style.scale = `${sx} ${sy}`;
      } else {
        surface.style.removeProperty('scale');
      }
    });

    if (flying || displaced) schedule();
    else previousTime = undefined;
  }

  stage.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const x = event.clientX;
    const y = event.clientY;
    const time = performance.now();
    const elapsed = pointer ? Math.max(8, time - pointer.time) : 0;
    const vx = elapsed ? (x - pointer.x) / elapsed : 0;
    const vy = elapsed ? (y - pointer.y) / elapsed : 0;
    pointer = { x, y, time, vx, vy };
    if (canFly?.()) schedule();
  }, { passive: true });

  stage.addEventListener('pointerleave', () => {
    pointer = undefined;
  });

  return {
    start(isActive, allowSurfaceContacts) {
      canFly = isActive;
      bounceOffText = allowSurfaceContacts;
      launchTime = performance.now();
      approach = undefined;
      for (const state of flight) {
        state.squeeze = 0;
        const angle = Math.random() * Math.PI * 2;
        const speed = (.04 + Math.random() * .075) * Math.min(1, stage.clientWidth / 600);
        state.vx = Math.cos(angle) * speed;
        state.vy = Math.sin(angle) * speed;
      }
      schedule();
    },
    wake() {
      if (canFly || flight.some((state) => state.x || state.y)) schedule();
    },
    suspend() {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = undefined;
      pointer = undefined;
    },
    reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = undefined;
      canFly = undefined;
      pointer = undefined;
      for (const target of targets) target.motion?.cancel();
      letters.forEach((letter, index) => {
        const state = flight[index];
        state.x = state.y = state.vx = state.vy = state.squeeze = 0;
        letter.style.removeProperty('translate');
        surfaces[index].style.removeProperty('scale');
      });
    },
  };
}
