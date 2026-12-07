/* Program page: everything about ONE program in one place (fit, money, documents, deadlines) with a
   shortcut to ask the AI about it. Opened from the board or from Programs. Uses existing API endpoints. */
(function () {
  const root = document.getElementById('dossier');
  if (!root || !window.PW) return;
  const { $, $$, api, esc, toast, fmtBDT, fmtDate } = window.PW;
  const FLAGS = { Germany: '🇩🇪', UK: '🇬🇧', Canada: '🇨🇦', USA: '🇺🇸' };
  const STATUS = { shortlisted: 'Shortlisted', preparing: 'Preparing documents', applied: 'Applied', interview: 'Interview', offer: 'Offer received', rejected: 'Rejected', withdrawn: 'Withdrawn' };
  const TABS = [['fit', 'Fit'], ['money', 'Money'], ['documents', 'Documents'], ['deadlines', 'Deadlines']];
  const D = { id: null, opp: null, app: null, tab: 'fit', seq: 0 };
  const days = d => Math.ceil((new Date(d + 'T00:00:00') - new Date(new Date().toDateString())) / 86400000);
  const SK = '<div class="card sk-card"><i class="sk"></i><i class="sk w60"></i><i class="sk w40"></i></div>';

  async function load(id, goto) {
    const seq = ++D.seq; D.id = id;
    if (goto) { root.innerHTML = SK + SK; window.PW.activate('dossier'); }
    try {
      const [opp, apps] = await Promise.all([api(`/opportunities/${id}/`, { auth: false }), api('/applications/').catch(() => [])]);
      if (seq !== D.seq) return;
      D.opp = opp; D.app = apps.find(a => a.opportunity === id) || null;
      render();
    } catch (e) { root.innerHTML = `<div class="card empty">${esc(e.message)}<br><br><button class="btn btn-outline btn-sm" data-dz="retry">Try again</button></div>`; }
  }
  window.PW.openProgram = id => { D.tab = 'fit'; return load(id, true); };

  function render() {
    const o = D.opp, a = D.app, verified = o.verification_status === 'verified' && !o.is_stale;
    root.innerHTML = `<div class="dz-head"><div class="dz-flag">${FLAGS[o.country] || '🌍'}</div>
      <div class="dz-title"><h1>${esc(o.title)}</h1><p>${esc(o.institution)}${o.city ? ' · ' + esc(o.city) : ''} · ${esc(o.country)} · ${o.duration_months} months</p>
        <span class="vb ${verified ? 'ok' : ''}">${verified ? 'Verified' : 'Not yet verified. Check the official page.'}</span> <a class="link" href="${esc(o.source_url)}" target="_blank" rel="noopener noreferrer">Official page ↗</a></div>
      <div class="dz-actions">${a ? `<label class="dz-status">Status<select id="dzStatus">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${k === a.status ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`
        : '<button class="btn btn-primary" data-dz="add">Add to shortlist</button>'}
        <button class="btn btn-outline" data-dz="ask">Ask AI about this program</button></div></div>
      <div class="dz-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" class="${k === D.tab ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="dzBody"></div>`;
    show(D.tab);
  }

  async function show(tab) {
    D.tab = tab; const seq = D.seq, body = $('#dzBody'), o = D.opp, a = D.app;
    $$('.dz-tabs button', root).forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const needTrack = '<div class="card empty">Add this program to your shortlist to track it.<br><br><button class="btn btn-primary btn-sm" data-dz="add">Add to shortlist</button></div>';
    if (tab === 'fit') {
      body.innerHTML = SK;
      try {
        const r = await api(`/opportunities/${o.id}/check-eligibility/`, { method: 'POST', body: {} });
        if (seq !== D.seq || D.tab !== tab) return;
        body.innerHTML = `<div class="card panel-pad"><h2>Your eligibility: ${esc(r.overall_status)}</h2>` + r.criteria_results.map(c =>
          `<div class="elig-row"><span class="st ${c.status === 'Not met' ? 'Not' : c.status}">${esc(c.status)}</span><span>${esc(c.criterion)}</span></div>`).join('') +
          '<p class="muted small">"Unknown" means the program rules are not stored yet or need a check on the official page.</p></div>';
      } catch (e) { if (D.tab === tab) body.innerHTML = `<div class="card empty">${e.status === 404 ? 'Save your profile to check your fit. <a href="#profile" data-open="profile">Open profile</a>' : 'Could not check right now.'}</div>`; }
    } else if (tab === 'money') {
      body.innerHTML = SK;
      try {
        const c = await api(`/costs/estimate/?opportunity=${o.id}`);
        if (seq !== D.seq || D.tab !== tab) return;
        const f = c.funding;
        body.innerHTML = `<div class="dz-cards"><div class="card"><small>Total cost</small><b>${fmtBDT(c.total_bdt)}</b><span>${c.duration_months} months</span></div>
          <div class="card"><small>Per year</small><b>${fmtBDT(c.per_year_bdt)}</b></div><div class="card"><small>After part-time income</small><b>${fmtBDT(c.net_after_part_time_bdt)}</b></div>
          <div class="card"><small>Visa proof of funds</small><b>${fmtBDT(c.proof_of_funds.total_bdt)}</b><span>not an extra cost</span></div></div>
          <div class="card panel-pad">${f ? `<p class="cp-verdict">${f.status === 'shortfall' ? `You are <b>${fmtBDT(f.gap_bdt)}</b> short for the whole program.` : `Within your budget, with <b>${fmtBDT(f.surplus_bdt)}</b> to spare.`}</p>` : '<p class="muted">Save your yearly budget in your profile to see your funding gap.</p>'}
          ${c.warnings.length ? `<div class="warn">${esc(c.warnings[0])}</div>` : ''}<p><button class="btn btn-outline btn-sm" data-dz="planner">Open full cost breakdown</button></p></div>`;
      } catch (e) { if (D.tab === tab) body.innerHTML = '<div class="card empty">No cost data for this country yet.</div>'; }
    } else if (!a) body.innerHTML = needTrack;
    else if (tab === 'documents') {
      const p = a.checklist_progress, pct = p.total ? Math.round(100 * p.done / p.total) : 0;
      body.innerHTML = `<div class="card panel-pad"><h2>${p.done} of ${p.total} documents ready</h2><div class="bar"><div style="width:${pct}%"></div></div>
        ${a.checklist.map(i => `<label class="todo ${i.done ? 'done' : ''}"><input type="checkbox" data-key="${esc(i.key)}" ${i.done ? 'checked' : ''}><span>${esc(i.label)}</span></label>`).join('')}
        <p class="muted small">A general list. Confirm it on the program's official page.</p></div>`;
    } else if (tab === 'deadlines') {
      const d = a.effective_deadline;
      body.innerHTML = `<div class="card panel-pad"><h2>${d ? (days(d) < 0 ? 'Deadline passed' : `Due ${esc(fmtDate(d))} · ${days(d)} days left`) : 'No deadline set'}</h2>
        <div class="form-grid"><div class="field"><label for="dzDl">My deadline ${o.deadline ? '(official: ' + esc(fmtDate(o.deadline)) + ')' : '(no official date saved)'}</label><input type="date" id="dzDl" value="${esc(a.deadline_override || '')}"></div>
        <div class="field"><label for="dzAp">Date I applied</label><input type="date" id="dzAp" value="${esc(a.applied_on || '')}"></div></div></div>`;
    }
  }

  async function save(body, redraw) {
    try { const s = await api(`/applications/${D.app.id}/`, { method: 'PATCH', body }); Object.assign(D.app, s); toast('Saved.'); if (redraw) show(D.tab); }
    catch (e) { toast('That change could not be saved, so it was undone.'); load(D.id, false); }
  }
  root.addEventListener('click', async e => {
    const tab = e.target.closest('[data-tab]'); if (tab) return show(tab.dataset.tab);
    const act = e.target.closest('[data-dz]'); if (!act) return;
    if (act.dataset.dz === 'retry') load(D.id, false);
    if (act.dataset.dz === 'planner') window.PW.openCost(D.id);
    if (act.dataset.dz === 'ask') { window.PW.activate('counsellor'); setTimeout(() => { const i = $('#cxInput'); if (i) { i.value = `About ${D.opp.title} at ${D.opp.institution}: `; i.focus(); } }, 60); }
    if (act.dataset.dz === 'add') { act.disabled = true; try { await api('/applications/', { method: 'POST', body: { opportunity: D.id } }); toast('Added to your shortlist.'); await load(D.id, false); } catch (err) { toast(err.message); act.disabled = false; } }
  });
  root.addEventListener('change', e => {
    if (!D.app) return;
    if (e.target.id === 'dzStatus') return save({ status: e.target.value }, false);
    if (e.target.id === 'dzDl') return save({ deadline_override: e.target.value || null }, true);
    if (e.target.id === 'dzAp') return save({ applied_on: e.target.value || null }, false);
    if (e.target.matches('input[data-key]')) save({ checklist: D.app.checklist.map(i => ({ ...i, done: i.key === e.target.dataset.key ? e.target.checked : i.done })) }, true);
  });
})();
