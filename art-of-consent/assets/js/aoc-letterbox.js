/*!
 * The Art of Consent - custom site code
 * aoc-letterbox.js : write a note or add a picture, and post it through the letterbox.
 *
 * WHERE A LETTER GOES
 *   - If AOC.config.letterboxEndpoint is set, the note and picture are sent
 *     there (one POST, multipart form data: "note", "picture", "sent").
 *   - If it is not set (this demo), nothing is sent or stored anywhere.
 *
 * PRIVACY
 *   A photograph straight from a phone carries hidden details (the place it
 *   was taken, the device, the time). Before a picture is sent it is redrawn
 *   in the browser, which leaves all of that behind, and made smaller.
 *
 * Needs: gsap (for the posting animation; without it, or with reduced motion,
 * the letter is simply posted and the thank-you appears).
 * Mounts on [data-aoc="letterbox"].
 */
(function (w, d) {
  'use strict';

  var AOC = w.AOC, U = AOC.util;
  var MAX_FILE = 12 * 1024 * 1024;       // largest picture accepted (12 MB)
  var MAX_SIDE = 2000;                   // longest side of the picture that is sent

  /* Redraw a picture so that only the picture itself is left (no location or device details). */
  function cleanPicture(file) {
    return new Promise(function (resolve, reject) {
      var url = w.URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        var c = d.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        w.URL.revokeObjectURL(url);
        c.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('Could not prepare the picture')); }, 'image/jpeg', 0.88);
      };
      img.onerror = function () { w.URL.revokeObjectURL(url); reject(new Error('That file could not be opened as a picture')); };
      img.src = url;
    });
  }

  function mount(root) {
    var gsap = w.gsap;
    var reduced = AOC.reducedMotion();
    var form = root.querySelector('.aoc-letter');
    var note = form.querySelector('.aoc-letter__note');
    var file = form.querySelector('input[type="file"]');
    var preview = form.querySelector('.aoc-letter__preview');
    var previewImg = preview.querySelector('img');
    var remove = form.querySelector('.aoc-letter__remove');
    var error = form.querySelector('.aoc-letter__error');
    var submit = form.querySelector('button[type="submit"]');
    var done = root.querySelector('.aoc-letter__done');
    var where = done.querySelector('.aoc-letter__where');
    var again = done.querySelector('button');
    var plate = root.querySelector('.aoc-plate');
    var slot = root.querySelector('.aoc-plate__slot');
    var flap = root.querySelector('.aoc-plate__flap');
    var picture = null, previewUrl = null, busy = false;

    function fail(message) {
      error.textContent = message;
      error.hidden = false;
    }

    function clearPicture() {
      picture = null;
      file.value = '';
      if (previewUrl) { w.URL.revokeObjectURL(previewUrl); previewUrl = null; }
      preview.hidden = true;
      previewImg.removeAttribute('src');
    }

    file.addEventListener('change', function () {
      error.hidden = true;
      var f = file.files && file.files[0];
      if (!f) return clearPicture();
      if (!/^image\//.test(f.type)) { clearPicture(); return fail('Please choose a picture file, such as a photo or a scan.'); }
      if (f.size > MAX_FILE) { clearPicture(); return fail('That picture is too large. Please choose one under 12 MB.'); }
      cleanPicture(f).then(function (blob) {
        picture = blob;
        if (previewUrl) w.URL.revokeObjectURL(previewUrl);
        previewUrl = w.URL.createObjectURL(blob);
        previewImg.src = previewUrl;
        preview.hidden = false;
      }).catch(function (e) { clearPicture(); fail(e.message + '. Please try another one.'); });
    });
    remove.addEventListener('click', function () {
      clearPicture();
      form.querySelector('.aoc-letter__add').focus();
    });
    /* the "add a picture" label acts as a button for keyboard users too */
    var add = form.querySelector('.aoc-letter__add');
    add.setAttribute('tabindex', '0');
    add.setAttribute('role', 'button');
    add.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); file.click(); }
    });

    function send(text) {
      if (!AOC.config.letterboxEndpoint) return Promise.resolve(false);       // demo: nothing leaves the device
      var body = new w.FormData();
      body.append('note', text);
      if (picture) body.append('picture', picture, 'drawing.jpg');
      body.append('sent', new Date().toISOString());
      return w.fetch(AOC.config.letterboxEndpoint, { method: 'POST', body: body }).then(function (r) {
        if (!r.ok) throw new Error('The letterbox replied ' + r.status);
        return true;
      });
    }

    /* The letter becomes an envelope, crosses to the door and drops through the slot. */
    function fly() {
      if (reduced || !gsap || !slot) return Promise.resolve();
      /* on a phone the door may have scrolled out of sight: bring the letter plate back first */
      var seen = slot.getBoundingClientRect();
      var hiddenAway = seen.top < 70 || seen.bottom > w.innerHeight - 20;
      if (hiddenAway) w.scrollTo({ top: Math.max(0, w.pageYOffset + seen.top - w.innerHeight * 0.34), behavior: 'smooth' });
      return new Promise(function (go) { setTimeout(go, hiddenAway ? 620 : 0); }).then(drop);
    }
    function drop() {
      return new Promise(function (resolve) {
        var from = form.getBoundingClientRect();
        var to = slot.getBoundingClientRect();
        var ew = Math.min(to.width * 0.9, 300), eh = ew * 0.62;
        var env = U.el('div', 'aoc-envelope', { 'aria-hidden': 'true' });
        env.style.width = ew + 'px';
        env.style.height = eh + 'px';
        d.body.appendChild(env);
        var sx = from.left + from.width / 2 - ew / 2;
        var sy = U.clamp(from.top + Math.min(from.height, w.innerHeight) * 0.3, -eh, w.innerHeight - eh * 0.5);
        var tx = to.left + to.width / 2 - ew / 2, ty = to.top - eh - 4;         // resting just above the slot
        /* everything below the top edge of the slot is hidden, so the envelope vanishes into it */
        var chute = U.el('div', 'aoc-chute', { 'aria-hidden': 'true' });
        chute.style.height = Math.max(0, to.top + to.height * 0.45) + 'px';
        d.body.appendChild(chute);
        gsap.set(env, { x: sx, y: sy, scale: 1.25, rotation: -3, opacity: 0 });
        gsap.timeline({
          onComplete: function () { env.remove(); chute.remove(); resolve(); }
        })
          .to(form, { opacity: 0, scale: 0.94, duration: 0.3, ease: 'power2.in' }, 0)
          .to(env, { opacity: 1, duration: 0.2 }, 0.12)
          .to(env, { x: tx, duration: 0.95, ease: 'power2.inOut' }, 0.3)
          .to(env, { y: ty, duration: 0.95, ease: 'power3.inOut' }, 0.3)
          .to(env, { scale: 1, rotation: 2, duration: 0.95, ease: 'power2.inOut' }, 0.3)
          .to(flap, { rotateX: -68, duration: 0.3, ease: 'power2.out' }, 0.95)
          .add(function () { chute.appendChild(env); }, 1.27)
          .to(env, { y: ty + eh + 26, rotation: 0, duration: 0.5, ease: 'power2.in' }, 1.3)
          .to(flap, { rotateX: 0, duration: 0.7, ease: 'bounce.out' }, 1.78)
          .to(plate, { y: 2, duration: 0.07, yoyo: true, repeat: 1 }, 1.8)
          .to({}, { duration: 0.25 });
      });
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (busy) return;
      error.hidden = true;
      var text = note.value.trim();
      if (!text && !picture) {
        fail('There is nothing to post yet. Write a few words, or add a picture.');
        note.focus();
        return;
      }
      busy = true;
      submit.disabled = true;
      submit.textContent = 'Posting…';
      send(text).then(function (sent) {
        return fly().then(function () { return sent; });
      }).then(function (sent) {
        where.textContent = sent
          ? 'Your letter is on its way to the research team.'
          : 'This is a demonstration, so nothing has left your device. On the live site your letter goes to the research team.';
        form.hidden = true;
        done.hidden = false;
        var dr = done.getBoundingClientRect();
        if (dr.bottom > w.innerHeight || dr.top < 60) done.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
        if (gsap && !reduced) gsap.fromTo(done, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' });
        again.focus({ preventScroll: true });
      }).catch(function () {
        if (gsap) gsap.set(form, { opacity: 1, scale: 1 });
        fail('Your letter could not be posted. Please check your connection and try again.');
      }).then(function () {
        busy = false;
        submit.disabled = false;
        submit.textContent = 'Post it';
      });
    });

    again.addEventListener('click', function () {
      form.reset();
      clearPicture();
      done.hidden = true;
      form.hidden = false;
      if (gsap) gsap.fromTo(form, { opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1, duration: reduced ? 0 : 0.4, ease: 'power2.out' });
      note.focus();
    });

    /* light moves across the brass as the pointer moves (mouse only) */
    if (!reduced && plate && w.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      root.addEventListener('pointermove', function (ev) {
        plate.style.setProperty('--shine', (ev.clientX / w.innerWidth * 100).toFixed(1) + '%');
      });
    }

    /* Window light through leaves passes over the door as the page is scrolled, and the
       brass plate and the heading slide a little against the page, for depth (aoc-film.js).
       The sheet of paper is left alone: it is being written on. */
    var film = null;
    if (AOC.Film) {
      var door = root.querySelector('.aoc-door');
      if (door) film = AOC.Film.create(door, { scene: 'hall', track: root, fill: true, before: plate });
      AOC.Film.drift(plate, root, -0.035);
      AOC.Film.drift(root.querySelector('.aoc-letterbox__desk h1'), root, 0.03);
    }

    return { el: root, film: film };
  }

  AOC.Letterbox = { mount: mount };

  U.ready(function () {
    var root = d.querySelector('[data-aoc="letterbox"]');
    if (root && !root.hasAttribute('data-aoc-mounted')) {
      root.setAttribute('data-aoc-mounted', '');
      AOC.letterbox = mount(root);
    }
  });
})(window, document);
