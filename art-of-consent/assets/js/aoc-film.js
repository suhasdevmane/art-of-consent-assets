/*!
 * The Art of Consent - custom site code
 * aoc-film.js : the film behind the pages.
 *
 * A picture that fills the window behind the page and plays as the visitor
 * scrolls: forwards going down, backwards going up, still when they stop.
 *
 * It is not a video file. Every frame is drawn here, on a <canvas>, from one
 * number (how far the page has been scrolled), out of ordinary pictures:
 *
 *   - the Consent Lab's own photographs of its workshop table, seen through a
 *     slowly moving camera that pulls them into focus
 *   - the wooden desk the tiles lie on
 *   - window light falling through leaves, whose shadows drift across all of it
 *
 * Scenes:   arrive   the workshop table comes into focus      (homepage, behind the title)
 *           gather   along the table, from drawing to drawing (homepage, behind the tiles)
 *           desk     the desk in moving light                 (tile page; "from the Consent Lab")
 *           paper    the shadows of the leaves alone          (over the homepage's sheets of paper)
 *           hall     the light alone                          (over the letterbox door)
 *
 * Nothing moves unless the visitor scrolls or moves the pointer. The film is
 * left out altogether when the visitor prefers reduced motion, inside the
 * Squarespace editor, or when AOC_CONFIG.film is false. Without it every page
 * looks exactly as it did before.
 *
 * To change what a scene shows, edit SCENES below. To use other photographs,
 * replace the files in img/lab/ and run tools/build_film.py.
 *
 * Also here: AOC.Film.settle() and AOC.Film.drift(), for page furniture that
 * moves with the scroll (tiles dealt on to the desk, a row number sliding by).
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
  var SUN = '#fff1dc';                     // light coming through the window
  var MAX_PIXELS = 1300000;                // the film is drawn no larger than this, then stretched: it is a backdrop
  var MAX_SOFT = 340000;                   // light alone and shadow alone have no detail to lose, so they are drawn smaller still

  function allowed() { return !OFF && !AOC.reducedMotion() && !AOC.inEditor(); }

  /* ------------------------------------------------------------------ *
   * The scenes.
   *
   * A "shot" is one photograph and a camera move across it:
   *   from / to   where the camera looks at the start and end of the shot:
   *               [across 0..1, down 0..1, zoom]  (zoom 1 just fills the window)
   *   span        the part of the scene the shot lasts for (0 = start, 1 = end);
   *               where two shots overlap, one dissolves into the other
   *   focus       the shot is out of focus before focus[0] and sharp after focus[1]
   *   sharpness   how sharp "sharp" is (1 = fully)
   *
   * bright  how bright the picture is left (1 = as photographed). Kept low, so
   *         that the words in front of it stay easy to read.
   * tint    the colour of the light in the room [red, green, blue]
   * edge    how much darker the corners are;  top / side: the same for the top
   *         edge (behind the site's menu) and the left side (behind a column of words)
   * kind    'room' = photographs;  'wood' = the desk;  'shadow' = nothing but the shadows of the
 *         leaves, laid over whatever the page already shows (paper);  'light' = nothing but the
 *         light, added to whatever the page already shows (the dark door)
 * shade   how dark the shadows of the leaves are (0 = no shadows)
   * dusk    [how much darker the scene starts, the point by which it has brightened]
   * pace    'track'    = the scene lasts exactly as long as its section of the page
   *         'distance' = it simply keeps going for as long as the page scrolls
   * ------------------------------------------------------------------ */
  var SCENES = {
    arrive: {
      kind: 'room', pace: 'track', bright: 0.62, tint: [255, 228, 194], edge: 0.7, top: 0.5, shade: 0.58, dusk: [0.18, 0.2],
      shots: [
        { sharp: 'img/lab/lab-1.webp', soft: 'img/film/room-1.webp', span: [0, 0.6],
          from: [0.60, 0.52, 1.10], to: [0.45, 0.74, 1.62], focus: [0.02, 0.2], sharpness: 1 }
      ]
    },
    gather: {
      kind: 'room', pace: 'track', bright: 0.74, tint: [255, 228, 194], edge: 0.56, top: 0.5, side: 0.7, shade: 0.5,
      shots: [
        { sharp: 'img/lab/lab-2.webp', soft: 'img/film/room-2.webp', span: [0, 0.64],
          from: [0.50, 0.30, 1.22], to: [0.52, 0.60, 1.08], focus: [0.16, 0.42], sharpness: 0.6 },
        { sharp: 'img/lab/lab-3.webp', soft: 'img/film/room-3.webp', span: [0.5, 1],
          from: [0.56, 0.36, 1.34], to: [0.50, 0.62, 1.12], focus: [0.66, 0.92], sharpness: 0.75 }
      ]
    },
    /* the desk photograph is dark, so where the sun reaches it the wood is shown brighter than photographed (gain) */
    desk: { kind: 'wood', pace: 'distance', wood: 'img/desk/desk.webp', gain: 1.9, bright: 1, tint: [255, 240, 218], edge: 0.7, top: 0.3, shade: 0.66 },
    paper: { kind: 'shadow', pace: 'distance', shade: 0.1 },
    hall: { kind: 'light', pace: 'distance', glow: 0.26 }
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

  /* film grain: a small square of noise, laid over each frame at a different place */
  var grainTile = null;
  function grain() {
    if (grainTile) return grainTile;
    var g = d.createElement('canvas');
    g.width = g.height = 128;
    var c = g.getContext('2d'), im = c.createImageData(128, 128), s = 20261119;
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
    c.fillStyle = '#0b0908';
    c.fillRect(0, 0, f.w, f.h);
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

  /* The desk photograph repeats without a seam. It is scaled once, to the size it is
     shown at, so that each frame only has to lay it down. */
  function board(f) {
    var rec = picture(f.scene.wood);
    if (!rec.ok) return null;
    var width = Math.max(64, Math.round(Math.max(1400, f.cssW) * f.unit));
    if (!f.board || f.board.width !== width) {
      f.board = d.createElement('canvas');
      f.board.width = width;
      f.board.height = Math.round(width * rec.img.naturalHeight / rec.img.naturalWidth);
      var b = f.board.getContext('2d');
      b.imageSmoothingQuality = 'high';
      b.drawImage(rec.img, 0, 0, f.board.width, f.board.height);
      if (f.scene.gain > 1) {
        /* "colour dodge" with this grey multiplies every colour by exactly the gain */
        var grey = Math.round(255 * (1 - 1 / f.scene.gain));
        b.globalCompositeOperation = 'color-dodge';
        b.fillStyle = 'rgb(' + grey + ',' + grey + ',' + grey + ')';
        b.fillRect(0, 0, f.board.width, f.board.height);
      }
      f.wood = f.ctx.createPattern(f.board, 'repeat');
    }
    return f.board;
  }

  function drawWood(f, p) {
    var c = f.ctx, b = board(f);
    c.fillStyle = '#24170e';
    c.fillRect(0, 0, f.w, f.h);
    if (!b) return;
    /* the desk slides by more slowly than the page: it is a little further from the eye than the tiles */
    var ox = Math.round((f.w - b.width) / 2 - (f.px - 0.5) * 16 * f.unit);
    var oy = Math.round(-(p * f.reach * 0.14 * f.unit) % b.height - (f.py - 0.5) * 12 * f.unit);
    c.save();
    c.translate(ox, oy);
    c.fillStyle = f.wood;
    c.fillRect(-ox, -oy, f.w, f.h);
    c.restore();
  }

  /* one set of leaves between the window and the table */
  function leaves(c, n, size, turn, x, y) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.translate((x % 1) * size, (y % 1) * size);       // a whole tile further on looks the same, so only the remainder counts
    c.rotate(turn);
    c.scale(size / n, size / n);
    c.fillRect(-5 * n, -5 * n, 10 * n, 10 * n);
  }

  /* The light for this frame, on a small sheet of its own: sunlight where it gets
     through two sets of leaves, shadow elsewhere. As the film runs the two sets slide
     across each other, so the patches of light keep changing shape. */
  function light(f, p) {
    var rec = picture(LEAVES), sc = f.scene;
    var L = f.light, c = L.getContext('2d'), n = rec.img.naturalWidth, big = Math.max(L.width, L.height);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = sc.kind === 'shadow' ? '#fff' : SUN;      // over paper only the shadows are added, so the light itself is plain white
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
        /* Everywhere else a place is lit only where BOTH let it through: pools of light in the shade. */
        c.globalCompositeOperation = 'multiply';
        leaves(c, n, big * 1.08, 0.3, 0.12 + p * 0.5 + lean, 0.3 + p * 0.17);
        c.globalAlpha = 0.82;
        leaves(c, n, big * 1.72, -0.24, 0.55 - p * 0.3 + lean * 0.5, 0.1 + p * 0.38);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
    }
    if (sc.kind === 'light') return L;
    /* in shadow a surface is dimmer, never black: a little cooler on the table, a little warmer on cream paper */
    var lift = Math.round(255 * (1 - sc.shade));
    c.globalCompositeOperation = 'screen';
    c.fillStyle = sc.kind === 'shadow'
      ? 'rgb(' + lift + ',' + Math.round(lift * 0.97) + ',' + Math.round(lift * 0.92) + ')'
      : 'rgb(' + Math.round(lift * 0.94) + ',' + Math.round(lift * 0.96) + ',' + lift + ')';
    c.fillRect(0, 0, L.width, L.height);
    if (sc.kind === 'shadow') return L;
    /* the same sheet carries the dimming that keeps the words readable (see makeGrade) */
    c.globalCompositeOperation = 'multiply';
    c.drawImage(f.grade, 0, 0, L.width, L.height);
    if (sc.dusk) {
      var night = sc.dusk[0] * (1 - U.smoothstep(0, sc.dusk[1], p));
      if (night > 0.004) {
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = 'rgba(8, 6, 5, ' + night.toFixed(3) + ')';
        c.fillRect(0, 0, L.width, L.height);
      }
    }
    return L;
  }

  function draw(f) {
    var c = f.ctx, sc = f.scene, p = f.shown, t0 = w.performance.now();
    f.frames++;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.imageSmoothingQuality = 'low';                    // the careful kind of scaling costs far too much to do every frame
    var bare = sc.kind === 'light' || sc.kind === 'shadow';
    if (sc.kind === 'shadow') {
      /* shadows on white: the page beneath is multiplied by this (see the styles), so white leaves it as it is */
      c.drawImage(light(f, p), 0, 0, f.w, f.h);
    } else if (sc.kind === 'light') {
      /* light on black: it is added to the page beneath, so black leaves it as it is */
      c.fillStyle = '#000';
      c.fillRect(0, 0, f.w, f.h);
      c.globalAlpha = sc.glow;
      c.drawImage(light(f, p), 0, 0, f.w, f.h);
    } else {
      if (sc.kind === 'wood') drawWood(f, p); else drawShots(f, p);
      c.globalCompositeOperation = 'multiply';
      c.drawImage(light(f, p), 0, 0, f.w, f.h);
    }
    /* a pool of warm light where the pointer is, like a lamp held over the table */
    if (f.glow > 0.01 && sc.kind !== 'shadow') {
      var gx = f.px * f.w, gy = f.py * f.h, R = Math.max(f.w, f.h) * 0.3;
      var g = c.createRadialGradient(gx, gy, 0, gx, gy, R);
      g.addColorStop(0, 'rgba(255, 214, 160, ' + ((bare ? 0.1 : 0.34) * f.glow).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255, 214, 160, 0)');
      c.globalCompositeOperation = bare ? 'screen' : 'soft-light';
      c.globalAlpha = 1;
      c.fillStyle = g;
      c.fillRect(gx - R, gy - R, 2 * R, 2 * R);
    }
    /* Film grain is a nicety: only where a frame is quick to draw. That is decided once, after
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

  /* What keeps the words readable: the whole picture dimmed and warmed, the corners darker
     still, and (where the scene asks) the top edge and the side the words sit on.
     It is a small sheet of colours that the frame is multiplied by. */
  function makeGrade(f) {
    var sc = f.scene;
    if (sc.kind === 'light' || sc.kind === 'shadow') return null;
    var g = d.createElement('canvas');
    g.width = 200;
    g.height = Math.max(2, Math.round(200 * f.h / f.w));
    var c = g.getContext('2d'), gw = g.width, gh = g.height, t = sc.tint, b = sc.bright;
    c.fillStyle = 'rgb(' + Math.round(t[0] * b) + ',' + Math.round(t[1] * b) + ',' + Math.round(t[2] * b) + ')';
    c.fillRect(0, 0, gw, gh);
    var r = c.createRadialGradient(gw / 2, gh * 0.44, Math.min(gw, gh) * 0.22, gw / 2, gh / 2, Math.max(gw, gh) * 0.72);
    r.addColorStop(0, 'rgba(8, 5, 3, 0)');
    r.addColorStop(1, 'rgba(8, 5, 3, ' + sc.edge + ')');
    c.fillStyle = r;
    c.fillRect(0, 0, gw, gh);
    if (sc.top) {
      var up = c.createLinearGradient(0, 0, 0, gh * 0.26);
      up.addColorStop(0, 'rgba(8, 5, 3, ' + sc.top + ')');
      up.addColorStop(1, 'rgba(8, 5, 3, 0)');
      c.fillStyle = up;
      c.fillRect(0, 0, gw, gh);
    }
    if (sc.side && f.cssW / f.cssH > 1.15) {
      var l = c.createLinearGradient(0, 0, gw * 0.56, 0);
      l.addColorStop(0, 'rgba(8, 5, 3, ' + sc.side + ')');
      l.addColorStop(0.7, 'rgba(8, 5, 3, ' + (sc.side * 0.8).toFixed(3) + ')');
      l.addColorStop(1, 'rgba(8, 5, 3, 0)');
      c.fillStyle = l;
      c.fillRect(0, 0, gw, gh);
    }
    return g;
  }

  function size(f, force) {
    var cw = f.canvas.clientWidth, ch = f.canvas.clientHeight;
    if (!cw || !ch) return;
    var dpr = Math.min(w.devicePixelRatio || 1, 2);
    var most = f.scene.kind === 'light' || f.scene.kind === 'shadow' ? MAX_SOFT : MAX_PIXELS;
    var k = Math.min(1, Math.sqrt(most * f.quality / (cw * ch * dpr * dpr)));
    var W = Math.max(2, Math.round(cw * dpr * k)), H = Math.max(2, Math.round(ch * dpr * k));
    if (!force && W === f.w && H === f.h) return;
    f.w = f.canvas.width = W;
    f.h = f.canvas.height = H;
    f.cssW = cw; f.cssH = ch;
    f.unit = W / cw;                                    // canvas pixels for one pixel of the page
    var part = most === MAX_SOFT ? 2 : 3;               // the light is soft: a third of the size is plenty (half, for the films that are small already)
    f.light.width = Math.ceil(W / part);
    f.light.height = Math.ceil(H / part);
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
   *   fill    true when host already fills the window and stays put (a pinned scene, a door):
   *           the film just fills it. Otherwise the film is hung behind the whole of host
   *           and rides down it with the window.
   *   before  put the film in front of everything before this child of host, behind it and the rest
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
    /* a scene that is only light, or only shadow, is blended with the page beneath it (see the styles) */
    if (scene.kind === 'light' || scene.kind === 'shadow') holder.classList.add('aoc-film-over', 'aoc-film-over--' + scene.kind);
    host.insertBefore(holder, opts.before || host.firstChild);
    host.classList.add(opts.fill ? 'has-film-inside' : 'has-film');

    var f = {
      canvas: canvas, ctx: ctx, scene: scene, track: opts.track || host,
      light: d.createElement('canvas'), grade: null, board: null, wood: null, leaf: null, grain: null,
      w: 0, h: 0, cssW: 0, cssH: 0, unit: 1, reach: 1, quality: 1, cost: 0, frames: 0,
      shown: -1, px: 0.5, py: 0.5, tx: 0.5, ty: 0.5, over: false, glow: 0,
      seen: !w.IntersectionObserver, dirty: true, eager: false, still: false,
      grainy: HOLD ? true : null                         // null = not decided yet
    };
    films.push(f);
    picture(LEAVES);
    if (scene.wood) picture(scene.wood);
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
