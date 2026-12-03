/*!
 * The Art of Consent - custom site code
 * aoc-home.js : the homepage.
 *
 * Three scenes are tied to the scroll position, so scrolling plays them like
 * film and scrolling back rewinds them. Nothing moves on its own timetable and
 * the visitor's scrolling is never taken over.
 *
 *   1. hero  - a circle opens from the centre of the page and the words appear
 *              letter by letter as it grows           (work package: "expanding
 *              circle that reveals words as the user scrolls down")
 *   2. how   - a data drawing draws itself, step by step
 *   3. wall  - the twenty tiles gather out of the dark into their five rows
 *              (a real 3D scene; three.js is only downloaded for this section)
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
  var INKS = ['#bf4f2c', '#8f2420', '#e3849b', '#ea8527', '#3b97ad', '#d19c1a'];   // the six feeling colours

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

  /* ------------------------------------------------------------------ *
   * Drawings (built once, shown with or without motion)
   * ------------------------------------------------------------------ */

  /* hero: gold rays running out to small blue stars, after the People-Pleasing tile */
  function buildSky(el) {
    if (!el) return null;
    var rnd = seeded(7);
    var lean = svg('g', { 'class': 'aoc-sky__lean' }, el);       /* moved by the pointer */
    var spin = svg('g', { 'class': 'aoc-sky__spin' }, lean);     /* turns very slowly on its own */
    for (var i = 0; i < 16; i++) {
      var a = (i / 16) * 360 + (rnd() - 0.5) * 9;
      var r0 = 236 + rnd() * 30, r1 = 430 + rnd() * 300;
      var g = svg('g', { transform: 'rotate(' + a.toFixed(2) + ')' }, spin);
      svg('path', { 'class': 'aoc-sky__ray', d: 'M' + r0 + ' -2.6 L' + (r1 - 26) + ' -0.5 L' + (r1 - 26) + ' 0.5 L' + r0 + ' 2.6 Z' }, g);
      var star = svg('g', { 'class': 'aoc-sky__star', transform: 'translate(' + r1 + ' 0) rotate(' + (rnd() * 90).toFixed(1) + ')' }, g);
      var size = 11 + rnd() * 9;
      for (var k = 0; k < 4; k++) {
        svg('line', { x1: -size, y1: 0, x2: size, y2: 0, transform: 'rotate(' + (k * 45 + (rnd() - 0.5) * 12).toFixed(1) + ')' }, star);
      }
      star.style.animationDelay = (-rnd() * 7).toFixed(2) + 's';
    }
    return lean;
  }

  /* how: the sheet, the sixteen-pointed star, its dotted rays and the coloured flower shapes */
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

  /* wall: the plain picture of the tiles, shown where the 3D scene cannot run */
  var WALL = [
    ['art-1', 'hand', 'blue-1', 'info-1'], ['art-2', 'hand', 'blue-2', 'info'], ['art-3', 'hand', 'blue-3', 'info'],
    ['art-4', 'hand', 'blue-4', 'info'], ['art-5', 'hand', 'blue-5', 'info']
  ];
  function buildStill(el) {
    if (!el) return;
    WALL.forEach(function (row) {
      row.forEach(function (name) {
        el.appendChild(U.el('img', '', { src: AOC.config.base + 'img/tiles/' + name + '.webp', alt: '', decoding: 'async', width: '650', height: '920' }));
      });
    });
  }

  /* Split a sentence into letters for the reveal. A hidden copy keeps it readable as one sentence. */
  function splitWords(el) {
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    el.textContent = '';
    el.appendChild(U.el('span', 'aoc-sr', { text: text }));
    var shown = U.el('span', '', { 'aria-hidden': 'true' });
    var chars = [];
    text.split(' ').forEach(function (word, i) {
      if (i) shown.appendChild(d.createTextNode(' '));
      var wEl = U.el('span', 'aoc-word');
      word.split('').forEach(function (ch) {
        var c = U.el('span', 'aoc-char', { text: ch });
        wEl.appendChild(c);
        chars.push(c);
      });
      shown.appendChild(wEl);
    });
    el.appendChild(shown);
    return chars;
  }

  /* ------------------------------------------------------------------ *
   * The 3D scene: twenty tiles drifting in the dark, gathering into rows.
   * Everything is a function of one number (progress 0..1), so it can be
   * scrubbed backwards and forwards by the scroll position.
   * ------------------------------------------------------------------ */
  function wallScene(canvas, onReady) {
    var api = { progress: 0, active: false, ready: false };
    var THREE, renderer, scene, camera, group, cards = [], dust, raf = 0, shown = 0, clock = 0, last = 0;
    var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    var CW = 1, CH = 920 / 650, GAP = 0.2;

    function tileBack(img, colour, line) {
      /* the other side of a card: the same worn outline, in the colour of its stock */
      var c = d.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      var g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = colour;
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-atop';
      g.strokeStyle = line;
      g.lineWidth = c.width * 0.012;
      var m = c.width * 0.075;
      g.strokeRect(m, m, c.width - 2 * m, c.height - 2 * m);
      var t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }

    function build(images) {
      /* see-through, so the film behind the scene shows between the tiles (without a film, the dark page does) */
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(w.devicePixelRatio || 1, 1.75));
      renderer.setClearColor(0x0b0908, 0);
      scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0x0b0908, 9.5, 27);
      camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
      camera.position.set(0, 0, 11);
      var sky = new THREE.HemisphereLight(0xfff2dc, 0x1c140e, 2.3);
      scene.add(sky);
      var lamp = new THREE.DirectionalLight(0xffe2b0, 1.5);
      lamp.position.set(-4, 5, 8);
      scene.add(lamp);
      group = new THREE.Group();
      scene.add(group);

      var tex = {}, backs = {};
      Object.keys(images).forEach(function (name) {
        var t = new THREE.Texture(images[name]);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        t.needsUpdate = true;
        tex[name] = t;
        var kind = name.indexOf('blue') === 0 ? ['#a8cfd0', 'rgba(251,246,232,.9)'] : name === 'hand' ? ['#e8dec8', 'rgba(90,64,30,.35)'] : ['#171412', 'rgba(246,238,221,.75)'];
        backs[name] = tileBack(images[name], kind[0], kind[1]);
      });
      var plane = new THREE.PlaneGeometry(CW, CH);
      var rnd = seeded(11);
      WALL.forEach(function (row, r) {
        row.forEach(function (name, c) {
          var holder = new THREE.Group();
          var front = new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ map: tex[name], alphaTest: 0.5 }));
          var back = new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ map: backs[name], alphaTest: 0.5 }));
          back.rotation.y = Math.PI;
          holder.add(front);
          holder.add(back);
          group.add(holder);
          cards.push({
            o: holder, i: r * 4 + c,
            gx: (c - 1.5) * (CW + GAP), gy: (2 - r) * (CH + GAP),
            sx: (rnd() - 0.5) * 20, sy: (rnd() - 0.5) * 12, sz: -15 + rnd() * 19,
            rx: (rnd() - 0.5) * 5, ry: (rnd() - 0.5) * 7, rz: (rnd() - 0.5) * 3,
            ph: rnd() * 6.28, delay: (r * 0.035 + c * 0.02) + rnd() * 0.05
          });
        });
      });

      /* dust hanging in the lamplight */
      var n = Math.min(w.innerWidth, w.innerHeight) < 700 ? 160 : 340;
      var pos = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { pos[3 * i] = (rnd() - 0.5) * 24; pos[3 * i + 1] = (rnd() - 0.5) * 15; pos[3 * i + 2] = -12 + rnd() * 20; }
      var dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffe6b8, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }));
      scene.add(dust);

      api.ready = true;
      if (onReady) onReady();
      resize();
      if (canvas.clientWidth) draw(0);
      if (api.active) loop();
    }

    function resize() {
      if (!renderer) return;
      var cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (!cw || !ch) return;                               // still hidden
      renderer.setSize(cw, ch, false);
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      /* fit the five rows to the screen: beside the words on a wide screen, above them on a tall one */
      var viewH = 2 * camera.position.z * Math.tan((camera.fov * Math.PI / 180) / 2), viewW = viewH * camera.aspect;
      var gridW = 4 * CW + 3 * GAP, gridH = 5 * CH + 4 * GAP;
      var wide = camera.aspect > 1.15;
      var s = wide ? Math.min(0.8 * viewH / gridH, 0.46 * viewW / gridW) : Math.min(0.56 * viewH / gridH, 0.84 * viewW / gridW);
      group.scale.setScalar(s);
      api.homeX = wide ? viewW * 0.22 : 0;
      api.homeY = wide ? 0 : viewH * 0.17;
    }

    function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10); }

    function draw(dt) {
      clock += dt;
      shown += (api.progress - shown) * Math.min(1, dt * 7 + 0.02);   // a little weight behind the scroll
      var p = shown;
      pointer.x += (pointer.tx - pointer.x) * 0.06; pointer.y += (pointer.ty - pointer.y) * 0.06;
      var settle = ease((p - 0.78) / 0.22);
      group.position.set(api.homeX * ease(p / 0.6), api.homeY * ease(p / 0.6), 0);
      group.rotation.set(pointer.y * 0.09 - 0.1 * settle, pointer.x * 0.16 + (1 - ease(p / 0.7)) * 0.5, 0);
      for (var k = 0; k < cards.length; k++) {
        var c = cards[k];
        var t = ease((p - c.delay) / 0.52);                // from adrift (0) to its place in the rows (1)
        var loose = 1 - t;
        var bob = Math.sin(clock * 0.5 + c.ph), sway = Math.cos(clock * 0.37 + c.ph * 1.7);
        c.o.position.set(
          c.sx * loose + c.gx * t + sway * 0.25 * loose,
          c.sy * loose + c.gy * t + bob * 0.3 * loose + bob * 0.012 * t,
          c.sz * loose + bob * 0.02 * t
        );
        /* once home, each tile turns over once, row by row, like a hand passing along them */
        var flip = ease((p - 0.6 - c.i * 0.0085) / 0.16);
        c.o.rotation.set(c.rx * loose + sway * 0.12 * loose, c.ry * loose + flip * Math.PI * 2 + bob * 0.1 * loose, c.rz * loose);
      }
      dust.rotation.y = clock * 0.012 + p * 0.5;
      dust.position.y = Math.sin(clock * 0.1) * 0.3;
      renderer.render(scene, camera);
    }

    function loop() {
      if (raf || !api.ready) return;
      last = 0;
      raf = w.requestAnimationFrame(function tick(now) {
        raf = 0;
        if (!api.active) return;
        var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
        last = now;
        draw(dt);
        raf = w.requestAnimationFrame(tick);
      });
    }

    api.setActive = function (on) { api.active = on; if (on) loop(); };
    api.resize = resize;
    api.point = function (x, y) { pointer.tx = x; pointer.ty = y; };

    var names = [];
    WALL.forEach(function (row) { row.forEach(function (nm) { if (names.indexOf(nm) < 0) names.push(nm); }); });
    Promise.all([AOC.loadThree(), AOC.needPack('scene')]).then(function (res) {
      THREE = res[0];
      return Promise.all(names.map(function (nm) { return AOC.loadImage('img/tiles/' + nm + '.webp'); }));
    }).then(function (imgs) {
      var images = {};
      names.forEach(function (nm, i) { images[nm] = imgs[i]; });
      build(images);
    }).catch(function () { api.failed = true; if (onReady) onReady(true); });

    return api;
  }

  /* ------------------------------------------------------------------ *
   * Mount
   * ------------------------------------------------------------------ */
  function mount(root) {
    var gsap = w.gsap, ST = w.ScrollTrigger;
    var skySpin = buildSky(root.querySelector('.aoc-hero__sky'));
    var star = buildStar(root.querySelector('.aoc-star'));
    buildStill(root.querySelector('.aoc-wall__still'));

    var live = !!(gsap && ST) && !AOC.reducedMotion() && !AOC.inEditor();
    if (!live) { root.classList.add('aoc-home--still'); return { live: false }; }

    gsap.registerPlugin(ST);
    root.classList.add('aoc-home--live');
    var fine = w.matchMedia('(hover: hover) and (pointer: fine)').matches;

    /* ---- 1. hero ---------------------------------------------------------- */
    var heroTrack = root.querySelector('[data-aoc-track="hero"]');
    var heroStage = heroTrack.querySelector('.aoc-hero__stage');
    var wordsEl = heroTrack.querySelector('[data-aoc-words]');
    var chars = splitWords(wordsEl);
    /* a second, ink-coloured copy of the title that only shows inside the circle (see aoc.css) */
    var head = heroTrack.querySelector('.aoc-hero__head');
    var inkHead = head.cloneNode(true);
    inkHead.classList.add('aoc-hero__head--ink');
    inkHead.setAttribute('aria-hidden', 'true');
    Array.prototype.forEach.call(inkHead.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
    head.parentNode.insertBefore(inkHead, head.nextSibling);
    gsap.set(heroStage, { '--s': 0.4 });
    gsap.set(chars, { opacity: 0 });
    var heroTl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: heroTrack, start: 'top top', end: 'bottom bottom', scrub: 0.8 }
    });
    heroTl
      .to(heroStage, { '--s': 3.7, duration: 0.56, ease: 'power1.in' }, 0)
      .to(heroTrack.querySelector('.aoc-hero__sky'), { scale: 2.5, duration: 0.56, ease: 'power1.in', transformOrigin: '50% 50%' }, 0)
      .to(heroTrack.querySelector('.aoc-hero__cue'), { autoAlpha: 0, duration: 0.05 }, 0.01)
      .to(heroTrack.querySelector('.aoc-hero__note'), { autoAlpha: 0, duration: 0.06 }, 0.04)
      .to([head, inkHead], { autoAlpha: 0, duration: 0.12 }, 0.22)
      .to(chars, { opacity: 1, duration: 0.03, stagger: { each: 0.4 / chars.length } }, 0.4)
      .to({}, { duration: 0.12 }, 0.88);                 // hold on the finished sentence

    /* the sky leans a little towards the pointer */
    if (fine && skySpin) {
      var sx = gsap.quickTo(skySpin, 'x', { duration: 1.2, ease: 'power3' }), sy = gsap.quickTo(skySpin, 'y', { duration: 1.2, ease: 'power3' });
      heroStage.addEventListener('pointermove', function (ev) {
        sx((ev.clientX / w.innerWidth - 0.5) * -46);
        sy((ev.clientY / w.innerHeight - 0.5) * -46);
      });
    }

    /* ---- 2. how ----------------------------------------------------------- */
    var howTrack = root.querySelector('[data-aoc-track="how"]');
    var steps = howTrack.querySelectorAll('.aoc-how__step');
    if (star) {
      var sheetLen = star.sheet.getTotalLength();
      gsap.set(star.sheet, { strokeDasharray: sheetLen, strokeDashoffset: sheetLen });
      star.lines.forEach(function (ln) { gsap.set(ln, { strokeDasharray: 140, strokeDashoffset: 140 }); });
      gsap.set(star.clip, { attr: { r: 70 } });
      gsap.set(star.marks, { scale: 0, transformOrigin: '0% 50%' });
      gsap.set(steps, { autoAlpha: 0, y: 24 });
      gsap.set(steps[0], { autoAlpha: 1, y: 0 });
      var howTl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: howTrack, start: 'top top', end: 'bottom bottom', scrub: 0.8 }
      });
      howTl.to(star.sheet, { strokeDashoffset: 0, duration: 0.1 }, 0.02);
      star.lines.forEach(function (ln, i) { howTl.to(ln, { strokeDashoffset: 0, duration: 0.03 }, 0.09 + i * 0.024); });
      howTl
        .to(steps[0], { autoAlpha: 0, y: -24, duration: 0.04 }, 0.28)
        .to(steps[1], { autoAlpha: 1, y: 0, duration: 0.04 }, 0.31)
        .to(star.clip, { attr: { r: 236 }, duration: 0.13 }, 0.31)
        .to(star.marks, { scale: 1, duration: 0.05, ease: 'back.out(2.2)', stagger: { each: 0.17 / star.marks.length } }, 0.4)
        .to(steps[1], { autoAlpha: 0, y: -24, duration: 0.04 }, 0.6)
        .to(steps[2], { autoAlpha: 1, y: 0, duration: 0.04 }, 0.63)
        .to(star.turn, { rotation: 22.5, scale: 1.1, transformOrigin: '50% 50%', duration: 0.37, ease: 'sine.inOut' }, 0.63);
    }

    /* ---- 3. wall ---------------------------------------------------------- */
    var wallTrack = root.querySelector('[data-aoc-track="wall"]');
    var wallStage = wallTrack.querySelector('.aoc-wall__stage');
    var wallText = wallTrack.querySelector('.aoc-wall__text');
    var canvas = wallTrack.querySelector('.aoc-wall__gl');
    var scene3d = null;
    if (AOC.webglAvailable()) {
      scene3d = wallScene(canvas, function (failed) {
        if (failed) { wallStage.classList.add('is-still'); return; }
        wallStage.classList.add('is-3d');
        scene3d.resize();                                 // the canvas has a size only once it is shown
      });
      if (w.ResizeObserver) new ResizeObserver(function () { scene3d.resize(); }).observe(wallStage);
      if (fine) wallStage.addEventListener('pointermove', function (ev) {
        scene3d.point(ev.clientX / w.innerWidth * 2 - 1, ev.clientY / w.innerHeight * 2 - 1);
      });
      w.addEventListener('resize', function () { scene3d.resize(); });
    } else wallStage.classList.add('is-still');

    /* the dark opens out of the centre of the drawing above */
    function holeAt() {
      var art = howTrack.querySelector('.aoc-star');
      var r = art ? art.getBoundingClientRect() : null;
      var s = howTrack.querySelector('.aoc-how__stage').getBoundingClientRect();
      if (!r || !r.width) return;
      wallStage.style.setProperty('--hx', (r.left - s.left + r.width / 2) + 'px');
      wallStage.style.setProperty('--hy', (r.top - s.top + r.height / 2) + 'px');
    }
    gsap.set(wallStage, { '--hole': 0 });
    gsap.set(wallText, { autoAlpha: 0, y: 30 });
    gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: wallTrack, start: 'top top', end: 'bottom bottom', scrub: 0.6,
        onRefresh: holeAt,
        onUpdate: function (self) { if (scene3d) scene3d.progress = U.clamp((self.progress - 0.1) / 0.84, 0, 1); },
        onToggle: function (self) { if (scene3d) scene3d.setActive(self.isActive); }
      }
    })
      .to(wallStage, { '--hole': 160, duration: 0.22, ease: 'power2.in' }, 0)
      .to(wallText, { autoAlpha: 1, y: 0, duration: 0.1 }, 0.5)
      .to({}, { duration: 0.1 }, 0.9);

    /* ---- the film behind the dark scenes (aoc-film.js) ------------------------
       The Consent Lab's workshop table, from its own photographs: it comes into focus
       behind the title, and the tiles later gather over it. Each film follows the same
       stretch of scrolling as the scene it sits behind. */
    var films = [];
    if (AOC.Film) {
      films.push(AOC.Film.create(heroStage, { scene: 'arrive', track: heroTrack, fill: true }));
      films.push(AOC.Film.create(wallStage, { scene: 'gather', track: wallTrack, fill: true }));
      films.push(AOC.Film.create(root.querySelector('.aoc-lab'), { scene: 'desk' }));
      /* and the shadows of the same leaves cross the sheets of paper in between */
      films.push(AOC.Film.create(heroTrack.querySelector('.aoc-hero__paper'), { scene: 'paper', track: heroTrack, fill: true }));
      films.push(AOC.Film.create(howTrack, { scene: 'paper' }));
      films.push(AOC.Film.create(root.querySelector('.aoc-post'), { scene: 'paper' }));
      /* the brass letter plate drops into place and its heading rises to meet it */
      var post = root.querySelector('.aoc-post');
      if (post) {
        var slot = post.querySelector('.aoc-post__slot'), postHead = post.querySelector('h2');
        AOC.Film.settle(post, function (v) {
          var k = Math.pow(1 - v, 2);
          if (slot) slot.style.transform = k < 0.002 ? '' : 'translate3d(0,' + (-46 * k).toFixed(1) + 'px,0)';
          if (postHead) postHead.style.transform = k < 0.002 ? '' : 'translate3d(0,' + (34 * k).toFixed(1) + 'px,0)';
        }, { rise: 0.5 });
      }
    }

    /* ---- photographs drift at slightly different speeds ---------------------- */
    gsap.utils.toArray(root.querySelectorAll('.aoc-lab__prints li')).forEach(function (li, i) {
      var depth = [0.5, 1, 0.3, 0.8, 0.6][i % 5];
      gsap.fromTo(li, { y: 70 * depth }, {
        y: -70 * depth, ease: 'none',
        scrollTrigger: { trigger: li, start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });
    });

    /* pictures and fonts change the page height; measure again once they are in */
    w.addEventListener('load', function () { ST.refresh(); });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { ST.refresh(); });

    return { live: true, scene: scene3d, films: films.filter(Boolean) };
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
