/*!
 * The Art of Consent - custom site code
 * aoc-book.js : a book whose pages turn like paper.
 *
 * HOW IT WORKS (plain English)
 * ----------------------------
 * The book is a small 3D scene: a desk, a cloth-bound cover and one sheet of
 * paper per page. The viewer looks straight down at it, so a page at rest is
 * a flat, sharp, readable rectangle that fills the screen.
 *
 * A sheet is never rotated like a stiff board. It BENDS: when the bottom
 * corner is picked up, the paper folds along a line and curls over that line
 * (a roll with a radius, then a flatter tail). Paper cannot stretch, so the
 * corner is kept within reach of both ends of the spine at all times. The
 * same model drives three things:
 *   - hover   : the corner lifts a little, as an invitation
 *   - drag    : the corner follows the finger / mouse
 *   - click   : an invisible "hand" carries the corner across on a natural
 *               path. Height, timing and curl vary slightly every turn, and
 *               the tail of the page lags behind and settles last.
 *
 * Two layouts:
 *   'single' : one page of the document fills the screen (default). Every
 *              page is the front of its own sheet; the back is blank paper
 *              with a faint show-through.
 *   'spread' : the open book, two pages side by side (printed both sides).
 *
 * Accessibility: real <button>s on the corners and in the bar, arrow keys,
 * a live region announcing the page, a text version of every page, and no
 * movement at all when the visitor prefers reduced motion.
 *
 * Usage:
 *   var book = AOC.Book.create(element, { title: '...', pages: [...] });
 *   book.on('page', function (index) { ... });
 */
