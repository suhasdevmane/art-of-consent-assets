/*!
 * The Art of Consent - custom site code - the "sun print" edition
 * aoc-film.js : the film behind the pages.
 *
 * A picture that fills the window behind the page and plays as the visitor
 * scrolls: forwards going down, backwards going up, still when they stop.
 *
 * It is not a video file. Every frame is drawn here, on a <canvas>, from one
 * number (how far the page has been scrolled), out of ordinary pictures:
 *
 *   - one of the Consent Lab's own photographs of its workshop table, printed
 *     as a cyanotype (a "sun print": Prussian blue and white), seen through a
 *     slowly moving camera that pulls it into focus
 *   - leaves lying on the paper, as on a sun print, where they leave their
 *     shapes in white; they slide slowly across as the film runs
 *
 * Scenes:   sunprint   the workshop table comes into focus    (homepage, inside the sun)
 *           table      blue paper with leaves across it       (homepage, behind the wheel of tiles)
 *           paper      the shadows of the leaves alone        (over the sketchbook pages, and the post box)
 *
 * Nothing moves unless the visitor scrolls or moves the pointer. The film is
 * left out altogether when the visitor prefers reduced motion, inside the
 * Squarespace editor, or when AOC_CONFIG.film is false. Without it every page
 * is complete: the same pictures are simply still.
 *
 * To change what a scene shows, edit SCENES below. To use another photograph,
 * replace the file in img/lab/ and run tools/build_film.py.
 *
 * Also here: AOC.Film.settle() and AOC.Film.drift(), for page furniture that
 * moves with the scroll (cards dropped into their tray, a photograph developing).
 *
 * Needs: aoc-core.js.  No other library.
 */
