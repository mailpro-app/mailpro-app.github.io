(function () {
  'use strict';

  var API = 'https://api.mail.tm';
  var REFRESH_MS = 8000;
  var KEY = 'instantmail.v1';

  var state = { accounts: [], currentId: null, messages: [], openId: null, timer: null };
  var els = {};

  function $(id) { return document.getElementById(id); }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); state.accounts = d.accounts || []; state.currentId = d.currentId || null; }
    } catch (e) {}
  }
  function save() {
    localStorage.setItem(KEY, JSON.stringify({ accounts: state.accounts, currentId: state.currentId }));
  }
  function current() {
    for (var i = 0; i < state.accounts.length; i++) if (state.accounts[i].id === state.currentId) return state.accounts[i];
    return null;
  }
  function toast(text) {
    els.toast.textContent = text;
    els.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { els.toast.classList.remove('show'); }, 2600);
  }
  function warn(text) {
    if (!text) { els.warn.style.display = 'none'; return; }
    els.warn.textContent = text; els.warn.style.display = 'block';
  }
  function randomLocal() {
    var a = ['brume','lumiere','sable','riviere','nuage','jardin','etoile','colline','papier','voyage','maison','soleil','cristal','plume','orage','vallee'];
    var w = a[Math.floor(Math.random() * a.length)];
    var n = Math.floor(1000 + Math.random() * 9000);
    return w + n;
  }
  function randPass() {
    var s = '';
    var c = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (var i = 0; i < 20; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }
  function request(path, opts, token) {
    opts = opts || {};
    opts.headers = Object.assign({ 'Accept': 'application/json' }, opts.headers || {});
    if (opts.body) opts.headers['Content-Type'] = 'application/json';
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    return fetch(API + path, opts).then(function (r) {
      return r.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok) {
          var msg = (data && (data['hydra:description'] || data.message || data.detail)) || ('Erreur ' + r.status);
          var err = new Error(msg); err.status = r.status; err.data = data; throw err;
        }
        return data;
      });
    });
  }

  function fetchDomain() {
    return request('/domains').then(function (d) {
      var list = (d && d['hydra:member']) || [];
      for (var i = 0; i < list.length; i++) if (list[i].isActive) return list[i].domain;
      throw new Error('Aucun domaine disponible');
    });
  }
  function login(acc) {
    return request('/token', { method: 'POST', body: JSON.stringify({ address: acc.address, password: acc.password }) })
      .then(function (d) { acc.token = d.token; acc.id = d.id || acc.id; return acc; });
  }
  function createAccount() {
    return fetchDomain().then(function (domain) {
      var acc = { address: randomLocal() + '@' + domain, password: randPass(), createdAt: Date.now(), token: null, id: null };
      return request('/accounts', { method: 'POST', body: JSON.stringify({ address: acc.address, password: acc.password }) })
        .then(function (d) {
          acc.id = d.id; acc.address = d.address;
          return login(acc).then(function () { return acc; });
        });
    });
  }
  function ensureToken() {
    var acc = current();
    if (!acc) return Promise.reject(new Error('Aucune adresse'));
    if (acc.token) return Promise.resolve(acc);
    return login(acc);
  }

  function setAddressView() {
    var acc = current();
    els.address.textContent = acc ? acc.address : '—';
  }

  function renderMessages() {
    var box = els.messages;
    if (!state.messages.length) {
      box.innerHTML = '<div class="empty"><strong>Aucun message</strong>Les messages arriveront ici automatiquement.</div>';
      els.count.textContent = '0';
      return;
    }
    var unread = 0;
    var html = '';
    state.messages.forEach(function (m) {
      if (!m.seen) unread++;
      var from = (m.from && (m.from.name || m.from.address)) || 'Expéditeur inconnu';
      var date = new Date(m.createdAt);
      var hh = ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2);
      html += '<div class="msg ' + (m.seen ? '' : 'unread') + '" data-id="' + m.id + '">' +
        '<div class="msg-body">' +
        '<div class="msg-from"><span>' + esc(from) + '</span><span>' + hh + '</span></div>' +
        '<div class="msg-subject">' + esc(m.subject || '(sans objet)') + '</div>' +
        '<div class="msg-intro">' + esc(m.intro || '') + '</div>' +
        '</div></div>';
    });
    box.innerHTML = html;
    els.count.textContent = String(unread);
    Array.prototype.forEach.call(box.querySelectorAll('.msg'), function (el) {
      el.addEventListener('click', function () { openMessage(el.getAttribute('data-id')); });
    });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function refreshMessages(silent) {
    var acc = current();
    if (!acc) return;
    ensureToken().then(function (a) {
      return request('/messages?page=1', {}, a.token);
    }).then(function (d) {
      state.messages = (d && d['hydra:member']) || [];
      renderMessages();
      warn('');
    }).catch(function (err) {
      if (err.status === 401) {
        var a = current(); if (a) a.token = null;
        return refreshMessages(silent);
      }
      if (err.status === 429) { warn('Trop de requêtes vers le service de messagerie. Patientez une minute.'); return; }
      if (!silent) toast(err.message || 'Erreur de chargement');
      if (String(err.message).indexOf('Failed to fetch') >= 0 || err.name === 'TypeError') {
        warn("Le service de messagerie n'est pas joignable depuis ce domaine (restriction du fournisseur).");
      }
    });
  }

  function openMessage(id) {
    var acc = current(); if (!acc) return;
    state.openId = id;
    ensureToken().then(function (a) { return request('/messages/' + id, {}, a.token); }).then(function (m) {
      els.mSubject.textContent = m.subject || '(sans objet)';
      var from = (m.from && (m.from.name ? m.from.name + ' <' + m.from.address + '>' : m.from.address)) || '';
      els.mFrom.textContent = from;
      var body = (m.html && m.html.length) ? m.html.join('\n') : '<pre style="white-space:pre-wrap;font-family:inherit;padding:16px">' + esc(m.text || '') + '</pre>';
      els.mFrame.srcdoc = '<!doctype html><meta charset="utf-8"><style>body{font-family:system-ui,Arial,sans-serif;padding:16px;color:#14202B;font-size:15px;line-height:1.5}img{max-width:100%}</style>' + body;
      els.modal.classList.remove('hidden');
      if (!m.seen) request('/messages/' + id, { method: 'PATCH', body: JSON.stringify({ seen: true }) }, acc.token).then(function () { m.seen = true; renderMessages(); }).catch(function () {});
    }).catch(function (err) { toast(err.message || 'Message indisponible'); });
  }

  function deleteOpen() {
    var acc = current(); if (!acc || !state.openId) return;
    request('/messages/' + state.openId, { method: 'DELETE' }, acc.token).then(function () {
      els.modal.classList.add('hidden');
      state.messages = state.messages.filter(function (m) { return m.id !== state.openId; });
      state.openId = null;
      renderMessages();
      toast('Message supprimé');
    }).catch(function (err) { toast(err.message || 'Suppression impossible'); });
  }

  function newAddress() {
    els.newBtn.disabled = true;
    els.address.textContent = 'Création…';
    createAccount().then(function (acc) {
      state.accounts.unshift(acc);
      state.currentId = acc.id;
      save(); setAddressView(); state.messages = []; renderMessages();
      toast('Nouvelle adresse créée');
      refreshMessages(true);
    }).catch(function (err) {
      if (err.status === 429) toast('Trop de créations en peu de temps, réessayez dans une minute');
      else toast(err.message || 'Création impossible');
      setAddressView();
    }).then(function () { els.newBtn.disabled = false; });
  }

  function renderAccounts() {
    var html = '';
    state.accounts.forEach(function (a) {
      html += '<div class="acc ' + (a.id === state.currentId ? 'active' : '') + '" data-id="' + a.id + '">' +
        '<div class="dot"></div><div class="who"><b>' + esc(a.address) + '</b>' +
        '<span>' + new Date(a.createdAt).toLocaleDateString('fr-FR') + '</span></div></div>';
    });
    if (!state.accounts.length) html = '<div class="empty">Aucune adresse enregistrée.</div>';
    els.accList.innerHTML = html;
    Array.prototype.forEach.call(els.accList.querySelectorAll('.acc'), function (el) {
      el.addEventListener('click', function () {
        state.currentId = el.getAttribute('data-id');
        save(); setAddressView(); els.overlay.classList.remove('show');
        state.messages = []; renderMessages(); refreshMessages(true);
      });
    });
  }

  function copyAddress() {
    var acc = current(); if (!acc) return;
    var done = function () { toast('Adresse copiée'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(acc.address).then(done, function () { fallbackCopy(acc.address, done); });
    } else fallbackCopy(acc.address, done);
  }
  function fallbackCopy(text, cb) {
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); cb(); } catch (e) { toast('Copie impossible'); }
    document.body.removeChild(ta);
  }

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('instantmail.theme', t);
    els.themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
  }

  function boot() {
    els.toast = $('toast'); els.warn = $('warn'); els.address = $('address');
    els.messages = $('messages'); els.count = $('count'); els.modal = $('modal');
    els.mFrame = $('mFrame'); els.mSubject = $('mSubject'); els.mFrom = $('mFrom');
    els.overlay = $('overlay'); els.accList = $('accList'); els.newBtn = $('newBtn');
    els.themeBtn = $('themeBtn'); els.warn = $('warn');

    var theme = localStorage.getItem('instantmail.theme') || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    applyTheme(theme);

    load();
    var acc = current();
    if (acc) { setAddressView(); refreshMessages(true); } else { newAddress(); }

    $('copyBtn').addEventListener('click', copyAddress);
    els.newBtn.addEventListener('click', newAddress);
    $('refreshBtn').addEventListener('click', function () { refreshMessages(false); });
    $('listBtn').addEventListener('click', function () { renderAccounts(); els.overlay.classList.add('show'); });
    $('closeList').addEventListener('click', function () { els.overlay.classList.remove('show'); });
    $('closeBtn').addEventListener('click', function () { els.modal.classList.add('hidden'); });
    $('okBtn').addEventListener('click', function () { els.modal.classList.add('hidden'); });
    $('deleteBtn').addEventListener('click', deleteOpen);
    els.themeBtn.addEventListener('click', function () {
      applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
    state.timer = setInterval(function () { if (!document.hidden) refreshMessages(true); }, REFRESH_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && current()) refreshMessages(true); });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