(function (w, d) {
  'use strict';

  var AOC = w.AOC;
  var U = AOC.util;
  var PI = Math.PI;

  /* ---- fixed measurements (1 unit = the height of a page) ---------------- */
  var H = 1;
  var NX = 64, NY = 44;            // grid of each sheet (how finely it can bend)
  var EPS = 0.0012;                // gap between stacked sheets
  var BOARD_T = 0.014;             // cover board thickness
  var BOARD_OVER = 0.022;          // how far the cover shows beyond the paper
  var FOV = 26;                    // camera angle (narrow = little distortion)
  var PAPER = 0xe9dcc4;

  /* ---- feel of the paper (tune here) -------------------------------------- */
  var ROLL = 0.8;                  // how much of a lifted flap is curved (0..1)
  var HINGE = 0.03;                // curl radius left when the fold reaches the spine
  var ROOM = 0.5;                  // how fast the curl tightens as the fold nears the spine
  var LIFT_DRAG = 0.34;            // how high a dragged corner is carried
  var LAG = 0.085;                 // how much the tail of the page trails behind
  var ICONS = {
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" /></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5" /></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>',
    text: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9" /></svg>',
    single: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="6" width="14" height="12" rx="1" /></svg>',
    spread: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5v11M3.5 6h8.5v12H3.5zM12 6h8.5v12H12z" /></svg>',
    soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3.5L12 18V6L7.5 10zM15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10" /></svg>',
    soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3.5L12 18V6L7.5 10zM16 9.5l5 5M21 9.5l-5 5" /></svg>',
    full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15" /></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5M6.5 10v9h11v-9M10 19v-5h4v5" /></svg>'
  };

  function create(root, options) {
    var o = Object.assign({
      title: '',
      pages: [],                 // [{ src, small, verso, title, text }]
      aspect: 11 / 8.5,          // page width / height
      mode: 'single',
      startPage: 0,
      closable: false,
      pack: null,                // image pack name for file:// use
      hint: true,
      toolbar: true,
      label: null,
      allowSpread: true,         // offer the two-page layout
      cornerSize: [0.2, 0.27],   // how much of the page (width, height) each corner button covers
      extraBottom: 0,            // extra space (px) to keep free under the page, e.g. for a toolbar
      homeUrl: null,             // when set, a "Home" link is shown at the top left
      homeLabel: 'Home',
      headingLevel: 2            // the title is a heading: 1 when the book is the whole page, 2 when it opens over another page
    }, options || {});

    var api = AOC.Emitter({ el: root, options: o });
    var W = o.aspect;
    var DIAG = Math.sqrt(W * W + H * H);
    var N = o.pages.length;
    var reduced = AOC.reducedMotion();
    var mode = o.mode === 'spread' ? 'spread' : 'single';
    var pos = 0;                 // how many sheets have been turned to the left
    var destroyed = false;
    var soundOn = false;
    var useGL = AOC.webglAvailable();

    /* ====================================================================
     * 1. Markup (works on its own; the 3D scene is layered underneath it)
     * ==================================================================== */
    root.classList.add('aoc-book', 'is-loading');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-roledescription', 'book');
    root.setAttribute('aria-label', o.label || o.title || 'Book');
    if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');

    var canvas = U.el('canvas', 'aoc-book__stage', { 'aria-hidden': 'true' });
    var flat = U.el('div', 'aoc-book__flat', { hidden: '' });
    var flatImg = U.el('img', 'aoc-book__flat-img', { alt: '' });
    flat.appendChild(flatImg);
    var vignette = U.el('div', 'aoc-book__vignette', { 'aria-hidden': 'true' });
    var overlay = U.el('div', 'aoc-book__overlay');
    /* The corners are for a mouse or a finger. The keyboard and screen readers use the two
       buttons in the bar under the page, which do the same thing, so the corners keep out of
       their way: otherwise every book would offer "Previous page" and "Next page" twice. */
    var cornerPrev = U.el('button', 'aoc-book__corner aoc-book__corner--prev', { type: 'button', tabindex: '-1', 'aria-hidden': 'true' });
    var cornerNext = U.el('button', 'aoc-book__corner aoc-book__corner--next', { type: 'button', tabindex: '-1', 'aria-hidden': 'true' });

    var top = U.el('div', 'aoc-book__top');
    var titleEl = U.el(o.headingLevel === 1 ? 'h1' : 'h2', 'aoc-book__title', { text: o.title });
    var tools = U.el('div', 'aoc-book__tools');
    function toolButton(key, label, icon) {
      var b = U.el('button', 'aoc-book__tool aoc-book__tool--' + key, { type: 'button', 'aria-label': label, title: label, html: icon });
      tools.appendChild(b);
      return b;
    }
    var btnText = toolButton('text', 'Read this page as text', ICONS.text);
    var btnView = toolButton('view', 'Show two pages side by side', ICONS.spread);
    var btnSound = toolButton('sound', 'Turn page sounds on', ICONS.soundOff);
    btnSound.setAttribute('aria-pressed', 'false');
    var btnFull = toolButton('full', 'Fill the screen', ICONS.full);
    var btnClose = toolButton('close', 'Close the book', ICONS.close + '<span>Close</span>');
    if (!o.closable) btnClose.hidden = true;
    if (!d.fullscreenEnabled) btnFull.hidden = true;
    if (!o.allowSpread) btnView.hidden = true;
    var lead = U.el('div', 'aoc-book__lead');
    if (o.homeUrl) {
      lead.appendChild(U.el('a', 'aoc-book__home', { href: o.homeUrl, html: ICONS.home + '<span>' + U.escapeHtml(o.homeLabel) + '</span>' }));
    }
    lead.appendChild(titleEl);
    top.appendChild(lead);
    top.appendChild(tools);

    var bar = U.el('div', 'aoc-book__bar');
    var btnPrev = U.el('button', 'aoc-book__step', { type: 'button', 'aria-label': 'Previous page', html: ICONS.prev });
    var btnNext = U.el('button', 'aoc-book__step', { type: 'button', 'aria-label': 'Next page', html: ICONS.next });
    var counter = U.el('p', 'aoc-book__count');
    /* One small mark for every page, under the count: the tall yellow one is where you are, and a
       press on any of them goes straight to that page. They are a shortcut for a mouse or a finger;
       the keyboard and screen readers already have the two buttons and the count. */
    var ticks = U.el('ol', 'aoc-book__ticks', { 'aria-hidden': 'true' });
    var tickButtons = o.pages.map(function (pg, i) {
      var li = U.el('li');
      var b = U.el('button', 'aoc-book__tick', { type: 'button', tabindex: '-1', title: 'Page ' + (i + 1) });
      U.onTap(b, function () { goTo(i); });
      li.appendChild(b);
      ticks.appendChild(li);
      return b;
    });
    var place = U.el('div', 'aoc-book__place');
    place.appendChild(counter);
    place.appendChild(ticks);
    bar.appendChild(btnPrev);
    bar.appendChild(place);
    bar.appendChild(btnNext);

    var hint = U.el('p', 'aoc-book__hint', { text: 'Turn the page from its bottom corner — click it, or drag it across.' });
    var live = U.el('div', 'aoc-sr', { 'aria-live': 'polite', 'aria-atomic': 'true' });
    var rotate = U.el('p', 'aoc-book__rotate', { text: 'Pinch with two fingers to zoom in on the page.' });

    var textPanel = U.el('section', 'aoc-book__text', { hidden: '', 'aria-label': 'Text of this page' });
    var textInner = U.el('div', 'aoc-book__text-inner');
    var textClose = U.el('button', 'aoc-book__text-close', { type: 'button', text: 'Back to the book' });
    textPanel.appendChild(textInner);
    textPanel.appendChild(textClose);

    [canvas, flat, vignette, top, overlay, cornerPrev, cornerNext, bar, hint, rotate, live, textPanel].forEach(function (n) {
      root.appendChild(n);
    });
    if (!o.toolbar) top.hidden = true;
    if (reduced || !useGL) hint.textContent = 'Click the bottom corner of the page to turn it, or use the arrow keys.';
    if (!o.hint) hint.hidden = true;

    /* ====================================================================
     * 2. Which document page is on which side of which sheet
     * ==================================================================== */
    function leafCount() { return mode === 'single' ? N : Math.ceil(N / 2); }
    function maxPos() { return mode === 'single' ? N - 1 : Math.floor(N / 2); }
    function frontPage(i) { return mode === 'single' ? i : 2 * i; }
    function backPage(i) { return mode === 'single' ? -1 : (2 * i + 1 < N ? 2 * i + 1 : -1); }
    /* pages on show for a given position: [left, right] (-1 = none) */
    function pagesAt(p) {
      if (mode === 'single') return [-1, p];
      return [p > 0 ? 2 * p - 1 : -1, 2 * p < N ? 2 * p : -1];
    }
    function posForPage(page) { return mode === 'single' ? page : Math.ceil(page / 2); }
    function currentPage() {
      var v = pagesAt(targetPos());
      return v[1] >= 0 ? v[1] : v[0];
    }

    /* ====================================================================
     * 3. The 3D scene
     * ==================================================================== */
    var THREE, renderer, scene, camera, keyLight;
    var leaves = [];
    var turns = [];                  // sheets currently in the air
    var vw = 1, vh = 1, ppu = 1, camD = 3, camX = 0, camY = 0;
    var placeholderTex, texCache = {};
    var restU, restV, uvFront, uvBack, colorAttr, indexAttr;
    var needsRender = true, rafId = 0, lastT = 0;
    var manualClock = false, manualNow = 0, holdRender = false;
    function clock() { return manualClock ? manualNow : performance.now(); }
    var bookGroup;

    function texture(path) {
      if (!texCache[path]) {
        texCache[path] = AOC.loadImage(path).then(function (img) {
          var t = new THREE.Texture(img);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          t.needsUpdate = true;
          return t;
        });
      }
      return texCache[path];
    }

    function clothTexture() {
      var c = d.createElement('canvas');
      c.width = c.height = 256;
      var g = c.getContext('2d');
      g.fillStyle = '#b3301c';                    // post-box red book cloth
      g.fillRect(0, 0, 256, 256);
      for (var i = 0; i < 9000; i++) {            // woven-cloth speckle
        var x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * 0.09;
        g.fillStyle = 'rgba(255,214,190,' + a + ')';
        g.fillRect(x, y, Math.random() < 0.5 ? 2 : 1, 1);
        g.fillStyle = 'rgba(0,0,0,' + a * 1.6 + ')';
        g.fillRect(256 - x, y, 1, Math.random() < 0.5 ? 2 : 1);
      }
      var t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(5, 4);
      return t;
    }

    function softShadowTexture() {
      var c = d.createElement('canvas');
      c.width = 256; c.height = 128;
      var g = c.getContext('2d');
      /* draw the box off-canvas and keep only its blurred shadow (works in every browser) */
      g.shadowColor = 'rgba(0,0,0,0.95)';
      g.shadowBlur = 26;
      g.shadowOffsetX = 600;
      g.fillStyle = '#000';
      g.fillRect(34 - 600, 26, 188, 76);
      return new THREE.CanvasTexture(c);
    }

    function buildScene() {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(w.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x0b2040, 1);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.VSMShadowMap;      // soft-edged shadows, like a window on an overcast day

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 30);

      /* daylight: soft and cool from above the table (z is "up" here), a brighter window to the upper left */
      var sky = new THREE.HemisphereLight(0xf6f9ff, 0x2a3f63, 1.78);
      sky.position.set(0, 0, 1);
      scene.add(sky);
      keyLight = new THREE.DirectionalLight(0xfffaf0, 1.55);
      keyLight.position.set(-2.4, 2.0, 4.6);
      keyLight.castShadow = true;
      var small = Math.min(vw, vh) < 700;
      keyLight.shadow.mapSize.set(small ? 512 : 1024, small ? 512 : 1024);
      keyLight.shadow.radius = 5;
      keyLight.shadow.blurSamples = 16;
      var sc = keyLight.shadow.camera;
      sc.left = -2.9; sc.right = 2.9; sc.top = 2.0; sc.bottom = -2.0; sc.near = 0.5; sc.far = 12;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.004;
      scene.add(keyLight);
      scene.add(keyLight.target);

      placeholderTex = new THREE.DataTexture(new Uint8Array([233, 220, 196, 255]), 1, 1);
      placeholderTex.colorSpace = THREE.SRGBColorSpace;
      placeholderTex.needsUpdate = true;

      /* the table: covered in blue book cloth (a drawn texture that repeats without a seam) */
      var deskMat = new THREE.MeshLambertMaterial({ color: 0x163a69, map: placeholderTex });
      var desk = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), deskMat);
      desk.position.set(0, 0, -0.002);
      desk.receiveShadow = true;
      scene.add(desk);
      texture(small ? AOC.lighter('img/table/cloth-s.webp', 'img/table/cloth.webp') : 'img/table/cloth.webp').then(function (t) {
        if (destroyed) return;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(8.4, 6);
        t.needsUpdate = true;
        deskMat.map = t;
        deskMat.color.setHex(0xdfe7f6);
        invalidate();
      }).catch(function () {});

      /* the bound book: two cover boards, a spine and the paste-down papers */
      bookGroup = new THREE.Group();
      scene.add(bookGroup);
      var cloth = new THREE.MeshLambertMaterial({ map: clothTexture() });
      var bw = W + BOARD_OVER, bh = H + 2 * BOARD_OVER;
      [-1, 1].forEach(function (side) {
        var board = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, BOARD_T), cloth);
        board.position.set(side * (bw / 2 + 0.004), 0, BOARD_T / 2);
        board.castShadow = true;
        board.receiveShadow = true;
        bookGroup.add(board);
        var pasteGeo = new THREE.PlaneGeometry(W - 0.004, H - 0.004, 32, 1);
        var pp = pasteGeo.attributes.position, pc = new Float32Array(pp.count * 3);
        for (var q = 0; q < pp.count; q++) {
          /* distance from the spine, whichever side this board is on */
          var du = side > 0 ? pp.getX(q) + (W - 0.004) / 2 : (W - 0.004) / 2 - pp.getX(q);
          var sh = (1 - 0.46 * Math.exp(-du / 0.05) - 0.1 * Math.exp(-du / 0.22)) * 0.9;
          pc[3 * q] = sh; pc[3 * q + 1] = sh * 0.985; pc[3 * q + 2] = sh * 0.965;
        }
        pasteGeo.setAttribute('color', new THREE.BufferAttribute(pc, 3));
        var paste = new THREE.Mesh(pasteGeo, new THREE.MeshLambertMaterial({ map: placeholderTex, vertexColors: true }));
        paste.position.set(side * (W / 2 + 0.002), 0, BOARD_T + 0.0005);
        paste.receiveShadow = true;
        bookGroup.add(paste);
        paste.userData.side = side;
        if (o.pages[0] && o.pages[0].verso) {
          texture(o.pages[Math.min(1, N - 1)].verso).then(function (t) {
            if (destroyed) return;
            paste.material.map = t;
            invalidate();
          }).catch(function () {});
        }
      });
      var spine = new THREE.Mesh(new THREE.BoxGeometry(0.03, bh, BOARD_T * 0.9), cloth);
      spine.position.set(0, 0, BOARD_T * 0.45);
      bookGroup.add(spine);

      var under = new THREE.Mesh(
        new THREE.PlaneGeometry((2 * bw) * 1.36, bh * 1.7),
        new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, opacity: 0.62, depthWrite: false })
      );
      under.position.set(0.05, -0.04, 0);
      bookGroup.add(under);

      buildGrid();
      buildLeaves();
    }

    /* The grid every sheet shares: where each point sits on the flat page. */
    function buildGrid() {
      var vn = (NX + 1) * (NY + 1);
      restU = new Float32Array(vn);
      restV = new Float32Array(vn);
      var uvF = new Float32Array(vn * 2), uvB = new Float32Array(vn * 2), col = new Float32Array(vn * 3);
      var k = 0;
      for (var j = 0; j <= NY; j++) {
        for (var i = 0; i <= NX; i++, k++) {
          var fu = i / NX, fv = j / NY;
          restU[k] = fu * W;
          restV[k] = (fv - 0.5) * H;
          uvF[2 * k] = fu; uvF[2 * k + 1] = fv;
          uvB[2 * k] = 1 - fu; uvB[2 * k + 1] = fv;
          /* shading drawn into the sheet itself: the gutter falls into shadow
             towards the spine, and the very edge of old paper is a touch darker */
          var gutter = 1 - 0.46 * Math.exp(-restU[k] / 0.05) - 0.1 * Math.exp(-restU[k] / 0.22);
          var edge = (i === NX || j === 0 || j === NY) ? 0.94 : 1;
          var c = gutter * edge;
          col[3 * k] = c; col[3 * k + 1] = c * 0.985; col[3 * k + 2] = c * 0.965;
        }
      }
      var idx = [];
      for (var y = 0; y < NY; y++) {
        for (var x = 0; x < NX; x++) {
          var a = y * (NX + 1) + x, b = a + 1, c2 = a + NX + 1, e = c2 + 1;
          idx.push(a, b, c2, b, e, c2);
        }
      }
      uvFront = new THREE.BufferAttribute(uvF, 2);
      uvBack = new THREE.BufferAttribute(uvB, 2);
      colorAttr = new THREE.BufferAttribute(col, 3);
      indexAttr = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    }

    function disposeLeaves() {
      leaves.forEach(function (lf) {
        bookGroup.remove(lf.meshF);
        bookGroup.remove(lf.meshB);
        lf.geomF.dispose(); lf.geomB.dispose(); lf.matF.dispose(); lf.matB.dispose();
      });
      leaves = [];
      turns = [];
    }

    function buildLeaves() {
      disposeLeaves();
      var L = leafCount();
      var vn = (NX + 1) * (NY + 1);
      for (var i = 0; i < L; i++) {
        var posAttr = new THREE.BufferAttribute(new Float32Array(vn * 3), 3);
        posAttr.setUsage(THREE.DynamicDrawUsage);
        var norAttr = new THREE.BufferAttribute(new Float32Array(vn * 3), 3);
        norAttr.setUsage(THREE.DynamicDrawUsage);
        var geomF = new THREE.BufferGeometry(), geomB = new THREE.BufferGeometry();
        [geomF, geomB].forEach(function (g) {
          g.setAttribute('position', posAttr);
          g.setAttribute('normal', norAttr);
          g.setAttribute('color', colorAttr);
          g.setIndex(indexAttr);
        });
        geomF.setAttribute('uv', uvFront);
        geomB.setAttribute('uv', uvBack);
        var matF = new THREE.MeshLambertMaterial({ map: placeholderTex, vertexColors: true, side: THREE.FrontSide });
        matF.shadowSide = THREE.DoubleSide;
        var matB = new THREE.MeshLambertMaterial({ map: placeholderTex, vertexColors: true, side: THREE.BackSide });
        var meshF = new THREE.Mesh(geomF, matF), meshB = new THREE.Mesh(geomB, matB);
        meshF.castShadow = true;
        meshF.receiveShadow = meshB.receiveShadow = true;
        meshF.frustumCulled = meshB.frustumCulled = false;
        bookGroup.add(meshF);
        bookGroup.add(meshB);
        var leaf = {
          i: i, pos: posAttr, nor: norAttr, geomF: geomF, geomB: geomB, matF: matF, matB: matB, meshF: meshF, meshB: meshB,
          /* real sheets never sit perfectly square on one another */
          jx: i === 0 ? 0 : U.rand(-0.0035, 0.0035), jy: i === 0 ? 0 : U.rand(-0.0025, 0.0025),
          side: i < pos ? 'L' : 'R', front: frontPage(i), back: backPage(i), level: {}
        };
        leaves.push(leaf);
        setFlat(leaf);
      }
      refreshTextures();
    }

    function restZ(leaf, side) {
      var L = leafCount();
      return BOARD_T + 0.001 + (side === 'R' ? (L - leaf.i) : (leaf.i + 1)) * EPS;
    }

    function setFlat(leaf) {
      var p = leaf.pos.array, n = leaf.nor.array, s = leaf.side === 'R' ? 1 : -1;
      for (var k = 0, vn = restU.length; k < vn; k++) {
        p[3 * k] = s * restU[k]; p[3 * k + 1] = restV[k]; p[3 * k + 2] = 0;
        n[3 * k] = 0; n[3 * k + 1] = 0; n[3 * k + 2] = s;
      }
      leaf.pos.needsUpdate = true;
      leaf.nor.needsUpdate = true;
      var z = restZ(leaf, leaf.side);
      leaf.meshF.position.set(leaf.jx, leaf.jy, z);
      leaf.meshB.position.set(leaf.jx, leaf.jy, z);
    }

    /* Sharp images for the pages on show and their neighbours, light ones for the rest. */
    function refreshTextures() {
      if (!renderer) return;
      var p = targetPos();
      leaves.forEach(function (leaf) {
        var near = Math.abs(leaf.i - p) <= 1 || Math.abs(leaf.i - (p - 1)) <= 1;
        setLeafTexture(leaf, 'F', leaf.front, near);
        setLeafTexture(leaf, 'B', leaf.back, near);
      });
    }

    var overrides = {};
    function setLeafTexture(leaf, face, pageIndex, sharp) {
      var mat = face === 'F' ? leaf.matF : leaf.matB;
      if (pageIndex >= 0 && overrides[pageIndex]) {
        leaf.level[face] = 'override';
        mat.map = overrides[pageIndex];
        return;
      }
      var path;
      if (pageIndex >= 0) {
        var pg = o.pages[pageIndex];
        path = sharp ? pg.src : AOC.lighter(pg.small, pg.src);
        if (!sharp && leaf.level[face] === pg.src) return;      // never step back down once sharp
      } else {
        /* blank back of a single-sided sheet */
        path = o.pages[leaf.front].verso;
        if (!path) return;
      }
      if (leaf.level[face] === path) return;
      leaf.level[face] = path;
      texture(path).then(function (t) {
        if (destroyed || leaf.level[face] !== path) return;
        mat.map = t;
        invalidate();
      }).catch(function () {});
    }

    /* ====================================================================
     * 4. The paper model
     * ==================================================================== */
    var C0x = W, C0y = -H / 2;                   // the free bottom corner, at rest
    var pose = {};

    /* Paper does not stretch: keep the corner within reach of both ends of the spine. */
    function clampQ(Q) {
      for (var it = 0; it < 2; it++) {
        var dy = Q.y + H / 2, len = Math.sqrt(Q.x * Q.x + dy * dy + Q.z * Q.z);
        if (len > W) { var s = W / len; Q.x *= s; Q.y = -H / 2 + dy * s; Q.z *= s; }
        var dy2 = Q.y - H / 2, len2 = Math.sqrt(Q.x * Q.x + dy2 * dy2 + Q.z * Q.z);
        if (len2 > DIAG) { var s2 = DIAG / len2; Q.x *= s2; Q.y = H / 2 + dy2 * s2; Q.z *= s2; }
      }
      if (Q.z < 0) Q.z = 0;
      return Q;
    }

    /* Where the corner is  ->  where the fold line runs, how far the flap is
       bent (alpha), how tight the curl is (r) and how long the flat tail is. */
    function solvePose(Q, out) {
      var mx = C0x - Q.x, my = C0y - Q.y;
      var m = Math.sqrt(mx * mx + my * my), h = Q.z > 0 ? Q.z : 0;
      out.flat = true;
      if (m < 1e-5 && h < 1e-5) return out;
      var nx, ny;
      if (m < 1e-5) { nx = 0.8; ny = -0.6; m = 1e-5; } else { nx = mx / m; ny = my / m; }
      /* the fold may come up to the spine but never cross it */
      var dMax = Math.min(W * nx, W * nx - H * ny);
      if (dMax <= 1e-4) return out;

      /* first as a sharp crease, to judge how much room there is for a soft curl */
      var a0 = 2 * Math.atan2(m, h);
      var d0 = Math.min(m / Math.max(1e-6, 1 - Math.cos(a0)), dMax);
      var room = dMax - d0;
      var rRule = Math.min(ROLL * d0 / Math.max(a0, 0.35),
        HINGE * (1 - U.smoothstep(0.72 * PI, PI, a0)) + ROOM * room);

      function radiusFor(a) { return Math.min(rRule, 0.9 * m / Math.max(1e-6, a - Math.sin(a))); }
      function miss(a) {                         // height the corner would reach, minus the height asked for
        var r = radiusFor(a), c = 1 - Math.cos(a);
        return r * c + Math.sin(a) * (m - r * (a - Math.sin(a))) / c - h;
      }
      var alpha;
      if (miss(PI - 1e-4) >= 0) alpha = PI;      // corner rides on top of the roll
      else {
        var lo = 1e-3, hi = PI - 1e-4;
        for (var i = 0; i < 30; i++) {
          var mid = 0.5 * (lo + hi);
          if (miss(mid) > 0) lo = mid; else hi = mid;
        }
        alpha = 0.5 * (lo + hi);
      }
      var r = radiusFor(alpha);
      var tail = (m - r * (alpha - Math.sin(alpha))) / (1 - Math.cos(alpha));
      var dd = tail + r * alpha;
      if (dd > dMax) {                            // pulled taut against the spine
        dd = dMax;
        tail = dd - r * alpha;
        if (tail < 0) { r = dd / alpha; tail = 0; }
      }
      out.flat = false;
      out.nx = nx; out.ny = ny; out.d = dd; out.alpha = alpha; out.r = Math.max(r, 1e-5); out.tail = tail;
      return out;
    }

    /* Bend one sheet into the pose of its turn and write the result to the GPU. */
    function applyPose(turn) {
      var leaf = turn.leaf;
      var Q = turn.Q;
      solvePose(Q, pose);
      var p = leaf.pos.array;
      var sx = turn.dir, sy = turn.grab;          // mirror for a sheet coming back from the left / a top corner
      var vn = restU.length, k;
      if (pose.flat) {
        for (k = 0; k < vn; k++) { p[3 * k] = sx * restU[k]; p[3 * k + 1] = restV[k]; p[3 * k + 2] = 0; }
        turn.alpha = 0;
      } else {
        var nx = pose.nx, ny = pose.ny, dd = pose.d, a = pose.alpha, r = pose.r;
        var arc = r * a, sa = Math.sin(a), ca = Math.cos(a);
        var sMax = Math.max(dd, dd + H * ny);
        var tailLen = Math.max(1e-4, sMax - arc);
        /* the tail trails behind the hinge; never let it dip through the page below */
        var bend = U.clamp(turn.bend, a - PI, a - 0.02);
        var kappa = bend / tailLen;
        var offA = r * sa, hgtA = r * (1 - ca);
        for (k = 0; k < vn; k++) {
          var u = restU[k], v = sy * restV[k];
          var s = (u - C0x) * nx + (v - C0y) * ny + dd;
          var x = u, y = v, z = 0;
          if (s > 0) {
            var off, hgt;
            if (s <= arc) {
              var th = s / r;
              off = r * Math.sin(th);
              hgt = r * (1 - Math.cos(th));
            } else {
              var t = s - arc;
              if (Math.abs(kappa) < 1e-4) {
                off = offA + t * ca;
                hgt = hgtA + t * sa;
              } else {
                var ang = a - kappa * t;
                off = offA + (sa - Math.sin(ang)) / kappa;
                hgt = hgtA + (Math.cos(ang) - ca) / kappa;
              }
            }
            x = u - nx * (s - off);
            y = v - ny * (s - off);
            z = hgt > 0 ? hgt : 0;
          }
          p[3 * k] = sx * x; p[3 * k + 1] = sy * y; p[3 * k + 2] = z;
        }
        turn.alpha = a;
      }
      leaf.pos.needsUpdate = true;
      leaf.geomF.computeVertexNormals();
      /* which pile the sheet belongs to as it travels */
      var prog = U.clamp((W - Q.x) / (2 * W), 0, 1);
      var zFrom = restZ(leaf, turn.dir > 0 ? 'R' : 'L'), zTo = restZ(leaf, turn.dir > 0 ? 'L' : 'R');
      var zTop = Math.max(zFrom, zTo) + EPS;
      var z1 = U.lerp(zFrom, zTop, U.smoothstep(0, 0.12, prog));
      var zz = U.lerp(z1, zTo, U.smoothstep(0.82, 1, prog));
      leaf.meshF.position.z = leaf.meshB.position.z = zz;
    }

    /* The path an unseen hand carries the corner along (e runs 0 -> 1). */
    function pathQ(e, style, out) {
      var s = Math.sin(PI * e);
      out.x = W * Math.cos(PI * e);
      out.y = -H / 2 + style.hy * s * (1 - 0.45 * e);
      out.z = style.hz * W * Math.pow(s, 0.85);
      return out;
    }

    function newStyle() {
      return { hz: U.rand(0.4, 0.52), hy: U.rand(0.1, 0.22), speed: U.rand(0.92, 1.1) };
    }

    /* ====================================================================
     * 5. Turns: start, steer, finish
     * ==================================================================== */
    function forwardInFlight() { return turns.filter(function (t) { return t.dir > 0 && t.goal === 1 && t.mode !== 'hover'; }).length; }
    function backInFlight() { return turns.filter(function (t) { return t.dir < 0 && t.goal === 1 && t.mode !== 'hover'; }).length; }
    function targetPos() { return pos + forwardInFlight() - backInFlight(); }

    function turnOf(leaf) {
      for (var i = 0; i < turns.length; i++) if (turns[i].leaf === leaf) return turns[i];
      return null;
    }

    function startTurn(dir, kind) {
      var index = dir > 0 ? pos + forwardInFlight() : pos - 1 - backInFlight();
      var leaf = leaves[index];
      if (!leaf) return null;
      var t = turnOf(leaf);
      if (t) {
        if (t.dir !== dir) return null;           // that sheet is busy going the other way
        return t;                                 // a hover curl is already on it: carry on from there
      }
      t = {
        leaf: leaf, dir: dir, grab: 1, mode: kind, goal: 0,
        Q: { x: C0x, y: C0y, z: 0 }, Qt: { x: C0x, y: C0y, z: 0 },
        e: 0, e0: 0, t0: 0, dur: 1, off: { x: 0, y: 0, z: 0 },
        bend: 0, bendV: 0, alpha: 0, alphaPrev: 0, style: newStyle()
      };
      turns.push(t);
      if (kind !== 'hover') api.emit('turnstart', currentPage(), api);
      return t;
    }

    /* Let go: carry the sheet on to the other side (goal 1) or lay it back (goal 0). */
    function release(t, goal, quick) {
      var e0 = Math.acos(U.clamp(t.Q.x / W, -1, 1)) / PI;
      var onPath = pathQ(e0, t.style, {});
      t.off.x = t.Q.x - onPath.x; t.off.y = t.Q.y - onPath.y; t.off.z = t.Q.z - onPath.z;
      t.e0 = e0;
      t.e = e0;
      var wasGoal = t.goal;
      t.goal = goal;
      t.mode = 'auto';
      t.t0 = clock();
      var span = Math.abs(goal - e0);
      t.dur = (span > 0.9 ? 1.36 : 0.36 + 0.9 * span) * 1000 * t.style.speed * (quick ? 0.66 : 1);
      t.fromRest = e0 < 0.04;
      if (goal === 1 && wasGoal !== 1) {
        playSound();
        announce();
        updateBar();
      } else if (goal === 0 && wasGoal === 1) {
        announce();
        updateBar();
      }
      wake();
    }

    function finish(t) {
      var leaf = t.leaf;
      turns.splice(turns.indexOf(t), 1);
      if (t.goal === 1 && t.mode !== 'hover') {
        leaf.side = t.dir > 0 ? 'L' : 'R';
        pos += t.dir;
        setFlat(leaf);
        refreshTextures();
        api.emit('page', currentPage(), api);
      } else {
        setFlat(leaf);
      }
      if (!turns.length) {
        updateBar();
        api.emit('rest', currentPage(), api);
      }
    }

    function stepTurn(t, now, dt) {
      var Q = t.Q;
      if (t.mode === 'auto') {
        var k = U.clamp((now - t.t0) / t.dur, 0, 1);
        /* a hand starts gently, moves, and slows to lay the page down */
        /* (a sheet returning from off-screen in the one-page layout sets off sooner, so the click feels answered) */
        var lead = mode === 'single' && t.dir < 0 ? 0.7 : 0.92;
        var ease = t.fromRest ? 0.5 - 0.5 * Math.cos(PI * Math.pow(k, lead)) : 1 - Math.pow(1 - k, 2.6);
        t.e = t.e0 + (t.goal - t.e0) * ease;
        pathQ(t.e, t.style, Q);
        var keep = 1 - U.smoothstep(0, 0.55, k);
        Q.x += t.off.x * keep; Q.y += t.off.y * keep; Q.z += t.off.z * keep;
        if (k >= 1) { t.mode = 'settle'; t.landed = now; }
      } else if (t.mode === 'settle') {
        pathQ(t.goal, t.style, Q);
      } else {
        /* hover and drag: the corner chases its target with a little weight */
        var rate = 1 - Math.exp(-dt * (t.mode === 'drag' ? 24 : 11));
        Q.x += (t.Qt.x - Q.x) * rate; Q.y += (t.Qt.y - Q.y) * rate; Q.z += (t.Qt.z - Q.z) * rate;
      }
      clampQ(Q);

      /* the tail of the sheet lags behind the bend and then catches up */
      var omega = dt > 0 ? (t.alpha - t.alphaPrev) / dt : 0;
      t.alphaPrev = t.alpha;
      var want = U.clamp(LAG * omega * (t.mode === 'drag' ? 0.4 : 1), -0.5, 0.62);
      t.bendV += (130 * (want - t.bend) - 13 * t.bendV) * dt;
      t.bend += t.bendV * dt;

      applyPose(t);

      /* done once the page has stopped stirring (or after a moment, on a slow device) */
      if (t.mode === 'settle' && ((Math.abs(t.bend) < 0.0015 && Math.abs(t.bendV) < 0.02) || now - t.landed > 900)) return true;
      if (t.mode === 'hover' && t.leaving) {
        var dx = Q.x - C0x, dy = Q.y - C0y;
        if (dx * dx + dy * dy + Q.z * Q.z < 1e-6) return true;
      }
      return false;
    }

    /* ---- public moves ---------------------------------------------------- */
    function next(quick) {
      if (!renderer) return flatGo(1);
      var back = turns.filter(function (t) { return t.dir < 0 && t.goal === 1 && t.mode === 'auto'; });
      if (back.length) return release(back[back.length - 1], 0, true);   // change of mind: lay it back
      if (targetPos() >= maxPos()) return nudge(1);
      if (reduced) return jump(pos + 1);
      var t = startTurn(1, 'auto');
      if (!t || t.mode === 'drag') return;
      release(t, 1, quick);
      endHint();
    }

    function prev(quick) {
      if (!renderer) return flatGo(-1);
      var fwd = turns.filter(function (t) { return t.dir > 0 && t.goal === 1 && t.mode === 'auto'; });
      if (fwd.length) return release(fwd[fwd.length - 1], 0, true);
      if (targetPos() <= 0) return nudge(-1);
      if (reduced) return jump(pos - 1);
      var t = startTurn(-1, 'auto');
      if (!t || t.mode === 'drag') return;
      release(t, 1, quick);
      endHint();
    }

    /* End of the book: the corner lifts a little and drops back, like a last page that will not go. */
    function nudge(dir) {
      if (reduced || mode === 'single' && dir < 0) return;
      var leaf = dir > 0 ? leaves[pos] : leaves[pos - 1];
      if (!leaf || turnOf(leaf)) return;
      var t = startTurn(dir, 'hover');
      if (!t) return;
      t.Qt.x = C0x - 0.1 * W; t.Qt.y = C0y + 0.07; t.Qt.z = 0.07;
      wake();
      setTimeout(function () { t.leaving = true; t.Qt.x = C0x; t.Qt.y = C0y; t.Qt.z = 0; wake(); }, 260);
    }

    /* Straight to a page with no movement (reduced motion, Home / End, changing layout). */
    function jump(p) {
      p = U.clamp(p, 0, maxPos());
      turns.slice().forEach(function (t) { turns.splice(turns.indexOf(t), 1); });
      pos = p;
      leaves.forEach(function (leaf) { leaf.side = leaf.i < pos ? 'L' : 'R'; setFlat(leaf); });
      refreshTextures();
      canvas.classList.remove('is-dipping');
      void canvas.offsetWidth;
      canvas.classList.add('is-dipping');
      updateBar();
      announce();
      invalidate();
      api.emit('page', currentPage(), api);
      api.emit('rest', currentPage(), api);
    }

    function goTo(page, instant) {
      var p = U.clamp(posForPage(page), 0, maxPos());
      if (!renderer) { pos = p; return flatShow(); }
      if (instant || reduced || Math.abs(p - targetPos()) > 3) return jump(p);
      var steps = p - targetPos(), i = 0;
      (function go() {
        if (destroyed || i >= Math.abs(steps)) return;
        i++;
        if (steps > 0) next(true); else prev(true);
        setTimeout(go, 150);
      })();
    }

    /* ====================================================================
     * 6. Pointer: hover, drag and click on the corners
     * ==================================================================== */
    function groundPoint(ev) {                  // where the pointer meets the desk
      var r = root.getBoundingClientRect();
      return { x: camX + (ev.clientX - r.left - vw / 2) / ppu, y: camY - (ev.clientY - r.top - vh / 2) / ppu };
    }

    /* Turn a point on screen into a corner position, carried at a natural height. */
    function cornerFromPoint(t, gx, gy, lift) {
      var qx = gx * t.dir, qy = gy;               // into the sheet's own (mirrored) frame
      var cx = camX * t.dir, hgt = 0;
      for (var it = 0; it < 3; it++) {            // seen from above, a raised corner appears nearer the edge
        var px = cx + (qx - cx) * (1 - hgt / camD), py = camY + (qy - camY) * (1 - hgt / camD);
        var mx = C0x - px, my = C0y - py, m = Math.sqrt(mx * mx + my * my);
        hgt = lift * Math.sqrt(Math.max(0, m * (2 * W - m)));
        t.Qt.x = px; t.Qt.y = py; t.Qt.z = hgt;
      }
      /* a pinched corner never lies quite flat */
      var ddx = t.Qt.x - C0x, ddy = t.Qt.y - C0y, len = Math.sqrt(ddx * ddx + ddy * ddy);
      var floor = 0.05 * W * (1 - U.smoothstep(0, 0.1 * W, len));
      t.Qt.x -= 0.8 * floor; t.Qt.y += 0.6 * floor; t.Qt.z = Math.max(t.Qt.z, 0.6 * floor);
      clampQ(t.Qt);
    }

    var drag = null;

    function bindCorner(btn, dir) {
      btn.addEventListener('pointerenter', function (ev) {
        if (ev.pointerType !== 'mouse' || drag || reduced || !renderer) return;
        hoverCorner(dir, ev);
      });
      btn.addEventListener('pointermove', function (ev) {
        if (drag && drag.id === ev.pointerId) return dragMove(ev);
        if (ev.pointerType === 'mouse' && !drag && !reduced && renderer) hoverCorner(dir, ev);
      });
      btn.addEventListener('pointerleave', function () {
        if (drag) return;
        turns.forEach(function (t) {
          if (t.mode === 'hover' && t.dir === dir) { t.leaving = true; t.Qt.x = C0x; t.Qt.y = C0y; t.Qt.z = 0; }
        });
        wake();
      });
      btn.addEventListener('pointerdown', function (ev) {
        if (ev.button !== 0 || drag || !renderer || reduced) return;
        var ok = dir > 0 ? targetPos() < maxPos() : targetPos() > 0;
        if (!ok) return;
        var t = startTurn(dir, 'drag');
        if (!t || t.mode === 'auto' || t.mode === 'settle') return;
        if (t.mode === 'hover') api.emit('turnstart', currentPage(), api);
        t.mode = 'drag';
        t.leaving = false;
        var g = groundPoint(ev);
        /* In the one-page layout the sheet to bring back lies off-screen to the left,
           so that drag steers it by distance rather than by holding its corner. */
        var steer = mode === 'single' && dir < 0;
        drag = { id: ev.pointerId, t: t, dir: dir, x0: ev.clientX, y0: ev.clientY, g0: g, time: performance.now(),
          moved: false, steer: steer, ox: C0x * dir - g.x, oy: C0y - g.y, lastX: ev.clientX, vx: 0, lastT: performance.now() };
        try { btn.setPointerCapture(ev.pointerId); } catch (e) {}
        btn.classList.add('is-held');
        dragMove(ev);
        endHint();
        ev.preventDefault();
      });
      function up(ev) {
        if (!drag || drag.id !== ev.pointerId) return;
        var dg = drag, t = dg.t;
        drag = null;
        btn.classList.remove('is-held');
        try { btn.releasePointerCapture(ev.pointerId); } catch (e) {}
        var quickTap = !dg.moved && performance.now() - dg.time < 600;
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 60);
        if (ev.type === 'pointercancel') return release(t, 0);
        if (quickTap) return release(t, 1);       // a plain click: turn the page
        var e = Math.acos(U.clamp(t.Q.x / W, -1, 1)) / PI;
        var flick = dg.vx * dg.dir < -0.45;        // px per ms, towards the far side
        release(t, e > 0.34 || flick ? 1 : 0);
      }
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('click', function () {
        if (suppressClick) return;                // already handled by the pointer
        if (dir > 0) next(); else prev();         // a click that no pointer made (voice control, switch access)
      });
    }
    var suppressClick = false;

    function hoverCorner(dir, ev) {
      var ok = dir > 0 ? targetPos() < maxPos() : targetPos() > 0;
      if (!ok) return;
      var t = startTurn(dir, 'hover');
      if (!t || t.mode !== 'hover') return;
      t.leaving = false;
      if (mode === 'single' && dir < 0) {
        /* the sheet on the left stirs: its near edge lifts a little */
        t.Qt.x = W * Math.cos(0.11); t.Qt.y = C0y; t.Qt.z = W * Math.sin(0.11);
      } else {
        var g = groundPoint(ev);
        var dx = g.x * dir - C0x, dy = g.y - C0y, len = Math.sqrt(dx * dx + dy * dy) || 1;
        var reach = Math.min(0.085 * W, 0.4 * len + 0.04 * W);
        t.Qt.x = C0x + (dx / len) * reach * 0.6 - 0.035 * W;
        t.Qt.y = C0y + Math.abs(dy / len) * reach * 0.6 + 0.03;
        t.Qt.z = 0.055;
        clampQ(t.Qt);
      }
      wake();
    }

    function dragMove(ev) {
      var dg = drag, t = dg.t;
      var now = performance.now();
      if (now > dg.lastT) dg.vx = 0.7 * dg.vx + 0.3 * (ev.clientX - dg.lastX) / (now - dg.lastT);
      dg.lastX = ev.clientX; dg.lastT = now;
      if (Math.abs(ev.clientX - dg.x0) + Math.abs(ev.clientY - dg.y0) > 6) dg.moved = true;
      var g = groundPoint(ev);
      if (dg.steer) {
        var e = U.clamp((g.x - dg.g0.x) / (1.25 * W), 0, 0.985);
        pathQ(e, t.style, t.Qt);
        t.Qt.y += U.clamp((g.y - dg.g0.y) * 0.25, 0, 0.2) * Math.sin(PI * e);
        clampQ(t.Qt);
      } else {
        /* hold the paper where it was picked up, easing onto the pointer as it travels */
        var travel = Math.sqrt(Math.pow(g.x - dg.g0.x, 2) + Math.pow(g.y - dg.g0.y, 2));
        var keep = 1 - U.smoothstep(0, 0.35 * W, travel);
        cornerFromPoint(t, g.x + dg.ox * keep, g.y + dg.oy * keep, LIFT_DRAG);
      }
      wake();
    }

    /* A swipe anywhere on the page (touch): the familiar way to turn on a phone. */
    var swipe = null;
    function bindSwipe() {
      canvas.addEventListener('pointerdown', function (ev) {
        if (ev.pointerType === 'mouse') return;
        swipe = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: performance.now() };
      });
      canvas.addEventListener('pointerup', function (ev) {
        if (!swipe || swipe.id !== ev.pointerId) return;
        var dx = ev.clientX - swipe.x, dy = ev.clientY - swipe.y, dt = performance.now() - swipe.t;
        swipe = null;
        if (root.classList.contains('is-zoomed')) return;      // zoomed in: a finger moves around the page instead
        if (dt < 700 && Math.abs(dx) > 48 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
          if (dx < 0) next(); else prev();
        }
      });
    }

    /* ====================================================================
     * 7. Frame loop (only runs while something is moving)
     * ==================================================================== */
    function invalidate() { needsRender = true; wake(); }
    function wake() {
      if (manualClock) return;
      if (!rafId && renderer && !destroyed) { lastT = 0; rafId = w.requestAnimationFrame(frame); }
    }
    function frame(now) {
      rafId = 0;
      if (destroyed) return;
      var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 1 / 60;
      lastT = now;
      if (turns.length) {
        turns.slice().forEach(function (t) {
          if (stepTurn(t, now, dt)) finish(t);
        });
        needsRender = true;
      }
      if (needsRender && !holdRender) {
        needsRender = false;
        renderer.render(scene, camera);
      }
      if (turns.length && !manualClock) rafId = w.requestAnimationFrame(frame);
    }

    /* ====================================================================
     * 8. Layout: fit the page to the screen, place the corner buttons
     * ==================================================================== */
    function layout() {
      vw = Math.max(1, root.clientWidth);
      vh = Math.max(1, root.clientHeight);
      var padTop = U.clamp(vh * 0.06, 34, 60), padBottom = U.clamp(vh * 0.09, 46, 78) + o.extraBottom, padSide = Math.max(10, vw * 0.018);
      if (!o.toolbar) padTop = Math.max(12, vh * 0.025);
      var frameW = mode === 'single' ? W : 2 * W;
      ppu = Math.min((vw - 2 * padSide) / frameW, (vh - padTop - padBottom) / H);
      camX = mode === 'single' ? W / 2 : 0;
      camY = -(padBottom - padTop) / 2 / ppu;
      camD = (vh / 2 / ppu) / Math.tan((FOV * PI / 180) / 2);
      if (renderer) {
        renderer.setSize(vw, vh, false);
        camera.aspect = vw / vh;
        camera.position.set(camX, camY, camD);
        camera.lookAt(camX, camY, 0);
        camera.far = camD + 6;
        camera.updateProjectionMatrix();
      }
      placeOverlay();
      invalidate();
    }

    /* Screen rectangle (within the book element) of a page lying flat. side: 'R' or 'L' */
    function pageRect(side) {
      var z = BOARD_T + 0.001 + leafCount() * EPS;
      var mag = camD / (camD - z);                // the pile is slightly nearer the eye than the desk
      var x0 = side === 'L' ? -W : 0;
      var left = vw / 2 + (x0 - camX) * ppu * mag, right = vw / 2 + (x0 + W - camX) * ppu * mag;
      var topY = vh / 2 - (H / 2 - camY) * ppu * mag, bottom = vh / 2 - (-H / 2 - camY) * ppu * mag;
      return { left: left, top: topY, width: right - left, height: bottom - topY };
    }

    function placeOverlay() {
      var r = pageRect('R');
      overlay.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
      var zw = Math.max(48, r.width * o.cornerSize[0]), zh = Math.max(48, r.height * o.cornerSize[1]);
      var pr = mode === 'single' ? r : pageRect('L');
      cornerNext.style.cssText = 'left:' + (r.left + r.width - zw) + 'px;top:' + (r.top + r.height - zh) + 'px;width:' + zw + 'px;height:' + zh + 'px';
      cornerPrev.style.cssText = 'left:' + pr.left + 'px;top:' + (pr.top + pr.height - zh) + 'px;width:' + zw + 'px;height:' + zh + 'px';
      if (!renderer) {
        var fr = mode === 'single' ? r : { left: pr.left, top: r.top, width: r.width * 2, height: r.height };
        flat.style.cssText = 'left:' + fr.left + 'px;top:' + fr.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
      }
      api.emit('layout', r, api);
    }

    /* ====================================================================
     * 9. Bar, announcements, text version, sound
     * ==================================================================== */
    function describe() {
      var v = pagesAt(targetPos());
      var shown = v.filter(function (i) { return i >= 0; });
      if (shown.length === 2) return 'Pages ' + (shown[0] + 1) + '–' + (shown[1] + 1) + ' of ' + N;
      return 'Page ' + (shown[0] + 1) + ' of ' + N;
    }

    function updateBar() {
      var p = targetPos();
      counter.textContent = describe();
      var onShow = pagesAt(p);
      tickButtons.forEach(function (b, i) {
        if (onShow.indexOf(i) > -1) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      var atStart = p <= 0, atEnd = p >= maxPos();
      btnPrev.disabled = atStart; btnNext.disabled = atEnd;
      cornerPrev.classList.toggle('is-off', atStart);
      cornerNext.classList.toggle('is-off', atEnd);
      root.classList.toggle('is-first', atStart);
      root.classList.toggle('is-last', atEnd);
      if (!textPanel.hidden) fillText();
    }

    function announce() {
      var v = pagesAt(targetPos()).filter(function (i) { return i >= 0; });
      var names = v.map(function (i) { return o.pages[i].title; }).filter(Boolean).join('; ');
      live.textContent = describe() + (names ? '. ' + names : '');
    }

    function fillText() {
      var v = pagesAt(targetPos()).filter(function (i) { return i >= 0; });
      textInner.innerHTML = v.map(function (i) {
        var pg = o.pages[i];
        return '<article><p class="aoc-book__text-kicker">Page ' + (i + 1) + ' of ' + N + '</p>' +
          (pg.title ? '<h2>' + U.escapeHtml(pg.title) + '</h2>' : '') +
          (pg.html || '<p>' + U.escapeHtml(pg.text || 'This page is an image with no text.') + '</p>') + '</article>';
      }).join('');
    }

    function toggleText(show) {
      textPanel.hidden = !show;
      btnText.setAttribute('aria-expanded', show ? 'true' : 'false');
      if (show) { fillText(); textClose.focus(); } else btnText.focus();
    }

    /* Paper sound, made in the browser (no audio files). Off until the visitor turns it on. */
    var audio = null;
    function playSound() {
      if (!soundOn) return;
      try {
        audio = audio || new (w.AudioContext || w.webkitAudioContext)();
        var dur = 0.62, sr = audio.sampleRate, n = Math.floor(sr * dur);
        var buf = audio.createBuffer(1, n, sr), data = buf.getChannelData(0), low = 0;
        for (var i = 0; i < n; i++) {
          var x = i / n, white = Math.random() * 2 - 1;
          low = (low + 0.05 * white) / 1.05;
          var env = Math.pow(Math.sin(PI * Math.pow(x, 0.6)), 1.6) * (0.75 + 0.25 * Math.sin(x * 61));
          data[i] = (white * 0.5 + low * 6) * env;
        }
        var src = audio.createBufferSource();
        src.buffer = buf;
        var band = audio.createBiquadFilter();
        band.type = 'bandpass'; band.Q.value = 0.7;
        band.frequency.setValueAtTime(1500, audio.currentTime);
        band.frequency.exponentialRampToValueAtTime(4600, audio.currentTime + dur * 0.7);
        var gain = audio.createGain();
        gain.gain.value = 0.11;
        src.connect(band); band.connect(gain); gain.connect(audio.destination);
        src.start();
      } catch (e) {}
    }

    /* ====================================================================
     * 10. Plain viewer (no WebGL): the same book, one still image at a time
     * ==================================================================== */
    function flatShow() {
      var page = currentPage();
      var pg = o.pages[page];
      flat.hidden = false;
      flatImg.classList.remove('is-in');
      flatImg.src = AOC.asset(pg.src);
      flatImg.alt = pg.title || 'Page ' + (page + 1);
      w.requestAnimationFrame(function () { flatImg.classList.add('is-in'); });
      updateBar();
      announce();
      api.emit('page', page, api);
      api.emit('rest', page, api);
    }
    function flatGo(dir) {
      var p = U.clamp(pos + dir, 0, maxPos());
      if (p === pos) return;
      pos = p;
      flatShow();
    }

    /* ====================================================================
     * 11. Wiring
     * ==================================================================== */
    var offs = [];
    function endHint() { root.classList.add('is-used'); }

    function setMode(m) {
      m = m === 'spread' ? 'spread' : 'single';
      if (m === mode) return;
      var page = currentPage();
      mode = m;
      pos = U.clamp(posForPage(page), 0, maxPos());
      root.classList.toggle('is-spread', mode === 'spread');
      btnView.innerHTML = mode === 'spread' ? ICONS.single : ICONS.spread;
      var label = mode === 'spread' ? 'Show one page at a time' : 'Show two pages side by side';
      btnView.setAttribute('aria-label', label);
      btnView.title = label;
      if (renderer) buildLeaves();
      layout();
      updateBar();
      announce();
      if (!renderer) flatShow();
      api.emit('mode', mode, api);
    }

    function bind() {
      bindCorner(cornerNext, 1);
      bindCorner(cornerPrev, -1);
      bindSwipe();
      U.onTap(btnNext, function () { next(); });      // not "click": see onTap, a tap straight after a flick must still count
      U.onTap(btnPrev, function () { prev(); });
      btnText.addEventListener('click', function () { toggleText(textPanel.hidden); });
      textClose.addEventListener('click', function () { toggleText(false); });
      btnView.addEventListener('click', function () { setMode(mode === 'single' ? 'spread' : 'single'); });
      btnSound.addEventListener('click', function () {
        soundOn = !soundOn;
        btnSound.innerHTML = soundOn ? ICONS.soundOn : ICONS.soundOff;
        btnSound.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
        var label = soundOn ? 'Turn page sounds off' : 'Turn page sounds on';
        btnSound.setAttribute('aria-label', label);
        btnSound.title = label;
        if (soundOn) playSound();
      });
      btnFull.addEventListener('click', function () {
        if (d.fullscreenElement) d.exitFullscreen();
        else if (root.requestFullscreen) root.requestFullscreen().catch(function () {});
      });
      btnClose.addEventListener('click', function () { api.emit('close', api); });

      /* On a phone the page is small, so two fingers zoom in on it like any picture.
         While it is zoomed in, one finger moves around the page instead of turning it
         (the styles switch on .is-zoomed). */
      if (w.visualViewport) {
        offs.push(U.on(w.visualViewport, 'resize', function () {
          root.classList.toggle('is-zoomed', w.visualViewport.scale > 1.02);
        }));
      }

      offs.push(U.on(o.keyTarget || root, 'keydown', function (ev) {
        if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
        var tag = (ev.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || ev.target.isContentEditable) return;
        if (!textPanel.hidden) { if (ev.key === 'Escape') { toggleText(false); ev.preventDefault(); } return; }
        var handled = true;
        if (ev.key === 'ArrowRight' || ev.key === 'PageDown') next();
        else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') prev();
        else if (ev.key === 'Home') goTo(0, true);
        else if (ev.key === 'End') goTo(N - 1, true);
        else if (ev.key === 'Escape' && o.closable) api.emit('close', api);
        else handled = false;
        if (handled) ev.preventDefault();
      }));

      if (w.ResizeObserver) {
        var ro = new ResizeObserver(function () { layout(); });
        ro.observe(root);
        offs.push(function () { ro.disconnect(); });
      } else offs.push(U.on(w, 'resize', layout));
    }

    function init() {
      pos = U.clamp(posForPage(o.startPage | 0), 0, maxPos());
      root.classList.toggle('is-spread', mode === 'spread');
      bind();
      layout();
      updateBar();
      if (!useGL) {
        root.classList.add('is-flat');
        root.classList.remove('is-loading');
        flatShow();
        return Promise.resolve(api);
      }
      return Promise.all([AOC.loadThree(), o.pack ? AOC.needPack(o.pack) : null, AOC.needPack('scene')])
        .then(function (res) {
          if (destroyed) return api;
          THREE = res[0];
          buildScene();
          layout();
          /* show the book as soon as the first page is ready */
          var first = o.pages[currentPage()];
          return texture(AOC.lighter(first.small, first.src)).catch(function () {}).then(function () {
            if (destroyed) return api;
            refreshTextures();
            renderer.render(scene, camera);
            root.classList.remove('is-loading');
            root.classList.add('is-ready');
            announce();
            api.emit('ready', api);
            if (o.hint && !reduced) setTimeout(function () { if (!root.classList.contains('is-used')) wave(); }, 1500);
            return api;
          });
        })
        .catch(function () {
          /* the 3D scene could not start: fall back to the plain viewer */
          useGL = false;
          renderer = null;
          root.classList.add('is-flat');
          root.classList.remove('is-loading');
          layout();
          flatShow();
          return api;
        });
    }

    /* The corner stirs once, so people see it can be picked up. */
    function wave() {
      if (destroyed || drag || turns.length || targetPos() >= maxPos()) return;
      var t = startTurn(1, 'hover');
      if (!t) return;
      t.Qt.x = C0x - 0.13 * W; t.Qt.y = C0y + 0.09; t.Qt.z = 0.085;
      wake();
      setTimeout(function () {
        if (t.mode !== 'hover') return;
        t.leaving = true; t.Qt.x = C0x; t.Qt.y = C0y; t.Qt.z = 0;
        wake();
      }, 900);
    }

    /* ---- public surface ---------------------------------------------------- */
    api.next = function () { next(); };
    api.prev = function () { prev(); };
    api.goTo = goTo;
    api.setMode = setMode;
    api.getMode = function () { return mode; };
    api.page = currentPage;
    api.pageCount = function () { return N; };
    api.pageRect = function () { return pageRect('R'); };
    api.overlay = overlay;
    api.isMoving = function () { return turns.some(function (t) { return t.mode !== 'hover'; }); };
    api.redraw = invalidate;
    api.layout = layout;
    /* internals used by the write-on layer (aoc-workbook.js) */
    api._leafForPage = function (page) {
      for (var i = 0; i < leaves.length; i++) if (leaves[i].front === page) return leaves[i];
      return null;
    };
    /* how much of the page each corner button covers; null puts back the size the book opened with */
    var openedCorner = o.cornerSize;
    api.setCornerSize = function (size) {
      o.cornerSize = size || openedCorner;
      placeOverlay();
    };
    api._three = function () { return THREE; };
    api._setOverride = function (pageIndex, tex) {
      if (tex) overrides[pageIndex] = tex; else delete overrides[pageIndex];
      leaves.forEach(function (leaf) {
        if (leaf.front === pageIndex) { leaf.level.F = null; }
        if (leaf.back === pageIndex) { leaf.level.B = null; }
      });
      refreshTextures();
      invalidate();
    };
    api._renderNow = function () { if (renderer) { needsRender = false; renderer.render(scene, camera); } };
    /* visual tests: stop the clock and step it by hand (ms), drawing once per call */
    api._manual = function () {
      manualClock = true;
      manualNow = performance.now();
      if (rafId) { w.cancelAnimationFrame(rafId); rafId = 0; }
      lastT = manualNow;
    };
    api._step = function (ms) {
      holdRender = true;
      while (ms > 0) {
        var part = Math.min(ms, 1000 / 60);
        manualNow += part; ms -= part;
        if (ms <= 0) holdRender = false;
        needsRender = true;
        frame(manualNow);
      }
    };
    /* hold a sheet in a fixed mid-turn pose (used for the visual tests) */
    api._pose = function (e, dir) {
      var t = startTurn(dir || 1, 'hover');
      if (!t) return;
      t.mode = 'held';
      pathQ(e, t.style, t.Q);
      t.Qt.x = t.Q.x; t.Qt.y = t.Q.y; t.Qt.z = t.Q.z;
      applyPose(t);
      renderer.render(scene, camera);
    };
    api.destroy = function () {
      destroyed = true;
      if (rafId) w.cancelAnimationFrame(rafId);
      offs.forEach(function (f) { f(); });
      if (renderer) {
        disposeLeaves();
        Object.keys(texCache).forEach(function (k) { texCache[k].then(function (t) { t.dispose(); }).catch(function () {}); });
        renderer.dispose();
        if (renderer.forceContextLoss) renderer.forceContextLoss();
      }
      if (audio && audio.close) audio.close();
      root.innerHTML = '';
      root.classList.remove('aoc-book', 'is-loading', 'is-ready', 'is-flat', 'is-spread', 'is-used', 'is-first', 'is-last');
    };

    api.ready = init();
    return api;
  }

  AOC.Book = { create: create };

  /* A book on a page of its own:  <div data-aoc="book" data-aoc-book="people-pleasing"></div>
     ?view=spread opens the two-page layout, ?page=3 opens at page 3. */
  U.ready(function () {
    Array.prototype.forEach.call(d.querySelectorAll('[data-aoc="book"]'), function (el) {
      if (el.hasAttribute('data-aoc-mounted') || !AOC.Books) return;
      el.setAttribute('data-aoc-mounted', '');
      var q = new w.URLSearchParams(w.location.search);
      AOC.book = AOC.Books.open(el.getAttribute('data-aoc-book') || 'people-pleasing', el, {
        keyTarget: w,
        homeUrl: el.getAttribute('data-aoc-home'),            // e.g. data-aoc-home="/" shows a Home link
        headingLevel: d.querySelector('h1') ? 2 : 1,           // the page's main heading, unless the page already has one
        mode: q.get('view') === 'spread' ? 'spread' : 'single',
        startPage: Math.max(0, (parseInt(q.get('page'), 10) || 1) - 1)
      });
    });
  });
})(window, document);