(function (w, d) {
  'use strict';

  var AOC = w.AOC, U = AOC.util;
  var OFF = AOC.config.film === false || /[?&]film=off\b/.test(w.location.search);   // ?film=off is for testing
  var HOLD = /[?&]film=full\b/.test(w.location.search);    // ?film=full: always full size, with grain, never held still (for screenshots and tests on a slow machine)
  var FINE = !!(w.matchMedia && w.matchMedia('(hover: hover) and (pointer: fine)').matches);
  var LEAVES = 'img/film/leaves.webp';
  var DEEP = '6, 18, 44';                  // the deepest blue of the print
  var MAX_PIXELS = 1300000;                // the film is drawn no larger than this, then stretched: it is a backdrop
  var MAX_SOFT = 340000;                   // shadow alone has no detail to lose, so it is drawn smaller still

  function allowed() { return !OFF && !AOC.reducedMotion() && !AOC.inEditor(); }

  /* ------------------------------------------------------------------ *
   * The scenes.
   *
   * kind    'print'  = a sun print: a photograph (or plain blue paper), with the white shapes of leaves
   *         'shadow' = nothing but the shadows of the leaves, laid over whatever the page already shows
   *
   * A "shot" is one photograph and a camera move across it:
   *   from / to   where the camera looks at the start and end of the shot:
   *               [across 0..1, down 0..1, zoom]  (zoom 1 just fills the window)
   *   span        the part of the scene the shot lasts for (0 = start, 1 = end);
   *               where two shots overlap, one dissolves into the other
   *   focus       the shot is out of focus before focus[0] and sharp after focus[1]
   *   sharpness   how sharp "sharp" is (1 = fully)
   * flat    instead of shots: the colour of plain blue paper
   *
   * leaf    how white the shapes of the leaves are (0 = no leaves)
   * bright  how bright the picture is left (1 = as printed);  tint: the colour it is washed with
   * edge    how much deeper the blue is in the corners;  top / side: the same for the top
   *         edge (behind the site's menu) and the left side (behind a column of words)
   * deepen  [how much, from, to]: the print is washed with deep blue by this much, between these
   *         two points in the scene. It keeps white words in front of it easy to read.
   * shade   (shadow) how dark the shadows of the leaves are
   * pace    'track'    = the scene lasts exactly as long as its section of the page
   *         'distance' = it simply keeps going for as long as the page scrolls
   * ------------------------------------------------------------------ */
  var SCENES = {
    sunprint: {
      kind: 'print', pace: 'track', bright: 0.94, tint: [226, 238, 255], edge: 0.5, top: 0.3, leaf: 0.5, deepen: [0.6, 0.24, 0.48],
      shots: [
        { sharp: 'img/film/sun-1.webp', soft: 'img/film/sun-1-soft.webp', span: [0, 0.72],
          from: [0.56, 0.60, 1.06], to: [0.44, 0.76, 1.58], focus: [-0.3, 0.17], sharpness: 1 }
      ]
    },
    table: { kind: 'print', pace: 'track', flat: '#17406f', bright: 0.92, tint: [214, 230, 255], edge: 0.6, top: 0.3, side: 0.5, leaf: 0.3 },
    paper: { kind: 'shadow', pace: 'distance', shade: 0.13 }
  };

  /* ------------------------------------------------------------------ *
   * Pictures
   * ------------------------------------------------------------------ */
  var pictures = {};
  function picture(path) {
    var rec = pictures[path];
    if (!rec) {
      rec = pictures[path] = { img: new w.Image(), ok: false };
      rec.img.decoding = 'async';
      rec.img.onload = function () { rec.ok = true; films.forEach(function (f) { f.dirty = true; }); wake(); };
      rec.img.src = AOC.asset(path);
    }
    return rec;
  }

  /* paper grain: a small square of noise, laid over each frame at a different place */
  var grainTile = null;
  function grain() {
    if (grainTile) return grainTile;
    var g = d.createElement('canvas');
    g.width = g.height = 128;
    var c = g.getContext('2d'), im = c.createImageData(128, 128), s = 20261120;
    for (var i = 0; i < im.data.length; i += 4) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 128 + (s / 4294967296 - 0.5) * 120;
      im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
    return (grainTile = g);
  }

  /* ------------------------------------------------------------------ *
   * Drawing one frame
   * ------------------------------------------------------------------ */

  /* a photograph filling the frame, looked at from (cx, cy) with this much zoom */
  function cover(c, img, W, H, cx, cy, zoom) {
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var s = Math.max(W / iw, H / ih) * zoom, sw = W / s, sh = H / s;
    var sx = U.clamp(cx * iw - sw / 2, 0, iw - sw), sy = U.clamp(cy * ih - sh / 2, 0, ih - sh);
    c.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  }

  function drawShots(f, p) {
    var c = f.ctx, shots = f.scene.shots;
    c.fillStyle = f.scene.flat || '#14345f';
    c.fillRect(0, 0, f.w, f.h);
    if (!shots) return;
    for (var i = 0; i < shots.length; i++) {
      var s = shots[i];
      var a = i ? U.smoothstep(s.span[0], s.span[0] + 0.14, p) : 1;      // a later shot dissolves in over the one before
      if (a <= 0) continue;
      var t = U.clamp((p - s.span[0]) / (s.span[1] - s.span[0]), 0, 1);
      var x = U.lerp(s.from[0], s.to[0], t) - (f.px - 0.5) * 0.016;      // the camera leans a little away from the pointer
      var y = U.lerp(s.from[1], s.to[1], t) - (f.py - 0.5) * 0.016;
      var z = U.lerp(s.from[2], s.to[2], t);
      var k = U.smoothstep(s.focus[0], s.focus[1], p) * s.sharpness;
      var soft = picture(s.soft), sharp = k > 0.003 || f.eager ? picture(s.sharp) : null;
      var crisp = !!(sharp && sharp.ok && k > 0.003);
      if (soft.ok && !(crisp && k > 0.995)) { c.globalAlpha = a; cover(c, soft.img, f.w, f.h, x, y, z); }      // unseen once fully sharp
      if (crisp) { c.globalAlpha = a * (soft.ok && k <= 0.995 ? k : 1); cover(c, sharp.img, f.w, f.h, x, y, z); }
    }
    c.globalAlpha = 1;
  }

  /* one set of leaves */
  function leaves(c, n, size, turn, x, y) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.translate((x % 1) * size, (y % 1) * size);       // a whole tile further on looks the same, so only the remainder counts
    c.rotate(turn);
    c.scale(size / n, size / n);
    c.fillRect(-5 * n, -5 * n, 10 * n, 10 * n);
  }

  /* The leaves for this frame, on a small sheet of its own. Two sets slide across each other
     as the film runs, so the shapes keep changing.
       print:  white where a leaf lay on the paper, black elsewhere (it is then added to the print)
       shadow: white paper, grey where a leaf's shadow falls (the page beneath is multiplied by it) */
  function light(f, p) {
    var rec = picture(LEAVES), sc = f.scene;
    var L = f.light, c = L.getContext('2d'), n = rec.img.naturalWidth, big = Math.max(L.width, L.height);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, L.width, L.height);
    if (rec.ok) {
      if (!f.leaf) f.leaf = c.createPattern(rec.img, 'repeat');
      var lean = (f.px - 0.5) * 0.03;
      c.fillStyle = f.leaf;
      if (sc.kind === 'shadow') {
        /* A sheet of paper lies mostly in the sun: a place is lit if EITHER set of leaves
           lets the light through, so only a few soft shadows cross it. */
        leaves(c, n, big * 1.5, 0.3, 0.12 + p * 0.5, 0.3 + p * 0.17);
        c.globalCompositeOperation = 'lighten';
        leaves(c, n, big * 2.2, -0.24, 0.55 - p * 0.3, 0.1 + p * 0.38);
      } else {
        /* On a sun print every leaf leaves its shape: dark here wherever EITHER set has a leaf. */
        c.globalCompositeOperation = 'multiply';
        leaves(c, n, big * 1.16, 0.3, 0.12 + p * 0.42 + lean, 0.3 + p * 0.15);
        c.globalAlpha = 0.7;
        leaves(c, n, big * 1.9, -0.24, 0.55 - p * 0.26 + lean * 0.5, 0.1 + p * 0.3);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
    }
    if (sc.kind === 'shadow') {
      /* in shadow the paper is dimmer and a little bluer, never black */
      var lift = Math.round(255 * (1 - sc.shade));
      c.globalCompositeOperation = 'screen';
      c.fillStyle = 'rgb(' + Math.round(lift * 0.9) + ',' + Math.round(lift * 0.95) + ',' + lift + ')';
      c.fillRect(0, 0, L.width, L.height);
      return L;
    }
    /* turn it inside out (leaf = white), then let through only as much white as the scene asks for */
    c.globalCompositeOperation = 'difference';
    c.fillStyle = '#fff';
    c.fillRect(0, 0, L.width, L.height);
    var v = Math.round(255 * sc.leaf);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = 'rgb(' + Math.round(v * 0.86) + ',' + Math.round(v * 0.95) + ',' + v + ')';
    c.fillRect(0, 0, L.width, L.height);
    return L;
  }

  function draw(f) {
    var c = f.ctx, sc = f.scene, p = f.shown, t0 = w.performance.now();
    f.frames++;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.imageSmoothingQuality = 'low';                    // the careful kind of scaling costs far too much to do every frame
    var bare = sc.kind === 'shadow';
    if (bare) {
      /* shadows on white: the page beneath is multiplied by this (see the styles), so white leaves it as it is */
      c.drawImage(light(f, p), 0, 0, f.w, f.h);
    } else {
      drawShots(f, p);
      if (sc.leaf > 0) {
        c.globalCompositeOperation = 'screen';          // white leaf shapes are added to the print
        c.drawImage(light(f, p), 0, 0, f.w, f.h);
      }
      c.globalCompositeOperation = 'multiply';          // the wash that keeps the words readable (see makeGrade)
      c.drawImage(f.grade, 0, 0, f.w, f.h);
      if (sc.deepen) {
        var wash = sc.deepen[0] * U.smoothstep(sc.deepen[1], sc.deepen[2], p);
        if (wash > 0.004) {
          c.globalCompositeOperation = 'source-over';
          c.fillStyle = 'rgba(' + DEEP + ', ' + wash.toFixed(3) + ')';
          c.fillRect(0, 0, f.w, f.h);
        }
      }
      /* a pool of daylight where the pointer is, like a hand lifted off the paper */
      if (f.glow > 0.01) {
        var gx = f.px * f.w, gy = f.py * f.h, R = Math.max(f.w, f.h) * 0.3;
        var g = c.createRadialGradient(gx, gy, 0, gx, gy, R);
        g.addColorStop(0, 'rgba(190, 222, 255, ' + (0.3 * f.glow).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(190, 222, 255, 0)');
        c.globalCompositeOperation = 'soft-light';
        c.globalAlpha = 1;
        c.fillStyle = g;
        c.fillRect(gx - R, gy - R, 2 * R, 2 * R);
      }
    }
    /* Grain is a nicety: only where a frame is quick to draw. That is decided once, after
       the first few frames, so that the grain never comes and goes. */
    if (f.grainy === null && f.frames > 8) f.grainy = f.cost < 7;
    if (f.quality < 0.99) f.grainy = false;
    if (!bare && f.grainy) {
      if (!f.grain) f.grain = c.createPattern(grain(), 'repeat');
      var step = Math.floor(p * 260);                    // the grain changes as the film runs, and holds still when it stops
      c.globalCompositeOperation = 'overlay';
      c.globalAlpha = 0.1;
      c.translate((step * 37) % 128, (step * 61) % 128);
      c.fillStyle = f.grain;
      c.fillRect(-128, -128, f.w + 256, f.h + 256);
      c.setTransform(1, 0, 0, 1, 0, 0);
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    /* A slow computer gets a smaller picture rather than a jerky page. One too slow even
       for that keeps the picture it has, as a still: the page matters more than the film. */
    f.cost = f.cost * 0.8 + (w.performance.now() - t0) * 0.2;
    if (f.cost > 12 && !HOLD) {
      if (f.quality > 0.3) { f.quality *= 0.7; f.cost = 0; size(f, true); }
      else if (f.cost > 22 && f.frames > 12) f.still = true;
    }
  }

  /* What keeps the words readable: the whole print washed a little deeper, the corners deeper
     still, and (where the scene asks) the top edge and the side the words sit on.
     It is a small sheet of colours that the frame is multiplied by. */
  function makeGrade(f) {
    var sc = f.scene;
    if (sc.kind === 'shadow') return null;
    var g = d.createElement('canvas');
    g.width = 200;
    g.height = Math.max(2, Math.round(200 * f.h / f.w));
    var c = g.getContext('2d'), gw = g.width, gh = g.height, t = sc.tint, b = sc.bright;
    c.fillStyle = 'rgb(' + Math.round(t[0] * b) + ',' + Math.round(t[1] * b) + ',' + Math.round(t[2] * b) + ')';
    c.fillRect(0, 0, gw, gh);
    var r = c.createRadialGradient(gw / 2, gh * 0.44, Math.min(gw, gh) * 0.22, gw / 2, gh / 2, Math.max(gw, gh) * 0.72);
    r.addColorStop(0, 'rgba(' + DEEP + ', 0)');
    r.addColorStop(1, 'rgba(' + DEEP + ', ' + sc.edge + ')');
    c.fillStyle = r;
    c.fillRect(0, 0, gw, gh);
    if (sc.top) {
      var up = c.createLinearGradient(0, 0, 0, gh * 0.26);
      up.addColorStop(0, 'rgba(' + DEEP + ', ' + sc.top + ')');
      up.addColorStop(1, 'rgba(' + DEEP + ', 0)');
      c.fillStyle = up;
      c.fillRect(0, 0, gw, gh);
    }
    if (sc.side && f.cssW / f.cssH > 1.15) {
      var l = c.createLinearGradient(0, 0, gw * 0.56, 0);
      l.addColorStop(0, 'rgba(' + DEEP + ', ' + sc.side + ')');
      l.addColorStop(0.7, 'rgba(' + DEEP + ', ' + (sc.side * 0.8).toFixed(3) + ')');
      l.addColorStop(1, 'rgba(' + DEEP + ', 0)');
      c.fillStyle = l;
      c.fillRect(0, 0, gw, gh);
    }
    return g;
  }

  function size(f, force) {
    var cw = f.canvas.clientWidth, ch = f.canvas.clientHeight;
    if (!cw || !ch) return;
    var dpr = Math.min(w.devicePixelRatio || 1, 2);
    var most = f.scene.kind === 'shadow' ? MAX_SOFT : MAX_PIXELS;
    var k = Math.min(1, Math.sqrt(most * f.quality / (cw * ch * dpr * dpr)));
    var W = Math.max(2, Math.round(cw * dpr * k)), H = Math.max(2, Math.round(ch * dpr * k));
    if (!force && W === f.w && H === f.h) return;
    f.w = f.canvas.width = W;
    f.h = f.canvas.height = H;
    f.cssW = cw; f.cssH = ch;
    f.unit = W / cw;                                    // canvas pixels for one pixel of the page
    f.light.width = Math.ceil(W / 2);                   // leaf shapes have soft edges: half the size is plenty
    f.light.height = Math.ceil(H / 2);
    f.grade = makeGrade(f);
    f.dirty = true;
  }

  /* ------------------------------------------------------------------ *
   * One clock for everything that follows the scroll. It runs only while
   * something is still moving, then stops.
   * ------------------------------------------------------------------ */
  var films = [], movers = [], raf = 0, last = 0;

  function wake() { if (!raf) raf = w.requestAnimationFrame(tick); }

  function tick(now) {
    raf = 0;
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016, vh = w.innerHeight, busy = false, i;
    last = now;
    for (i = 0; i < films.length; i++) if (stepFilm(films[i], dt, vh)) busy = true;
    for (i = 0; i < movers.length; i++) if (movers[i](dt, vh)) busy = true;
    if (busy) wake(); else last = 0;
  }

  function stepFilm(f, dt, vh) {
    if (!f.seen || (f.still && !f.dirty)) return false;
    if (d.documentElement.classList.contains('aoc-locked')) return false;     // a book is open over the page: nothing behind it can be seen
    if (!f.w) { size(f); if (!f.w) return false; }
    var r = f.track.getBoundingClientRect(), goal;
    if (f.scene.pace === 'distance') {
      f.reach = 2.4 * vh;                               // one "length" of film for every 2.4 windows scrolled
      goal = Math.max(0, -r.top) / f.reach;
    } else {
      var span = r.height - vh;
      goal = span > 1 ? U.clamp(-r.top / span, 0, 1) : 0;
    }
    var ease = 1 - Math.exp(-dt / 0.16), moving = false;
    if (f.shown < 0) f.shown = goal;                    // the first frame starts where the page already is
    if (f.still) goal = f.shown;                        // too slow to follow the scroll: hold the picture
    var dp = goal - f.shown;
    if (Math.abs(dp) > 0.00012) { f.shown += dp * ease; f.dirty = moving = true; }
    else if (dp) { f.shown = goal; f.dirty = true; }
    var gx = f.tx - f.px, gy = f.ty - f.py, gg = (f.over ? 1 : 0) - f.glow;
    if (Math.abs(gx) + Math.abs(gy) > 0.0006 || Math.abs(gg) > 0.008) {
      f.px += gx * ease * 0.55; f.py += gy * ease * 0.55; f.glow += gg * ease * 0.4;
      f.dirty = moving = true;
    }
    if (f.dirty) {
      f.dirty = false;
      draw(f);
      if (f.dirty) moving = true;                       // the frame asked to be drawn again (it changed size)
    }
    return moving;
  }

  w.addEventListener('scroll', wake, { passive: true });
  w.addEventListener('resize', wake);
  w.addEventListener('load', wake);

  /* ------------------------------------------------------------------ *
   * AOC.Film.create(host, options)
   *   scene   one of the names in SCENES
   *   track   the element whose passage up the window the film follows (default: host)
   *   fill    true when host already fills the window and stays put (a pinned scene, the wall):
   *           the film just fills it. Otherwise the film is hung behind the whole of host
   *           and rides down it with the window.
   *   before  put the film in front of everything before this child of host, behind it and the rest
   *   over    true to lay the film over everything in host (shadows falling across the post box)
   * Returns null when the film is switched off or not wanted (see the top of this file).
   * ------------------------------------------------------------------ */
  function create(host, opts) {
    opts = opts || {};
    var scene = SCENES[opts.scene];
    if (!host || !scene || !allowed()) return null;
    var canvas = U.el('canvas', 'aoc-film aoc-film--' + opts.scene, { 'aria-hidden': 'true' });
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var holder = canvas;
    if (!opts.fill) {
      holder = U.el('div', 'aoc-film-rail', { 'aria-hidden': 'true' });
      holder.appendChild(canvas);
    }
    /* a scene that is only shadow is blended with the page beneath it (see the styles) */
    if (scene.kind === 'shadow') holder.classList.add('aoc-film-over', 'aoc-film-over--shadow');
    if (opts.over) host.appendChild(holder); else host.insertBefore(holder, opts.before || host.firstChild);
    host.classList.add(opts.fill ? 'has-film-inside' : 'has-film');

    var f = {
      canvas: canvas, ctx: ctx, scene: scene, track: opts.track || host,
      light: d.createElement('canvas'), grade: null, leaf: null, grain: null,
      w: 0, h: 0, cssW: 0, cssH: 0, unit: 1, reach: 1, quality: 1, cost: 0, frames: 0,
      shown: -1, px: 0.5, py: 0.5, tx: 0.5, ty: 0.5, over: false, glow: 0,
      seen: !w.IntersectionObserver, dirty: true, eager: false, still: false,
      grainy: HOLD ? true : null                         // null = not decided yet
    };
    films.push(f);
    picture(LEAVES);
    (scene.shots || []).forEach(function (s) { picture(s.soft); });

    var offs = [];
    if (w.IntersectionObserver) {
      var io = new w.IntersectionObserver(function (entries) {
        f.seen = entries[entries.length - 1].isIntersecting;
        if (f.seen) {
          /* about to be on screen: fetch the sharp photographs now, so the focus pull is ready */
          if (!f.eager) { f.eager = true; (scene.shots || []).forEach(function (s) { picture(s.sharp); }); }
          f.dirty = true;
          wake();
        }
      }, { rootMargin: '25% 0px' });
      io.observe(canvas);
      offs.push(function () { io.disconnect(); });
    } else (scene.shots || []).forEach(function (s) { picture(s.sharp); });
    if (w.ResizeObserver) {
      var ro = new w.ResizeObserver(function () { size(f); wake(); });
      ro.observe(canvas);
      offs.push(function () { ro.disconnect(); });
    } else offs.push(U.on(w, 'resize', function () { size(f); }));
    if (FINE) {
      offs.push(U.on(host, 'pointermove', function (ev) {
        var r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) return;
        f.tx = U.clamp((ev.clientX - r.left) / r.width, 0, 1);
        f.ty = U.clamp((ev.clientY - r.top) / r.height, 0, 1);
        f.over = true;
        wake();
      }));
      offs.push(U.on(host, 'pointerleave', function () { f.over = false; wake(); }));
    }
    size(f);
    wake();

    return {
      canvas: canvas,
      scene: opts.scene,
      /* for tests: where the film is (0..1 for a 'track' scene), how big it is being drawn, how many frames so far,
         and how long a frame takes to draw (milliseconds, averaged) */
      state: function () { return { at: f.shown, width: f.w, height: f.h, seen: f.seen, quality: f.quality, frames: f.frames, cost: f.cost, still: f.still }; },
      destroy: function () {
        offs.forEach(function (off) { off(); });
        films.splice(films.indexOf(f), 1);
        holder.remove();
        host.classList.remove('has-film', 'has-film-inside');
      }
    };
  }

  /* ------------------------------------------------------------------ *
   * Page furniture that moves with the scroll.
   *
   * settle(anchor, fn, { rise }): fn(v) is called with v going from 0 to 1 as the
   *   top of `anchor` rises from the bottom edge of the window to `rise` of the way
   *   up it (0.2 = a fifth). `anchor` must not itself be moved by fn. Use it to bring
   *   things to rest as they arrive. Without motion, fn(1) is called once.
   *
   * drift(el, anchor, rate): el slides a little against the page as `anchor` passes
   *   the middle of the window (rate 0.1 = a tenth of the distance), for depth.
   * ------------------------------------------------------------------ */
  function settle(anchor, fn, opts) {
    if (!anchor) return;
    if (!allowed()) { fn(1); return; }
    var rise = (opts && opts.rise) || 0.2, shown = -1;
    movers.push(function (dt, vh) {
      var goal = U.clamp((vh - anchor.getBoundingClientRect().top) / (vh * rise), 0, 1);
      if (shown < 0) { shown = goal; fn(shown); return false; }
      var dv = goal - shown;
      if (Math.abs(dv) < 0.002) {
        if (dv) { shown = goal; fn(shown); }
        return false;
      }
      shown += dv * (1 - Math.exp(-dt / 0.15));
      fn(shown);
      return true;
    });
    wake();
  }

  function drift(el, anchor, rate) {
    if (!el || !anchor || !allowed()) return;
    var was = null;
    movers.push(function (dt, vh) {
      var r = anchor.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return false;       // nowhere near the window
      var y = Math.round((r.top + r.height / 2 - vh / 2) * rate * 2) / 2;
      if (y !== was) { was = y; el.style.transform = y ? 'translate3d(0,' + y + 'px,0)' : ''; }
      return false;
    });
    wake();
  }

  AOC.Film = {
    create: create,
    settle: settle,
    drift: drift,
    on: allowed,                 // true when films and scroll motion are in use on this page
    scenes: SCENES
  };
})(window, document);
