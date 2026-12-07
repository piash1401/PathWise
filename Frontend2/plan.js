/* Plan page: a live cockpit built from the student's own data (profile, matches, costs, deadlines, applications). */
(function () {
  const root = document.getElementById('overview');
  if (!root || !window.PW) return;
  const { $, $$, api, esc, fmtBDT, fmtDate } = window.PW;
  const NAMES = { Germany: 'Germany', UK: 'United Kingdom', Canada: 'Canada', USA: 'United States' }, CODES = { Germany: 'DE', UK: 'UK', Canada: 'CA', USA: 'US' };
  const STAGES = [['shortlisted', 'Shortlisted', '#94a3b8'], ['preparing', 'Preparing', '#3b6cf6'], ['applied', 'Applied', '#14b8a6'], ['interview', 'Interview', '#f2b544'], ['offer', 'Offer', '#12a37f'], ['rejected', 'Rejected', '#e5566b'], ['withdrawn', 'Withdrawn', '#cbd5e1']];
  const days = d => Math.ceil((new Date(d + 'T00:00:00') - new Date(new Date().toDateString())) / 86400000);
  const ring = (v, cls = '') => `<svg class="pl-ring ${cls}" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" pathLength="100" class="rb"/><circle cx="22" cy="22" r="18" pathLength="100" class="rf" style="--v:${Math.max(0, Math.min(100, v))}"/></svg>`;
  const PLANE = '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#2f5bea"/><path d="M24.5 15.2l-6.1-1.7-4.2-6.4h-1.6l1.7 6.1-4.6.8-1.7-2.2H6.5l1.1 3.5-1.1 3.5h1.5l1.7-2.2 4.6.8-1.7 6.1h1.6l4.2-6.4 6.1-1.7c.9-.3.9-1.3 0-1.6z" fill="#fff"/></svg>';
  let seq = 0;

  function countUp(el, to, fmt) {
    if (!el) return;
    const f = fmt || (n => Math.round(n).toLocaleString('en-US'));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || to <= 0) { el.textContent = f(to); return; }
    const t0 = performance.now();
    (function tick(now) { const p = Math.min(1, (now - t0) / 900), e = 1 - Math.pow(1 - p, 3); el.textContent = f(to * e); if (p < 1) requestAnimationFrame(tick); })(t0);
  }

  window.PW.renderPlan = async function () {
    const my = ++seq;
    const [profiles, apps, recsRes] = await Promise.all([api('/profiles/').catch(() => []), api('/applications/').catch(() => []),
      api('/opportunities/recommendations/?limit=50').catch(() => null)]);
    if (my !== seq) return;
    const profile = profiles[0] || null, recs = (recsRes && recsRes.results) || [], pct = profile ? profile.profile_completion : 0;
    const upcoming = apps.filter(a => a.effective_deadline && days(a.effective_deadline) >= 0).sort((x, y) => x.effective_deadline.localeCompare(y.effective_deadline));

    // ---- next best step (from real data)
    let next;
    if (!profile) next = ['Start your profile', 'Upload your CV or answer a few questions so PathWise can match programs to you.', 'profile', 'Build my profile'];
    else if (pct < 100) next = ['Finish your profile', 'A complete profile gives better matches and cost checks.', 'profile', 'Continue my profile'];
    else if (!apps.length) next = ['Shortlist your first programs', 'Choose three to five programs and add them to your shortlist.', 'programs', 'Find programs'];
    else if (upcoming.length) { const a = upcoming[0], p = a.checklist_progress; next = [`Prepare for ${a.opportunity_detail.title}`, `Deadline in ${days(a.effective_deadline)} days. ${p.done} of ${p.total} documents are ready.`, 'applications', 'Open my shortlist']; }
    else next = ['Check what it will cost', 'See the full cost in taka and your funding gap for a program.', 'costs', 'Open cost planner'];
    $('#ovNextTitle').textContent = next[0]; $('#ovNextText').textContent = next[1];
    const nb = $('#ovNextBtn'); nb.textContent = next[3] + ' →'; nb.dataset.go = next[2]; nb.setAttribute('href', '#' + next[2]);
    $('#plSub').textContent = profile ? `${profile.field_of_study || 'Your field'} · ${(profile.destination_preferences || []).map(c => NAMES[c] || c).join(', ') || 'choose destinations'}` : 'Your study-abroad plan at a glance.';

    // ---- hero metrics
    const docsDone = apps.reduce((n, a) => n + a.checklist_progress.done, 0), docsAll = apps.reduce((n, a) => n + a.checklist_progress.total, 0);
    $('#plMetrics').innerHTML = `
      <div class="pl-m"><div class="pl-ringbox">${ring(pct, 'on-dark')}<b><span data-n="${pct}">0</span>%</b></div><div><strong>Profile</strong><small>${pct === 100 ? 'Complete' : 'Needs a few details'}</small></div></div>
      <div class="pl-m"><div class="pl-big"><span data-n="${upcoming.length ? days(upcoming[0].effective_deadline) : 0}">0</span><small>days</small></div><div><strong>Next deadline</strong><small>${upcoming.length ? esc(upcoming[0].opportunity_detail.title) : 'None set yet'}</small></div></div>
      <div class="pl-m"><div class="pl-big"><span data-n="${apps.length}">0</span><small>programs</small></div><div><strong>On your shortlist</strong><small>${docsAll ? docsDone + ' of ' + docsAll + ' documents ready' : 'Nothing tracked yet'}</small></div></div>`;
    $$('#plMetrics [data-n]').forEach(el => countUp(el, Number(el.dataset.n)));

    // ---- journey route
    const steps = [['Profile', pct === 100], ['Shortlist', apps.length > 0], ['Costs', localStorage.getItem('pwCostDone') === '1'], ['Documents', apps.some(a => a.checklist_progress.done > 0)], ['Apply', apps.some(a => ['applied', 'interview', 'offer'].includes(a.status))]];
    const cur = steps.findIndex(x => !x[1]), at = cur === -1 ? 4 : cur;
    $('#plRoute').innerHTML = `<div class="pl-track"><i class="pl-fill" style="--p:${at * 25}%"></i><span class="pl-plane" style="left:${at * 25}%">${PLANE}</span></div>
      <ol>${steps.map(([n, done], i) => `<li class="${done ? 'done' : i === cur ? 'current' : ''}"><span>${done ? '✓' : i + 1}</span>${n}</li>`).join('')}</ol>`;

    // ---- destinations
    $('#plDest').innerHTML = ['Germany', 'UK', 'Canada', 'USA'].map(c => {
      const list = recs.filter(r => r.country === c).sort((a, b) => b.score - a.score), best = list[0];
      return `<button class="pl-tile" data-dest="${c}"><span class="pl-code">${CODES[c]}</span>${best ? ring(best.score) + `<b class="pl-score">${best.score}</b>` : '<span class="pl-none">–</span>'}
        <strong>${NAMES[c]}</strong><small>${best ? list.length + ' program' + (list.length > 1 ? 's' : '') + ' · ' + esc(best.label) : profile ? 'No programs yet' : 'Save your profile'}</small></button>`; }).join('');

    // ---- deadlines, pipeline, matches
    $('#plDeadlines').innerHTML = upcoming.length ? upcoming.slice(0, 4).map(a => { const n = days(a.effective_deadline);
      return `<button class="pl-dl" data-prog="${a.opportunity}"><span class="pl-chip ${n < 15 ? 'hot' : n < 30 ? 'warm' : ''}">${n}d</span><span><strong>${esc(a.opportunity_detail.title)}</strong><small>${esc(fmtDate(a.effective_deadline))}</small></span></button>`; }).join('')
      : '<p class="pl-empty">No deadlines yet. Add programs to your shortlist and set dates.</p>';
    const counts = STAGES.map(([k, l, c]) => [l, c, apps.filter(a => a.status === k).length]).filter(x => x[2]);
    $('#plPipeline').innerHTML = apps.length ? `<div class="pl-stack">${counts.map(([l, c, n]) => `<i style="flex:${n};background:${c}" title="${l}"></i>`).join('')}</div>
      <ul class="pl-legend">${counts.map(([l, c, n]) => `<li><span style="background:${c}"></span>${l}<b>${n}</b></li>`).join('')}</ul>` : '<p class="pl-empty">Nothing on your shortlist yet.</p>';
    $('#plMatches').innerHTML = recs.length ? recs.slice(0, 3).map(r => `<button class="pl-match" data-prog="${r.opportunity_id}"><span class="pl-mscore">${ring(r.score)}<b>${r.score}</b></span><span><strong>${esc(r.title)}</strong><small>${esc(r.institution)} · ${esc(r.reasons[0] || '')}</small></span></button>`).join('')
      : `<p class="pl-empty">${profile ? 'No matches yet. Add your destination and field of study.' : 'Save your profile to see your best matches.'}</p>`;

    // ---- money snapshot for the top match
    const box = $('#plMoney .pl-body'), top = recs[0];
    if (!top) { box.innerHTML = '<p class="pl-empty">Your top match will appear here with its full cost.</p>'; return; }
    try {
      const c = await api(`/costs/estimate/?opportunity=${top.opportunity_id}`);
      if (my !== seq) return;
      const f = c.funding, span = f ? Math.max(c.total_bdt, f.budget_for_whole_program_bdt + c.part_time.net_bdt) : 1;
      box.innerHTML = `<small class="pl-for">${esc(top.title)}, ${esc(top.institution)}</small><div class="pl-money"><b data-n="${c.total_bdt}">৳0</b><span>total for ${c.duration_months} months</span></div>
        ${f ? `<div class="pl-fbar"><i style="width:${100 * f.budget_for_whole_program_bdt / span}%;background:#3b6cf6"></i><i style="width:${100 * c.part_time.net_bdt / span}%;background:#14b8a6"></i>${f.status === 'shortfall' ? `<i style="width:${100 * f.gap_bdt / span}%;background:#e5566b"></i>` : ''}</div>
        <p class="pl-verdict ${f.status === 'shortfall' ? 'bad' : 'good'}">${f.status === 'shortfall' ? `${fmtBDT(f.gap_bdt)} still to find` : `Within budget, ${fmtBDT(f.surplus_bdt)} to spare`}</p>` : '<p class="pl-empty">Add your yearly budget in your profile to see your gap.</p>'}
        <button class="pl-link" data-prog="${top.opportunity_id}">Open program page →</button>`;
      countUp($('[data-n]', box), c.total_bdt, n => fmtBDT(n));
    } catch (e) { box.innerHTML = '<p class="pl-empty">No cost data for this country yet.</p>'; }
  };

  root.addEventListener('click', e => {
    const p = e.target.closest('[data-prog]'); if (p) return window.PW.openProgram(Number(p.dataset.prog));
    const d = e.target.closest('[data-dest]');
    if (d) { const sel = $('#programCountry'); if (sel) sel.value = d.dataset.dest; window.PW.activate('programs'); if (sel) sel.dispatchEvent(new Event('change')); return; }
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); window.PW.activate(g.dataset.go); }
  });
  window.PW.renderPlan();
})();
