/*!
 * The Art of Consent - custom site code - the "sun print" edition
 * aoc-home.js : the homepage.
 *
 * Three scenes are tied to the scroll position, so scrolling plays them like
 * film and scrolling back rewinds them. Nothing moves on its own timetable and
 * the visitor's scrolling is never taken over.
 *
 *   1. hero  - a blue disc (the sun, and what it prints) grows from the side of
 *              the page until it fills the window, and the words rise into it
 *              one by one              (work package: "expanding circle that
 *              reveals words as the user scrolls down")
 *   2. how   - a data drawing draws itself while three slips are lifted, one
 *              after another, off a tear-off pad
 *   3. wall  - the twenty tiles are dealt from a deck into a wheel, which turns
 *              as the page is scrolled
 *
 * WITHOUT MOTION the page is a complete, ordinary page: when the visitor
 * prefers reduced motion, when GSAP is missing, or inside the Squarespace
 * editor, every section is simply shown in full.
 *
 * Needs: gsap + ScrollTrigger (loaded before this file).   Mounts on [data-aoc="home"].
 */
(function (w, d) {
  'use strict';

  var AOC = w.AOC, U = AOC.util;
  var SVG = 'http://www.w3.org/2000/svg';
  var INKS = ['#bf4f2c', '#8f2420', '#d9607c', '#e07a1f', '#2f8ba3', '#c48f10'];   // the six feeling colours

  /* a small repeatable random-number maker, so the drawings are the same on every visit */
  function seeded(seed) {
    var s = seed;
    return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  }
  function svg(tag, attrs, parent) {
    var n = d.createElementNS(SVG, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10); }

  /* ------------------------------------------------------------------ *
   * Drawings (built once, shown with or without motion)
   * ------------------------------------------------------------------ */

  /* hero: the three steps typed round the sun like a postmark, and sixteen short rays outside them */
  function buildOrbit(el) {
    if (!el) return null;
    var R = 178, round = 2 * Math.PI * R;
    var defs = svg('defs', {}, el);
    svg('path', { id: 'aoc-orbit-path', d: 'M0 ' + (-R) + ' A' + R + ' ' + R + ' 0 1 1 -0.01 ' + (-R) }, defs);
    var text = svg('text', { 'class': 'aoc-orbit__text' }, el);
    var path = svg('textPath', { href: '#aoc-orbit-path', textLength: round.toFixed(0), lengthAdjust: 'spacing' }, text);
    path.textContent = new Array(5).join('Collect · Draw · Reflect · ');
    for (var i = 0; i < 16; i++) {
      svg('line', { 'class': 'aoc-orbit__tick', x1: 0, y1: -196, x2: 0, y2: i % 4 ? -202 : -208, transform: 'rotate(' + (i * 22.5 + 11.25) + ')' }, el);
    }
    return el;
  }

  /* how: the sixteen-pointed star, its dotted rays and the coloured flower shapes */
  function buildStar(el) {
    if (!el) return null;
    var rnd = seeded(23);
    var defs = svg('defs', {}, el);
    /* a slight wobble so every line looks drawn by hand rather than ruled */
    var f = svg('filter', { id: 'aoc-hand', x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs);
    svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.022', numOctaves: '2', seed: '4', result: 'n' }, f);
    svg('feDisplacementMap', { 'in': 'SourceGraphic', in2: 'n', scale: '3.2' }, f);
    var clip = svg('clipPath', { id: 'aoc-rays-clip' }, defs);
    var clipCircle = svg('circle', { r: '236' }, clip);

    var all = svg('g', { filter: 'url(#aoc-hand)' }, el);
    var sheet = svg('path', { 'class': 'aoc-star__sheet', d: 'M-304 -222 L302 -226 L306 224 L-300 221 Z' }, all);
    var turn = svg('g', { 'class': 'aoc-star__turn' }, all);
    var lines = [];
    [0, 90, 45, 135, 22.5, 112.5, 67.5, 157.5].forEach(function (deg) {       // the order the page teaches
      var len = 60 + rnd() * 7;
      lines.push(svg('line', {
        'class': 'aoc-star__line', x1: -len, y1: 0, x2: len, y2: 0,
        transform: 'rotate(' + (deg + (rnd() - 0.5) * 2.4).toFixed(2) + ')'
      }, turn));
    });
    var rays = svg('g', { 'class': 'aoc-star__rays', 'clip-path': 'url(#aoc-rays-clip)' }, turn);
    var marks = svg('g', { 'class': 'aoc-star__marks' }, turn);
    var GLYPHS = [
      function (g, c) { svg('path', { d: 'M0 0H9M9 -7L21 0L9 7Z', fill: 'none', stroke: c }, g); },             // open triangle
      function (g, c) { svg('path', { d: 'M0 0H9M9 -7L21 0L9 7Z', fill: c, stroke: c }, g); },                  // filled triangle
      function (g, c) { svg('path', { d: 'M0 0H16M8 0L16 -6M8 0L16 6', fill: 'none', stroke: c }, g); },        // small sprig
      function (g, c) { svg('path', { d: 'M0 0H22M6 0L15 -8M6 0L15 8M13 0L22 -7M13 0L22 7', fill: 'none', stroke: c }, g); },
      function (g, c) {                                                                                         // two buds
        svg('path', { d: 'M0 0H8M8 0L16 -6M8 0L16 6', fill: 'none', stroke: c }, g);
        svg('circle', { cx: 18, cy: -7.5, r: 3, fill: c, stroke: 'none' }, g);
        svg('circle', { cx: 18, cy: 7.5, r: 3, fill: c, stroke: 'none' }, g);
      },
      function (g, c) { svg('path', { d: 'M0 0H20M9 0L14 -7M9 0L14 7M20 0L24 -4M20 0L24 4', fill: 'none', stroke: c }, g); }
    ];
    for (var i = 0; i < 16; i++) {
      var a = i * 22.5 + (rnd() - 0.5) * 2;
      svg('line', { 'class': 'aoc-star__ray', x1: 76, y1: 0, x2: 196 + rnd() * 26, y2: 0, transform: 'rotate(' + a.toFixed(2) + ')' }, rays);
      var count = rnd() < 0.42 ? 2 : 1, r = 96 + rnd() * 22;
      for (var k = 0; k < count; k++) {
        var m = svg('g', { 'class': 'aoc-star__mark', transform: 'rotate(' + a.toFixed(2) + ') translate(' + r.toFixed(1) + ' 0)' }, marks);
        var inner = svg('g', {}, m);
        GLYPHS[Math.floor(rnd() * GLYPHS.length)](inner, INKS[Math.floor(rnd() * INKS.length)]);
        r += 40 + rnd() * 14;
      }
    }
    return { sheet: sheet, lines: lines, clip: clipCircle, marks: marks.querySelectorAll('.aoc-star__mark > g'), turn: turn };
  }

  /* wall: twenty cards round a centre, four to a row, with a wider gap between one row and the next */
  var ROWS = [
    ['art-1', 'hand', 'blue-1', 'info-1'], ['art-2', 'hand', 'blue-2', 'info'], ['art-3', 'hand', 'blue-3', 'info'],
    ['art-4', 'hand', 'blue-4', 'info'], ['art-5', 'hand', 'blue-5', 'info']
  ];
  function buildWheel(el) {
    if (!el) return null;
    var rnd = seeded(11);
    var wheel = U.el('div', 'aoc-wheel');
    var hub = U.el('div', 'aoc-wheel__hub', { html: '<b>5 rows</b><span>20 tiles</span>' });
    wheel.appendChild(hub);
    var cards = [];
    ROWS.forEach(function (row, r) {
      row.forEach(function (name, c) {
        var a = r * 72 + (c - 1.5) * 15.2;
        var card = U.el('div', 'aoc-wheel__card');
        card.style.setProperty('--a', a.toFixed(1));
        card.appendChild(U.el('img', '', { src: AOC.config.base + 'img/tiles/' + name + '.webp', alt: '', decoding: 'async', width: '650', height: '920', draggable: 'false' }));
        wheel.appendChild(card);
        cards.push({ el: card, i: r * 4 + c, a: a, home: ((a + 180) % 360 + 360) % 360 - 180, jit: (rnd() - 0.5) * 14, jx: (rnd() - 0.5) * 10, jy: (rnd() - 0.5) * 10 });
      });
    });
    el.appendChild(wheel);
    return { el: wheel, hub: hub, cards: cards, size: 0 };
  }

  /* One frame of the wheel, from one number (p: 0 = a deck in the middle, 1 = dealt and at rest).
     The deck is dealt card by card along each card's own spoke; the table it lies on is seen at a
     slant at first and from more nearly above by the end; once dealt, a ripple runs once round it. */
  function drawWheel(wheel, p, lean) {
    var S = wheel.size || (wheel.size = wheel.el.offsetWidth);
    if (!S) return;
    var R = S * 0.3945;
    var tilt = 58 - 40 * ease(p / 0.85);
    var spin = -44 + 104 * p + lean * 5;
    wheel.el.style.transform = 'rotateX(' + tilt.toFixed(2) + 'deg) rotateZ(' + spin.toFixed(2) + 'deg)';
    wheel.hub.style.transform = 'rotate(' + (-spin).toFixed(2) + 'deg)';
    wheel.hub.style.opacity = ease((p - 0.4) / 0.22).toFixed(3);
    var ripple = (p - 0.66) / 0.25 * 27 - 3.5;
    for (var k = 0; k < wheel.cards.length; k++) {
      var c = wheel.cards[k];
      var t = ease((p - 0.05 - c.i * 0.0215) / 0.24);          // 0 = in the deck, 1 = in its place
      var loose = 1 - t;
      var bump = Math.max(0, 1 - Math.abs(ripple - c.i) / 3.2);
      bump = bump * bump * (3 - 2 * bump);
      var z = (20 - c.i) * 1.5 * loose + c.i * 0.3 + Math.sin(Math.PI * t) * 46 + bump * 58;
      c.el.style.transform =
        'rotate(' + c.a.toFixed(2) + 'deg) translate3d(' + (c.jx * loose).toFixed(1) + 'px,' + (-(R + bump * S * 0.02) * t + c.jy * loose).toFixed(1) + 'px,' + z.toFixed(1) + 'px) ' +
        'rotate(' + ((c.jit - c.home) * loose).toFixed(2) + 'deg)';
    }
  }

  /* Split a sentence into words for the reveal. A hidden copy keeps it readable as one sentence.
     A word inside <em> is the one that is underlined at the end. */
  function splitWords(el) {
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    var parts = [];
    Array.prototype.forEach.call(el.childNodes, function (node) {
      var mark = node.nodeType === 1 && node.tagName === 'EM';
      (node.textContent || '').split(/\s+/).forEach(function (word) { if (word) parts.push({ word: word, mark: mark }); });
    });
    el.textContent = '';
    el.appendChild(U.el('span', 'aoc-sr', { text: text }));
    var shown = U.el('span', '', { 'aria-hidden': 'true' });
    var inners = [], marks = [];
    parts.forEach(function (part, i) {
      if (i) shown.appendChild(d.createTextNode(' '));
      var wEl = U.el('span', 'aoc-word' + (part.mark ? ' aoc-word--mark' : ''));
      var inner = U.el('span', 'aoc-word__in', { text: part.word });
      wEl.appendChild(inner);
      shown.appendChild(wEl);
      inners.push(inner);
      if (part.mark) marks.push(wEl);
    });
    el.appendChild(shown);
    return { inners: inners, marks: marks };
  }

  /* ------------------------------------------------------------------ *
   * Mount
   * ------------------------------------------------------------------ */
  function mount(root) {
    var gsap = w.gsap, ST = w.ScrollTrigger;
    buildOrbit(root.querySelector('.aoc-hero__orbit'));
    var star = buildStar(root.querySelector('.aoc-star'));
    var wheel = buildWheel(root.querySelector('.aoc-wall__wheel'));

    var live = !!(gsap && ST) && !AOC.reducedMotion() && !AOC.inEditor();
    if (!live) { root.classList.add('aoc-home--still'); return { live: false }; }

    gsap.registerPlugin(ST);
    root.classList.add('aoc-home--live');
    var fine = w.matchMedia('(hover: hover) and (pointer: fine)').matches;
    function upright() { return w.innerWidth / w.innerHeight < 0.9; }        // the same test as the styles ("max-aspect-ratio: 9/10")

    /* ---- 1. hero ---------------------------------------------------------- */
    var heroTrack = root.querySelector('[data-aoc-track="hero"]');
    var heroStage = heroTrack.querySelector('.aoc-hero__stage');
    var sun = heroTrack.querySelector('.aoc-hero__sun');
    var words = splitWords(heroTrack.querySelector('[data-aoc-words]'));
    /* Where everything starts is written in the styles (the disc's size and place, each word waiting
       below its line, the underline not yet drawn), so the scene can be measured again whenever the
       window changes size and still begin from the right place. */
    gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: heroTrack, start: 'top top', end: 'bottom bottom', scrub: 0.8, invalidateOnRefresh: true }
    })
      /* the disc grows from where it rests beside the title until it is the whole window */
      .fromTo(heroStage, { '--r': function () { return upright() ? 30 : 25; } }, { '--r': 215, duration: 0.56, ease: 'power2.in' }, 0)
      .fromTo(heroStage,
        { '--cx': function () { return upright() ? 50 : 72; }, '--cy': function () { return upright() ? 71 : 54; } },
        { '--cx': 50, '--cy': 50, duration: 0.5, ease: 'sine.inOut' }, 0)
      .fromTo(heroStage, { '--turn': 0 }, { '--turn': 150, duration: 0.56 }, 0)
      .to(heroTrack.querySelector('.aoc-hero__cue'), { autoAlpha: 0, duration: 0.04 }, 0.01)
      .to(heroTrack.querySelector('.aoc-hero__head'), { autoAlpha: 0, y: -70, duration: 0.12, ease: 'power1.in' }, 0.08)
      .to(heroTrack.querySelector('.aoc-hero__orbit'), { autoAlpha: 0, duration: 0.1 }, 0.28)
      /* each word rises from behind its own baseline; then the marked word is underlined */
      .to(words.inners, { '--rise': 0, duration: 0.08, ease: 'power3.out', stagger: { each: 0.26 / words.inners.length } }, 0.5)
      .to(words.marks, { '--mark': 1, duration: 0.06, ease: 'power1.inOut' }, 0.86)
      .to({}, { duration: 0.08 }, 0.92);                 // hold on the finished sentence

    /* ---- 2. how ----------------------------------------------------------- */
    var howTrack = root.querySelector('[data-aoc-track="how"]');
    var steps = howTrack.querySelectorAll('.aoc-how__step');
    if (star) {
      var sheetLen = star.sheet.getTotalLength();
      gsap.set(star.sheet, { strokeDasharray: sheetLen, strokeDashoffset: sheetLen });
      star.lines.forEach(function (ln) { gsap.set(ln, { strokeDasharray: 140, strokeDashoffset: 140 }); });
      gsap.set(star.clip, { attr: { r: 70 } });
      gsap.set(star.marks, { scale: 1.9, opacity: 0, transformOrigin: '0% 50%' });
      /* the pad: each slip lies a little lower than the one above it */
      gsap.set(steps[1], { y: 10, scale: 0.975 });
      gsap.set(steps[2], { y: 20, scale: 0.95 });
      var howTl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: howTrack, start: 'top top', end: 'bottom bottom', scrub: 0.8 }
      });
      howTl.to(star.sheet, { strokeDashoffset: 0, duration: 0.1 }, 0.02);
      star.lines.forEach(function (ln, i) { howTl.to(ln, { strokeDashoffset: 0, duration: 0.03 }, 0.09 + i * 0.024); });
      howTl
        /* the first slip is lifted by its bottom edge, up and away */
        .to(steps[0], { rotationX: 100, y: -14, duration: 0.075, ease: 'power1.in' }, 0.25)
        .to(steps[0], { autoAlpha: 0, duration: 0.03 }, 0.295)
        .to(steps[1], { y: 0, scale: 1, duration: 0.05 }, 0.28)
        .to(steps[2], { y: 10, scale: 0.975, duration: 0.05 }, 0.28)
        .to(star.clip, { attr: { r: 236 }, duration: 0.13 }, 0.31)
        /* each shape is stamped on to its line */
        .to(star.marks, { scale: 1, opacity: 1, duration: 0.035, ease: 'power2.out', stagger: { each: 0.17 / star.marks.length } }, 0.4)
        .to(steps[1], { rotationX: 100, y: -14, duration: 0.075, ease: 'power1.in' }, 0.57)
        .to(steps[1], { autoAlpha: 0, duration: 0.03 }, 0.615)
        .to(steps[2], { y: 0, scale: 1, duration: 0.05 }, 0.6)
        .to(star.turn, { rotation: 22.5, scale: 1.08, transformOrigin: '50% 50%', duration: 0.35, ease: 'sine.inOut' }, 0.63)
        .to(howTrack.querySelector('.aoc-how__art'), { rotation: -2.6, duration: 0.35, ease: 'sine.inOut' }, 0.63);
    }

    /* ---- 3. wall ---------------------------------------------------------- */
    var wallTrack = root.querySelector('[data-aoc-track="wall"]');
    var wallStage = wallTrack.querySelector('.aoc-wall__stage');
    var wallText = wallTrack.querySelector('.aoc-wall__text');
    var at = { p: 0, lean: 0 };
    function turnWheel() { if (wheel) drawWheel(wheel, at.p, at.lean); }
    function measureWheel() { if (wheel) { wheel.size = 0; turnWheel(); } }
    gsap.set(wallText, { autoAlpha: 0, y: 30 });
    gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: wallTrack, start: 'top 60%', end: 'bottom bottom', scrub: 0.7, onRefresh: measureWheel }
    })
      .to(at, { p: 1, duration: 1, onUpdate: turnWheel }, 0)
      .to(wallText, { autoAlpha: 1, y: 0, duration: 0.1 }, 0.2);
    if (w.ResizeObserver && wheel) new w.ResizeObserver(measureWheel).observe(wheel.el);
    if (fine && wheel) {
      var leanTo = gsap.quickTo(at, 'lean', { duration: 0.9, ease: 'power3', onUpdate: turnWheel });
      wallStage.addEventListener('pointermove', function (ev) { leanTo(ev.clientX / w.innerWidth * 2 - 1); });
    }
    turnWheel();

    /* ---- the film behind the scenes (aoc-film.js) -------------------------------
       Inside the sun: the Consent Lab's workshop table as a sun print, coming into focus as
       the disc grows. Behind the wheel: blue paper with leaves lying across it. Over each
       sheet of paper (and the red one at the end): the shadows of the same leaves. */
    var films = [];
    if (AOC.Film) {
      films.push(AOC.Film.create(sun, { scene: 'sunprint', track: heroTrack, fill: true }));
      films.push(AOC.Film.create(heroStage, { scene: 'paper', track: heroTrack, fill: true }));
      films.push(AOC.Film.create(howTrack, { scene: 'paper' }));
      films.push(AOC.Film.create(wallStage, { scene: 'table', track: wallTrack, fill: true }));
      films.push(AOC.Film.create(root.querySelector('.aoc-lab'), { scene: 'paper' }));
      films.push(AOC.Film.create(root.querySelector('.aoc-post'), { scene: 'paper' }));

      /* each photograph arrives as a blue sun print and develops into the photograph */
      Array.prototype.forEach.call(root.querySelectorAll('.aoc-lab__prints li'), function (li) {
        AOC.Film.settle(li, function (v) { li.style.setProperty('--dev', U.smoothstep(0.25, 1, v).toFixed(3)); }, { rise: 0.62 });
      });
      /* the postcard slides on to the red sheet and comes to rest */
      var post = root.querySelector('.aoc-post'), card = post && post.querySelector('.aoc-post__card');
      if (card) {
        AOC.Film.settle(post, function (v) {
          var k = Math.pow(1 - v, 2);
          card.style.transform = k < 0.002 ? '' : 'translate3d(' + (-44 * k).toFixed(2) + 'vw,' + (26 * k).toFixed(1) + 'px,0) rotate(' + (-18 * k).toFixed(2) + 'deg)';
        }, { rise: 0.6 });
      }
    }

    /* ---- photographs drift at slightly different speeds ---------------------- */
    gsap.utils.toArray(root.querySelectorAll('.aoc-lab__prints li')).forEach(function (li, i) {
      var depth = [0.5, 1, 0.3, 0.8, 0.6][i % 5];
      gsap.fromTo(li, { y: 46 * depth }, {
        y: -46 * depth, ease: 'none',
        scrollTrigger: { trigger: li, start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });
    });

    /* pictures and fonts change the page height; measure again once they are in */
    w.addEventListener('load', function () { ST.refresh(); });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { ST.refresh(); });

    return { live: true, wheel: wheel, films: films.filter(Boolean) };
  }

  AOC.Home = { mount: mount };

  U.ready(function () {
    var root = d.querySelector('[data-aoc="home"]');
    if (root && !root.hasAttribute('data-aoc-mounted')) {
      root.setAttribute('data-aoc-mounted', '');
      AOC.home = mount(root);
    }
  });
})(window, document);
