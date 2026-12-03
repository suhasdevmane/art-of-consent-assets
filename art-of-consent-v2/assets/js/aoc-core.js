/*!
 * The Art of Consent - custom site code
 * aoc-core.js : shared helpers used by every other aoc-*.js file.
 *
 * Nothing here draws anything. It provides:
 *   AOC.config          settings (asset location, library URLs) - override with window.AOC_CONFIG
 *   AOC.asset(path)     turns "img/tiles/hand.webp" into a URL the browser can load
 *   AOC.loadThree()     loads the 3D library only when a page actually needs it
 *   AOC.reducedMotion() true when the visitor has asked their device for less motion
 *   AOC.store           small localStorage wrapper with automatic expiry
 */
(function (w, d) {
  'use strict';

  var AOC = (w.AOC = w.AOC || {});

  /* ------------------------------------------------------------------ *
   * Settings. On Squarespace, set window.AOC_CONFIG = { base: '...' }
   * BEFORE this file loads (see squarespace/2-footer-injection.html).
   * ------------------------------------------------------------------ */
  var cfg = (AOC.config = Object.assign(
    {
      base: 'assets/',                    // folder that holds img/, vendor/, packs/ ... (must end with "/")
      threeUrl: null,                     // classic three.js build; defaults to base + vendor/three.iife.min.js
      storagePrefix: 'aoc:',
      keepWritingDays: 7,                 // how long a visitor's own words/drawings stay on their device
      surveyEndpoint: null,               // POST survey answers here when set (otherwise kept on the device only)
      letterboxEndpoint: null,            // POST letterbox submissions here when set
      film: true                          // the film behind the pages, and things moving with the scroll (false = neither)
    },
    w.AOC_CONFIG || {}
  ));
  if (cfg.base.slice(-1) !== '/') cfg.base += '/';

  var IS_FILE = w.location.protocol === 'file:';
  AOC.isFile = IS_FILE;

  /* ------------------------------------------------------------------ *
   * Small utilities
   * ------------------------------------------------------------------ */
  var U = (AOC.util = {
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    smoothstep: function (a, b, x) {
      var t = U.clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    },
    rand: function (a, b) { return a + Math.random() * (b - a); },
    el: function (tag, cls, attrs) {
      var n = d.createElement(tag);
      if (cls) n.className = cls;
      if (attrs) for (var k in attrs) {
        if (k === 'text') n.textContent = attrs[k];
        else if (k === 'html') n.innerHTML = attrs[k];
        else n.setAttribute(k, attrs[k]);
      }
      return n;
    },
    on: function (target, type, fn, opts) {
      target.addEventListener(type, fn, opts || false);
      return function () { target.removeEventListener(type, fn, opts || false); };
    },
    /* Run fn when an element is pressed, by mouse, finger, pen, keyboard or assistive tech.
       It acts as the pointer lifts instead of waiting for the browser's "click", because
       after a quick flick of a finger browsers can swallow the click of the very next tap.
       Use it for presses that change something in place. Keep a plain "click" for anything
       that opens a dialog or a picker, where a late click could land on what has just opened. */
    onTap: function (el, fn) {
      var down = null, handled = 0;
      el.addEventListener('pointerdown', function (ev) { down = ev.button > 0 ? null : ev.pointerId; });
      el.addEventListener('pointercancel', function () { down = null; });
      el.addEventListener('pointerup', function (ev) {
        if (down !== ev.pointerId) return;
        down = null;
        handled = Date.now();
        if (el.disabled) return;
        var over = d.elementFromPoint(ev.clientX, ev.clientY);      // lifted while still on it: that is a press
        if (over && (over === el || el.contains(over))) fn(ev);
      });
      el.addEventListener('click', function (ev) {
        if (Date.now() - handled < 700) return;                     // the pointer has already done it
        fn(ev);                                                     // keyboard, voice control, switch access
      });
    },
    ready: function (fn) {
      if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', fn);
      else fn();
    },
    escapeHtml: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  });

  /* ------------------------------------------------------------------ *
   * Motion preference.
   * ?motion=reduce / ?motion=full in the address bar overrides it (testing).
   * ------------------------------------------------------------------ */
  var motionOverride = (w.location.search.match(/[?&]motion=(reduce|full)/) || [])[1];
  var mq = w.matchMedia ? w.matchMedia('(prefers-reduced-motion: reduce)') : null;
  AOC.reducedMotion = function () {
    if (motionOverride) return motionOverride === 'reduce';
    return !!(mq && mq.matches);
  };

  /* True while a Squarespace editor is open on the page: heavy effects stay off. */
  AOC.inEditor = function () {
    return !!(d.body && d.body.classList.contains('sqs-edit-mode-active'));
  };

  /* ------------------------------------------------------------------ *
   * Loading scripts and assets
   * ------------------------------------------------------------------ */
  var scriptCache = {};
  AOC.loadScript = function (url) {
    if (!scriptCache[url]) {
      scriptCache[url] = new Promise(function (resolve, reject) {
        var s = d.createElement('script');
        s.src = url;
        s.async = true;
        s.onload = function () { resolve(); };
        s.onerror = function () { delete scriptCache[url]; reject(new Error('Could not load ' + url)); };
        d.head.appendChild(s);
      });
    }
    return scriptCache[url];
  };

  /* Image packs: only ever requested when the page was opened from disk (file://),
     where browsers will not let WebGL or canvas export read ordinary image files. */
  AOC.needPack = function (name) {
    if (!IS_FILE || cfg.packed) return Promise.resolve();   // "packed": the pictures are already inside the page
    return AOC.loadScript(cfg.base + 'packs/' + name + '.js').catch(function () { /* fall back to plain files */ });
  };

  AOC.asset = function (path) {
    var pack = w.AOC_PACK;
    if (pack && pack[path]) return pack[path];
    return /^(https?:|data:|blob:|\/)/.test(path) ? path : cfg.base + path;
  };

  /* Choose the lighter version of a picture when it can be loaded here, otherwise the full one
     (from disk, or in the single-file book, only the full pictures are packed). */
  AOC.lighter = function (small, full) {
    var pack = w.AOC_PACK;
    if (!small || IS_FILE || (pack && pack[full] && !pack[small])) return full;
    return small;
  };

  /* An <img> that is safe to use in WebGL and in canvas export. */
  AOC.loadImage = function (path) {
    return new Promise(function (resolve, reject) {
      var url = AOC.asset(path);
      /* Opened from disk, only images that came from a pack are usable in WebGL / canvas export. */
      if (IS_FILE && !/^data:/.test(url)) return reject(new Error('Not in an image pack: ' + path));
      var img = new Image();
      if (!/^data:/.test(url) && !IS_FILE) img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Could not load image ' + path)); };
      img.src = url;
    });
  };

  var threePromise = null;
  AOC.loadThree = function () {
    if (w.THREE) return Promise.resolve(w.THREE);
    if (!threePromise) {
      threePromise = AOC.loadScript(cfg.threeUrl || cfg.base + 'vendor/three.iife.min.js').then(function () {
        if (!w.THREE) throw new Error('three.js did not load');
        return w.THREE;
      });
    }
    return threePromise;
  };

  AOC.webglAvailable = function () {
    try {
      var c = d.createElement('canvas');
      return !!(w.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  };

  /* ------------------------------------------------------------------ *
   * Storage on the visitor's own device, with an expiry date.
   * Used for a visitor's writing and drawing: it never leaves the browser
   * and is removed automatically after config.keepWritingDays.
   * ------------------------------------------------------------------ */
  var DAY = 24 * 60 * 60 * 1000;
  AOC.store = {
    get: function (key) {
      try {
        var raw = w.localStorage.getItem(cfg.storagePrefix + key);
        if (!raw) return null;
        var box = JSON.parse(raw);
        if (box.expires && Date.now() > box.expires) {
          w.localStorage.removeItem(cfg.storagePrefix + key);
          return null;
        }
        return box;
      } catch (e) { return null; }
    },
    /* days = null keeps the value until it is removed by hand. An existing expiry
       date is kept, so "one week" counts from the first time something was saved. */
    set: function (key, value, days) {
      try {
        var prev = AOC.store.get(key);
        var box = { value: value, saved: Date.now(), expires: null };
        if (days) box.expires = prev && prev.expires ? prev.expires : Date.now() + days * DAY;
        w.localStorage.setItem(cfg.storagePrefix + key, JSON.stringify(box));
        return box;
      } catch (e) { return null; }
    },
    remove: function (key) {
      try { w.localStorage.removeItem(cfg.storagePrefix + key); } catch (e) {}
    },
    /* Delete everything of ours that has passed its expiry date. Runs on every page load. */
    sweep: function () {
      try {
        var gone = [];
        for (var i = 0; i < w.localStorage.length; i++) {
          var k = w.localStorage.key(i);
          if (k && k.indexOf(cfg.storagePrefix) === 0) {
            try {
              var box = JSON.parse(w.localStorage.getItem(k));
              if (box && box.expires && Date.now() > box.expires) gone.push(k);
            } catch (e) {}
          }
        }
        gone.forEach(function (k) { w.localStorage.removeItem(k); });
      } catch (e) {}
    }
  };
  AOC.store.sweep();

  /* ------------------------------------------------------------------ *
   * An index card that slides in from the right-hand edge of the window (payment
   * note, surveys, confirmations). Built on the browser's own <dialog>, so focus is kept
   * inside it, Escape closes it and the page behind cannot be used.
   *
   *   var sheet = AOC.sheet({ title: '...', label: 'Row 5', body: node });
   *   sheet.close();
   * ------------------------------------------------------------------ */
  AOC.sheet = function (opts) {
    var dlg = U.el('dialog', 'aoc-sheet' + (opts.className ? ' ' + opts.className : ''));
    var id = 'aoc-sheet-' + Math.random().toString(36).slice(2, 8);
    dlg.setAttribute('aria-labelledby', id);
    var inner = U.el('div', 'aoc-sheet__paper');
    var close = U.el('button', 'aoc-sheet__close', {
      type: 'button', 'aria-label': 'Close',
      html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
    });
    if (opts.label) inner.appendChild(U.el('p', 'aoc-sheet__label', { text: opts.label }));
    inner.appendChild(U.el('h2', 'aoc-sheet__title', { id: id, text: opts.title || '' }));
    var body = U.el('div', 'aoc-sheet__body');
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);
    inner.appendChild(body);
    inner.appendChild(close);
    dlg.appendChild(inner);
    d.body.appendChild(dlg);

    var api = { el: dlg, body: body, closed: false };
    api.close = function (result) {
      if (api.closed) return;
      api.closed = true;
      dlg.classList.remove('is-open');
      var done = function () {
        if (dlg.open) dlg.close();
        dlg.remove();
        if (opts.onClose) opts.onClose(result);
      };
      if (AOC.reducedMotion()) done(); else setTimeout(done, 380);       // long enough for the sheet to slide back out
    };
    close.addEventListener('click', function () { api.close(); });
    dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); api.close(); });   // Escape
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) api.close(); });  // click outside the paper
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    w.requestAnimationFrame(function () { dlg.classList.add('is-open'); });
    return api;
  };

  /* A short message for everyone, including screen-reader users. */
  var toastEl = null, toastTimer = 0;
  AOC.say = function (message) {
    if (!toastEl) {
      toastEl = U.el('div', 'aoc-toast', { role: 'status', 'aria-live': 'polite' });
      d.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 5200);
  };

  /* Tiny event emitter mixed into the components. */
  AOC.Emitter = function (obj) {
    var map = {};
    obj.on = function (type, fn) { (map[type] = map[type] || []).push(fn); return obj; };
    obj.off = function (type, fn) {
      map[type] = (map[type] || []).filter(function (f) { return f !== fn; });
      return obj;
    };
    obj.emit = function (type, a, b) {
      (map[type] || []).slice().forEach(function (fn) { fn(a, b); });
      return obj;
    };
    return obj;
  };
})(window, document);
