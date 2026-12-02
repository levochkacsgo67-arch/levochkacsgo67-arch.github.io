const head = document.querySelector('.or-head');
let lastY = scrollY;
let ticking = false;

function update() {
  const y = scrollY;
  const delta = y - lastY;
  if (y < 80 || delta < -4) head.classList.remove('is-hidden');
  else if (delta > 4 && !head.contains(document.activeElement)) head.classList.add('is-hidden');
  if (Math.abs(delta) > 4) lastY = y;
  ticking = false;
}

addEventListener('scroll', () => {
  if (!ticking) {
    ticking = true;
    requestAnimationFrame(update);
  }
}, { passive: true });

head.addEventListener('focusin', () => head.classList.remove('is-hidden'));
