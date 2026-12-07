/* Profile as a guided 4-step form: Background, Goals, English and budget, Review.
   It regroups the existing form, so every field, the CV import and saving keep working. */
(function () {
  const form = document.getElementById('studentProfileForm');
  if (!form || !window.PW) return;
  const { $, $$, esc } = window.PW;

  const heads = $$('.form-h', form), submit = form.querySelector('button[type="submit"]');
  const sections = heads.map(h => { const nodes = [h]; let n = h.nextElementSibling;
    while (n && !n.classList.contains('form-h') && n !== submit) { nodes.push(n); n = n.nextElementSibling; } return nodes; });
  if (sections.length < 6) return;
  const mk = idx => { const d = document.createElement('div'); d.className = 'pf-step'; idx.forEach(i => sections[i].forEach(n => d.appendChild(n))); return d; };
  const steps = [mk([0, 1]), mk([2, 5]), mk([3, 4])];
  const review = document.createElement('div'); review.className = 'pf-step';
  review.innerHTML = '<h3 class="form-h">Review your details</h3><div id="pfBanner"></div><div id="pfReview" class="pf-review"></div>';
  steps.push(review);
  steps.forEach(s => form.insertBefore(s, submit));

  const titles = ['Background', 'Goals', 'English and budget', 'Review'];
  const bar = document.createElement('ol'); bar.className = 'pf-progress'; bar.setAttribute('aria-label', 'Profile steps');
  bar.innerHTML = titles.map((t, i) => `<li><i></i><span>${i + 1} · ${t}</span></li>`).join('');
  form.insertBefore(bar, steps[0]);
  const nav = document.createElement('div'); nav.className = 'pf-nav';
  nav.innerHTML = '<button type="button" class="btn btn-outline" id="pfBack">Back</button><button type="button" class="btn btn-primary" id="pfNext">Next</button>';
  form.insertBefore(nav, submit);
  submit.parentNode.insertBefore(submit, nav.nextSibling);

  let current = 0;
  const REQUIRED = [
    [['highestDegree', 'Enter your degree'], ['fieldOfStudy', 'Enter your field of study'], ['institution', 'Enter your institution'],
     ['graduationYear', 'Enter a year like 2027'], ['grade', 'Enter your CGPA'], ['gradeScale', 'Enter the grade scale, for example 4']],
    [], [['annualBudget', 'Enter your yearly budget in taka']], []];
  const numeric = ['graduationYear', 'grade', 'gradeScale', 'annualBudget'];

  function validate(n) {
    $$('.field-err', steps[n]).forEach(e => e.remove());
    let bad = null;
    REQUIRED[n].forEach(([id, text]) => {
      const el = $('#' + id), v = el.value.trim();
      if (!v || (numeric.includes(id) && !(Number(v) > 0))) {
        const p = document.createElement('p'); p.className = 'field-err'; p.textContent = text;
        el.closest('.field').appendChild(p); el.setAttribute('aria-invalid', 'true'); bad = bad || el;
      } else el.removeAttribute('aria-invalid');
    });
    if (n === 1 && !$$('input[name="destinationPreferences"]:checked').length) {
      const p = document.createElement('p'); p.className = 'field-err'; p.textContent = 'Choose at least one destination';
      $('.check-row', steps[1]).after(p); bad = bad || $('input[name="destinationPreferences"]');
    }
    if (bad) bad.focus();
    return !bad;
  }

  function renderReview() {
    const v = id => ($('#' + id).value || '').trim(), dest = $$('input[name="destinationPreferences"]:checked').map(i => i.value).join(', ');
    const rows = [
      ['Degree', v('highestDegree'), 0], ['Field of study', v('fieldOfStudy'), 0], ['Institution', v('institution'), 0],
      ['Graduation year', v('graduationYear'), 0], ['CGPA', v('grade') && `${v('grade')} / ${v('gradeScale')}`, 0],
      ['Target field', v('targetField'), 1], ['Skills', v('skills'), 1], ['Destinations', dest, 1],
      ['English test', v('englishTest') ? `${v('englishTest')} ${v('overallScore')}` : 'Not taken yet', 2],
      ['Yearly budget', v('annualBudget') && '৳' + Number(v('annualBudget')).toLocaleString('en-US'), 2]];
    $('#pfReview').innerHTML = rows.map(([k, val, s]) => `<div class="pf-row"><span>${k}</span><b>${esc(val) || '<em>Not provided</em>'}</b><button type="button" class="link-btn" data-step="${s}">Edit</button></div>`).join('');
  }

  function go(n) {
    current = Math.max(0, Math.min(3, n));
    steps.forEach((s, i) => { s.hidden = i !== current; });
    $$('li', bar).forEach((li, i) => { li.className = i < current ? 'done' : i === current ? 'current' : ''; });
    $('#pfBack').style.visibility = current === 0 ? 'hidden' : 'visible';
    $('#pfNext').hidden = current === 3; submit.hidden = current !== 3;
    $('#pfNext').textContent = current === 2 ? 'Review' : 'Next';
    if (current === 3) renderReview();
    bar.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  $('#pfNext').addEventListener('click', () => { if (validate(current)) go(current + 1); });
  $('#pfBack').addEventListener('click', () => go(current - 1));
  $('#pfReview').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) go(Number(b.dataset.step)); });
  form.addEventListener('keydown', e => { if (e.key === 'Enter' && current < 3 && e.target.tagName === 'INPUT') { e.preventDefault(); $('#pfNext').click(); } });

  document.addEventListener('pw:profile', e => go(e.detail && e.detail.profile_completion === 100 ? 3 : 0));
  document.addEventListener('pw:cv-imported', () => go(0));
  document.addEventListener('pw:profile-saved', () => {
    $$('li', bar).forEach(li => { li.className = 'done'; });
    $('#pfBanner').innerHTML = '<div class="pf-ok"><svg class="i" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg><div><b>Profile saved.</b> Your matches and cost checks now use these details.</div><a class="btn btn-primary btn-sm" href="#programs" data-go="programs">Find programs</a></div>';
    $$('#pfBanner [data-go]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); window.PW.activate(a.dataset.go); }));
  });
  go(0);
})();
