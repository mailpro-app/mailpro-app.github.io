(function () {
  'use strict';

  var API = 'https://api.guerrillamail.com/ajax.php';
  var REFRESH_MS = 7000;
  var KEY = 'instantmail.v2';

  var state = { accounts: [], currentId: null, messages: [], openId: null, openMail: null, timer: null };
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
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function qs(params) {
    var out = [];
    Object.keys(params).forEach(function (k) {
      out.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    });
    return out.join('&');
  }
  function call(params) {
    var url = API + '?' + qs(params) + '&_=' + Date.now();
    return fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (r) {
      if (!r.ok) { var e = new Error('Erreur ' + r.status); e.status = r.status; throw e; }
      return r.json();
    });
  }

  function randomLocal() {
    var a = ['brume','lumiere','sable','riviere','nuage','jardin','etoile','colline','papier','voyage','maison','soleil','cristal','plume','orage','vallee','horizon','matin'];
    var w = a[Math.floor(Math.random() * a.length)];
    var n = Math.floor(1000 + Math.random() * 9000);
    return w + n;
  }

  function createAddress() {
    return call({ f: 'get_email_address', ip: '127.0.0.1', agent: 'instantmail', lang: 'fr' })
      .then(function (d) {
        var acc = { id: 'a' + Date.now(), sid: d.sid_token, address: d.email_addr, createdAt: Date.now(), token: d.sid_token };
        var local = randomLocal();
        return call({ f: 'set_email_user', email_user: local, sid_token: d.sid_token, lang: 'fr' })
          .then(function (r2) {
            if (r2 && r2.email_addr) acc.address = r2.email_addr;
            return acc;
          })
          .catch(function () { return acc; });
      });
  }

  function setAddressView() {
    var acc = current();
    els.address.textContent = acc ? acc.address : '—';
  }

  function renderMessages() {
    var box = els.messages;
    var list = state.messages || [];
    if (!list.length) {
      box.innerHTML = '<div class="empty"><strong>Aucun message</strong>Les messages arriveront ici automatiquement.</div>';
      els.count.textContent = '0';
      return;
    }
    var unread = 0, html = '';
    list.forEach(function (m) {
      var seen = String(m.mail_read) === '1' || m.mail_read === 1 || m.mail_read === true;
      if (!seen) unread++;
      var date = new Date(Number(m.mail_timestamp) * 1000);
      var hh = ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2);
      html += '<div class="msg ' + (seen ? '' : 'unread') + '" data-id="' + esc(m.mail_id) + '">' +
        '<div class="msg-body">' +
        '<div class="msg-from"><span>' + esc(m.mail_from) + '</span><span>' + hh + '</span></div>' +
        '<div class="msg-subject">' + esc(m.mail_subject || '(sans objet)') + '</div>' +
        '<div class="msg-intro">' + esc(m.mail_excerpt || '') + '</div>' +
        (function () { var c = extractCode((m.mail_subject || '') + ' ' + (m.mail_excerpt || '')); return c ? '<span class="code-chip" data-code="' + esc(c) + '">Code ' + esc(c) + ' \u00b7 Copier</span>' : ''; })() +
        '</div></div>';
    });
    box.innerHTML = html;
    els.count.textContent = String(unread);
    Array.prototype.forEach.call(box.querySelectorAll('.msg'), function (el) {
      el.addEventListener('click', function () { openMessage(el.getAttribute('data-id')); });
    });
    Array.prototype.forEach.call(box.querySelectorAll('.code-chip'), function (el) {
      el.addEventListener('click', function (ev) {
        ev.stopPropagation();
        copyText(el.getAttribute('data-code'));
      });
    });
  }

  function copyText(text) {
    var done = function () { toast('Copi\u00e9 : ' + text); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }
  function extractCode(t) {
    var s = String(t || '');
    var g = s.match(/(?:code|otp|pin)[^0-9]{0,20}((?:[0-9]{2,4}[ \-]){1,3}[0-9]{2,4})/i);
    if (g) { var dg = g[1].replace(/[^0-9]/g, ''); if (dg.length >= 4 && dg.length <= 8) return dg; }
    var m = s.match(/(?:code|otp|pin|mot de passe|v\u00e9rification)[^0-9A-Za-z]{0,20}([0-9]{4,8})(?![0-9])/i);
    if (m) return m[1];
    m = s.match(/(?:code|otp|pin)[^0-9A-Za-z]{0,20}([A-Z0-9]{5,8})(?![A-Z0-9])/i);
    if (m && /[0-9]/.test(m[1]) && /[A-Z]/.test(m[1])) return m[1];
    m = s.match(/(?:^|[^0-9])([0-9]{4,8})(?:[^0-9]|$)/);
    if (m) return m[1];
    m = s.match(/(?:^|[^A-Z0-9])([A-Z0-9]{5,8})(?:[^A-Z0-9]|$)/);
    if (m && /[0-9]/.test(m[1]) && /[A-Z]/.test(m[1])) return m[1];
    return '';
  }
  function beep() {
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      var ac = beep._ac || (beep._ac = new C());
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.06;
      o.connect(g); g.connect(ac.destination); o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.25);
      o.stop(ac.currentTime + 0.26);
    } catch (e) {}
  }
  function notifyMessage(m) {
    var code = extractCode((m.mail_subject || '') + ' ' + (m.mail_excerpt || ''));
    var title = code ? 'Code re\u00e7u : ' + code : 'Nouveau message';
    var body = (m.mail_from || '') + ' \u2014 ' + (m.mail_subject || '(sans objet)');
    toast(title);
    beep();
    try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var opts = { body: body, icon: 'icon.svg', tag: 'im-' + m.mail_id, renotify: true };
    if (beep._reg && beep._reg.showNotification) {
      try { beep._reg.showNotification(title, opts); return; } catch (e) {}
    }
    try { new Notification(title, opts); } catch (e) {}
  }
  function handleNew(acc, list) {
    var seen = acc.seen || (acc.seen = {});
    var first = acc.seenInit !== true;
    var fresh = [];
    list.forEach(function (m) {
      var id = String(m.mail_id);
      if (!seen[id]) { seen[id] = 1; if (!first) fresh.push(m); }
    });
    acc.seenInit = true;
    if (Object.keys(seen).length > 200) { var keep = {}; list.forEach(function (m) { keep[String(m.mail_id)] = 1; }); acc.seen = keep; }
    save();
    for (var i = fresh.length - 1; i >= 0; i--) notifyMessage(fresh[i]);
  }
  function updateNotifyBtn() {
    if (!els.notifyBtn) return;
    var on = ('Notification' in window) && Notification.permission === 'granted';
    els.notifyBtn.textContent = on ? '\ud83d\udd14' : '\ud83d\udd15';
    els.notifyBtn.title = on ? 'Notifications activ\u00e9es' : 'Activer les notifications';
  }
  function enableNotifications() {
    if (!('Notification' in window)) { toast('Notifications non prises en charge ici'); return; }
    if (Notification.permission === 'granted') { toast('Notifications d\u00e9j\u00e0 activ\u00e9es'); updateNotifyBtn(); return; }
    Notification.requestPermission().then(function (p) {
      updateNotifyBtn();
      toast(p === 'granted' ? 'Notifications activ\u00e9es' : 'Notifications bloqu\u00e9es dans le navigateur');
    });
  }
  function localPart(a) { return String(a || '').split('@')[0]; }

  function fetchList(acc) {
    return call({ f: 'get_email_list', offset: 0, sid_token: acc.sid, lang: 'fr' })
      .then(function (d) {
        if (d && d.sid_token) acc.sid = d.sid_token;
        var want = localPart(acc.address).toLowerCase();
        var got = localPart(d && d.email).toLowerCase();
        if (got && want && got !== want) {
          return call({ f: 'set_email_user', email_user: localPart(acc.address), sid_token: acc.sid, lang: 'fr' })
            .then(function (r) {
              if (r && r.sid_token) acc.sid = r.sid_token;
              save();
              return call({ f: 'get_email_list', offset: 0, sid_token: acc.sid, lang: 'fr' });
            });
        }
        return d;
      });
  }

  function refreshMessages(silent) {
    var acc = current();
    if (!acc) return;
    fetchList(acc)
      .then(function (d) {
        state.messages = (d && d.list) || [];
        renderMessages();
        handleNew(acc, state.messages);
        warn('');
        var frozen = document.querySelector('.addr-frozen');
        if (frozen) frozen.style.display = 'none';
      })
      .catch(function (err) {
        if (!silent) toast(err.message || 'Chargement impossible');
        warn("La boîte ne répond pas. Clique sur « Nouvelle adresse » pour en recréer une.");
      });
  }

  function openMessage(id) {
    var acc = current(); if (!acc) return;
    state.openId = id;
    call({ f: 'fetch_email', email_id: id, sid_token: acc.sid, lang: 'fr' })
      .then(function (m) {
        state.openMail = m;
        els.mSubject.textContent = m.mail_subject || '(sans objet)';
        els.mFrom.textContent = m.mail_from || '';
        var body = m.mail_body || '';
        var code = extractCode((m.mail_subject || '') + ' ' + String(body).replace(/<[^>]+>/g, ' '));
        state.currentCode = code;
        if (els.codeBar) {
          if (code && els.codeValue) { els.codeValue.textContent = code; els.codeBar.hidden = false; }
          else els.codeBar.hidden = true;
        }
        els.mFrame.srcdoc = '<!doctype html><meta charset="utf-8"><style>body{font-family:system-ui,Arial,sans-serif;padding:16px;color:#14202B;font-size:15px;line-height:1.5}img{max-width:100%}a{color:#00A86B}</style>' + body;
        els.modal.classList.remove('hidden');
      })
      .catch(function (err) { toast(err.message || 'Message indisponible'); });
  }

  function deleteOpen() {
    var acc = current(); if (!acc || !state.openId) return;
    call({ f: 'del_email', 'email_ids[]': state.openId, sid_token: acc.sid, lang: 'fr' })
      .then(function () {
        els.modal.classList.add('hidden');
        state.messages = state.messages.filter(function (m) { return String(m.mail_id) !== String(state.openId); });
        state.openId = null;
        renderMessages();
        toast('Message supprimé');
      })
      .catch(function (err) { toast(err.message || 'Suppression impossible'); });
  }

  function newAddress() {
    els.newBtn.disabled = true;
    els.address.textContent = 'Création…';
    createAddress().then(function (acc) {
      state.accounts.unshift(acc);
      state.currentId = acc.id;
      save(); setAddressView(); state.messages = []; renderMessages();
      toast('Nouvelle adresse créée');
      refreshMessages(true);
    }).catch(function (err) {
      toast(err.message || 'Création impossible');
      setAddressView();
    }).then(function () { els.newBtn.disabled = false; });
  }

  function renderAccounts() {
    var html = '';
    state.accounts.forEach(function (a) {
      html += '<div class="acc ' + (a.id === state.currentId ? 'active' : '') + '" data-id="' + a.id + '">' +
        '<div class="dot"></div><div class="who"><b>' + esc(a.address) + '</b>' +
        '<span>' + new Date(a.createdAt).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</span></div></div>';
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
    els.themeBtn = $('themeBtn');
    els.notifyBtn = $('notifyBtn');
    els.codeBar = $('codeBar'); els.codeValue = $('codeValue'); els.copyCodeBtn = $('copyCodeBtn');
    updateNotifyBtn();
    if (els.notifyBtn) els.notifyBtn.addEventListener('click', enableNotifications);
    if (els.copyCodeBtn) els.copyCodeBtn.addEventListener('click', function () { if (state.currentCode) copyText(state.currentCode); });
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register('sw.js').then(function (r) { beep._reg = r; }).catch(function () {});
    }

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
