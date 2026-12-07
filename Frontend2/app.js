/* PathWise shared script: helpers, login, registration, dashboard shell.
   The workspace features (profile, programs, costs, ...) live in dashboard.js. */
(function () {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));

  // Change this one line if your Django server runs somewhere else.
  const API = window.PATHWISE_API || 'http://127.0.0.1:8000/api';
  const DEV = localStorage.getItem('pwDev') === '1';   // developer details only when you set pwDev=1

  // ---------------------------------------------------------------- helpers
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(window.__pwToast);
    window.__pwToast = setTimeout(() => t.classList.remove('show'), 3600);
  }

  // Escape text before putting server data into innerHTML (prevents XSS).
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  const token = () => sessionStorage.getItem('pathwiseToken');
  const savedUser = () => {
    try { return JSON.parse(sessionStorage.getItem('pathwiseUser') || '{}'); } catch { return {}; }
  };

  function clearSession() {
    sessionStorage.removeItem('pathwiseToken');
    sessionStorage.removeItem('pathwiseUser');
  }

  function errorText(data) {
    if (!data) return '';
    if (typeof data === 'string') return data;
    if (data.error) return data.error;
    if (data.detail) return data.detail;
    return Object.entries(data)
      .map(([field, messages]) => `${field}: ${[].concat(messages).join(', ')}`)
      .join('\n');
  }

  // One function for every call to Django.
  async function api(path, { method = 'GET', body, form, auth = true } = {}) {
    const headers = {};
    if (auth && token()) headers.Authorization = `Token ${token()}`;

    let payload;
    if (form) {
      payload = form;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(API + path, { method, headers, body: payload });
    } catch (e) {
      throw new Error(DEV ? 'Could not reach the server at ' + API : 'We could not connect right now. Please check your internet connection and try again.');
    }

    let data = null;
    if (response.status !== 204) {
      try { data = await response.json(); } catch { data = null; }
    }

    if (response.status === 401 && auth) {
      clearSession();
      window.location.href = 'login.html';
      throw new Error('Please sign in again.');
    }

    if (!response.ok) {
      const error = new Error(errorText(data) || `Request failed (${response.status})`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  const fmtBDT = n => '৳' + Math.round(Number(n || 0)).toLocaleString('en-US');
  const fmtDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB',
    { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  window.PW = { DEV, API, $, $$, api, esc, toast, token, savedUser, fmtBDT, fmtDate, errorText };
  window.pathwiseToast = toast;

  // ------------------------------------------------- password show / hide
  $$('[data-toggle-password]').forEach(btn => btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.togglePassword);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
  }));

  // ------------------------------------------------------------------ login
  const login = $('#loginForm');
  if (login) {
    login.addEventListener('submit', async e => {
      e.preventDefault();
      const email = $('#email').value.trim();
      const password = $('#password').value;
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      $('#emailError').classList.toggle('show', !validEmail);
      $('#passwordError').classList.toggle('show', !password);
      const notice = $('#formNotice');

      if (!validEmail || !password) {
        notice.className = 'notice show error';
        notice.textContent = 'Please enter a valid email and password.';
        return;
      }

      const button = login.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Signing in...';
      try {
        const data = await api('/auth/login/', { method: 'POST', body: { email, password }, auth: false });
        sessionStorage.setItem('pathwiseToken', data.token);
        sessionStorage.setItem('pathwiseUser', JSON.stringify(data.user));
        notice.className = 'notice show info';
        notice.textContent = 'Login successful! Redirecting...';
        window.location.href = 'dashboard.html';
      } catch (error) {
        notice.className = 'notice show error';
        notice.textContent = error.message;
      } finally {
        button.disabled = false;
        button.innerHTML = 'Sign in to PathWise <span>→</span>';
      }
    });
  }

  // ----------------------------------------------------------- registration
  const register = $('#registerForm');
  if (register) {
    register.addEventListener('submit', async e => {
      e.preventDefault();
      const name = $('#fullName').value.trim();
      const email = $('#email').value.trim();
      const password = $('#password').value;
      const confirm = $('#confirmPassword').value;
      const terms = $('#terms').checked;

      const checks = [
        name.length > 1,
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        password.length >= 8,
        password === confirm && confirm.length > 0,
        terms,
      ];
      ['nameError', 'emailError', 'passwordError', 'confirmError', 'termsError']
        .forEach((id, i) => $('#' + id).classList.toggle('show', !checks[i]));

      const notice = $('#formNotice');
      if (!checks.every(Boolean)) {
        notice.className = 'notice show error';
        notice.textContent = 'Please correct the errors above.';
        return;
      }

      const button = register.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Creating account...';
      try {
        const data = await api('/auth/register/', {
          method: 'POST', auth: false,
          body: { full_name: name, email, password },
        });
        sessionStorage.setItem('pathwiseToken', data.token);
        sessionStorage.setItem('pathwiseUser', JSON.stringify(data.user));
        notice.className = 'notice show info';
        notice.textContent = 'Account created successfully! Redirecting...';
        window.location.href = 'dashboard.html';
      } catch (error) {
        notice.className = 'notice show error';
        notice.textContent = error.message;
      } finally {
        button.disabled = false;
        button.innerHTML = 'Create my account <span>→</span>';
      }
    });
  }

  // ------------------------------------------------------- dashboard shell
  const logout = $('#logoutBtn');

  if (logout) {
    if (!token()) {
      window.location.href = 'login.html';
      return;
    }

    const user = savedUser();
    const fullName = user.full_name || 'Student';
    const first = fullName.split(' ')[0];

    const sidebarName = $('.profile-mini strong');
    if (sidebarName) sidebarName.textContent = fullName;
    const avatar = $('.profile-mini .avatar');
    if (avatar) {
      avatar.textContent = fullName.split(' ').map(p => p[0]).join('').substring(0, 2).toUpperCase();
    }

    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const heading = $('#overview h1');
    if (heading) heading.textContent = `${greeting}, ${first}.`;
    const dateLine = $('#todayLine');
    if (dateLine) {
      dateLine.textContent = new Date().toLocaleDateString('en-GB',
        { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase();
    }

    logout.addEventListener('click', async () => {
      logout.disabled = true;
      logout.textContent = 'Signing out...';
      try {
        await fetch(API + '/auth/logout/', { method: 'POST', headers: { Authorization: `Token ${token()}` } });
      } catch (error) {
        console.error('Logout request failed:', error);
      } finally {
        clearSession();
        window.location.href = 'login.html';
      }
    });
  }

  // Single-page navigation between workspace sections
  const links = $$('[data-section]');
  function activate(id, fromHash) {
    const target = document.getElementById(id);
    if (!target) return;
    $$('.content-view').forEach(v => v.classList.toggle('active', v.id === id));
    links.forEach(a => a.classList.toggle('active', a.dataset.section === id));
    const crumb = $('#currentSection');
    if (crumb) crumb.textContent = target.dataset.title || 'Dashboard';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.dispatchEvent(new CustomEvent('pw:section', { detail: id }));
    if (!fromHash && location.hash !== '#' + id) history.pushState(null, '', '#' + id);
  }
  window.PW.activate = activate;
  links.forEach(a => a.addEventListener('click', e => { e.preventDefault(); activate(a.dataset.section); }));
  $$('[data-go]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); activate(a.dataset.go); }));

  // Refresh, Back and shared links keep the page you were on.
  if ($('.content-view')) {
    const fromUrl = () => { const id = location.hash.slice(1); return id && document.getElementById(id) ? id : null; };
    window.addEventListener('hashchange', () => { const id = fromUrl(); if (id) activate(id, true); });
    window.addEventListener('load', () => { const id = fromUrl(); if (id && id !== 'overview') activate(id, true); });
  }
})();
