/*!
 * The Art of Consent - custom site code
 * aoc-workbook.js : lets a visitor write and draw on the pages of a book.
 *
 * WHAT A VISITOR CAN DO
 *   - type into the rows of the tables (one field per cell)
 *   - write a note anywhere on a page
 *   - draw with a finger, a mouse, a trackpad or an iPad pencil
 *   - choose from the palette or pick any colour of their own
 *   - download a finished page as a picture
 *
 * WHERE IT IS KEPT - AND FOR HOW LONG
 *   Everything stays in the visitor's own browser (localStorage). Nothing is
 *   sent anywhere, so nobody else can see it - not even the research team.
 *   It is erased automatically AOC.config.keepWritingDays (7) days after the
 *   first mark was made, and the visitor can erase it at once at any time.
 *
 * HOW IT SITS ON THE BOOK
 *   While a page lies still, the ink is an ordinary layer placed exactly over
 *   the page, so drawing is instant and typing uses real form fields. The
 *   moment a page starts to turn, that ink is pressed into the picture of the
 *   page so it bends and travels with the paper.
 *
 * Attached automatically to any book defined with  interactive: true .
 */
(function (w, d) {
  'use strict';

  var AOC = w.AOC, U = AOC.util;

  var PALETTE = [
    ['Ink', '#1f2747'], ['Rust', '#bf4f2c'], ['Dark red', '#8f2420'], ['Rose', '#e3849b'],
    ['Orange', '#ea8527'], ['Teal', '#3b97ad'], ['Ochre', '#d19c1a']
  ];
  var WIDTHS = [['Fine', 0.0022], ['Medium', 0.0048], ['Bold', 0.0105]];   // as a share of the page width
  var COMPOSITE_W = 1600;          // picture used while a page is turning
  var EXPORT_W = 2200;             // picture a visitor downloads

  var ICON = {
    read: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5V4.5a1.5 1.5 0 0 1 3 0V10m0-3.5a1.5 1.5 0 0 1 3 0V13c0 4-2 7-6 7-3 0-4.5-1.5-6-4l-2-3.4a1.4 1.4 0 0 1 2.4-1.4L8 13"/></svg>',
    draw: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1zM14 7l3 3"/></svg>',
    write: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h12M12 6v13M9 19h6"/></svg>',
    erase: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 19 4 14.5 13.5 5l6.5 6.5L12.5 19zM9.5 9l6.5 6.5M8.5 19H20"/></svg>',
    undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7 4 11l4 4M4 11h10a5 5 0 0 1 0 10h-3"/></svg>',
    clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 10.5v6M13.5 10.5v6"/></svg>',
    save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14"/></svg>'
  };

  var attached = [];

  function attach(book, opts) {
    var pages = opts.pages;
    var key = 'wb:' + opts.id;
    var box = AOC.store.get(key);
    var data = box && box.value && box.value.pages ? box.value : { v: 1, pages: {} };
    var expires = box ? box.expires : null;
    var tool = 'read', colour = PALETTE[0][1], width = WIDTHS[1][1];
    var current = -1;                 // index of the page whose live layer is showing
    var rect = { width: 1, height: 1 };
    var baseImg = {}, composite = {}, stale = {};
    var saveTimer = 0, bakeTimer = 0;
    var destroyed = false;
    /* full = the whole book can be written and drawn on (the blue-tile books).
       Otherwise only a page with a drawing pad is live, and the rest are for reading. */
    var full = !!opts.interactive;

    /* what the visitor has put on page i:  f typed fields, s pen strokes, n notes, m placed flower shapes */
    function pd(i) {
      var n = pages[i].n;
      var p = data.pages[n] || (data.pages[n] = { f: {}, s: [], n: [], m: [] });
      if (!p.m) p.m = [];
      return p;
    }
    function hasInk(i) {
      var p = data.pages[pages[i].n];
      if (pages[i].pad && paletteChanged(i)) return true;
      return !!p && (p.s.length > 0 || p.n.length > 0 || (!!p.m && p.m.length > 0) || Object.keys(p.f).some(function (k) { return p.f[k]; }));
    }

    /* ---- the live layer over the page -------------------------------------- */
    var layer = U.el('div', 'aoc-wb');
    var ink = U.el('canvas', 'aoc-wb__ink', { 'aria-hidden': 'true' });
    var fieldsEl = U.el('div', 'aoc-wb__fields');
    var notesEl = U.el('div', 'aoc-wb__notes');
    layer.appendChild(ink);
    layer.appendChild(fieldsEl);
    layer.appendChild(notesEl);
    book.overlay.appendChild(layer);
    layer.hidden = true;
    var ctx = ink.getContext('2d');

    /* ---- toolbar ------------------------------------------------------------ */
    var bar = U.el('div', 'aoc-wb-bar', { role: 'toolbar', 'aria-label': 'Writing and drawing tools' });
    function group(label) {
      var g = U.el('div', 'aoc-wb-bar__group', { role: 'group', 'aria-label': label });
      bar.appendChild(g);
      return g;
    }
    function button(parent, cls, label, html) {
      var b = U.el('button', 'aoc-wb-bar__btn ' + (cls || ''), { type: 'button', 'aria-label': label, title: label, html: html || '' });
      parent.appendChild(b);
      return b;
    }
    var gTool = group('Tool');
    var toolBtns = {
      read: button(gTool, '', 'Turn pages and type in the tables', ICON.read),
      draw: button(gTool, '', 'Draw', ICON.draw),
      write: button(gTool, '', 'Write a note anywhere on the page', ICON.write),
      erase: button(gTool, '', 'Rub out drawings and notes', ICON.erase)
    };
    var gColour = group('Colour');
    var swatches = PALETTE.map(function (c) {
      var b = button(gColour, 'aoc-wb-bar__swatch', c[0]);
      b.style.setProperty('--c', c[1]);
      U.onTap(b, function () { setColour(c[1]); });      // onTap, not "click": a tap straight after a quick stroke must still count
      return b;
    });
    var customWrap = U.el('label', 'aoc-wb-bar__btn aoc-wb-bar__swatch aoc-wb-bar__swatch--own', { title: 'Choose your own colour' });
    var custom = U.el('input', '', { type: 'color', value: '#7a3fa0', 'aria-label': 'Choose your own colour' });
    customWrap.appendChild(custom);
    gColour.appendChild(customWrap);
    var gWidth = group('Line thickness');
    var widthBtns = WIDTHS.map(function (wd, i) {
      var b = button(gWidth, 'aoc-wb-bar__width', wd[0] + ' line', '<span style="--w:' + (2 + i * 3.5) + 'px"></span>');
      U.onTap(b, function () { setWidth(wd[1]); });
      return b;
    });
    var gAct = group('Page');
    var btnUndo = button(gAct, '', 'Undo the last mark', ICON.undo);
    var btnClear = button(gAct, '', 'Clear this page', ICON.clear);
    var btnSave = button(gAct, '', 'Download this page as a picture', ICON.save);
    var keep = U.el('p', 'aoc-wb-bar__keep');
    var keepText = U.el('span');
    var btnErase = U.el('button', 'aoc-wb-bar__erase', { type: 'button', text: 'Erase everything now' });
    keep.appendChild(keepText);
    keep.appendChild(btnErase);
    bar.appendChild(keep);
    book.el.appendChild(bar);
    bar.hidden = !full;

    /* On a small screen the table cells are tiny, so whatever is being typed is
       also shown large at the top of the window, above the on-screen keyboard. */
    var mirror = U.el('p', 'aoc-wb-mirror', { 'aria-hidden': 'true', hidden: '' });
    var mirrorLabel = U.el('span', 'aoc-wb-mirror__label');
    var mirrorText = U.el('span', 'aoc-wb-mirror__text');
    mirror.appendChild(mirrorLabel);
    mirror.appendChild(mirrorText);
    book.el.appendChild(mirror);
    function reflect(input, label) {
      if (!input || rect.width > 640) { mirror.hidden = true; return; }
      mirrorLabel.textContent = label;
      mirrorText.textContent = input.value || '…';
      mirror.hidden = false;
    }

    function setTool(t, viaKeyboard) {
      tool = t;
      Object.keys(toolBtns).forEach(function (k) { toolBtns[k].setAttribute('aria-pressed', k === t ? 'true' : 'false'); });
      layer.setAttribute('data-tool', t);
      if (t === 'write' && viaKeyboard && current >= 0) addNote(0.5, 0.45, true);   // no pointer: put the note mid-page
    }
    function setColour(c) {
      colour = c;
      swatches.forEach(function (b, i) { b.setAttribute('aria-pressed', PALETTE[i][1] === c ? 'true' : 'false'); });
      customWrap.classList.toggle('is-on', !PALETTE.some(function (p) { return p[1] === c; }));
      if (tool === 'read' || tool === 'erase') setTool('draw');
    }
    function setWidth(v) {
      width = v;
      widthBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', WIDTHS[i][1] === v ? 'true' : 'false'); });
      if (tool !== 'draw') setTool('draw');
    }
    Object.keys(toolBtns).forEach(function (k) {
      /* pressed from the keyboard (a click that no pointer made), "write" puts its note mid-page */
      U.onTap(toolBtns[k], function (ev) { setTool(k, ev.type === 'click' && ev.detail === 0); });
    });
    custom.addEventListener('input', function () { customWrap.style.setProperty('--c', custom.value); setColour(custom.value); });

    function keepLabel() {
      if (!expires) {
        keepText.textContent = 'Your marks stay on this device only, for ' + AOC.config.keepWritingDays + ' days. ';
        btnErase.hidden = true;
      } else {
        var when = new Date(expires).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
        keepText.textContent = 'On this device only · erased on ' + when + '. ';
        btnErase.hidden = false;
      }
    }

    /* ---- saving ------------------------------------------------------------- */
    function touch(i) {
      stale[i] = true;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 350);
      clearTimeout(bakeTimer);
      bakeTimer = setTimeout(function () { if (!destroyed) bake(i); }, 900);
    }
    function save() {
      clearTimeout(saveTimer);
      var any = pages.some(function (_p, i) { return hasInk(i); });
      if (!any) {
        AOC.store.remove(key);
        expires = null;
      } else {
        var saved = AOC.store.set(key, data, AOC.config.keepWritingDays);
        expires = saved ? saved.expires : expires;
      }
      keepLabel();
    }

    /* ---- drawing ink (used for the live layer, the turning page and the download) --- */
    function strokePath(c, s, cw, ch) {
      var p = s.p, n = p.length / 2;
      c.beginPath();
      if (n === 1) {
        c.arc(p[0] / 10000 * cw, p[1] / 10000 * ch, Math.max(0.6, s.w * cw / 2), 0, Math.PI * 2);
        c.fillStyle = s.c;
        c.fill();
        return;
      }
      c.moveTo(p[0] / 10000 * cw, p[1] / 10000 * ch);
      for (var i = 1; i < n - 1; i++) {                 // smooth through the midpoints
        var x = p[2 * i] / 10000 * cw, y = p[2 * i + 1] / 10000 * ch;
        var nx = p[2 * i + 2] / 10000 * cw, ny = p[2 * i + 3] / 10000 * ch;
        c.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      }
      c.lineTo(p[2 * n - 2] / 10000 * cw, p[2 * n - 1] / 10000 * ch);
      c.strokeStyle = s.c;
      c.lineWidth = Math.max(0.6, s.w * cw);
      c.stroke();
    }
    function drawStrokes(c, i, cw, ch) {
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.globalAlpha = 0.94;
      pd(i).s.forEach(function (s) { strokePath(c, s, cw, ch); });
      c.restore();
    }
    /* typed words, drawn as ink (only needed where there are no live form fields) */
    function drawWords(c, i, cw, ch) {
      var p = pd(i);
      c.save();
      c.textBaseline = 'middle';
      c.fillStyle = PALETTE[0][1];
      (pages[i].fields || []).forEach(function (f) {
        var text = p.f[f.id];
        if (!text) return;
        var size = fieldFont(f, ch);
        c.font = '500 ' + size + 'px Caveat, "Segoe Print", cursive';
        c.save();
        c.beginPath();
        c.rect(f.x * cw, f.y * ch, f.w * cw, f.h * ch);
        c.clip();
        c.fillText(text, (f.x + 0.004) * cw, (f.y + f.h * 0.54) * ch);
        c.restore();
      });
      p.n.forEach(function (note) {
        var size = 0.03 * ch;
        c.font = '500 ' + size + 'px Caveat, "Segoe Print", cursive';
        c.fillStyle = note.c;
        c.textBaseline = 'top';
        String(note.t).split('\n').forEach(function (line, k) {
          c.fillText(line, note.x * cw, note.y * ch + k * size * 1.12);
        });
      });
      c.restore();
    }
    function fieldFont(f, ch) { return Math.max(7, Math.min(f.h * 0.86, 0.031) * ch); }

    /* ====================================================================
     * The drawing pad: pick a flower shape and a colour, place it on a line.
     *
     * Only on a page whose artwork was built with a pad
     * (tools/pages/draw-online.html). Everything about the pad - where the
     * paper is, the shapes, the colours, where each button sits - comes from
     * that artwork through the page list, so nothing is positioned by hand here.
     * ==================================================================== */
    var PW = 2200, PH = 1700;                 // the artwork's own pixel grid; all pad geometry uses it
    var NS = 'http://www.w3.org/2000/svg';
    var pad = null;                           // the pad of the page on show (null on every other page)

    function padSpec(i) { return pages[i].pad || null; }
    function palette(i) {
      return data.palette || padSpec(i).feelings.map(function (f) { return f.colour; });
    }
    function paletteChanged(i) {
      var spec = padSpec(i);
      return !!(spec && data.palette) && data.palette.some(function (c, n) { return c !== spec.feelings[n].colour; });
    }
    /* where a placed shape sits, in artwork pixels: on line r (0..15), a share d (0..1) of the way out */
    function markPlace(spec, m) {
      var a = m.r * Math.PI / 8;
      var scale = spec.glyphScale * PW * m.k;
      var r0 = spec.rayInner * PW, r1 = spec.rayOuter * PW - 25 * spec.glyphScale * PW;
      var R = r0 + m.d * (r1 - r0);
      return { x: spec.centre[0] * PW + Math.cos(a) * R, y: spec.centre[1] * PH + Math.sin(a) * R, deg: m.r * 22.5 + m.j, scale: scale };
    }
    /* the placed shapes and any changed colours, drawn as ink (for the turning page and the download) */
    function drawPad(c, i, cw, ch) {
      var spec = padSpec(i);
      if (!spec) return;
      var k = cw / PW, cols = palette(i);
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      spec.feelings.forEach(function (f, n) {             // a colour the visitor changed: paint over the printed scribble
        var at = spec.at['patch:' + n];
        if (cols[n] === f.colour || !f.scribble || !at) return;
        var path = new w.Path2D(f.scribble);
        c.save();
        c.translate(at[0] * cw, at[1] * ch);
        c.scale(at[2] * cw / 132, at[3] * ch / 70);
        c.globalCompositeOperation = 'source-over';
        c.strokeStyle = spec.paperColour || '#e6d6ba'; c.lineWidth = 11.5; c.stroke(path);
        c.globalCompositeOperation = 'multiply';
        c.globalAlpha = 0.9; c.strokeStyle = cols[n]; c.lineWidth = 7.5; c.stroke(path);
        c.restore();
      });
      c.globalCompositeOperation = 'multiply';
      pd(i).m.forEach(function (m) {
        var at = markPlace(spec, m), glyph = spec.glyphs[m.g];
        c.save();
        c.translate(at.x * k, at.y * k);
        c.rotate(at.deg * Math.PI / 180);
        c.scale(at.scale * k, at.scale * k);
        c.strokeStyle = c.fillStyle = cols[m.f];
        c.lineWidth = spec.stroke;
        glyph.parts.forEach(function (part) {
          var path = new w.Path2D(part.d);
          if (part.fill) c.fill(path);
          c.stroke(path);
        });
        c.restore();
      });
      c.restore();
    }

    function buildPad(i) {
      var spec = padSpec(i), p = pd(i);
      var cols = palette(i).slice();
      var sel = { glyph: 0, feel: 0 };
      var hist = [];                           // what "undo" steps back through (this visit only)
      var SLOTS = 4, cursor = { r: 12, slot: 1 };   // keyboard: line 12 is the one pointing straight up
      var CX = spec.centre[0] * PW, CY = spec.centre[1] * PH;
      var SCALE = spec.glyphScale * PW, R0 = spec.rayInner * PW, R1 = spec.rayOuter * PW - 25 * SCALE;
      var root = U.el('div', 'aoc-pad');
      var live = U.el('div', 'aoc-sr', { 'aria-live': 'polite', 'aria-atomic': 'true' });
      root.appendChild(live);
      /* On a phone the printed pad is too small to press, so the same tools are
         offered in a strip of full-size buttons under the page instead. */
      var compact = rect.width < 620;
      var strip = compact ? U.el('div', 'aoc-wb-bar aoc-pad-bar' + (full ? ' is-raised' : ''), { role: 'toolbar', 'aria-label': 'Drawing pad' }) : null;
      function stripGroup(label) {
        var g = U.el('div', 'aoc-wb-bar__group', { role: 'group', 'aria-label': label });
        strip.appendChild(g);
        return g;
      }
      var gShapes = compact ? stripGroup('Flower shape') : null;
      var gColours = compact ? stripGroup('Colour') : null;
      var gActs = compact ? stripGroup('Drawing') : null;

      function svg(tag, attrs, parent) {
        var n = d.createElementNS(NS, tag);
        for (var k in attrs) n.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(n);
        return n;
      }
      /* lay an element exactly over a part of the printed page */
      function put(el, key) {
        var a = spec.at[key];
        el.style.left = (a[0] * 100) + '%'; el.style.top = (a[1] * 100) + '%';
        el.style.width = (a[2] * 100) + '%'; el.style.height = (a[3] * 100) + '%';
        root.appendChild(el);
        return el;
      }
      /* a button: over its printed picture, never smaller than a fingertip; or, on a phone, in the strip */
      function control(tag, cls, attrs, key, group, icon) {
        if (compact) {
          var c = U.el(tag, 'aoc-wb-bar__btn' + (cls.indexOf('aoc-wb-bar') === 0 ? ' ' + cls : ''), attrs);   // strip buttons take the strip's own look
          c.innerHTML = icon || '';
          group.appendChild(c);
          return c;
        }
        var el = U.el(tag, cls + ' is-centred', attrs), a = spec.at[key];
        el.style.left = ((a[0] + a[2] / 2) * 100) + '%'; el.style.top = ((a[1] + a[3] / 2) * 100) + '%';
        el.style.width = (a[2] * 100) + '%'; el.style.height = (a[3] * 100) + '%';
        root.appendChild(el);
        return el;
      }
      function glyphIcon(glyph) {
        return '<svg viewBox="-15 -29 30 34" aria-hidden="true"><g transform="rotate(-90)">' + glyph.parts.map(function (part) {
          return '<path d="' + part.d + '" fill="' + (part.fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="' + spec.stroke + '"/>';
        }).join('') + '</g></svg>';
      }
      function say(text) { live.textContent = ''; w.setTimeout(function () { live.textContent = text; }, 30); }
      function lineName(r) { return 'line ' + (((r - 12 + 16) % 16) + 1) + ' of 16'; }   // counted clockwise from the top

      /* ---- the sheet of paper ---------------------------------------------- */
      var paper = put(U.el('div', 'aoc-pad__paper', {
        tabindex: '0', role: 'application',
        'aria-label': 'Your sheet of paper, with sixteen dotted lines. Left and right arrow keys choose a line, up and down move along it. Enter places the shape that is picked. Delete takes a shape off.'
      }), 'paper');
      var art = svg('svg', { 'class': 'aoc-pad__marks', viewBox: '0 0 ' + PW + ' ' + PH, preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
      var defs = svg('defs', {}, art);
      var filt = svg('filter', { id: 'aoc-pad-hand', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
      svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.018', numOctaves: '2', seed: '3', result: 'n' }, filt);
      svg('feDisplacementMap', { 'in': 'SourceGraphic', in2: 'n', scale: '4' }, filt);
      var rayGlow = svg('line', { 'class': 'aoc-pad__ray' }, art);
      var preview = svg('g', { 'class': 'aoc-pad__preview' }, art);
      var marksG = svg('g', { filter: 'url(#aoc-pad-hand)' }, art);
      var cursorEl = svg('circle', { 'class': 'aoc-pad__cursor', r: 40 }, art);
      root.appendChild(art);

      function glyphInto(g, glyph, colour) {
        glyph.parts.forEach(function (part) {
          svg('path', { d: part.d, fill: part.fill ? colour : 'none', stroke: colour, 'stroke-width': spec.stroke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
        });
      }
      function transformOf(m) {
        var at = markPlace(spec, m);
        return 'translate(' + at.x.toFixed(1) + ' ' + at.y.toFixed(1) + ') rotate(' + at.deg.toFixed(1) + ') scale(' + at.scale.toFixed(3) + ')';
      }
      function render() {
        while (marksG.firstChild) marksG.removeChild(marksG.firstChild);
        var onScreen = (rect.width || PW) / PW;           // screen pixels for one pixel of the artwork
        p.m.forEach(function (m) {
          var g = svg('g', { 'class': 'aoc-pad__mark', transform: transformOf(m) }, marksG);
          /* An unseen area to catch the shape by. It covers the shape, and on a small screen
             it grows so that it is never less than 24 pixels across: big enough for a finger,
             small enough that the next line can still be tapped. */
          var least = 24 / (onScreen * markPlace(spec, m).scale);
          var hw = Math.max(31, least), hh = Math.max(26, least);
          svg('rect', { x: (12.5 - hw / 2).toFixed(1), y: (-hh / 2).toFixed(1), width: hw.toFixed(1), height: hh.toFixed(1), fill: 'transparent', stroke: 'none' }, g);
          glyphInto(g, spec.glyphs[m.g], cols[m.f]);
          bindMark(g, m);
        });
        root.classList.toggle('is-empty', !p.m.length && !p.s.length);
      }

      /* from a point on screen to "which line, and how far out along it" */
      function toArt(ev) {
        var r = layer.getBoundingClientRect();
        return { x: (ev.clientX - r.left) / r.width * PW, y: (ev.clientY - r.top) / r.height * PH };
      }
      function onLine(pt) {
        var dx = pt.x - CX, dy = pt.y - CY, R = Math.sqrt(dx * dx + dy * dy);
        var r = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) % 16) + 16) % 16;
        return { r: r, d: U.clamp((R - 12.5 * SCALE - R0) / (R1 - R0), 0, 1) };
      }
      function inPaper(pt) {
        var a = spec.at.paper;
        return pt.x >= a[0] * PW && pt.x <= (a[0] + a[2]) * PW && pt.y >= a[1] * PH && pt.y <= (a[1] + a[3]) * PH;
      }

      /* ---- changing the drawing ------------------------------------------------ */
      function changed() { render(); touch(i); }
      function add(r, dn) {
        if (sel.glyph === 'own') return say('Your own symbol is drawn by hand. Draw it on the paper.');
        var m = { r: r, d: +dn.toFixed(3), g: sel.glyph, f: sel.feel, j: +U.rand(-5, 5).toFixed(1), k: +U.rand(0.94, 1.07).toFixed(2) };
        p.m.push(m);
        hist.push({ t: 'add', m: m });
        changed();
        say(spec.glyphs[m.g].name + ', ' + spec.feelings[m.f].name + ', placed on ' + lineName(r) + '.');
      }
      function takeOff(m) {
        var at = p.m.indexOf(m);
        if (at < 0) return;
        p.m.splice(at, 1);
        hist.push({ t: 'off', m: m, at: at });
        changed();
        say(spec.glyphs[m.g].name + ' taken off ' + lineName(m.r) + '.');
      }
      function undo() {
        var op = hist.pop();
        if (!op) return AOC.say('There is nothing to undo.');
        if (op.t === 'add') { var at = p.m.indexOf(op.m); if (at >= 0) p.m.splice(at, 1); }
        else if (op.t === 'off') p.m.splice(Math.min(op.at, p.m.length), 0, op.m);
        else if (op.t === 'move') { op.m.r = op.from.r; op.m.d = op.from.d; }
        else if (op.t === 'pen') { p.s.pop(); redraw(); }
        else if (op.t === 'colour') { cols[op.n] = op.was; storeColours(); paintPatches(); }
        changed();
        say('Undone.');
      }

      /* ---- a shape already on the paper: drag to move it, click to take it off --- */
      var justOff = null;      // where and when a shape was last taken off with a tap
      function bindMark(g, m) {
        /* A finger on a shape belongs to the shape. Without this the browser takes a drag
           for scrolling and stops it after a few pixels, and follows a tap with a made-up
           click on the paper underneath. (touch-action cannot do it: browsers ignore that
           on shapes inside an SVG.) */
        g.addEventListener('touchstart', function (ev) { ev.preventDefault(); }, { passive: false });
        g.addEventListener('pointerdown', function (ev) {
          if (ev.button > 0) return;
          ev.stopPropagation();
          ev.preventDefault();
          var grab = { x: ev.clientX, y: ev.clientY, moved: false, from: { r: m.r, d: m.d } };
          try { g.setPointerCapture(ev.pointerId); } catch (e) {}
          g.classList.add('is-held');
          function move(e2) {
            if (!grab.moved && Math.abs(e2.clientX - grab.x) + Math.abs(e2.clientY - grab.y) < 7) return;
            grab.moved = true;
            var to = onLine(toArt(e2));
            m.r = to.r; m.d = +to.d.toFixed(3);
            g.setAttribute('transform', transformOf(m));
          }
          function up(e2) {
            g.removeEventListener('pointermove', move);
            g.removeEventListener('pointerup', up);
            g.removeEventListener('pointercancel', up);
            g.classList.remove('is-held');
            if (!grab.moved) {
              if (e2.type === 'pointercancel') return;       // the browser took the touch away: leave the shape alone
              justOff = { x: e2.clientX, y: e2.clientY, t: Date.now() };
              return takeOff(m);
            }
            hist.push({ t: 'move', m: m, from: grab.from });
            touch(i);
            say('Moved to ' + lineName(m.r) + '.');
          }
          g.addEventListener('pointermove', move);
          g.addEventListener('pointerup', up);
          g.addEventListener('pointercancel', up);
        });
      }

      /* ---- the paper itself: click a line to place the shape; hover shows where it will land --- */
      U.onTap(paper, function (ev) {
        /* the tap that took a shape off must not also put a new one in its place */
        var echo = justOff && Date.now() - justOff.t < 400 && Math.abs(ev.clientX - justOff.x) + Math.abs(ev.clientY - justOff.y) < 30;
        justOff = null;
        if (echo) return;
        add.apply(null, lineArgs(onLine(toArt(ev))));
      });
      function lineArgs(at) { return [at.r, at.d]; }
      function showPreview(at) {
        while (preview.firstChild) preview.removeChild(preview.firstChild);
        if (!at || sel.glyph === 'own') { rayGlow.style.display = 'none'; return; }
        var a = at.r * Math.PI / 8;
        rayGlow.style.display = '';
        rayGlow.setAttribute('x1', CX + Math.cos(a) * R0); rayGlow.setAttribute('y1', CY + Math.sin(a) * R0);
        rayGlow.setAttribute('x2', CX + Math.cos(a) * spec.rayOuter * PW); rayGlow.setAttribute('y2', CY + Math.sin(a) * spec.rayOuter * PW);
        rayGlow.style.stroke = cols[sel.feel];
        var g = svg('g', { transform: transformOf({ r: at.r, d: at.d, j: 0, k: 1 }) }, preview);
        glyphInto(g, spec.glyphs[sel.glyph], cols[sel.feel]);
      }
      paper.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'mouse') showPreview(onLine(toArt(ev))); });
      paper.addEventListener('pointerleave', function () { showPreview(null); });

      /* keyboard: a ring shows the chosen place on the chosen line */
      function moveCursor() {
        var m = { r: cursor.r, d: cursor.slot / (SLOTS - 1), j: 0, k: 1 }, at = markPlace(spec, m);
        var a = cursor.r * Math.PI / 8;
        cursorEl.setAttribute('cx', at.x + Math.cos(a) * 12.5 * SCALE);
        cursorEl.setAttribute('cy', at.y + Math.sin(a) * 12.5 * SCALE);
      }
      function nearCursor() {
        var want = cursor.slot / (SLOTS - 1), best = null;
        p.m.forEach(function (m) {
          if (m.r === cursor.r && (!best || Math.abs(m.d - want) < Math.abs(best.d - want))) best = m;
        });
        return best;
      }
      paper.addEventListener('keydown', function (ev) {
        var k = ev.key, used = true;
        if (k === 'ArrowRight') cursor.r = (cursor.r + 1) % 16;
        else if (k === 'ArrowLeft') cursor.r = (cursor.r + 15) % 16;
        else if (k === 'ArrowUp') cursor.slot = Math.min(SLOTS - 1, cursor.slot + 1);
        else if (k === 'ArrowDown') cursor.slot = Math.max(0, cursor.slot - 1);
        else if (k === 'Enter' || k === ' ') { ev.preventDefault(); return add(cursor.r, cursor.slot / (SLOTS - 1)); }
        else if (k === 'Delete' || k === 'Backspace') {
          ev.preventDefault();
          var m = nearCursor();
          return m ? takeOff(m) : say('There is no shape on ' + lineName(cursor.r) + '.');
        } else used = false;
        if (!used) return;
        ev.preventDefault();                               // these arrows belong to the paper, not to turning the page
        moveCursor();
        var here = p.m.filter(function (m) { return m.r === cursor.r; }).length;
        say(lineName(cursor.r) + ', place ' + (cursor.slot + 1) + ' of ' + SLOTS + '. ' + (here ? here + (here === 1 ? ' shape' : ' shapes') + ' on this line.' : 'Empty.'));
      });
      moveCursor();

      /* ---- the pad: flower shapes ------------------------------------------------ */
      var caption = put(U.el('p', 'aoc-pad__caption'), 'caption');
      var ghost = U.el('div', 'aoc-pad__ghost', { 'aria-hidden': 'true', hidden: '' });
      book.el.appendChild(ghost);
      function pick(glyph, quiet) {
        sel.glyph = glyph;
        stampBtns.forEach(function (b, n) { b.setAttribute('aria-pressed', n === glyph ? 'true' : 'false'); });
        ownBtn.setAttribute('aria-pressed', glyph === 'own' ? 'true' : 'false');
        var meaning = glyph === 'own' ? spec.own.text : spec.glyphs[glyph].text;
        caption.textContent = '= ' + meaning;
        pen(glyph === 'own');
        if (quiet) return;
        say((glyph === 'own' ? spec.own.name : spec.glyphs[glyph].name) + ' picked.');
        if (compact) AOC.say(meaning);                     // on a phone the printed caption is too small to read
      }
      /* "your own symbol" is drawn freehand, in the colour that is picked */
      function pen(on) {
        tool = on ? 'draw' : 'read';
        if (on) { colour = cols[sel.feel]; width = 0.0034; }
        layer.setAttribute('data-tool', tool);
        if (full) Object.keys(toolBtns).forEach(function (k) { toolBtns[k].setAttribute('aria-pressed', k === tool ? 'true' : 'false'); });
        paper.classList.toggle('is-pen', on);
        showPreview(null);
      }
      function bindStamp(b, n) {
        var hold = null;
        U.onTap(b, function () { pick(n); });
        if (n === 'own' || compact) return;
        /* or carry the shape across and drop it on a line */
        b.addEventListener('pointerdown', function (ev) {
          if (ev.button > 0) return;
          hold = { x: ev.clientX, y: ev.clientY, moved: false };
          try { b.setPointerCapture(ev.pointerId); } catch (e) {}
        });
        b.addEventListener('pointermove', function (ev) {
          if (!hold) return;
          if (!hold.moved && Math.abs(ev.clientX - hold.x) + Math.abs(ev.clientY - hold.y) < 9) return;
          if (!hold.moved) {
            hold.moved = true;
            pick(n, true);
            ghost.innerHTML = '<svg viewBox="-4 -14 34 28"><g>' + spec.glyphs[n].parts.map(function (part) {
              return '<path d="' + part.d + '" fill="' + (part.fill ? cols[sel.feel] : 'none') + '" stroke="' + cols[sel.feel] + '" stroke-width="' + spec.stroke + '" stroke-linecap="round" stroke-linejoin="round"/>';
            }).join('') + '</g></svg>';
            ghost.hidden = false;
          }
          var br = book.el.getBoundingClientRect();
          ghost.style.transform = 'translate(' + (ev.clientX - br.left) + 'px,' + (ev.clientY - br.top) + 'px) translate(-50%,-50%) rotate(-90deg)';
          var pt = toArt(ev);
          showPreview(inPaper(pt) ? onLine(pt) : null);
        });
        function drop(ev) {
          if (!hold) return;
          var was = hold;
          hold = null;
          ghost.hidden = true;
          showPreview(null);
          if (!was.moved) return;
          var pt = toArt(ev);
          if (ev.type === 'pointerup' && inPaper(pt)) { var at = onLine(pt); add(at.r, at.d); }
        }
        b.addEventListener('pointerup', drop);
        b.addEventListener('pointercancel', drop);
      }
      var stampBtns = spec.glyphs.map(function (g, n) {
        var b = control('button', 'aoc-pad__stamp', { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Flower shape ' + (n + 1) + ', ' + g.name + '. ' + g.text }, 'glyph:' + n, gShapes, glyphIcon(g));
        bindStamp(b, n);
        return b;
      });
      var ownBtn = control('button', 'aoc-pad__stamp', { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Your own symbol. ' + spec.own.text }, 'own', gShapes, ICON.draw);
      bindStamp(ownBtn, 'own');

      /* ---- the pad: colours ------------------------------------------------------- */
      var patches = [];
      function paintPatches() {
        spec.feelings.forEach(function (f, n) {
          var s = patches[n];
          s.style.display = cols[n] === f.colour ? 'none' : '';
          s.lastChild.setAttribute('stroke', cols[n]);
          if (compact) feelBtns[n].style.setProperty('--c', cols[n]);
        });
        render();
      }
      function storeColours() {
        var same = cols.every(function (c, n) { return c === spec.feelings[n].colour; });
        if (same) delete data.palette; else data.palette = cols.slice();
      }
      function feel(n, quiet) {
        sel.feel = n;
        feelBtns.forEach(function (b, k) { b.setAttribute('aria-pressed', k === n ? 'true' : 'false'); });
        picker.value = cols[n];
        if (sel.glyph === 'own') colour = cols[n];
        if (!quiet) say('Colour for ' + spec.feelings[n].name + ' picked.');
      }
      var feelBtns = spec.feelings.map(function (f, n) {
        var b = control('button', compact ? 'aoc-wb-bar__swatch' : 'aoc-pad__feel', { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Colour for ' + f.name, title: f.name }, 'feel:' + n, gColours);
        U.onTap(b, function () { feel(n); if (compact) AOC.say(f.name); });
        /* a fresh scribble in the visitor's own colour, laid exactly over the printed one */
        var s = svg('svg', { 'class': 'aoc-pad__patch', viewBox: '0 0 132 70', 'aria-hidden': 'true', focusable: 'false' });
        svg('path', { d: f.scribble || '', fill: 'none', stroke: spec.paperColour || '#e6d6ba', 'stroke-width': 11.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s);
        svg('path', { d: f.scribble || '', fill: 'none', stroke: cols[n], 'stroke-width': 7.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.9 }, s);
        var at = spec.at['patch:' + n];
        s.style.cssText = 'left:' + (at[0] * 100) + '%;top:' + (at[1] * 100) + '%;width:' + (at[2] * 100) + '%;height:' + (at[3] * 100) + '%';
        root.appendChild(s);
        patches.push(s);
        return b;
      });
      /* "choose any six colours": change the colour of the feeling that is picked */
      var recolour = control('label', compact ? 'aoc-wb-bar__swatch aoc-wb-bar__swatch--own' : 'aoc-pad__recolour', { title: 'Change this colour' }, 'recolour', gColours);
      var picker = U.el('input', '', { type: 'color', value: cols[0], 'aria-label': 'Change the colour for the feeling that is picked' });
      recolour.appendChild(picker);
      var before = null;
      picker.addEventListener('pointerdown', function () { before = cols[sel.feel]; });
      picker.addEventListener('input', function () {
        if (before === null) before = cols[sel.feel];
        cols[sel.feel] = picker.value;
        if (sel.glyph === 'own') colour = picker.value;
        storeColours();
        paintPatches();
        touch(i);
      });
      picker.addEventListener('change', function () {
        if (before !== null && before !== cols[sel.feel]) hist.push({ t: 'colour', n: sel.feel, was: before });
        before = null;
        say('Colour for ' + spec.feelings[sel.feel].name + ' changed.');
      });

      /* ---- the pad: undo, start again, download ----------------------------------- */
      function act(key, label, fn) {
        var b = control('button', 'aoc-pad__act', { type: 'button', 'aria-label': label, title: label }, 'act:' + key, gActs, ICON[key]);
        b.addEventListener('click', fn);
        return b;
      }
      act('undo', 'Undo', undo);
      act('clear', 'Start again: clear the drawing', function () {
        if (!p.m.length && !p.s.length) return AOC.say('The sheet is already empty.');
        confirmSheet('Start again?', 'Every shape on this sheet will be removed. This cannot be undone.', 'Clear the sheet', function () {
          p.m.length = 0; p.s.length = 0; hist.length = 0;
          redraw();
          changed();
          save();
          AOC.say('The sheet is clear.');
        });
      });
      act('save', 'Download your drawing as a picture', function () {
        var a = spec.at.paper, margin = 0.012;
        exportPage(i, [a[0] - margin, a[1] - margin * PW / PH, a[2] + 2 * margin, a[3] + 2 * margin * PW / PH], 'drawing');
      });

      layer.appendChild(root);
      if (strip) book.el.appendChild(strip);
      paintPatches();
      pick(0, true);
      feel(0, true);

      return {
        compact: compact,
        resized: render,                                   // the catch areas of the shapes depend on the size on screen
        inPaper: function (pt) { return inPaper({ x: pt[0] * PW, y: pt[1] * PH }); },
        penStroke: function () { hist.push({ t: 'pen' }); root.classList.remove('is-empty'); },
        destroy: function () {
          pen(false);
          root.remove();
          ghost.remove();
          if (strip) strip.remove();
        }
      };
    }

    /* ---- the picture used while a page is in the air ----------------------- */
    function bake(i) {
      if (!hasInk(i)) {
        stale[i] = false;
        if (composite[i]) { if (i !== current) book._setOverride(i, null); }
        return;
      }
      var img = baseImg[i], THREE = book._three();
      if (!img || !THREE) return;                     // picture not loaded yet / plain viewer
      var cw = COMPOSITE_W, ch = Math.round(COMPOSITE_W * img.naturalHeight / img.naturalWidth);
      var entry = composite[i];
      if (!entry) {
        var cv = d.createElement('canvas');
        cv.width = cw; cv.height = ch;
        var tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        entry = composite[i] = { canvas: cv, tex: tex };
      }
      var c = entry.canvas.getContext('2d');
      c.globalCompositeOperation = 'source-over';
      c.drawImage(img, 0, 0, cw, ch);
      c.globalCompositeOperation = 'multiply';          // ink soaks into the paper rather than sitting on top
      drawStrokes(c, i, cw, ch);
      drawWords(c, i, cw, ch);
      drawPad(c, i, cw, ch);
      c.globalCompositeOperation = 'source-over';
      entry.tex.needsUpdate = true;
      stale[i] = false;
      if (i !== current) book._setOverride(i, entry.tex);
    }

    /* ---- showing a page that has come to rest ------------------------------ */
    function sizeLayer() {
      var r = book.pageRect();
      rect = r;
      var dpr = Math.min(w.devicePixelRatio || 1, 2);
      var cw = Math.max(1, Math.round(r.width * dpr)), ch = Math.max(1, Math.round(r.height * dpr));
      if (ink.width !== cw || ink.height !== ch) { ink.width = cw; ink.height = ch; }
      layer.style.setProperty('--page-h', r.height + 'px');
      redraw();
    }
    function redraw() {
      ctx.clearRect(0, 0, ink.width, ink.height);
      if (current < 0) return;
      drawStrokes(ctx, current, ink.width, ink.height);
    }

    function show(i) {
      if (destroyed || i < 0 || i >= pages.length) return;
      current = i;
      fieldsEl.innerHTML = '';
      notesEl.innerHTML = '';
      var p = pd(i);
      (full ? pages[i].fields || [] : []).forEach(function (f) {
        var input = U.el('input', 'aoc-wb__field', {
          type: 'text', 'aria-label': f.label, autocomplete: 'off', spellcheck: 'false', maxlength: '140'
        });
        input.style.cssText = 'left:' + (f.x * 100) + '%;top:' + (f.y * 100) + '%;width:' + (f.w * 100) + '%;height:' + (f.h * 100) + '%;' +
          'font-size:calc(var(--page-h) * ' + Math.min(f.h * 0.86, 0.031).toFixed(4) + ')';
        input.value = p.f[f.id] || '';
        input.addEventListener('input', function () { p.f[f.id] = input.value; touch(i); reflect(input, f.label); });
        input.addEventListener('focus', function () { reflect(input, f.label); });
        input.addEventListener('blur', function () { reflect(null); });
        fieldsEl.appendChild(input);
      });
      if (full) p.n.forEach(function (note) { noteEl(note, i); });
      sizeLayer();
      layer.hidden = false;
      if (pad) { pad.destroy(); pad = null; }
      if (padSpec(i)) {
        pad = buildPad(i);
        book.setCornerSize([0.07, 0.085]);              // small corner grips, so the pad and paper are free
      } else book.setCornerSize(full ? [0.085, 0.085] : null);
      book._setOverride(i, null);                       // the page itself goes back to its clean, sharp picture
      /* neighbours carry their ink in their own picture, ready for the next turn */
      pages.forEach(function (_pg, k) { if (k !== i && (stale[k] || (hasInk(k) && !composite[k]))) bake(k); });
    }

    function hide() {
      if (current < 0) return;
      var i = current;
      if (d.activeElement && layer.contains(d.activeElement)) d.activeElement.blur();
      if (stale[i] || (hasInk(i) && !composite[i])) bake(i);
      current = -1;
      if (composite[i] && hasInk(i)) book._setOverride(i, composite[i].tex);
      book._renderNow();                                // the baked ink is on screen before the live layer goes
      if (pad) { pad.destroy(); pad = null; }
      layer.hidden = true;
    }

    /* ---- notes: a few written lines anywhere on the page ------------------ */
    function noteEl(note, i) {
      var ta = U.el('textarea', 'aoc-wb__note', { rows: '1', 'aria-label': 'Note', spellcheck: 'false', maxlength: '400' });
      ta.value = note.t;
      ta.style.left = (note.x * 100) + '%';
      ta.style.top = (note.y * 100) + '%';
      ta.style.color = note.c;
      var fit = function () { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; ta.style.width = Math.max(4, Math.min(32, longest(ta.value) + 2)) + 'ch'; };
      ta.addEventListener('input', function () { note.t = ta.value; fit(); touch(i); });
      ta.addEventListener('blur', function () {
        if (!note.t.trim()) {                            // an empty note leaves no trace
          var list = pd(i).n, at = list.indexOf(note);
          if (at >= 0) list.splice(at, 1);
          ta.remove();
          touch(i);
        }
      });
      ta.addEventListener('pointerdown', function (ev) {
        if (tool !== 'erase') return;
        ev.preventDefault();
        note.t = '';
        ta.dispatchEvent(new w.Event('blur'));
      });
      notesEl.appendChild(ta);
      w.requestAnimationFrame(fit);
      return ta;
    }
    function longest(text) { return text.split('\n').reduce(function (m, l) { return Math.max(m, l.length); }, 0); }
    function addNote(x, y, focus) {
      var note = { x: U.clamp(x, 0.01, 0.9), y: U.clamp(y, 0.01, 0.95), t: '', c: colour };
      pd(current).n.push(note);
      var ta = noteEl(note, current);
      if (focus) ta.focus();
    }

    /* ---- pointer on the page: draw, write, rub out ------------------------- */
    var stroke = null;
    function at(ev) {
      var r = ink.getBoundingClientRect();
      return [U.clamp((ev.clientX - r.left) / r.width, 0, 1), U.clamp((ev.clientY - r.top) / r.height, 0, 1)];
    }
    function rubOut(pt) {
      var list = pd(current).s, radius = 14 / rect.width, changed = false;
      for (var k = list.length - 1; k >= 0; k--) {
        var p = list[k].p, reach = radius + list[k].w / 2;
        for (var j = 0; j < p.length; j += 2) {
          var dx = p[j] / 10000 - pt[0], dy = (p[j + 1] / 10000 - pt[1]) * rect.height / rect.width;
          if (dx * dx + dy * dy < reach * reach) { list.splice(k, 1); changed = true; break; }
        }
      }
      if (changed) { redraw(); touch(current); }
    }
    ink.addEventListener('pointerdown', function (ev) {
      if (current < 0 || ev.button > 0 || tool === 'read') return;
      var pt = at(ev);
      if (pad && !full && !pad.inPaper(pt)) return;       // "your own symbol" is drawn on the sheet, not on the page around it
      if (tool === 'write') { ev.preventDefault(); addNote(pt[0], pt[1], true); return; }
      ev.preventDefault();
      try { ink.setPointerCapture(ev.pointerId); } catch (e) {}
      if (tool === 'erase') { stroke = { erase: true, id: ev.pointerId }; rubOut(pt); return; }
      /* a pencil presses lighter or harder; fingers and mice draw at the chosen width */
      var press = ev.pointerType === 'pen' && ev.pressure > 0 ? 0.55 + ev.pressure * 0.9 : 1;
      stroke = { id: ev.pointerId, s: { c: colour, w: width * press, p: [Math.round(pt[0] * 10000), Math.round(pt[1] * 10000)] } };
      pd(current).s.push(stroke.s);
      redraw();
    });
    ink.addEventListener('pointermove', function (ev) {
      if (!stroke || stroke.id !== ev.pointerId) return;
      var events = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
      if (!events.length) events = [ev];
      if (stroke.erase) { events.forEach(function (e2) { rubOut(at(e2)); }); return; }
      var p = stroke.s.p;
      events.forEach(function (e2) {
        var pt = at(e2), x = Math.round(pt[0] * 10000), y = Math.round(pt[1] * 10000);
        var lx = p[p.length - 2], ly = p[p.length - 1];
        if (Math.abs(x - lx) + Math.abs(y - ly) < 12) return;       // skip points that add nothing
        p.push(x, y);
      });
      redraw();
    });
    function endStroke(ev) {
      if (!stroke || stroke.id !== ev.pointerId) return;
      var was = stroke;
      stroke = null;
      if (!was.erase) { touch(current); if (pad) pad.penStroke(); }
    }
    ink.addEventListener('pointerup', endStroke);
    ink.addEventListener('pointercancel', endStroke);

    /* ---- page actions ------------------------------------------------------ */
    U.onTap(btnUndo, function () {
      if (current < 0) return;
      var p = pd(current);
      if (p.s.length) { p.s.pop(); redraw(); touch(current); }
      else AOC.say('There is no drawing to undo on this page.');
    });
    btnClear.addEventListener('click', function () {
      if (current < 0 || !hasInk(current)) return AOC.say('This page has nothing on it yet.');
      confirmSheet('Clear this page?', 'Your writing and drawing on this page will be removed. This cannot be undone.', 'Clear the page', function () {
        var i = current;
        data.pages[pages[i].n] = { f: {}, s: [], n: [], m: [] };
        show(i);
        touch(i);
        save();
      });
    });
    btnErase.addEventListener('click', function () {
      confirmSheet('Erase everything?', 'All of your writing and drawing in this book will be removed from this device now. This cannot be undone.', 'Erase everything', function () {
        eraseHere();
        AOC.say('Your writing and drawing have been erased from this device.');
      });
    });
    btnSave.addEventListener('click', function () {
      if (current < 0) return;
      exportPage(current);
    });

    function confirmSheet(title, text, yesLabel, onYes) {
      var body = U.el('div');
      body.appendChild(U.el('p', '', { text: text }));
      var actions = U.el('div', 'aoc-survey__actions');
      var yes = U.el('button', 'aoc-btn', { type: 'button', text: yesLabel });
      var no = U.el('button', 'aoc-btn aoc-btn--quiet', { type: 'button', text: 'Keep it' });
      actions.appendChild(yes);
      actions.appendChild(no);
      body.appendChild(actions);
      var sheet = AOC.sheet({ title: title, body: body });
      no.addEventListener('click', function () { sheet.close(); });
      yes.addEventListener('click', function () { sheet.close(); onYes(); });
    }

    function eraseHere() {
      data = { v: 1, pages: {} };
      AOC.store.remove(key);
      expires = null;
      pages.forEach(function (_p, i) { stale[i] = false; if (composite[i]) book._setOverride(i, null); });
      keepLabel();
      if (current >= 0) show(current);
    }

    /* A full-size picture of the page with everything on it.
       crop = [x, y, w, h] as shares of the page, to save only part of it (the sheet of a drawing pad). */
    function exportPage(i, crop, name) {
      var img = baseImg[i];
      if (!img) return AOC.say('The page is still loading. Please try again in a moment.');
      var ready = d.fonts && d.fonts.load ? d.fonts.load('500 32px Caveat').catch(function () {}) : Promise.resolve();
      ready.then(function () {
        var cv = d.createElement('canvas');
        cv.width = EXPORT_W;
        cv.height = Math.round(EXPORT_W * img.naturalHeight / img.naturalWidth);
        var c = cv.getContext('2d');
        c.drawImage(img, 0, 0, cv.width, cv.height);
        c.globalCompositeOperation = 'multiply';
        drawStrokes(c, i, cv.width, cv.height);
        drawWords(c, i, cv.width, cv.height);
        drawPad(c, i, cv.width, cv.height);
        if (crop) {
          var cut = d.createElement('canvas');
          cut.width = Math.round(crop[2] * cv.width); cut.height = Math.round(crop[3] * cv.height);
          cut.getContext('2d').drawImage(cv, -Math.round(crop[0] * cv.width), -Math.round(crop[1] * cv.height));
          cv = cut;
        }
        cv.toBlob(function (blob) {
          if (!blob) return AOC.say('This page could not be saved as a picture.');
          var url = w.URL.createObjectURL(blob);
          var a = U.el('a', '', { href: url, download: (opts.id || 'page') + '-' + (name || 'page-' + (i + 1)) + '.png' });
          d.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { w.URL.revokeObjectURL(url); }, 1500);
          AOC.say((name ? 'Your drawing' : 'Page ' + (i + 1)) + ' has been saved to your downloads.');
        }, 'image/png');
      });
    }

    /* ---- wiring to the book ------------------------------------------------ */
    book.on('rest', function (i) { show(i); });
    book.on('turnstart', function () { hide(); });
    book.on('layout', function () {
      if (current < 0) return;
      sizeLayer();
      if (pad && pad.compact !== (rect.width < 620)) show(current);   // the window crossed phone size: rebuild the pad to suit
      else if (pad) pad.resized();
    });
    book.on('mode', function () { hide(); });

    /* The page pictures at full size: marks are printed on to them when a page turns
       and when a page is saved. Opened from disk they arrive in the book's image pack,
       so wait for the pack before asking for them. */
    (opts.pack ? AOC.needPack(opts.pack) : Promise.resolve()).then(function () {
      pages.forEach(function (pg, i) {
        AOC.loadImage(pg.src).then(function (img) {
          if (destroyed) return;
          baseImg[i] = img;
          if (hasInk(i) && i !== current) bake(i);
        }).catch(function () {});
      });
    });

    setTool('read');
    setColour(colour);
    setTool('read');
    setWidth(width);
    setTool('read');
    keepLabel();
    book.ready.then(function () { if (!destroyed && !book.isMoving()) show(book.page()); });

    var api = {
      erase: eraseHere,
      destroy: function () {
        destroyed = true;
        save();
        clearTimeout(bakeTimer);
        Object.keys(composite).forEach(function (k) { composite[k].tex.dispose(); });
        attached.splice(attached.indexOf(api), 1);
      }
    };
    attached.push(api);
    /* the book throws its own contents away when closed; make sure the last marks are saved first */
    var destroyBook = book.destroy;
    book.destroy = function () { api.destroy(); destroyBook(); };
    return api;
  }

  AOC.Workbook = {
    attach: attach,
    /* remove every visitor mark from this device (used by "Reset the demo") */
    eraseAll: function () {
      attached.slice().forEach(function (a) { a.erase(); });
      try {
        var prefix = AOC.config.storagePrefix + 'wb:', gone = [];
        for (var i = 0; i < w.localStorage.length; i++) {
          var k = w.localStorage.key(i);
          if (k && k.indexOf(prefix) === 0) gone.push(k);
        }
        gone.forEach(function (k) { w.localStorage.removeItem(k); });
      } catch (e) {}
    }
  };
})(window, document);
