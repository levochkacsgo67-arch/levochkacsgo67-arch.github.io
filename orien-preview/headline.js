import { createScatterPointer } from './scatter-pointer.js?v=mobile-flight';
import { createLetterBends } from './letter-bend.js?v=shared-sampler';
import { mountWordmarkMorph } from './studio-wordmark.js';

const headline = document.querySelector('.display-word');
const title = headline.closest('h1');
const intro = headline.closest('.intro');
const hint = intro.querySelector('.letter-hint');
const protectedElements = intro.querySelectorAll('.hero-title, .hero-tail, .hero-lede, .hero-actions');
const letters = [...headline.querySelectorAll('.type-letter')];
const scatterPointer = createScatterPointer(intro, letters);
const pieces = [...headline.querySelectorAll('.letter-piece')];
const bends = createLetterBends();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let introTimer;
let scatterRun;

if (hint) hint.hidden = false;

function playHeadline() {
  clearTimeout(introTimer);
  if (scatterRun) return;
  stopLetterMotions();
  title.classList.remove('is-assembling');
  // Commit the reset before starting a fresh CSS timeline.
  title.getBoundingClientRect();
  title.classList.add('is-assembling');
}

function playWhenVisible() {
  clearTimeout(introTimer);
  if (document.visibilityState !== 'visible' || reduceMotion.matches) return;
  const bounds = title.getBoundingClientRect();
  if (bounds.bottom <= 0 || bounds.top >= innerHeight) return;
  introTimer = setTimeout(playHeadline, 240);
}

headline.addEventListener('click', scatterLetters);
intro.addEventListener('click', (event) => {
  if (!headline.contains(event.target)) recallLetters();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && scatterRun) recallLetters();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    bends.stop();
    scatterPointer.suspend();
  } else {
    scatterPointer.wake();
  }
});

const studioTitle = document.querySelector('#about-title');
if (studioTitle) {
  studioTitle.dataset.reveal = 'waiting';
  const studioTitleVisibility = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio >= .22 && studioTitle.dataset.reveal === 'waiting') {
      studioTitle.dataset.reveal = 'shown';
    } else if (entry.boundingClientRect.top >= innerHeight) {
      studioTitle.dataset.reveal = 'waiting';
    }
  }, { threshold: [0, .22] });
  studioTitleVisibility.observe(studioTitle);
  studioTitle.addEventListener('transitionend', (event) => {
    if (event.target === studioTitle.lastElementChild && event.propertyName === 'clip-path' &&
        studioTitle.dataset.reveal === 'shown') studioTitle.dataset.reveal = 'ready';
  });
}
const studioWordmark = document.querySelector('.studio-bio-wordmark');
if (studioWordmark) mountWordmarkMorph(studioWordmark);

const motions = {
  rubber: {
    duration: 520,
    poses: ['scale(1.13, .77)', 'translateY(-.10em) scale(.94, 1.11)'],
  },
  ribbon: {
    duration: 540,
    poses: ['skewX(-17deg) scaleX(1.06)', 'translateY(-.075em) skewX(5deg)'],
  },
  outline: {
    duration: 480,
    poses: ['scaleY(.08)', 'scaleY(1.1)'],
  },
  paper: {
    duration: 520,
    poses: ['translateY(-.115em) skewY(-9deg)', 'translateY(-.045em) skewY(4deg)'],
  },
  cross: {
    duration: 590,
    poses: ['perspective(8em) rotateY(-44deg)', 'perspective(8em) rotateY(9deg)'],
  },
  spring: {
    duration: 620,
    poses: ['scale(.84, 1.23)', 'scale(1.12, .91)'],
  },
};

function stopLetterMotions() {
  bends.stop();
  for (const layer of [...letters, ...pieces]) {
    for (const motion of layer.getAnimations()) motion.cancel();
  }
}

headline.addEventListener('pointerover', (event) => {
  if (scatterRun || event.pointerType !== 'mouse' || reduceMotion.matches) return;

  const unit = event.target.closest('.type-unit');
  if (!unit || unit.contains(event.relatedTarget)) return;

  const name = unit.dataset.motion;
  if (name === 'heron' || name === 'stamp') {
    bends.play(unit.querySelector('.type-letter'), name);
    return;
  }

  const layer = unit.querySelector('.letter-piece') ?? unit.querySelector('.type-letter');
  if (layer.getAnimations().length) return;

  const { duration, poses } = motions[name];
  layer.animate([
    { transform: 'none', easing: 'cubic-bezier(.19, .65, .3, 1)' },
    { transform: poses[0], offset: .29, easing: 'cubic-bezier(.32, 0, .28, 1)' },
    { transform: poses[1], offset: .63, easing: 'cubic-bezier(.22, .7, .24, 1)' },
    { transform: 'none' },
  ], duration);
});

reduceMotion.addEventListener('change', () => {
  stopLetterMotions();
  scatterPointer.reset();
  if (scatterRun) {
    scatterRun = undefined;
    setScatterLabel(false);
  }
});

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distanceToBox(x, y, box) {
  const dx = Math.max(box.left - x, 0, x - box.right);
  const dy = Math.max(box.top - y, 0, y - box.bottom);
  return Math.hypot(dx, dy);
}

