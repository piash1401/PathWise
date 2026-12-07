/* Workspace shell: 4 areas (Plan, Explore, Shortlist, Money), section tabs, account menu, AI shortcut.
   Existing pages keep their ids, so nothing else had to change. */
(function () {
  const { $, $$, savedUser } = window.PW;
  if (!$('.rail')) return;
  const AREAS = {
    plan: ['Plan', [['overview', 'Overview'], ['profile', 'My profile'], ['documents', 'CV and SOP review']]],
    explore: ['Explore', [['programs', 'Programs'], ['explorer', 'Universities'], ['scholarships', 'Scholarships']]],
    shortlist: ['Shortlist', [['applications', 'Board']]],
    money: ['Money', [['costs', 'Cost planner']]],
    ai: ['AI guide', []], user: ['Account', []] };
  const AREA_OF = { overview: 'plan', profile: 'plan', documents: 'plan', programs: 'explore', explorer: 'explore', scholarships: 'explore',
    applications: 'shortlist', dossier: 'shortlist', costs: 'money', counsellor: 'ai', settings: 'user' };
  const FIRST = { plan: 'overview', explore: 'programs', shortlist: 'applications', money: 'costs', ai: 'counsellor' };

  function chrome(id) {
    const key = AREA_OF[id] || 'plan', [title, tabs] = AREAS[key];
    document.body.classList.toggle('on-plan', id === 'overview');
    $$('[data-area]').forEach(a => a.classList.toggle('active', a.dataset.area === key));
    $('#areaTitle').textContent = id === 'dossier' ? 'Program' : title;
    $('#subnav').innerHTML = id === 'dossier' ? '<a href="#applications" data-open="applications">← Back to board</a>'
      : tabs.map(([sec, label]) => `<a href="#${sec}" data-open="${sec}" class="${sec === id ? 'on' : ''}">${label}</a>`).join('');
  }
  document.addEventListener('pw:section', e => chrome(e.detail));
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-open],[data-area]');
    if (a) {
      const sec = a.dataset.open || FIRST[a.dataset.area];
      if (sec) { e.preventDefault(); window.PW.activate(sec); $('#userMenu').hidden = true; }
      return;
    }
    if (!e.target.closest('#userMenu') && !e.target.closest('#avatarBtn')) $('#userMenu').hidden = true;
  });
  $('#avatarBtn').addEventListener('click', () => { const m = $('#userMenu'); m.hidden = !m.hidden; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#userMenu').hidden = true; });

  const name = savedUser().full_name || 'Student';
  $('#avatarBtn').textContent = name.split(' ').map(p => p[0]).join('').substring(0, 2).toUpperCase();
  if (location.hash === '#dossier') history.replaceState(null, '', '#applications');   // a program page needs a program
  chrome('overview');
})();
