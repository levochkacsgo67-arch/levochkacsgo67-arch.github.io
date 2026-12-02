// Плавная прокрутка (Lenis) и плавный переход между страницами черновика ORIEN.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const headOffset = () => -(document.querySelector('.or-head')?.offsetHeight || 0) - 24;

// Переключение языка: та же точка страницы, без затухания и прыжков.
const swapRaw = sessionStorage.getItem('orien-lang-swap');
sessionStorage.removeItem('orien-lang-swap');
const swap = swapRaw ? JSON.parse(swapRaw) : null;
if (swap) history.scrollRestoration = 'manual';
const anchors = () => [...document.querySelectorAll('main section[id], main article[id]')];
function swapTarget() {
  if (!swap) return 0;
  const el = swap.id && document.getElementById(swap.id);
  return el ? el.getBoundingClientRect().top + scrollY + swap.delta : 0;
}

let lenis = null;
if (!reduce && window.Lenis) {
  root.style.scrollBehavior = 'auto';
  if (swap) scrollTo(0, swapTarget());
  lenis = new window.Lenis({ lerp: 0.16, wheelMultiplier: 1.15, smoothWheel: true });
  const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  window.__lenis = lenis;
}
if (swap) {
  const place = () => (lenis ? lenis.scrollTo(swapTarget(), { immediate: true, force: true }) : scrollTo(0, swapTarget()));
  place();
  document.fonts.ready.then(place);
  addEventListener('load', place);
}

function scrollToHash(hash) {
  const target = hash === '#top' ? 0 : document.querySelector(hash);
  if (target === null) return false;
  if (lenis) lenis.scrollTo(target, { offset: target === 0 ? 0 : headOffset(), duration: 0.85, easing: (t) => 1 - Math.pow(1 - t, 3) });
  else if (target === 0) scrollTo({ top: 0 });
  else target.scrollIntoView();
  history.replaceState(null, '', hash === '#top' ? location.pathname : hash);
  return true;
}

function sameDoc(url) {
  return url.origin === location.origin && url.pathname === location.pathname;
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.target && link.target !== '_self') return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin) return;

  if (sameDoc(url) && url.hash) {
    if (scrollToHash(url.hash)) event.preventDefault();
    return;
  }
  if (link.classList.contains('or-lang')) {
    let best = null;
    for (const el of anchors()) {
      const top = el.getBoundingClientRect().top;
      if (top <= 120 && (!best || top > best.top)) best = { id: el.id, top };
    }
    sessionStorage.setItem('orien-lang-swap', JSON.stringify(best ? { id: best.id, delta: -best.top } : { id: '', delta: 0 }));
    return;
  }
  if (reduce) return;
  event.preventDefault();
  root.classList.add('is-leaving');
  setTimeout(() => { location.href = url.href; }, 320);
});

// Пришли с хэшем с другой страницы: доезжаем плавно после появления.
addEventListener('load', () => {
  if (swap) return;
  if (location.hash && lenis) {
    const el = document.querySelector(location.hash);
    if (el) { lenis.scrollTo(0, { immediate: true }); requestAnimationFrame(() => lenis.scrollTo(el, { offset: headOffset() })); }
  }
});

// Возврат кнопкой «назад» из кэша браузера: снимаем затемнение.
addEventListener('pageshow', () => root.classList.remove('is-leaving'));
