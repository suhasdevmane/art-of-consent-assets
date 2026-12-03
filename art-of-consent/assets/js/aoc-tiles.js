/*!
 * The Art of Consent - custom site code
 * aoc-tiles.js : the tile page. Five rows of four tiles.
 *
 *   - Any visitor can turn any tile over, like a playing card, to read its words.
 *   - The far-left tile of a row unlocks that row (payment, then a short survey).
 *   - Once a row is unlocked its other three tiles open books, which appear
 *     over the tiles and give the tiles back when they are closed.
 *
 * TO CHANGE TILES, WORDS OR BOOKS: edit ROWS and WORDS below.
 *
 * PAYMENT IS SIMULATED. The method is to be agreed with Cardiff University;
 * see README ("Payment") for how the real one plugs in at unlock().
 *
 * Mounts on:  <div data-aoc="tiles"></div>
 */
(function (w, d) {
  'use strict';

  var AOC = w.AOC, U = AOC.util;

  /* ---- content ----------------------------------------------------------- *
   * title : words on the back of the row's first tile.
   * Rows 1-4 are PLACEHOLDERS until their themes and books exist.
   * ------------------------------------------------------------------------ */
  var ROWS = [
    { n: 1, title: 'A theme to come', art: 'art-1', blue: 'blue-1', info: 'info-1',
      artAlt: 'a red wheel of fine spokes above two dotted paths', blueAlt: 'an eight-pointed star in red thread',
      books: { hand: 'blank', blue: 'blank', info: 'blank' } },
    { n: 2, title: 'A theme to come', art: 'art-2', blue: 'blue-2', info: 'info',
      artAlt: 'a cluster of blue stars and a cluster of red stars', blueAlt: 'a soft yellow triangle',
      books: { hand: 'blank', blue: 'blank', info: 'blank' } },
    { n: 3, title: 'A theme to come', art: 'art-3', blue: 'blue-3', info: 'info',
      artAlt: 'golden threads strung between small dots', blueAlt: 'a looping yellow outline',
      books: { hand: 'blank', blue: 'blank', info: 'blank' } },
    { n: 4, title: 'A theme to come', art: 'art-4', blue: 'blue-4', info: 'info',
      artAlt: 'two circles, each half red and half blue', blueAlt: 'a chain of four red rings',
      books: { hand: 'blank', blue: 'blank', info: 'blank' } },
    { n: 5, title: 'People-Pleasing', art: 'art-5', blue: 'blue-5', info: 'info',
      artAlt: 'gold rays spreading from a centre to ten blue stars', blueAlt: 'a red rosette of fine loops',
      books: { hand: 'people-pleasing', blue: 'people-pleasing-workbook', info: 'people-pleasing-info' } }
  ];

  var WORDS = {
    hand: { kicker: 'The guide', words: 'How to collect your data, and how to draw it.', alt: 'a hand holding a green pencil upright' },
    blue: { kicker: 'Your pages', words: 'Pages of your own to write, draw and colour on.', open: 'Kept on this device for seven days, then erased.', alt: '' },
    info: { kicker: 'Information', words: 'The emotion wheel, and the key to the symbols.', alt: 'the letter i' }
  };
  var KINDS = ['art', 'hand', 'blue', 'info'];
  var ORDINAL = ['first', 'second', 'third', 'fourth'];
  var ICON_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4h4"/></svg>';

  /* ---- what each visitor has unlocked (kept in their browser) ------------- */
  function allRows() { var b = AOC.store.get('rows'); return (b && b.value) || {}; }
  function rowState(n) {
    return Object.assign({ paid: false, before: false, after: false, opened: {} }, allRows()[n] || {});
  }
  function setRow(n, patch) {
    var s = allRows();
    s[n] = Object.assign(rowState(n), patch);
    AOC.store.set('rows', s, null);
    return s[n];
  }

  function mount(root) {
    var reduced = AOC.reducedMotion();
    var gsap = w.gsap;
    var tiles = [];
    var picked = null;              // a small tile held up to be read
    var room = null;                // the open book
    var nudgeEl = null;

    root.classList.add('aoc-tiles');
    var list = U.el('ol', 'aoc-rows');
    var veil = U.el('div', 'aoc-tiles__veil', { 'aria-hidden': 'true' });

    ROWS.forEach(function (row) {
      var li = U.el('li', 'aoc-row', { 'data-row': row.n });
      var head = U.el('h2', 'aoc-row__n');
      head.innerHTML = '<span class="aoc-sr">Row </span>' + row.n;
      var ul = U.el('ul', 'aoc-row__tiles');
      KINDS.forEach(function (kind, c) {
        var img = kind === 'art' ? row.art : kind === 'blue' ? row.blue : kind === 'info' ? row.info : 'hand';
        var alt = kind === 'art' ? row.artAlt : kind === 'blue' ? row.blueAlt : WORDS[kind].alt;
        var el = U.el('li', 'aoc-tile aoc-tile--' + kind, { 'data-kind': kind });
        var card = U.el('div', 'aoc-tile__card');
        var front = U.el('button', 'aoc-tile__front', {
          type: 'button',
          'aria-label': 'Row ' + row.n + ', ' + ORDINAL[c] + ' tile: ' + alt + '. Turn it over.'
        });
        front.appendChild(U.el('img', '', {
          src: AOC.config.base + 'img/tiles/' + img + '.webp', alt: '', width: '650', height: '920',
          decoding: 'async', draggable: 'false'
        }));
        front.appendChild(U.el('span', 'aoc-tile__sheen', { 'aria-hidden': 'true' }));
        var back = U.el('div', 'aoc-tile__back');
        var kicker = U.el('p', 'aoc-tile__kicker');
        var words = U.el('p', 'aoc-tile__words');
        var note = U.el('p', 'aoc-tile__note');
        var act = U.el('button', 'aoc-tile__act', { type: 'button' });
        var flipBack = U.el('button', 'aoc-tile__flipback', { type: 'button', 'aria-label': 'Turn the tile back over', html: ICON_BACK });
        [kicker, words, note, act, flipBack].forEach(function (n) { back.appendChild(n); });
        card.appendChild(front);
        card.appendChild(back);
        el.appendChild(card);
        ul.appendChild(el);

        var tile = { el: el, card: card, front: front, back: back, kicker: kicker, words: words, note: note, act: act,
          row: row, kind: kind, flipped: false };
        tiles.push(tile);
        bindTile(tile, flipBack);
      });
      li.appendChild(head);
      li.appendChild(ul);
      list.appendChild(li);
    });
    root.appendChild(veil);
    root.appendChild(list);
    ROWS.forEach(function (row) { refreshRow(row.n); });

    /* ---- the film behind the desk, and each row dealt on to it (aoc-film.js) ---- */
    var film = null;
    if (AOC.Film) {
      /* behind the whole page: the Squarespace section, or the demo page, or failing both just the tiles */
      film = AOC.Film.create(root.closest('.page-section') || root.closest('.aoc-desk') || root, { scene: 'desk' });
      var DEAL = [-5, 3.5, -3, 4.5];                       // how far each card is turned as it leaves the hand
      Array.prototype.forEach.call(list.children, function (li) {
        var cards = li.querySelectorAll('.aoc-tile');
        /* as a row comes up into the window its four cards slide into place, one a moment after the other */
        AOC.Film.settle(li, function (v) {
          for (var c = 0; c < cards.length; c++) {
            var k = Math.pow(1 - U.clamp((v - c * 0.09) / 0.73, 0, 1), 3);
            cards[c].style.transform = k < 0.002 ? '' :
              'translate3d(' + ((1.5 - c) * 9 * k).toFixed(1) + 'px,' + (56 * k).toFixed(1) + 'px,0) rotate(' + (DEAL[c] * k).toFixed(2) + 'deg)';
          }
        }, { rise: 0.24 });
        AOC.Film.drift(li.querySelector('.aoc-row__n'), li, 0.07);      // the row number slides by a little slower
      });
    }

    /* ---- words and buttons on the backs ---------------------------------- */
    function refreshRow(n) {
      var st = rowState(n);
      var open = st.paid && st.before;
      var rowEl = list.querySelector('.aoc-row[data-row="' + n + '"]');
      rowEl.classList.toggle('is-open', open);
      tiles.filter(function (t) { return t.row.n === n; }).forEach(function (t) {
        if (t.kind === 'art') {
          t.kicker.textContent = 'Row ' + n;
          t.words.textContent = t.row.title;
          if (!st.paid) {
            t.note.textContent = 'Unlock this row to open its three books.';
            t.act.textContent = 'Unlock this row';
            t.act.hidden = false;
          } else if (!st.before) {
            t.note.textContent = 'Three short questions first, then the books open.';
            t.act.textContent = 'Answer and begin';
            t.act.hidden = false;
          } else if (!st.after) {
            t.note.textContent = 'This row is open. The three tiles beside it open books.';
            t.act.textContent = 'I have finished this row';
            t.act.hidden = false;
          } else {
            t.note.textContent = 'This row is open, and you have told us how it went. Thank you.';
            t.act.hidden = true;
          }
        } else {
          t.kicker.textContent = WORDS[t.kind].kicker;
          t.words.textContent = WORDS[t.kind].words;
          t.note.textContent = open ? (WORDS[t.kind].open || '') : 'Opens when this row is unlocked.';
          t.note.hidden = !t.note.textContent;
          t.act.textContent = open ? 'Open the book' : 'Unlock this row';
          t.act.classList.toggle('is-quiet', !open);
        }
      });
    }

    /* ---- turning a tile over --------------------------------------------- */
    function faces(t) {
      /* only the face that is showing can be reached by keyboard or screen reader */
      t.front.inert = t.flipped;
      t.back.inert = !t.flipped;
      t.front.setAttribute('aria-hidden', t.flipped ? 'true' : 'false');
      t.back.setAttribute('aria-hidden', t.flipped ? 'false' : 'true');
    }

    function flip(t, to, focus) {
      if (t.flipped === to) return;
      t.flipped = to;
      t.el.classList.toggle('is-flipped', to);
      faces(t);
      var card = t.el;
      /* a tile too small to read is picked up and held nearer while it is face-down */
      var r = t.el.getBoundingClientRect();
      var small = r.width < 150;
      var px = 0, py = 0, ps = 1;
      if (to && small) {
        ps = Math.min(3.2, (Math.min(w.innerWidth, 520) * 0.74) / r.width);
        px = w.innerWidth / 2 - (r.left + r.width / 2);
        py = w.innerHeight / 2 - (r.top + r.height / 2);
        picked = t;
        pickedAt = w.pageYOffset;
        t.el.classList.add('is-picked');
        /* dim exactly what is on screen now (measured from the tile area, so it works inside any page) */
        var rr = root.getBoundingClientRect();
        veil.style.left = (-rr.left) + 'px'; veil.style.top = (-rr.top) + 'px';
        veil.style.width = w.innerWidth + 'px'; veil.style.height = w.innerHeight + 'px';
        veil.classList.add('is-on');
      } else if (!to && picked === t) {
        picked = null;
        veil.classList.remove('is-on');
      }
      /* A tile is only ever rotated WHILE it is turning ("is-turning"). Once it has landed,
         the face on show lies flat and unrotated, so its buttons can be pressed in every
         browser (Safari will not deliver clicks to a face it considers turned away). */
      var settle = function () {
        t.el.classList.remove('is-turning');
        card.style.setProperty('--flip', 0);
        t.el.classList.toggle('is-back', t.flipped);
        if (!t.flipped) t.el.classList.remove('is-picked');
        if (focus) (t.flipped ? t.act.hidden ? t.back.querySelector('.aoc-tile__flipback') : t.act : t.front).focus({ preventScroll: true });
      };
      if (reduced || !gsap) {
        card.style.setProperty('--px', px); card.style.setProperty('--py', py); card.style.setProperty('--ps', ps);
        return settle();
      }
      var midTurn = t.el.classList.contains('is-turning');
      gsap.killTweensOf(card);
      /* at rest the angle is 0 for either face; a turn runs 0 -> 180 or 180 -> 0, or carries on from where it was interrupted */
      var angle = midTurn ? (parseFloat(w.getComputedStyle(card).getPropertyValue('--flip')) || 0) : (to ? 0 : 180);
      t.el.classList.add('is-turning');
      gsap.set(card, { '--flip': angle });
      var lean = (to ? 1 : -1) * U.rand(3, 6);          // no two flips are quite alike
      gsap.timeline({ onComplete: settle })
        .to(card, { '--lift': 1, duration: 0.2, ease: 'power2.out' }, 0)
        .to(card, {
          '--flip': to ? 180 : 0, duration: 0.64, ease: 'power2.inOut',
          /* edge-on is the instant to swap which face is drawn */
          onUpdate: function () { t.el.classList.toggle('is-back', (parseFloat(card.style.getPropertyValue('--flip')) || 0) > 90); }
        }, 0.05)
        .to(card, { '--lean': lean, duration: 0.3, ease: 'sine.out' }, 0.05)
        .to(card, { '--lean': 0, duration: 0.42, ease: 'sine.inOut' }, 0.35)
        .to(card, { '--px': px, '--py': py, '--ps': ps, duration: 0.6, ease: 'power3.inOut' }, 0)
        .to(card, { '--lift': to && small ? 0.5 : 0, duration: 0.44, ease: 'bounce.out' }, 0.52);
    }

    function bindTile(t, flipBack) {
      faces(t);
      t.front.addEventListener('click', function () { flip(t, true, true); });
      flipBack.addEventListener('click', function (ev) { ev.stopPropagation(); flip(t, false, true); });
      t.back.addEventListener('click', function (ev) {
        if (ev.target.closest('button')) return;
        flip(t, false, true);                          // anywhere else on the back turns it face-up again
      });
      t.act.addEventListener('click', function (ev) { ev.stopPropagation(); action(t); });

      /* the card leans towards the pointer and catches the light (mouse only) */
      if (reduced || !w.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
      var setRx = gsap ? gsap.quickTo(t.el, '--rx', { duration: 0.5, ease: 'power3' }) : null;
      var setRy = gsap ? gsap.quickTo(t.el, '--ry', { duration: 0.5, ease: 'power3' }) : null;
      t.el.addEventListener('pointermove', function (ev) {
        if (picked === t) return;
        var r = t.el.getBoundingClientRect();
        var fx = (ev.clientX - r.left) / r.width - 0.5, fy = (ev.clientY - r.top) / r.height - 0.5;
        var rx = -fy * 9, ry = fx * 11;
        if (setRx) { setRx(rx); setRy(ry); } else { t.el.style.setProperty('--rx', rx); t.el.style.setProperty('--ry', ry); }
        t.el.style.setProperty('--mx', ((fx + 0.5) * 100).toFixed(1) + '%');
        t.el.style.setProperty('--my', ((fy + 0.5) * 100).toFixed(1) + '%');
      });
      t.el.addEventListener('pointerleave', function () {
        if (setRx) { setRx(0); setRy(0); } else { t.el.style.setProperty('--rx', 0); t.el.style.setProperty('--ry', 0); }
      });
    }

    veil.addEventListener('click', function () { if (picked) flip(picked, false, true); });
    var offKey = U.on(d, 'keydown', function (ev) {
      if (ev.key === 'Escape' && picked && !room) { flip(picked, false, true); ev.preventDefault(); }
    });
    /* scrolling away puts a held tile back down */
    var pickedAt = 0;
    var offScroll = U.on(w, 'scroll', function () {
      if (picked && Math.abs(w.pageYOffset - pickedAt) > 60) flip(picked, false);
    }, { passive: true });

    /* ---- the button on the back of a tile -------------------------------- */
    function action(t) {
      var n = t.row.n, st = rowState(n);
      if (!st.paid) return unlock(t);
      if (!st.before) return before(t, function () { if (t.kind !== 'art') openBook(t); });
      if (t.kind === 'art') return after(t);
      openBook(t);
    }

    /* PAYMENT (simulated). Replace the body of onPaid's caller with the real
       checkout: send the visitor to the payment page and call onPaid() only
       when the payment provider confirms it. See README, "Payment". */
    function unlock(t) {
      var n = t.row.n;
      var body = U.el('div', 'aoc-pay');
      body.appendChild(U.el('p', '', { text: 'Unlocking a row opens its three books: the guide, your own pages to write and draw on, and the information book.' }));
      body.appendChild(U.el('p', 'aoc-pay__demo', {
        text: 'Demo: no payment is taken. Payment will be handled by Cardiff University and the method is still to be agreed, so this step stands in for the real checkout.'
      }));
      var actions = U.el('div', 'aoc-survey__actions');
      var go = U.el('button', 'aoc-btn', { type: 'button', text: 'Continue without paying (demo)' });
      var no = U.el('button', 'aoc-btn aoc-btn--quiet', { type: 'button', text: 'Not now' });
      actions.appendChild(go);
      actions.appendChild(no);
      body.appendChild(actions);
      var paid = false;
      var sheet = AOC.sheet({
        label: 'Row ' + n, title: 'Unlock “' + t.row.title + '”', body: body,
        onClose: function () { if (paid) before(t); else t.act.focus(); }
      });
      no.addEventListener('click', function () { sheet.close(); });
      go.addEventListener('click', function () {
        paid = true;
        setRow(n, { paid: true, paidAt: new Date().toISOString() });
        refreshRow(n);
        sheet.close();
      });
    }

    function before(t, then) {
      var n = t.row.n;
      AOC.Survey.ask('before', n, function (answered) {
        if (!answered) { refreshRow(n); t.act.focus(); return; }
        setRow(n, { before: true });
        refreshRow(n);
        celebrate(n);
        AOC.say('Row ' + n + ' is open. Its other three tiles now open books.');
        if (then) then(); else t.act.focus();
      });
    }

    function after(t) {
      var n = t.row.n;
      hideNudge();
      AOC.Survey.ask('after', n, function (answered) {
        if (answered) {
          setRow(n, { after: true });
          refreshRow(n);
          AOC.say('Thank you. Your answers have been saved.');
        }
        (t.act.hidden ? t.back.querySelector('.aoc-tile__flipback') : t.act).focus();
      });
    }

    /* the three newly opened tiles lift once, left to right */
    function celebrate(n) {
      if (reduced || !gsap) return;
      tiles.filter(function (t) { return t.row.n === n && t.kind !== 'art'; }).forEach(function (t, i) {
        gsap.timeline({ delay: 0.25 + i * 0.12 })
          .to(t.el, { '--lift': 0.8, duration: 0.24, ease: 'power2.out' })
          .to(t.el, { '--lift': 0, duration: 0.5, ease: 'bounce.out' });
      });
    }

    /* ---- books open over the tiles and give them back when closed -------- */
    function openBook(t) {
      if (room || !AOC.Books) return;
      var id = t.row.books[t.kind];
      var from = t.el.getBoundingClientRect();
      var el = U.el('div', 'aoc-bookroom', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Book' });
      el.style.setProperty('--ox', (from.left + from.width / 2) + 'px');
      el.style.setProperty('--oy', (from.top + from.height / 2) + 'px');
      var stage = U.el('div', 'aoc-bookroom__stage');
      el.appendChild(stage);
      d.body.appendChild(el);
      /* everything behind the book is out of reach until it is closed */
      var hidden = [];
      Array.prototype.forEach.call(d.body.children, function (node) {
        if (node === el || node.tagName === 'SCRIPT' || node.classList.contains('aoc-toast') || node.inert) return;
        node.inert = true;
        hidden.push(node);
      });
      d.documentElement.classList.add('aoc-locked');
      hideNudge();
      var book = AOC.Books.open(id, stage, { closable: true, keyTarget: w });
      room = { el: el, book: book, tile: t, hidden: hidden };
      book.on('close', closeBook);
      w.requestAnimationFrame(function () { el.classList.add('is-open'); });
      book.ready.then(function () { if (room) stage.focus({ preventScroll: true }); });
      var st = rowState(t.row.n);
      st.opened[t.kind] = true;
      setRow(t.row.n, { opened: st.opened });
    }

    function closeBook() {
      if (!room) return;
      var r = room;
      room = null;
      r.el.classList.remove('is-open');
      r.hidden.forEach(function (node) { node.inert = false; });
      d.documentElement.classList.remove('aoc-locked');
      setTimeout(function () {
        r.book.destroy();
        r.el.remove();
      }, reduced ? 0 : 760);
      r.tile.act.focus({ preventScroll: true });
      var st = rowState(r.tile.row.n);
      if (!st.after && st.opened.hand && st.opened.blue && st.opened.info) showNudge(r.tile.row.n);
    }

    /* a quiet invitation to the second survey once all three books have been opened */
    function showNudge(n) {
      hideNudge();
      nudgeEl = U.el('div', 'aoc-nudge', { role: 'region', 'aria-label': 'Finish this row' });
      nudgeEl.appendChild(U.el('p', '', { text: 'You have opened all three books in row ' + n + '. When you are ready, tell us how it went.' }));
      var yes = U.el('button', 'aoc-btn', { type: 'button', text: 'Four short questions' });
      var no = U.el('button', 'aoc-btn aoc-btn--quiet', { type: 'button', text: 'Later' });
      nudgeEl.appendChild(yes);
      nudgeEl.appendChild(no);
      d.body.appendChild(nudgeEl);
      w.requestAnimationFrame(function () { nudgeEl && nudgeEl.classList.add('is-on'); });
      var first = tiles.filter(function (t) { return t.row.n === n && t.kind === 'art'; })[0];
      yes.addEventListener('click', function () { after(first); });
      no.addEventListener('click', hideNudge);
    }
    function hideNudge() { if (nudgeEl) { nudgeEl.remove(); nudgeEl = null; } }

    return {
      el: root,
      film: film,
      refresh: function () { ROWS.forEach(function (r) { refreshRow(r.n); }); },
      reset: function () {
        ['rows', 'survey', 'participant'].forEach(AOC.store.remove);
        if (AOC.Workbook) AOC.Workbook.eraseAll();
        tiles.forEach(function (t) { flip(t, false); });
        ROWS.forEach(function (r) { refreshRow(r.n); });
        hideNudge();
        AOC.say('The demo has been reset. Every row is locked again.');
      },
      destroy: function () { offKey(); offScroll(); hideNudge(); root.innerHTML = ''; }
    };
  }

  AOC.Tiles = { mount: mount, rows: ROWS };

  U.ready(function () {
    var root = d.querySelector('[data-aoc="tiles"]');
    if (root && !root.hasAttribute('data-aoc-mounted')) {
      root.setAttribute('data-aoc-mounted', '');
      AOC.tiles = mount(root);
    }
  });
})(window, document);
