/*!
 * The Art of Consent - custom site code
 * aoc-loader.js : the ONE script a Squarespace site needs to load.
 *
 * It looks at the page for the custom pieces ( <div data-aoc="..."> in a Code
 * Block ) and loads only the scripts those pieces need, in the right order.
 * Pages without a custom piece load nothing at all.
 *
 *   data-aoc="home"       the homepage scenes
 *   data-aoc="tiles"      the tile page (with books, surveys, write-on pages)
 *   data-aoc="letterbox"  the letterbox
 *   data-aoc="book"       one book on its own  (data-aoc-book="people-pleasing")
 *
 * Settings come from window.AOC_CONFIG (see squarespace/2-site-footer-code-injection.html).
 * If no "base" is given there, it is worked out from this file's own address.
 */
(function (w, d) {
  'use strict';

  var cfg = (w.AOC_CONFIG = w.AOC_CONFIG || {});
  var me = d.currentScript;
  if (!cfg.base && me && me.src) cfg.base = me.src.replace(/js\/aoc-loader\.js.*$/, '');
  if (!cfg.base) cfg.base = 'assets/';
  if (cfg.base.slice(-1) !== '/') cfg.base += '/';

  /* GSAP is served from the same place as everything else, so visitors' browsers
     contact no third party. (To use GSAP's public CDN instead, set
     gsapUrl: 'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/' in AOC_CONFIG.) */
  var GSAP = cfg.gsapUrl || cfg.base + 'vendor/';
  var BOOK = ['js/aoc-core.js', 'data/book-people-pleasing.js', 'js/aoc-books.js', 'js/aoc-workbook.js', 'js/aoc-book.js'];
  var NEEDS = {
    home: [GSAP + 'gsap.min.js', GSAP + 'ScrollTrigger.min.js', 'js/aoc-core.js', 'js/aoc-film.js', 'js/aoc-home.js'],
    tiles: [GSAP + 'gsap.min.js'].concat(BOOK, ['js/aoc-film.js', 'js/aoc-survey.js', 'js/aoc-tiles.js']),
    letterbox: [GSAP + 'gsap.min.js', 'js/aoc-core.js', 'js/aoc-film.js', 'js/aoc-letterbox.js'],
    book: BOOK
  };

  function run() {
    var wanted = [];
    Array.prototype.forEach.call(d.querySelectorAll('[data-aoc]'), function (el) {
      (NEEDS[el.getAttribute('data-aoc')] || []).forEach(function (url) {
        if (wanted.indexOf(url) < 0) wanted.push(url);
      });
    });
    /* every list above is already in working order, and they are merged in that order */
    wanted.forEach(function (url) {
      var s = d.createElement('script');
      s.src = /^(https?:)?\/\//.test(url) ? url : cfg.base + url;
      s.async = false;                       // keep the order they are listed in
      d.head.appendChild(s);
    });
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', run);
  else run();
})(window, document);
