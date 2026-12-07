/* PathWise landing page. Only index.html loads this file; it never touches the dashboard or auth scripts. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rad = Math.PI / 180;

  /* ---------------- nav ---------------- */
  const nav = $('#nav');
  const onScrollNav = () => nav.classList.toggle('scrolled', scrollY > 24);
  addEventListener('scroll', onScrollNav, { passive: true }); onScrollNav();

  /* ---------------- shared geography ---------------- */
  const DAC = { name: 'Dhaka', lat: 23.81, lon: 90.41 };
  const km = (a, b) => {
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) / 10) * 10;
  };
  const places = $$('.dest').map(b => ({
    key: b.dataset.c, country: $('h3', b).textContent, city: b.dataset.city,
    lat: +b.dataset.lat, lon: +b.dataset.lon, btn: b
  }));
  places.forEach(p => { p.km = km(DAC, p); $('.km', p.btn).textContent = 'Dhaka to ' + p.city + ', about ' + p.km.toLocaleString('en-US') + ' km by air'; });

  /* ---------------- destination panels ---------------- */
  const open = p => places.forEach(q => { const on = q === p; q.btn.classList.toggle('on', on); q.btn.setAttribute('aria-expanded', on); });
  places.forEach(p => {
    p.btn.addEventListener('click', () => open(p));
    p.btn.addEventListener('focus', () => open(p));
    p.btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') open(p); });
  });

  /* ---------------- globe ---------------- */
  // Rough continent outlines as [lon, lat, lon, lat, ...]. They are sampled into an even grid of dots.
  const LAND = [
    // North America
    [-168,66,-162,70,-156,71,-141,70,-128,70,-115,68,-95,72,-88,70,-82,66,-88,64,-93,60,-94,57,-90,55,-85,55,-80,52,-79,56,-78,60,-73,62,-65,60,-62,57,-56,52,-60,48,-66,44,-70,43,-74,40,-76,35,-81,31,-80,26,-82,26,-84,30,-90,29,-94,29,-97,26,-97,22,-95,19,-91,19,-90,21,-87,21,-88,16,-84,15,-83,10,-79,9,-77,8,-80,7,-84,9,-87,13,-92,15,-97,16,-105,20,-109,24,-112,29,-115,31,-117,33,-121,35,-124,40,-124,47,-128,51,-133,56,-140,60,-148,60,-152,58,-158,57,-164,55,-160,59,-165,62],
    // Greenland, Iceland, Cuba
    [-73,78,-60,82,-30,83,-20,80,-20,72,-24,69,-40,65,-44,60,-50,63,-54,68,-58,75],
    [-24,64,-14,64,-14,66,-22,66.5], [-85,22,-77,20,-74,20,-80,23],
    // South America
    [-77,8,-72,12,-64,10.5,-60,8,-52,5,-50,0,-44,-2,-35,-5,-35,-9,-39,-14,-41,-22,-48,-26,-49,-29,-53,-34,-58,-35,-57,-38,-63,-41,-65,-45,-68,-50,-69,-53,-72,-54,-75,-50,-74,-42,-72,-30,-70,-18,-76,-14,-81,-5,-80,0,-78,3],
    // Africa
    [-17,21,-16,28,-10,30,-6,35.7,10,37,11,33,20,31,25,32,32,31,35,24,38,18,43,12,51,12,48,5,42,-1,40,-10,40,-16,35,-24,32,-29,27,-34,20,-35,18,-32,15,-26,12,-17,13,-9,9,-1,9,4,4,6,-4,5,-8,4.5,-13,8,-17,14],
    // Madagascar
    [44,-25,47,-25,50,-15,49,-12,44,-17],
    // Europe and Asia
    [-9,37,-9,43,-2,43.5,-1.5,46,-4.5,48.5,-1,49.5,2,51,4,52,8,54,8.5,57,10.5,57.5,10,54.5,14,54,20,54.5,21,57,24,59,30,60,22,60.5,21,63,25,65.5,22,65.8,17,62,19,59.5,16,56.5,12,56,11,59,7,58,5,62,14,67,20,70,28,71,40,67,33,66,41,64.5,44,66,55,68,68,69,73,72,80,73,90,76,104,77.5,113,74,130,71,140,72,160,70,170,70,180,69,180,65,178,64,170,60,163,59,160,54,156,51,156,57,163,62,157,62,150,59.5,143,59,137,54,141,53,140,48,135,43,130,42,129,36,126,34.5,126,38,122,40,121,37,119,37,122,31,121,28,117,23,110,21,108,21.5,106,19,109,15,109,11,105,9,103,10.5,100,13,100,8,103,1.5,101,3,98,8,98,16,94,17,94,20,92,22,90,22,87,21,80,15,80,10,77,8,73,16,72,21,68,23.5,66,25,58,25.5,56,27,52,28,48,30,50,26,52,24,56,26,56.5,24,59,22.5,55,17,45,13,43,13,39,21,35,28,34.5,28,35,32,36,36,30,36.5,27,37,26,40,29,41,41,41,41.5,42,38,45,33,45.5,30,46.5,28,44,23,40,22,37,19,41,16,43,13,45.5,12.5,44,18,40,16,38,12,41.5,9,44.5,3,43,0,39,-2,36.7,-6,36.5],
    // British Isles
    [-5,50,1.5,51,1.7,53,-.5,54.5,-2,56,-2,57.5,-4,58.5,-6,57.5,-5,55,-3,54,-4.5,53,-5,51.5],
    [-10,52,-6,52,-6,55,-8,55,-10,54],
    // Japan, Sri Lanka, Philippines
    [130,31,132,34,135,34,140,36,141,40,142,43,145,44,141,45.5,140,42,139,38,136,36.5,131,35],
    [80,6,82,7,81,9.5,80,9.5], [120,18,122,18,126,7,122,7,120,14],
    // Indonesia and New Guinea
    [95,5,98,4,106,-3,106,-6,102,-4], [109,1,117,7,119,1,116,-4,110,-3], [105,-6,114,-7.5,114,-8.5,106,-7.5], [131,-1,141,-2.5,150,-10,141,-9,138,-8],
    // Australia and New Zealand
    [114,-22,122,-18,129,-15,131,-12,136,-12,136,-15,141,-17,142,-11,146,-19,153,-26,151,-34,146,-39,141,-38,138,-35,135,-34,131,-31.5,124,-33.5,116,-35,115,-31],
    [172,-34.5,178,-37.5,175,-41.5,173,-39], [172,-41,174,-41.5,170,-46.5,167,-46]
  ];
  const inside = (poly, x, y) => {
    let c = false;
    for (let i = 0, j = poly.length - 2; i < poly.length; i += 2) {
      const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
      j = i;
    }
    return c;
  };
  const dots = [];
  for (let lat = -78; lat <= 83; lat += 2.7) {
    const step = Math.min(14, 2.7 / Math.max(.12, Math.cos(lat * rad)));
    for (let lon = -180; lon < 180; lon += step) {
      if (LAND.some(p => inside(p, lon, lat))) dots.push({ lon: lon * rad, sl: Math.sin(lat * rad), cl: Math.cos(lat * rad) });
    }
  }

  const cv = $('#globe'), ctx = cv.getContext('2d');
  const routesEl = $('#routes');
  let W = 0, H = 0, R = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    const b = cv.getBoundingClientRect(); W = b.width; H = b.height;
    cv.width = W * dpr; cv.height = H * dpr; R = Math.min(W, H) * .385;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduce) frame(performance.now());
  };
  new ResizeObserver(resize).observe(cv);

  const cam = { lon: 40, lat: 22 }, target = { lon: 40, lat: 22 };
  let active = 0, manual = false, lastTouch = 0, startT = performance.now(), arcStart = [0, 0, 0, 0];

  // Project longitude/latitude (degrees or radians) with optional height. Returns screen x, y and depth z.
  const proj = (lon, lat, h = 1) => {
    const dl = lon - cam.lon * rad, cl = Math.cos(lat), sl = Math.sin(lat), c0 = Math.cos(cam.lat * rad), s0 = Math.sin(cam.lat * rad);
    const x = cl * Math.sin(dl), y = c0 * sl - s0 * cl * Math.cos(dl), z = s0 * sl + c0 * cl * Math.cos(dl);
    return { x: W / 2 + R * h * x, y: H * .47 - R * h * y, z: z * h, vis: z >= 0 || (x * x + y * y) * h * h > 1 };
  };

  const vec = p => [Math.cos(p.lat * rad) * Math.cos(p.lon * rad), Math.cos(p.lat * rad) * Math.sin(p.lon * rad), Math.sin(p.lat * rad)];
  const arcPoint = (a, b, t, ang, lift) => {
    const va = vec(a), vb = vec(b), s = Math.sin(ang);
    const ka = Math.sin((1 - t) * ang) / s, kb = Math.sin(t * ang) / s;
    const v = [ka * va[0] + kb * vb[0], ka * va[1] + kb * vb[1], ka * va[2] + kb * vb[2]];
    return proj(Math.atan2(v[1], v[0]), Math.asin(Math.max(-1, Math.min(1, v[2]))), 1 + lift * Math.sin(Math.PI * t));
  };
  const angle = (a, b) => { const x = vec(a), y = vec(b); return Math.acos(Math.max(-1, Math.min(1, x[0] * y[0] + x[1] * y[1] + x[2] * y[2]))); };

  const mid = p => {
    const a = vec(DAC), b = vec(p), v = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    return { lon: Math.atan2(v[1], v[0]) / rad, lat: Math.max(8, Math.min(42, Math.asin(v[2] / Math.hypot(...v)) / rad * .8)) };
  };

  const pills = places.map((p, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'route'; b.setAttribute('aria-pressed', i === 0);
    b.innerHTML = '<b>' + p.country + '</b><small>' + p.km.toLocaleString('en-US') + ' km</small>';
    b.addEventListener('click', () => { manual = true; lastTouch = performance.now(); select(i); });
    routesEl.appendChild(b); return b;
  });
  function select(i) {
    active = i; Object.assign(target, mid(places[i]));
    pills.forEach((b, j) => b.setAttribute('aria-pressed', j === i));
    if (reduce) { cam.lon = target.lon; cam.lat = target.lat; frame(performance.now()); }
  }
  select(0); if (!reduce) { cam.lon = target.lon - 140; }
  else { cam.lon = target.lon; cam.lat = target.lat; }

  // drag to rotate
  let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); manual = true; });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    cam.lon -= (e.clientX - drag.x) * .35; cam.lat = Math.max(-55, Math.min(70, cam.lat + (e.clientY - drag.y) * .25));
    target.lon = cam.lon; target.lat = cam.lat; drag = { x: e.clientX, y: e.clientY }; lastTouch = performance.now();
    if (reduce) frame(performance.now());
  });
  const endDrag = () => { drag = null; lastTouch = performance.now(); };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  const wrap = d => ((d + 540) % 360) - 180;
  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !reduce) requestAnimationFrame(loop); }).observe(cv);

  function frame(now) {
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H * .47, t = (now - startT) / 1000;
    // atmosphere + sphere
    let g = ctx.createRadialGradient(cx, cy, R * .96, cx, cy, R * 1.2);
    g.addColorStop(0, 'rgba(70,120,255,.38)'); g.addColorStop(1, 'rgba(70,120,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.2, 0, 7); ctx.fill();
    g = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R);
    g.addColorStop(0, '#17356f'); g.addColorStop(1, '#081431');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    // graticule
    ctx.strokeStyle = 'rgba(160,190,255,.09)'; ctx.lineWidth = 1;
    for (let la = -60; la <= 60; la += 30) { ctx.beginPath(); let pen = false; for (let lo = -180; lo <= 180; lo += 6) { const p = proj(lo * rad, la * rad); if (p.z > 0) { pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); pen = true; } else pen = false; } ctx.stroke(); }
    for (let lo = -180; lo < 180; lo += 30) { ctx.beginPath(); let pen = false; for (let la = -84; la <= 84; la += 6) { const p = proj(lo * rad, la * rad); if (p.z > 0) { pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); pen = true; } else pen = false; } ctx.stroke(); }
    // land
    const l0 = cam.lon * rad, c0 = Math.cos(cam.lat * rad), s0 = Math.sin(cam.lat * rad);
    for (const d of dots) {
      const dl = d.lon - l0, z = s0 * d.sl + c0 * d.cl * Math.cos(dl);
      if (z <= 0.02) continue;
      const x = d.cl * Math.sin(dl), y = c0 * d.sl - s0 * d.cl * Math.cos(dl);
      ctx.fillStyle = 'rgba(190,214,255,' + (.22 + .62 * z).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(cx + R * x, cy - R * y, .9 + 1.1 * z * (R / 260), 0, 7); ctx.fill();
    }
    // arcs
    places.forEach((p, i) => {
      const prog = reduce ? 1 : Math.max(0, Math.min(1, (t - .9 - i * .35) / 1.8)), on = i === active;
      if (prog <= 0) return;
      const ang = angle(DAC, p), lift = .1 + ang * .12, n = 70, last = Math.floor(n * (1 - Math.pow(1 - prog, 3)));
      ctx.lineCap = 'round'; ctx.lineWidth = on ? 2.6 : 1.4;
      ctx.strokeStyle = on ? '#f2b544' : 'rgba(242,181,68,.38)'; ctx.setLineDash(on ? [] : [2, 6]);
      ctx.beginPath(); let pen = false, prev = null;
      for (let k = 0; k <= last; k++) { const q = arcPoint(DAC, p, k / n, ang, lift); if (q.vis) { pen ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); pen = true; } else pen = false; }
      ctx.stroke(); ctx.setLineDash([]);
      if (on && prog >= 1) { // plane travelling along the active route
        const hT = reduce ? .55 : ((t * .16) % 1), a = arcPoint(DAC, p, hT, ang, lift), b = arcPoint(DAC, p, Math.min(1, hT + .01), ang, lift);
        if (a.vis) {
          ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
          ctx.fillStyle = '#fff'; ctx.shadowColor = '#f2b544'; ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -5.5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5.5); ctx.closePath(); ctx.fill(); ctx.restore();
        }
      }
    });
    // cities
    const city = (c, label, main, i) => {
      const p = proj(c.lon * rad, c.lat * rad); if (p.z < .08) return;
      const pulse = reduce ? .4 : ((t * .7 + (i || 0) * .3) % 1);
      ctx.strokeStyle = 'rgba(255,255,255,' + (.7 * (1 - pulse)).toFixed(2) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4 + pulse * (main ? 15 : 11), 0, 7); ctx.stroke();
      ctx.fillStyle = main ? '#f2b544' : '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, main ? 5 : 3.6, 0, 7); ctx.fill();
      ctx.font = '600 ' + (main ? 14 : 12.5) + 'px "Instrument Sans",system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(label).width, right = p.x < cx + R * .55;
      ctx.fillText(label, right ? p.x + 12 : p.x - 12 - w, p.y - 1);
    };
    city(DAC, 'Dhaka', true, 0); places.forEach((p, i) => city(p, p.city, false, i + 1));
    // limb highlight
    ctx.strokeStyle = 'rgba(150,185,255,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
  }

  let lastSwitch = performance.now();
  function loop(now) {
    if (!visible) return;
    // gently return to auto-tour after the person stops dragging or clicking
    if (manual && !drag && now - lastTouch > 9000) manual = false;
    if (!manual && now - lastSwitch > 5600) { lastSwitch = now; select((active + 1) % places.length); }
    if (!drag) {
      cam.lon += wrap(target.lon - cam.lon) * .045; cam.lat += (target.lat - cam.lat) * .045;
    }
    frame(now); requestAnimationFrame(loop);
  }
  resize();
  if (!reduce) requestAnimationFrame(loop);

  /* ---------------- pathway ---------------- */
  const J = $('#journey'), stages = $$('.stage', J), base = $('#jbase'), fill = $('#jfill'), plane = $('#plane');
  let pts = [], total = 0;
  function buildPath() {
    const jr = J.getBoundingClientRect(), narrow = innerWidth <= 700, amp = narrow ? 16 : 52;
    pts = stages.map(s => { const n = $('.node', s).getBoundingClientRect(); return [n.left - jr.left + n.width / 2, n.top - jr.top + n.height / 2, n.top + n.height / 2 + scrollY]; });
    let d = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], s = i % 2 ? 1 : -1, h = (b[1] - a[1]) * .5;
      d += ' C' + (a[0] + s * amp) + ' ' + (a[1] + h) + ' ' + (b[0] - s * amp) + ' ' + (b[1] - h) + ' ' + b[0] + ' ' + b[1];
    }
    base.setAttribute('d', d); fill.setAttribute('d', d);
    total = fill.getTotalLength(); fill.style.strokeDasharray = total; update();
  }
  function update() {
    if (!pts.length) return;
    const mark = scrollY + innerHeight * .55, y0 = pts[0][2], y1 = pts[pts.length - 1][2];
    const f = Math.max(0, Math.min(1, (mark - y0) / (y1 - y0)));
    fill.style.strokeDashoffset = total * (1 - f);
    const p = fill.getPointAtLength(total * f), q = fill.getPointAtLength(Math.min(total, total * f + 2));
    plane.style.opacity = f > .01 ? 1 : 0;
    plane.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) rotate(' + (Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI) + 'deg)';
    stages.forEach((s, i) => s.classList.toggle('lit', mark >= pts[i][2] - 4));
  }
  let tick = false;
  addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(() => { tick = false; update(); }); } }, { passive: true });
  addEventListener('resize', buildPath); addEventListener('load', buildPath);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildPath);
  buildPath();

  /* ---------------- cost demo ---------------- */
  const C = { de: { m: 24, yr: 21.4, rate: 1125 }, uk: { m: 12, yr: 38, rate: 1900 }, ca: { m: 24, yr: 34, rate: 1750 }, us: { m: 24, yr: 52, rate: 1500 } };
  const L = 1e5, lakh = v => '৳' + (v / L).toFixed(1) + ' lakh';
  const st = { k: 'de', total: 0, earn: 0, gap: 0 }, shown = { total: 0, earn: 0, gap: 0 };
  const hrs = $('#hrs'), fund = $('#fund');
  const paintRange = el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
  function calc() {
    const c = C[st.k], total = c.yr * c.m / 12 * L, earn = +hrs.value * 4.33 * Math.max(0, c.m - 3) * c.rate, funds = +fund.value * L;
    st.total = total; st.earn = earn; st.gap = Math.max(0, total - earn - funds);
    $('#hrsO').textContent = hrs.value + ' hours'; $('#fundO').textContent = '৳' + fund.value + ' lakh';
    $('#cTitle').textContent = 'Total cost for ' + c.m + ' months';
    const den = Math.max(total, funds + earn, 1), fa = Math.min(funds, total), fb = Math.min(earn, Math.max(0, total - fa));
    $('#bA').style.width = fa / den * 100 + '%'; $('#bB').style.width = fb / den * 100 + '%'; $('#bC').style.width = st.gap / den * 100 + '%';
    $('#cVerdict').innerHTML = st.gap > 0 ? 'You are <em>' + lakh(st.gap) + '</em> short for the whole program.' : '<em class="good">Your funds and part-time income cover the cost.</em>';
    paintRange(hrs); paintRange(fund);
    if (!anim) anim = requestAnimationFrame(tween);
  }
  let anim = 0;
  function tween() {
    anim = 0; let moving = false;
    ['total', 'earn', 'gap'].forEach(k => {
      shown[k] += (st[k] - shown[k]) * (reduce ? 1 : .18);
      if (Math.abs(st[k] - shown[k]) > 200) moving = true; else shown[k] = st[k];
      $('#c' + k[0].toUpperCase() + k.slice(1)).textContent = lakh(shown[k]);
    });
    if (moving) anim = requestAnimationFrame(tween);
  }
  $$('#cSeg button').forEach(b => b.addEventListener('click', () => {
    st.k = b.dataset.k; $$('#cSeg button').forEach(x => x.setAttribute('aria-pressed', x === b)); calc();
  }));
  hrs.addEventListener('input', calc); fund.addEventListener('input', calc); calc();

  /* ---------------- AI chat typing ---------------- */
  const qBox = $('#qBox'), aBox = $('#aBox'), text = qBox.dataset.text;
  if (reduce) { qBox.textContent = text; aBox.classList.add('show'); }
  else {
    let timer;
    const run = () => {
      qBox.textContent = ''; aBox.classList.remove('show'); let i = 0;
      (function type() {
        qBox.textContent = text.slice(0, ++i);
        if (i < text.length) timer = setTimeout(type, 34);
        else timer = setTimeout(() => { aBox.classList.add('show'); timer = setTimeout(run, 7000); }, 500);
      })();
    };
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); run(); } }, { threshold: .35 }).observe(qBox);
  }
})();
