/*
  ethics-toggle.js
  Drop-in "Ethical vs Unethical" design switch.
  Add before </body>:  <script src="ethics-toggle.js"></script>

  Unethical mode stages dark patterns that reveal themselves when you interact
  with them. Nothing is collected or sent anywhere. Ethical mode removes them all.

  Optional config (put before the script tag):
  <script>window.EthicsToggleConfig = { readMoreHref: '#manipulation' };</script>
*/
(function () {
  'use strict';

  var config = window.EthicsToggleConfig || {};
  var READ_MORE = config.readMoreHref || '#manipulation';
  var STORE_KEY = 'ethics-toggle-mode';

  var PATTERNS = {
    cookie: {
      name: 'Confirmshaming + visual misdirection',
      text: 'The "accept" button was big and bright, and "decline" was small gray text that made you feel bad for choosing it. Both choices should look equally easy to pick.'
    },
    urgency: {
      name: 'Fake urgency',
      text: 'That countdown was never real. It quietly restarts every time it reaches zero. Fake deadlines push people to act before they think.'
    },
    scarcity: {
      name: 'Fake scarcity and social proof',
      text: 'There is no limit on excerpts, and the "people reading now" number is random. Invented scarcity and crowds create pressure that doesn\'t exist.'
    },
    ad: {
      name: 'Disguised ad',
      text: 'This was styled to look like one of the reading excerpts, so you would trust it like the real content. Ads dressed up as content blur what is editorial and what is paid.'
    },
    roach: {
      name: 'Roach motel',
      text: 'Getting in took one click, but getting out took a tiny, low-contrast close button plus a guilt-trip step. Leaving should be as easy as entering.'
    },
    preselect: {
      name: 'Pre-checked boxes',
      text: 'The "share my reading history" and "daily emails" boxes were ticked for you. Defaults are decisions, and most people never change them.'
    },
    infinite: {
      name: 'Infinite scroll',
      text: 'Most sites would keep loading "recommended" content here so there is never a natural stopping point. We are stopping. You have reached the end.'
    },
    nagging: {
      name: 'Nagging',
      text: 'When you switched tabs, the page title begged you to come back. Pages that guilt you for leaving treat your attention as something they own.'
    }
  };

  var state = { mode: 'ethical', spotted: {}, nodes: [], timers: [], cleanups: [], available: 0, popupShown: false };
  var originalTitle = document.title;

  /* ---------- storage (best effort) ---------- */
  function load() { try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(STORE_KEY, v); } catch (e) {} }

  /* ---------- styles ---------- */
  var css = [
    '.ep-toggle{position:fixed;right:16px;bottom:16px;z-index:10000;background:#fff;color:#111;border:1px solid #111;border-radius:14px;padding:10px 12px;font:14px/1.3 system-ui,-apple-system,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.15);max-width:260px}',
    '.ep-toggle-label{display:block;font-size:12px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px;color:#444}',
    '.ep-seg{display:flex;border:1px solid #111;border-radius:999px;overflow:hidden}',
    '.ep-seg button{flex:1;border:0;background:transparent;padding:7px 10px;font:inherit;cursor:pointer;color:#111}',
    '.ep-seg button[aria-pressed="true"]{background:#111;color:#fff}',
    '.ep-seg button:focus-visible,.ep-toggle a:focus-visible{outline:3px solid #2f6fff;outline-offset:2px}',
    '.ep-count{margin-top:8px;font-size:12px;color:#444}',
    '.ep-count[hidden]{display:none}',

    '.ep-bar{position:fixed;top:0;left:0;right:0;z-index:9990;background:#e0112b;color:#fff;text-align:center;font:600 14px/1 system-ui,sans-serif;padding:11px 12px;cursor:pointer;border:0;width:100%}',
    'html.ep-has-bar body{padding-top:38px}',

    '.ep-badge{display:inline-block;margin:6px 0 14px;background:#fff1c2;color:#7a3b00;border:1px solid #f0b400;border-radius:999px;padding:6px 12px;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer}',

    '.ep-ad{display:block;width:100%;text-align:left;background:inherit;color:inherit;font:inherit;border:0;border-left:3px solid currentColor;margin:1.2em 0;padding:.4em 1em;cursor:pointer;font-style:italic}',
    '.ep-ad small{display:block;font-style:normal;font-size:10px;opacity:.35;margin-top:.5em}',

    '.ep-cookie{position:fixed;left:16px;bottom:16px;z-index:9991;max-width:400px;background:#fff;color:#111;border-radius:12px;padding:18px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25)}',
    '.ep-cookie p{margin:0 0 12px}',
    '.ep-btn-loud{display:block;width:100%;background:#1a7f37;color:#fff;border:0;border-radius:8px;padding:13px;font:700 16px system-ui,sans-serif;cursor:pointer}',
    '.ep-btn-quiet{display:inline-block;margin-top:10px;background:none;border:0;padding:0;color:#b5b5b5;font:11px system-ui,sans-serif;cursor:pointer;text-decoration:underline}',

    '.ep-overlay{position:fixed;inset:0;z-index:9995;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.ep-modal{position:relative;background:#fff;color:#111;border-radius:14px;max-width:420px;width:100%;padding:26px 24px 22px;font:15px/1.45 system-ui,sans-serif}',
    '.ep-modal h3{margin:0 0 8px;font-size:22px}',
    '.ep-modal label{display:flex;gap:8px;align-items:flex-start;font-size:13px;margin:8px 0;color:#333}',
    '.ep-modal input[type=email]{width:100%;box-sizing:border-box;padding:10px;border:1px solid #bbb;border-radius:8px;font:inherit;margin:10px 0 4px}',
    '.ep-x{position:absolute;top:6px;right:8px;background:none;border:0;color:#d4d4d4;font-size:12px;cursor:pointer;padding:2px 4px}',

    '.ep-loading{margin:2em auto;text-align:center;font:14px system-ui,sans-serif;opacity:.7}',

    '.ep-card{border:2px dashed #e0112b;border-radius:10px;padding:14px 16px;background:#fff;color:#111;font:14px/1.5 system-ui,sans-serif;font-style:normal;text-align:left}',
    '.ep-card .ep-tag{display:inline-block;background:#e0112b;color:#fff;font:700 11px system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:3px 8px;border-radius:4px;margin-bottom:8px}',
    '.ep-card strong{display:block;font-size:16px;margin-bottom:4px}',
    '.ep-card p{margin:0}',
    '.ep-card a{color:#111}',
    '.ep-card .ep-done{margin-top:10px;background:#111;color:#fff;border:0;border-radius:6px;padding:7px 12px;font:inherit;cursor:pointer}',
    '.ep-revealed{cursor:default!important;background:none!important;border:0!important;padding:0!important;display:block!important;width:auto!important;box-shadow:none!important}',

    '.ep-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:110px;z-index:9999;max-width:440px;width:calc(100% - 32px);box-shadow:0 8px 30px rgba(0,0,0,.25)}',

    '.ep-receipt{margin:3em auto 6em;max-width:640px;padding:14px 16px;border:1px solid currentColor;border-radius:10px;font:13px/1.5 system-ui,sans-serif;opacity:.8;text-align:center}',

    '@media (prefers-reduced-motion:no-preference){.ep-card{animation:ep-in .25s ease-out}}',
    '@keyframes ep-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}'
  ].join('\n');

  var styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  /* ---------- helpers ---------- */
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (html != null) n.innerHTML = html;
    return n;
  }
  function track(node) { state.nodes.push(node); return node; }
  function later(fn, ms) { var t = setTimeout(fn, ms); state.timers.push(t); return t; }
  function every(fn, ms) { var t = setInterval(fn, ms); state.timers.push(t); return t; }
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    state.cleanups.push(function () { target.removeEventListener(type, fn, opts); });
  }

  function cardHTML(key, withDone) {
    var p = PATTERNS[key];
    var link = document.querySelector(READ_MORE)
      ? ' <a href="' + READ_MORE + '">Read more in Manipulation &amp; Consequences</a>' : '';
    return '<div class="ep-card" role="status"><span class="ep-tag">Dark pattern revealed</span>' +
      '<strong>' + p.name + '</strong><p>' + p.text + link + '</p>' +
      (withDone ? '<button type="button" class="ep-done">Got it</button>' : '') + '</div>';
  }

  function spot(key) {
    state.spotted[key] = true;
    updateCount();
  }

  /* Replace an element's contents with its own explanation */
  function revealIn(node, key) {
    node.innerHTML = cardHTML(key, false);
    node.classList.add('ep-revealed');
    node.removeAttribute('role');
    node.removeAttribute('tabindex');
    if (node.tagName === 'BUTTON') {
      // swap button for a div so the card isn't nested inside a button
      var div = el('div', { 'class': 'ep-revealed' }, node.innerHTML);
      node.parentNode.replaceChild(div, node);
      var i = state.nodes.indexOf(node);
      if (i > -1) state.nodes[i] = div;
    }
    spot(key);
  }

  /* Floating explanation for patterns that have no element of their own */
  function toast(key) {
    var t = track(el('div', { 'class': 'ep-toast' }, cardHTML(key, true)));
    document.body.appendChild(t);
    t.querySelector('.ep-done').addEventListener('click', function () { t.remove(); });
    later(function () { if (t.isConnected) t.remove(); }, 12000);
    spot(key);
  }

  /* ---------- the toggle ---------- */
  var toggle = el('div', { 'class': 'ep-toggle', role: 'group', 'aria-label': 'Design mode' },
    '<span class="ep-toggle-label">This site is designed</span>' +
    '<div class="ep-seg">' +
      '<button type="button" data-mode="ethical">Ethically</button>' +
      '<button type="button" data-mode="unethical">Unethically</button>' +
    '</div>' +
    '<div class="ep-count" aria-live="polite" hidden></div>');
  document.body.appendChild(toggle);
  var countEl = toggle.querySelector('.ep-count');

  toggle.querySelectorAll('button').forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
  });

  function updateCount() {
    var n = Object.keys(state.spotted).length;
    countEl.textContent = 'Dark patterns spotted: ' + n + ' / ' + state.available;
    if (n >= state.available && state.available > 0) countEl.textContent += ' 🎉 all found';
  }

  /* ---------- unethical mode ---------- */
  function buildUnethical() {
    state.available = 0;
    state.spotted = {};

    // 1. Fake countdown bar
    var secs = 299;
    var bar = track(el('button', { type: 'button', 'class': 'ep-bar' }));
    function fmt(s) { return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
    function renderBar() { bar.textContent = '⏳ Free access to this essay ends in ' + fmt(secs) + ' — act now!'; }
    renderBar();
    every(function () { if (!bar.isConnected) return; secs = secs > 0 ? secs - 1 : 299; renderBar(); }, 1000);
    bar.addEventListener('click', function () {
      bar.remove();
      document.documentElement.classList.remove('ep-has-bar');
      toast('urgency');
    });
    document.body.insertBefore(bar, document.body.firstChild);
    document.documentElement.classList.add('ep-has-bar');
    state.available++;

    // 2. Fake scarcity badge under the first section heading
    var h = document.querySelector('main h2, article h2, h2') || document.querySelector('h1');
    if (h) {
      var badge = track(el('button', { type: 'button', 'class': 'ep-badge' }));
      var readers = 30 + Math.floor(Math.random() * 20);
      function renderBadge() { badge.textContent = '🔥 ' + readers + ' people are reading this right now · Only 3 excerpts left!'; }
      renderBadge();
      every(function () {
        if (!badge.isConnected || badge.classList.contains('ep-revealed')) return;
        readers += Math.floor(Math.random() * 5) - 2;
        renderBadge();
      }, 2500);
      badge.addEventListener('click', function () { revealIn(badge, 'scarcity'); }, { once: true });
      h.insertAdjacentElement('afterend', badge);
      state.available++;
    }

    // 3. Disguised ad styled like an excerpt, after the first blockquote
    var bq = document.querySelector('blockquote');
    if (bq) {
      var ad = track(el('button', { type: 'button', 'class': 'ep-ad' },
        '“Designers who read this one surprising essay earn 3× more. Find out why top studios don’t want you to know.”' +
        '<small>sponsored</small>'));
      ad.addEventListener('click', function () { revealIn(ad, 'ad'); }, { once: true });
      bq.insertAdjacentElement('afterend', ad);
      state.available++;
    }

    // 4. Cookie banner: confirmshaming + misdirection
    var cookie = track(el('div', { 'class': 'ep-cookie', role: 'dialog', 'aria-label': 'Cookie notice' },
      '<p><strong>🍪 We value your privacy!</strong><br>We and our 847 partners use cookies to give you the best possible experience.</p>' +
      '<button type="button" class="ep-btn-loud">Accept all &amp; continue</button>' +
      '<button type="button" class="ep-btn-quiet">No thanks, I prefer a worse experience</button>'));
    cookie.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { cookie.remove(); toast('cookie'); }, { once: true });
    });
    document.body.appendChild(cookie);
    state.available++;

    // 5 + 6. Newsletter popup: pre-checked boxes + roach motel
    function showPopup() {
      if (state.popupShown || state.mode !== 'unethical') return;
      state.popupShown = true;
      var lastFocus = document.activeElement;
      var overlay = track(el('div', { 'class': 'ep-overlay' }));
      var modal = el('div', { 'class': 'ep-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Newsletter signup' },
        '<button type="button" class="ep-x" aria-label="Close">✕</button>' +
        '<h3>Wait! Don’t miss out 👀</h3>' +
        '<p>Join 12,000+ designers getting exclusive ethics insights.</p>' +
        '<input type="email" placeholder="you@example.com" aria-label="Email (nothing is sent)">' +
        '<label><input type="checkbox" checked> Send me daily emails and partner offers</label>' +
        '<label><input type="checkbox" checked> Share my reading history with trusted partners</label>' +
        '<button type="button" class="ep-btn-loud ep-sub">Yes! Sign me up</button>');
      overlay.appendChild(modal);
      document.body.appendChild(overlay);
      modal.querySelector('.ep-sub').focus();

      function finish(key) {
        modal.innerHTML = cardHTML(key, true);
        spot(key);
        var done = modal.querySelector('.ep-done');
        done.focus();
        done.addEventListener('click', close);
      }
      function close() {
        overlay.remove();
        document.removeEventListener('keydown', onKey);
        if (lastFocus && lastFocus.focus) lastFocus.focus();
      }
      function onKey(e) {
        // Escape always works: a demo shouldn't actually trap anyone
        if (e.key === 'Escape') { close(); if (!state.spotted.roach) toast('roach'); }
      }
      document.addEventListener('keydown', onKey);
      state.cleanups.push(function () { document.removeEventListener('keydown', onKey); });

      modal.querySelector('.ep-sub').addEventListener('click', function () { finish('preselect'); });
      modal.querySelector('.ep-x').addEventListener('click', function () {
        // the "are you sure?" step
        modal.innerHTML =
          '<h3>Are you sure? 😢</h3><p>You’ll miss out on insights that could change your career.</p>' +
          '<button type="button" class="ep-btn-loud ep-stay">Keep me in the loop!</button>' +
          '<button type="button" class="ep-btn-quiet ep-leave">I don’t want to grow as a designer</button>';
        modal.querySelector('.ep-stay').focus();
        modal.querySelector('.ep-stay').addEventListener('click', function () { finish('roach'); });
        modal.querySelector('.ep-leave').addEventListener('click', function () { finish('roach'); });
      });
    }
    later(showPopup, 12000);
    on(window, 'scroll', function () {
      var depth = (window.scrollY + window.innerHeight) / document.documentElement.scrollHeight;
      if (depth > 0.4) showPopup();
    }, { passive: true });
    state.available += 2;

    // 7. Infinite scroll at the end of the page
    var sentinel = track(el('div', { 'class': 'ep-loading', 'aria-live': 'polite' }, ' '));
    document.body.insertBefore(sentinel, toggle);
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        sentinel.textContent = '⟳ Loading more content you might like…';
        later(function () {
          sentinel.className = 'ep-revealed';
          sentinel.style.maxWidth = '640px';
          sentinel.style.margin = '2em auto 8em';
          sentinel.innerHTML = cardHTML('infinite', false);
          spot('infinite');
        }, 1800);
      });
      io.observe(sentinel);
      state.cleanups.push(function () { io.disconnect(); });
      state.available++;
    }

    // 8. Nagging tab title
    on(document, 'visibilitychange', function () {
      if (document.hidden) {
        document.title = '😢 Come back! You’re missing out…';
      } else if (document.title !== originalTitle) {
        document.title = originalTitle;
        if (!state.spotted.nagging) toast('nagging');
      }
    });
    state.available++;

    updateCount();
  }

  /* ---------- ethical mode ---------- */
  function buildEthical() {
    var receipt = track(el('div', { 'class': 'ep-receipt' },
      '<strong>How this page treats you:</strong> no cookies · no trackers · no timers · no pop-ups · ' +
      'no pre-checked boxes · nothing hidden. When you reach the end, you’re done.'));
    document.body.insertBefore(receipt, toggle);
  }

  /* ---------- switching ---------- */
  function teardown() {
    state.timers.forEach(function (t) { clearTimeout(t); clearInterval(t); });
    state.cleanups.forEach(function (fn) { fn(); });
    state.nodes.forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    state.timers = []; state.cleanups = []; state.nodes = [];
    state.popupShown = false;
    document.documentElement.classList.remove('ep-has-bar');
    document.title = originalTitle;
  }

  function setMode(mode) {
    teardown();
    state.mode = mode;
    save(mode);
    toggle.querySelectorAll('button[data-mode]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode));
    });
    countEl.hidden = mode !== 'unethical';
    document.documentElement.setAttribute('data-design-mode', mode);
    if (mode === 'unethical') buildUnethical(); else buildEthical();
  }

  setMode(load() === 'unethical' ? 'unethical' : 'ethical');
})();
