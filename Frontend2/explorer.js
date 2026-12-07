/* University explorer + "Data behind PathWise" coverage cards.
   Uses the public /api/directory/ endpoints. Needs app.js first (window.PW). */
(function () {
  if (!window.PW || !document.getElementById('exList')) return;
  const { $, $$, api, esc } = window.PW;

  const FLAGS = { Germany: '🇩🇪', UK: '🇬🇧', Canada: '🇨🇦', USA: '🇺🇸' };
  const COUNTRIES = { Germany: 'Germany', UK: 'United Kingdom', Canada: 'Canada', USA: 'United States' };
  const TYPES = { public: 'Public', private_nonprofit: 'Private non-profit', private_for_profit: 'Private for-profit' };
  const n = v => Number(v || 0).toLocaleString('en-US');
  const usd = v => '$' + Math.round(Number(v)).toLocaleString('en-US');

  const state = { page: 1, loading: false, next: null, loadedOnce: false };
  let timer;

  // ---------------------------------------------------------- coverage
  function statBoxes(c) {
    const countries = Object.entries(c.institutions_by_country)
      .map(([k, v]) => `${FLAGS[k] || ''} ${esc(COUNTRIES[k] || k)} ${n(v)}`).join(' · ');
    return `
      <div class="cov"><b>${n(c.total_records)}</b><small>records in total</small></div>
      <div class="cov"><b>${n(c.institutions)}</b><small>institutions in the directory<br>${countries}</small></div>
      <div class="cov"><b>${n(c.program_offerings)}</b><small>master's fields offered (US open data)</small></div>
      <div class="cov"><b>${n(c.programs_total)}</b><small>programs with full records<br>${n(c.verified_programs)} verified</small></div>
      <div class="cov"><b>${n(c.scholarships_total)}</b><small>scholarships</small></div>
      <div class="cov"><b>${n(c.country_cost_records)}</b><small>country cost records<br>${n(c.exchange_rates)} exchange rates</small></div>
      ${c.sources.length ? `<div class="cov-src"><b>Sources:</b> ` + c.sources.map(s =>
        `${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>` : esc(s.label)} (${n(s.records)})`).join(' · ') + '</div>' : ''}`;
  }

  async function loadCoverage(targets) {
    try {
      const c = await api('/directory/stats/', { auth: false });
      targets.forEach(([el]) => { el.innerHTML = statBoxes(c); });
      $('#exTotal').textContent = `${n(c.institutions)} institutions`;
    } catch (e) {
      targets.forEach(([el]) => { el.innerHTML = `<p class="muted small">${esc(e.message)}</p>`; });
    }
  }

  // ------------------------------------------------------------ cards
  function card(i) {
    const place = [i.city, i.region].filter(Boolean).join(', ');
    const money = i.tuition_out_of_state || i.tuition_in_state || i.cost_of_attendance
      ? `<span class="fact">Indicative yearly cost: ${i.tuition_out_of_state ? 'tuition ' + usd(i.tuition_out_of_state) : i.cost_of_attendance ? usd(i.cost_of_attendance) : usd(i.tuition_in_state)}</span>` : '';
    return `<article class="card ex-card" data-id="${i.id}">
      <div class="ex-top"><div class="prog-flag">${FLAGS[i.country] || '🌍'}</div>
        <div><h3>${esc(i.name)}</h3>
          <div class="prog-sub">${esc(COUNTRIES[i.country] || i.country)}${place ? ' · ' + esc(place) : ''}</div></div></div>
      <div class="prog-facts">
        ${TYPES[i.institution_type] ? `<span class="fact">${esc(TYPES[i.institution_type])}</span>` : ''}
        ${i.offers_graduate ? '<span class="fact">Offers graduate degrees</span>' : ''}
        ${i.offering_count ? `<span class="fact">${n(i.offering_count)} master's fields</span>` : ''}
        ${money}
        <span class="badge pending">Directory record, not verified</span>
      </div>
      <div class="ex-actions">
        ${i.offering_count ? '<button class="btn btn-outline btn-sm" data-act="fields">Show master\'s fields</button>' : ''}
        ${i.website ? `<a href="${esc(i.website)}" target="_blank" rel="noopener noreferrer">Official website ↗</a>` : ''}
        <span class="muted small" style="margin-left:auto">Source: ${esc(i.source)}</span>
      </div>
      <div class="ex-fields" hidden></div>
    </article>`;
  }

  // ---------------------------------------------------------- listing
  function query(page) {
    const p = new URLSearchParams({ page });
    const add = (k, v) => { if (v) p.set(k, v); };
    add('q', $('#exSearch').value.trim());
    add('field', $('#exField').value.trim());
    add('country', $('#exCountry').value);
    add('type', $('#exType').value);
    if ($('#exGraduate').checked) p.set('graduate', '1');
    return p.toString();
  }

  async function load(reset) {
    const seq = (state.seq = (state.seq || 0) + 1);   // newest search wins
    if (reset) { state.page = 1; $('#exList').innerHTML = '<div class="card empty">Loading…</div>'; }
    try {
      const data = await api('/directory/institutions/?' + query(state.page), { auth: false });
      if (seq !== state.seq) return;
      const html = data.results.map(card).join('');
      $('#exList').innerHTML = reset ? (html || '<div class="card empty">No institutions match. Try fewer filters.</div>')
        : $('#exList').innerHTML + html;
      $('#exCount').textContent = data.count ? `${n(data.count)} institution(s) found` : '';
      state.next = data.next;
      $('#exMore').hidden = !data.next;
    } catch (e) {
      $('#exList').innerHTML = `<div class="card empty">${esc(e.message)}</div>`;
    } finally { state.loading = false; }
  }

  ['exSearch', 'exField'].forEach(id => $('#' + id).addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load(true), 350); }));
  ['exCountry', 'exType', 'exGraduate'].forEach(id => $('#' + id).addEventListener('change', () => load(true)));
  $('#exMore').addEventListener('click', () => { state.page += 1; load(false); });

  $('#exList').addEventListener('click', async e => {
    const button = e.target.closest('[data-act="fields"]');
    if (!button) return;
    const cardEl = button.closest('.ex-card');
    const box = $('.ex-fields', cardEl);
    if (!box.hidden) { box.hidden = true; button.textContent = "Show master's fields"; return; }
    button.disabled = true;
    try {
      const d = await api(`/directory/institutions/${cardEl.dataset.id}/`, { auth: false });
      box.innerHTML = d.fields_offered.map(f => `<span>${esc(f.field_name.replace(/\.$/, ''))}</span>`).join('') || '<span>None listed</span>';
      box.hidden = false;
      button.textContent = "Hide master's fields";
    } catch (err) { box.innerHTML = `<span>${esc(err.message)}</span>`; box.hidden = false; }
    finally { button.disabled = false; }
  });

  // -------------------------------------------------------- navigation
  loadCoverage([[$('#overviewCoverage')]]);          // the Overview tab is open when the page loads
  document.addEventListener('pw:section', event => {
    if (event.detail === 'explorer') {
      loadCoverage([[$('#exStats')]]);
      if (!state.loadedOnce) { state.loadedOnce = true; load(true); }
    }
    if (event.detail === 'overview') loadCoverage([[$('#overviewCoverage')]]);
  });
})();