function getScatterTarget(box, origin, area, occupied, protectedBoxes, scale, goesUp) {
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const verticalDirection = goesUp ? -1 : 1;
  const direction = Math.atan2(verticalDirection * Math.max(40, Math.abs(y - origin.y)), x - origin.x);
  const range = Math.min(area.width * .26, area.height * .32, 285);
  const rotation = randomBetween(-43, 43);
  const radians = rotation * Math.PI / 180;
  const sine = Math.abs(Math.sin(radians));
  const cosine = Math.cos(radians);
  // The low transform origin shifts the center when a letter rotates.
  const horizontalMargin = scale * (box.width * cosine / 2 + box.height * sine * .88) + 14;
  const verticalMargin = scale * (box.width * sine / 2 + box.height * cosine / 2)
    + box.height * .38 * (1 - scale * cosine) + 14;
  const split = (area.top + area.bottom) / 2;
  const inset = Math.min(12, area.height * .025);
  const centerGap = Math.min(64, area.height * .12);
  const halfTop = goesUp ? area.top : split + centerGap;
  const halfBottom = goesUp ? split - centerGap : area.bottom;
  const fitMargin = Math.min(verticalMargin, Math.max(0, (halfBottom - halfTop) / 2 - inset));
  const minY = halfTop + fitMargin + inset;
  const maxY = halfBottom - fitMargin - inset;
  let best;
  let bestScore = -Infinity;

  for (let attempt = 0; attempt < 22; attempt++) {
    const angle = direction + randomBetween(-1.15, 1.15);
    const distance = range * randomBetween(.63, 1.12);
    const targetX = clamp(x + Math.cos(angle) * distance, area.left + horizontalMargin, area.right - horizontalMargin);
    const targetY = clamp(y + Math.sin(angle) * distance, minY, maxY);
    const clearance = Math.min(range, ...occupied.map((point) => Math.hypot(targetX - point.x, targetY - point.y)));
    const clearanceFromText = Math.min(...protectedBoxes.map((element) => distanceToBox(targetX, targetY, element)));
    const collision = Math.max(0, Math.max(horizontalMargin, verticalMargin) - clearanceFromText);
    const score = clearance + Math.hypot(targetX - x, targetY - y) * .45 - collision * 4;

    if (score > bestScore) {
      best = { x: targetX, y: targetY };
      bestScore = score;
    }
  }

  occupied.push(best);
  return { dx: best.x - x, dy: best.y - y, angle: rotation };
}

function setScatterLabel(scattered) {
  const en = document.documentElement.lang === 'en';
  headline.setAttribute('aria-label', scattered ? (en ? 'Reassemble the letters' : 'Собрать буквы') : (en ? 'Scatter the letters' : 'Разбросать буквы'));
}

function recallLetters() {
  if (!scatterRun || scatterRun.returning) return;
  const run = { returning: true };
  scatterRun = run;
  setScatterLabel(false);
  const positions = letters.map((letter) => getComputedStyle(letter).transform);
  stopLetterMotions();
  scatterPointer.wake();

  const animations = letters.map((letter, index) => letter.animate(
    [{ transform: positions[index] }, { transform: 'none' }],
    { duration: 720, easing: 'cubic-bezier(.2,.7,.23,1)' },
  ));
  Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    if (scatterRun === run) scatterRun = undefined;
  });
}

function scatterLetters(event) {
  if (hint) hint.classList.add('is-dismissed');
  if (scatterRun) {
    recallLetters();
    return;
  }
  if (reduceMotion.matches) {
    playHeadline();
    return;
  }

  clearTimeout(introTimer);
  const word = headline.getBoundingClientRect();
  const area = intro.getBoundingClientRect();
  // Keyboard activation has no pointer position.
  const origin = event.detail
    ? { x: event.clientX, y: event.clientY }
    : { x: word.left + word.width / 2, y: word.top + word.height / 2 };

  const occupied = [];
  const protectedBoxes = [...protectedElements].map((element) => element.getBoundingClientRect());
  const startingPoses = letters.map((letter) => getComputedStyle(letter).transform);
  const boxes = letters.map((letter) => letter.parentElement.getBoundingClientRect());
  const distances = boxes.map((box) => distanceToBox(origin.x, origin.y, box));
  const nearest = distances.indexOf(Math.min(...distances));
  stopLetterMotions();

  letters.forEach((letter, index) => {
    const box = boxes[index];
    const delay = 75 + Math.min(190, (distances[index] - distances[nearest]) / word.width * 235);
    const scale = randomBetween(.73, .96);
    const target = getScatterTarget(box, origin, area, occupied, protectedBoxes, scale, index % 2 === 0);
    const settleAt = 690 + delay + randomBetween(0, 140);
    const start = startingPoses[index];
    const pressed = index === nearest ? 'scale(1.06, .84)' : start;
    const pose = (x, y, angle) => `translate(${x}px, ${y}px) rotate(${angle}deg) scale(${scale})`;

    letter.animate([
      { transform: start, offset: 0 },
      { transform: pressed, offset: delay / settleAt, easing: 'cubic-bezier(.23,.62,.32,1)' },
      { transform: pose(target.dx, target.dy, target.angle), offset: 1 },
    ], { duration: settleAt, fill: 'forwards' });
  });

  const run = { returning: false };
  scatterRun = run;
  setScatterLabel(true);
  const freeFlight = event.pointerType === 'touch' || matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  scatterPointer.start(() => scatterRun === run, !freeFlight);
}
