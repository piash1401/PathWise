/* PathWise · AI guide polish. Adds a few decorative nodes and state classes only; chat.js is untouched.
   Load it AFTER shell.js:  <script src="v-aiguide.js"></script> */
(function () {
  const root = document.getElementById('counsellor'), log = document.getElementById('cxLog');
  if (!root || !log) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Hero banner for the empty state (dotted map, animated flight routes, boarding-pass strip)
  function routeSvg() {
    const arcs = ['M150 47Q128 8 103 22', 'M150 47Q96 -14 40 18', 'M150 47Q92 40 36 34'];
    const nodes = [[103, 22], [40, 18], [36, 34]];
    const plane = (path, dur) => reduce ? '' :
      `<g class="v-plane"><path d="M-3 -2.2L4 0 -3 2.2-1.6 0z"/><animateMotion dur="${dur}s" repeatCount="indefinite" rotate="auto" path="${path}"/></g>`;
    return `<svg class="v-route" viewBox="0 0 200 100" aria-hidden="true" focusable="false">`
      + arcs.map(d => `<path class="v-arc" d="${d}"/>`).join('')
      + nodes.map(([x, y]) => `<circle class="v-node" cx="${x}" cy="${y}" r="1.5"/>`).join('')
      + `<circle class="v-origin" cx="150" cy="47" r="2"/>` + (reduce ? '' : `<circle class="v-ring" cx="150" cy="47" r="1.6"/>`)
      + plane(arcs[0], 6) + plane(arcs[1], 9) + plane(arcs[2], 7.5) + '</svg>';
  }
  const PASS = '<div class="v-pass" aria-hidden="true"><div><small>From</small><b>DAC</b></div><div><small>To</small><b>DE · UK · CA · US</b></div>'
    + '<div><small>Answers</small><b>With sources</b></div><span class="v-barcode"></span></div>';
  function hero() {
    const w = log.querySelector('.cx2-welcome');
    if (!w || w.querySelector('.v-hero')) return;
    const h2 = w.querySelector(':scope > h2'), p = w.querySelector(':scope > p');
    if (!h2) return;
    const box = document.createElement('div');
    box.className = 'v-hero';
    box.insertAdjacentHTML('beforeend', routeSvg() + '<span class="v-kicker">AI guide</span>');
    w.insertBefore(box, h2);
    box.append(h2);
    if (p) box.append(p);
    box.insertAdjacentHTML('beforeend', PASS);
  }
  new MutationObserver(hero).observe(log, { childList: true });
  hero();

  // 2. A class while an answer is streaming (drives the blinking caret)
  const stop = document.getElementById('cxStop');
  if (stop) {
    const sync = () => root.classList.toggle('v-busy', !stop.hidden);
    new MutationObserver(sync).observe(stop, { attributes: true, attributeFilter: ['hidden'] });
    sync();
  }

  // 3. Count-up on the "N AI answers left today" pill
  const status = document.getElementById('cxStatus');
  let last = 0;
  function countUp(el, to) {
    const from = last; last = to;
    if (reduce || from === to) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 600;
    (function tick(t) {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(tick);
    })(t0);
  }
  function pills() {
    status.querySelectorAll('.pill-s:not([data-v])').forEach(p => {
      p.dataset.v = '1';
      const m = p.textContent.match(/^(\d+)(\s.*)$/);
      if (!m) return;
      const n = document.createElement('span'); n.className = 'v-num';
      p.textContent = '';
      p.append(n, document.createTextNode(m[2].trim()));
      countUp(n, +m[1]);
    });
  }
  if (status) { new MutationObserver(pills).observe(status, { childList: true }); pills(); }

  // 4. Press "/" to jump into the message box while the AI guide is open
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !root.classList.contains('active')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName) || (document.activeElement || {}).isContentEditable) return;
    const box = document.getElementById('cxInput');
    if (box && !box.disabled) { e.preventDefault(); box.focus(); }
  });
})();
