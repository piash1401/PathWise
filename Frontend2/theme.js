/* PathWise theme: scroll reveal, counters, sticky nav, typing demo. Safe to load on any page. */
(function () {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
    els.forEach(el => io.observe(el));
  } else els.forEach(el => el.classList.add('in'));
  document.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count; let n = 0; const step = () => { n += Math.max(1, to / 40); el.textContent = Math.min(to, Math.round(n)) + (el.dataset.suffix || ''); if (n < to) requestAnimationFrame(step); };
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { reduce ? el.textContent = to + (el.dataset.suffix || '') : step(); o.disconnect(); } }).observe(el);
  });
  const nav = document.querySelector('.lp-nav');
  if (nav) addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 24), { passive: true });
  const t = document.getElementById('lpTyping');
  if (t && !reduce) { const txt = t.dataset.text; let i = 0; (function tick() { t.textContent = txt.slice(0, ++i); if (i < txt.length) setTimeout(tick, 28); else setTimeout(() => { i = 0; tick(); }, 5000); })(); } else if (t) t.textContent = t.dataset.text;
  const mb = document.getElementById('moreBtn'), ms = document.getElementById('moreSheet');
  if (mb && ms) {
    mb.addEventListener('click', () => { ms.hidden = !ms.hidden; mb.setAttribute('aria-expanded', String(!ms.hidden)); });
    ms.addEventListener('click', e => { if (e.target.closest('a')) ms.hidden = true; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') ms.hidden = true; });
  }
})();
