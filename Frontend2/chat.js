/* PathWise AI guide screen: chat history by day, suggested questions, streaming answers with Markdown,
   readable source cards, short status. Needs app.js loaded first (window.PW). */
(function () {
  if (!window.PW || !document.getElementById('cxLog')) return;
  const { $, $$, api, esc, toast, fmtDate, token, API } = window.PW;
  const state = { conversations: [], activeId: null, busy: false, controller: null, ready: false };

  // ============================================================== Markdown
  // Small and safe: all text is escaped first, links must start with http(s).
  function inline(t) {
    t = t.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    t = t.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
    t = t.replace(/\[(\d{1,2}(?:,\s*\d{1,2})*)\]/g, '<sup class="cx-cite" data-cite="$1">[$1]</sup>');
    return t;
  }

  const isTableSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l || '');
  const isTableRow = l => /^\s*\|.*\|\s*$/.test(l || '');
  const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));

  function md(source) {
    const lines = esc(source || '').split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (/^\s*```/.test(line)) {                       // code block (also while still streaming)
        const code = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
        i++;
        out.push(`<pre><code>${code.join('\n')}</code></pre>`);
      } else if (isTableRow(line) && isTableSep(lines[i + 1])) {
        const head = cells(line);
        i += 2;
        const rows = [];
        while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
        out.push('<div class="cx-table"><table><thead><tr>' + head.map(h => `<th>${h}</th>`).join('') +
          '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') +
          '</tbody></table></div>');
      } else if (/^\s*#{1,4}\s+/.test(line)) {
        out.push(`<h4>${inline(line.replace(/^\s*#{1,4}\s+/, ''))}</h4>`);
        i++;
      } else if (/^\s*&gt;\s?/.test(line)) {
        const quote = [];
        while (i < lines.length && /^\s*&gt;\s?/.test(lines[i])) quote.push(lines[i++].replace(/^\s*&gt;\s?/, ''));
        out.push(`<blockquote>${inline(quote.join('<br>'))}</blockquote>`);
      } else if (/^\s*[-*•]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ''));
        out.push('<ul>' + items.map(t => `<li>${inline(t)}</li>`).join('') + '</ul>');
      } else if (/^\s*\d+[.)]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ''));
        out.push('<ol>' + items.map(t => `<li>${inline(t)}</li>`).join('') + '</ol>');
      } else if (!line.trim()) {
        i++;
      } else {
        const para = [];
        while (i < lines.length && lines[i].trim() && !/^\s*(```|#{1,4}\s|[-*•]\s|\d+[.)]\s|&gt;)/.test(lines[i]) &&
               !(isTableRow(lines[i]) && isTableSep(lines[i + 1]))) para.push(lines[i++]);
        out.push(`<p>${inline(para.join('<br>'))}</p>`);
      }
    }
    return out.join('');
  }
  window.PW.markdown = md;

  const log = $('#cxLog'), input = $('#cxInput');
  const nearBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight < 140;
  const toBottom = () => { log.scrollTop = log.scrollHeight; };
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const SUGGEST = [['Which universities should I consider?', 'Matches based on your profile'], ['How much will studying in Germany cost me?', 'Total cost in taka and your gap'],
    ['What is the latest application deadline for the University of Bonn?', 'Checks the web for you'], ['What should I do next for my applications?', 'Uses your tracker']];

  function sourceBadge(s) {
    if (s.kind === 'Web (official)') return '<span class="badge official">Official site</span>';
    if (s.kind === 'Web (third-party)') return '<span class="badge assumption">Other site</span>';
    if (/^(PathWise|Your)/.test(s.kind)) return '<span class="badge program">PathWise calculation</span>';
    return s.status === 'verified' ? '<span class="badge verified">PathWise record</span>' : '<span class="badge pending">PathWise record · unverified</span>';
  }
  function renderSources(list) {
    if (!list || !list.length) return '';
    return '<div class="cx-src-h">Sources</div><div class="cx-src-grid">' + list.map(s => {
      const tag = s.url ? 'a' : 'div', link = s.url ? ` href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"` : '';
      const date = s.verified_on ? ' · ' + esc(fmtDate(String(s.verified_on).slice(0, 10))) : '';
      return `<${tag} class="cx-srcc" id="src-${s.n}"${link}><b>${s.n}</b><span><strong>${esc(s.title)}</strong><small>${sourceBadge(s)} ${esc(host(s.url))}${date}</small></span></${tag}>`; }).join('') + '</div>';
  }
  function renderGrounding(g, notes) {
    if (!g) return '';
    const chips = [];
    if (g.profile) chips.push('Used your profile');
    (g.tools || []).forEach(t => chips.push({ recommendations: 'Program matching', eligibility: 'Eligibility check', cost: 'Cost planner', tracker: 'Your tracker', compare: 'Comparison' }[t] || t));
    if (g.knowledge_base) chips.push('PathWise records');
    if (g.web) chips.push('Live web search');
    const warn = (notes || []).map(n => `<span class="cx-chip warn">${esc(n)}</span>`).join('');
    return chips.length || warn ? `<div class="cx-chips-row">${chips.map(c => `<span class="cx-chip">${esc(c)}</span>`).join('')}${warn}</div>` : '';
  }
  function setFlags(handle, meta) {
    const f = [];
    if (meta.mode === 'sources') f.push('<span class="cx-flag">These are facts from PathWise data. The AI guide was not available for this answer.</span>');
    if (meta.mode === 'ai' && meta.model && window.PW.DEV) f.push(`<span class="cx-flag">Answered by ${esc(meta.model)}</span>`);
    if (meta.uncited) f.push('<span class="cx-flag warn">This answer cites no source. Please check it on the official website.</span>');
    handle.flags.innerHTML = f.join('');
  }

  function addMessage(role, text = '', opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = `cx-msg ${role}`;
    wrap.innerHTML = role === 'user' ? '<div class="cx-bubble"><div class="cx-body"></div></div>'
      : `<div class="cx-avatar">AI</div><div class="cx-bubble"><div class="cx-ground"></div><div class="cx-typing" hidden><span></span><span></span><span></span><em></em></div>
         <div class="cx-body"></div><div class="cx-flags"></div><div class="cx-src-wrap"></div><div class="cx-tools" hidden><button type="button" class="link-btn" data-copy>Copy answer</button></div></div>`;
    log.appendChild(wrap);
    const h = { wrap, raw: text, body: $('.cx-body', wrap), typing: $('.cx-typing', wrap), ground: $('.cx-ground', wrap), flags: $('.cx-flags', wrap), sources: $('.cx-src-wrap', wrap), tools: $('.cx-tools', wrap) };
    if (role === 'user') h.body.textContent = text; else h.body.innerHTML = md(text);
    if (role === 'assistant' && text) {
      h.tools.hidden = false;
      if (opts.sources) h.sources.innerHTML = renderSources(opts.sources);
      if (opts.meta) setFlags(h, opts.meta);
      if (opts.grounding) h.ground.innerHTML = renderGrounding(opts.grounding, opts.notes);
    }
    return h;
  }
  const step = (h, text) => { h.typing.hidden = !text; $('em', h.typing).textContent = text || ''; };

  function showWelcome() {
    log.innerHTML = `<div class="cx2-welcome"><h2>How can I help with your study plan?</h2>
      <p class="muted">Ask about programs, costs, visas and deadlines. For study-abroad facts I show my sources and tell you when I cannot verify something. Your cost and eligibility numbers come from PathWise's own calculators.</p>
      <div class="cx2-sugg">${SUGGEST.map(([q, d]) => `<button type="button" class="cx2-sg" data-q="${esc(q)}"><b>${esc(q)}</b><small>${esc(d)}</small></button>`).join('')}</div></div>`;
  }

  log.addEventListener('click', e => {
    const sg = e.target.closest('[data-q]'); if (sg) return send(sg.dataset.q);
    const copy = e.target.closest('[data-copy]');
    if (copy) { const raw = copy.closest('.cx-msg').dataset.raw || copy.closest('.cx-bubble').querySelector('.cx-body').innerText;
      (navigator.clipboard ? navigator.clipboard.writeText(raw) : Promise.reject()).then(() => toast('Answer copied.')).catch(() => toast('Copy is not available here.')); return; }
    const cite = e.target.closest('.cx-cite');
    if (cite) { const t = cite.closest('.cx-bubble').querySelector('#src-' + cite.dataset.cite.split(',')[0].trim());
      if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); t.classList.add('flash'); setTimeout(() => t.classList.remove('flash'), 1400); } }
  });
  log.addEventListener('scroll', () => { $('#cxDown').hidden = nearBottom(); });
  $('#cxDown').addEventListener('click', toBottom);

  // ---- history, grouped by day
  const dayLabel = iso => { const d = new Date(iso), n = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(n) - day(d)) / 86400000); return diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : 'Earlier'; };
  function renderConversations() {
    const box = $('#cxList'); let last = '';
    box.innerHTML = state.conversations.length ? state.conversations.map(c => {
      const g = dayLabel(c.updated_at), head = g !== last ? `<div class="cx2-grp">${g}</div>` : ''; last = g;
      return `${head}<div class="cx-conv ${c.id === state.activeId ? 'active' : ''}"><button type="button" class="cx-conv-title" data-open="${c.id}">${esc(c.title)}</button><button type="button" class="cx-conv-del" data-del="${c.id}" aria-label="Delete chat">✕</button></div>`; }).join('')
      : '<p class="muted small" style="padding:8px">Your chats will appear here.</p>';
  }
  async function loadConversations() { try { state.conversations = await api('/assistant/conversations/'); } catch (e) { state.conversations = []; } renderConversations(); }
  async function openConversation(id) {
    if (state.busy) return;
    try {
      const data = await api(`/assistant/conversations/${id}/`);
      state.activeId = id; log.innerHTML = '';
      data.messages.forEach(m => { const h = addMessage(m.role, m.content, { sources: m.sources, meta: m.meta, grounding: m.meta && m.meta.grounding, notes: m.meta && m.meta.notes }); h.wrap.dataset.raw = m.content; });
      renderConversations(); $('#cxSide').classList.remove('open'); toBottom();
    } catch (e) { toast(e.message); }
  }
  function newChat() { if (state.busy) return; state.activeId = null; showWelcome(); renderConversations(); $('#cxSide').classList.remove('open'); input.focus(); }
  async function deleteConversation(id) {
    if (!confirm('Delete this chat? This cannot be undone.')) return;
    try { await api(`/assistant/conversations/${id}/`, { method: 'DELETE' }); if (state.activeId === id) newChat(); await loadConversations(); } catch (e) { toast(e.message); }
  }
  $('#cxList').addEventListener('click', e => { const o = e.target.closest('[data-open]'), d = e.target.closest('[data-del]');
    if (d) deleteConversation(Number(d.dataset.del)); else if (o) openConversation(Number(o.dataset.open)); });
  $('#cxNew').addEventListener('click', newChat);
  $('#cxHist').addEventListener('click', () => $('#cxSide').classList.toggle('open'));

  // ---- status: short and friendly
  async function loadStatus() {
    const box = $('#cxStatus');
    try {
      const s = await api('/assistant/status/'), ai = s.ai, me = s.student, left = Math.max(0, me.limit - me.used);
      const pills = [!ai.enabled ? ['warn', 'AI guide offline'] : !ai.available ? ['warn', 'AI guide busy'] : ['good', 'AI guide ready'],
        [left > 2 ? '' : left > 0 ? 'warn' : 'bad', `${left} AI answers left today`], [s.web_search.configured ? '' : 'warn', s.web_search.configured ? 'Live web search on' : 'Live web search off']];
      box.innerHTML = pills.map(([c, t]) => `<span class="pill-s ${c}">${esc(t)}</span>`).join('') +
        (window.PW.DEV && ai.models.length ? '<details class="cx-models"><summary>Model details</summary>' + ai.models.map(m => `<div class="cx-model ${m.available ? 'on' : ''}"><b>${esc(m.provider)}:${esc(m.model)}</b> ${esc(m.reason)}${m.last_error ? ' · ' + esc(m.last_error) : ''}</div>`).join('') + '</details>' : '');
    } catch (e) { box.innerHTML = ''; }
  }

  // ---- sending
  function setBusy(b) { state.busy = b; $('#cxSend').hidden = b; $('#cxStop').hidden = !b; input.disabled = b; $('#cxNew').disabled = b; }
  async function send(text) {
    text = (text || '').trim();
    if (!text || state.busy) return;
    if (log.querySelector('.cx2-welcome')) log.innerHTML = '';
    addMessage('user', text);
    const reply = addMessage('assistant'); step(reply, 'Thinking…'); toBottom();
    input.value = ''; input.style.height = 'auto'; setBusy(true);
    const controller = new AbortController(); state.controller = controller;
    let answer = '', meta = {}, scheduled = false;
    const paint = () => { scheduled = false; const stick = nearBottom(); reply.body.innerHTML = md(answer); if (stick) toBottom(); };
    try {
      const response = await fetch(API + '/assistant/chat/stream/', { method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Token ${token()}` }, body: JSON.stringify({ message: text, conversation_id: state.activeId }) });
      if (response.status === 401) { sessionStorage.clear(); window.location.href = 'login.html'; return; }
      if (!response.ok) { let d = null; try { d = await response.json(); } catch (e) { /* ignore */ } throw new Error(window.PW.errorText(d) || `Request failed (${response.status})`); }
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true }); let nl;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl).trim(); buffer = buffer.slice(nl + 1); if (!line) continue;
          let ev; try { ev = JSON.parse(line); } catch (e) { continue; }
          if (ev.type === 'start') state.activeId = ev.conversation.id;
          else if (ev.type === 'status') step(reply, ev.text);
          else if (ev.type === 'meta') { reply.ground.innerHTML = renderGrounding(ev.grounding, ev.notes); reply.sources.innerHTML = renderSources(ev.sources); }
          else if (ev.type === 'token') { step(reply, ''); answer += ev.text; if (!scheduled) { scheduled = true; requestAnimationFrame(paint); } }
          else if (ev.type === 'done') { answer = ev.text; meta = ev; }
          else if (ev.type === 'error') throw new Error(ev.text);
        }
      }
      step(reply, ''); reply.body.innerHTML = md(answer); reply.wrap.dataset.raw = answer; reply.tools.hidden = false; setFlags(reply, meta);
    } catch (error) {
      step(reply, '');
      reply.body.innerHTML = md(answer) + (error.name === 'AbortError' ? '<p class="muted small">Stopped.</p>' : `<p class="cx-error">${esc(window.PW.DEV ? error.message : 'Something went wrong. Please try again in a moment.')}</p>`);
    } finally { state.controller = null; setBusy(false); input.focus(); toBottom(); loadConversations(); loadStatus(); }
  }
  $('#cxForm').addEventListener('submit', e => { e.preventDefault(); send(input.value); });
  $('#cxStop').addEventListener('click', () => { if (state.controller) state.controller.abort(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); } });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 160) + 'px'; });

  document.addEventListener('pw:section', e => {
    if (e.detail !== 'counsellor') return;
    loadStatus();
    if (!state.ready) { state.ready = true; showWelcome(); loadConversations(); }
  });
})();
