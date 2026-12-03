/*!
 * The Art of Consent - custom site code
 * aoc-survey.js : the short surveys shown before and after a row of tiles.
 *
 * WHERE THE ANSWERS GO
 *   - If AOC.config.surveyEndpoint is set, each response is sent there as JSON
 *     (one POST per response) and nothing is kept in the browser.
 *   - If it is not set (this demo), responses are kept in this browser only, so
 *     the "Research data" panel can show what the research team would receive
 *     and export it as a spreadsheet (CSV).
 *
 * THE QUESTIONS BELOW ARE SAMPLES. Replace them with the approved survey:
 * edit the QUESTIONS object, nothing else needs to change.
 *   type 'scale' = five-point scale with a label at each end (required)
 *   type 'text'  = a few lines of free writing (optional)
 */
(function (w, d) {
  'use strict';

  var AOC = w.AOC, U = AOC.util;

  var QUESTIONS = {
    before: {
      title: 'Before you begin',
      intro: 'Three short questions before you open this row. There are no right answers.',
      items: [
        { id: 'notice', type: 'scale', text: 'How easy is it for you to notice what you want in a sexual situation?', low: 'Very hard', high: 'Very easy' },
        { id: 'say', type: 'scale', text: 'How easy is it for you to say what you want, or do not want?', low: 'Very hard', high: 'Very easy' },
        { id: 'hope', type: 'text', text: 'What do you hope to get from this row? (optional)' }
      ]
    },
    after: {
      title: 'Now that you have finished',
      intro: 'Four short questions about how this row went for you.',
      items: [
        { id: 'notice', type: 'scale', text: 'How easy is it for you to notice what you want in a sexual situation?', low: 'Very hard', high: 'Very easy' },
        { id: 'say', type: 'scale', text: 'How easy is it for you to say what you want, or do not want?', low: 'Very hard', high: 'Very easy' },
        { id: 'changed', type: 'scale', text: 'Did drawing your data change how you see your own experiences?', low: 'Not at all', high: 'A great deal' },
        { id: 'tell', type: 'text', text: 'Is there anything you would like to tell us? (optional)' }
      ]
    }
  };

  /* A random label that links one visitor's "before" and "after" answers.
     It is not a name, an account or an address, and it cannot identify anyone. */
  function participant() {
    var box = AOC.store.get('participant');
    if (box) return box.value;
    var id = 'p-' + Math.random().toString(36).slice(2, 10);
    AOC.store.set('participant', id, null);
    return id;
  }

  function all() {
    var box = AOC.store.get('survey');
    return box && Array.isArray(box.value) ? box.value : [];
  }

  function save(response) {
    if (AOC.config.surveyEndpoint) {
      return w.fetch(AOC.config.surveyEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(response)
      }).then(function (r) { if (!r.ok) throw new Error('Survey endpoint replied ' + r.status); });
    }
    var list = all();
    list.push(response);
    AOC.store.set('survey', list, null);
    return Promise.resolve();
  }

  /* Ask one survey. done(true) once answered and saved, done(false) if put off. */
  function ask(phase, row, done) {
    var def = QUESTIONS[phase];
    var form = U.el('form', 'aoc-survey', { novalidate: '' });
    form.appendChild(U.el('p', 'aoc-survey__intro', { text: def.intro }));

    def.items.forEach(function (q, i) {
      var name = 'aoc-q-' + q.id;
      if (q.type === 'scale') {
        var set = U.el('fieldset', 'aoc-scale');
        set.appendChild(U.el('legend', 'aoc-scale__q', { text: (i + 1) + '. ' + q.text }));
        var rowEl = U.el('div', 'aoc-scale__row');
        rowEl.appendChild(U.el('span', 'aoc-scale__end', { text: q.low }));
        for (var v = 1; v <= 5; v++) {
          var label = U.el('label', 'aoc-scale__dot');
          var input = U.el('input', '', { type: 'radio', name: name, value: String(v), required: '' });
          label.appendChild(input);
          label.appendChild(U.el('span', '', { text: String(v) }));
          rowEl.appendChild(label);
        }
        rowEl.appendChild(U.el('span', 'aoc-scale__end', { text: q.high }));
        set.appendChild(rowEl);
        form.appendChild(set);
      } else {
        var field = U.el('label', 'aoc-field');
        field.appendChild(U.el('span', 'aoc-field__q', { text: (i + 1) + '. ' + q.text }));
        field.appendChild(U.el('textarea', 'aoc-field__input', { name: name, rows: '3', maxlength: '1200' }));
        form.appendChild(field);
      }
    });

    var error = U.el('p', 'aoc-survey__error', { role: 'alert', hidden: '' });
    var actions = U.el('div', 'aoc-survey__actions');
    var send = U.el('button', 'aoc-btn', { type: 'submit', text: 'Send my answers' });
    var later = U.el('button', 'aoc-btn aoc-btn--quiet', { type: 'button', text: 'Not now' });
    actions.appendChild(send);
    actions.appendChild(later);
    form.appendChild(error);
    form.appendChild(actions);
    form.appendChild(U.el('p', 'aoc-survey__note', {
      text: 'Your answers are anonymous: no name, email or account is attached. ' +
        'Sample questions — the research team’s final survey will replace them.'
    }));

    var answered = false;
    var sheet = AOC.sheet({
      label: 'Row ' + row, title: def.title, body: form, className: 'aoc-sheet--survey',
      onClose: function () { if (done) done(answered); }
    });

    later.addEventListener('click', function () { sheet.close(); });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var data = new w.FormData(form), answers = {}, missing = null;
      def.items.forEach(function (q, i) {
        var val = data.get('aoc-q-' + q.id);
        if (q.type === 'scale' && !val && !missing) missing = i + 1;
        answers[q.id] = q.type === 'scale' ? (val ? Number(val) : null) : String(val || '').trim();
      });
      if (missing) {
        error.textContent = 'Please choose an answer for question ' + missing + '.';
        error.hidden = false;
        var first = form.querySelector('input[name="aoc-q-' + def.items[missing - 1].id + '"]');
        if (first) first.focus();
        return;
      }
      error.hidden = true;
      send.disabled = true;
      send.textContent = 'Sending…';
      save({
        participant: participant(), row: row, phase: phase, answers: answers,
        at: new Date().toISOString()
      }).then(function () {
        answered = true;
        sheet.close();
      }).catch(function () {
        send.disabled = false;
        send.textContent = 'Send my answers';
        error.textContent = 'Your answers could not be sent. Please check your connection and try again.';
        error.hidden = false;
      });
    });
    return sheet;
  }

  /* ---- research data (demo): what the team would receive ------------------ */
  function csv() {
    var rows = [['participant', 'row', 'phase', 'question', 'question_text', 'answer', 'answered_at']];
    all().forEach(function (r) {
      var def = QUESTIONS[r.phase] || { items: [] };
      Object.keys(r.answers).forEach(function (id) {
        var q = def.items.filter(function (x) { return x.id === id; })[0];
        rows.push([r.participant, r.row, r.phase, id, q ? q.text : '', r.answers[id] == null ? '' : r.answers[id], r.at]);
      });
    });
    return rows.map(function (cols) {
      return cols.map(function (c) {
        c = String(c);
        if (/^[=+\-@]/.test(c)) c = "'" + c;                 // never let a spreadsheet run an answer as a formula
        return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
      }).join(',');
    }).join('\r\n');
  }

  function download(name, text, type) {
    var url = w.URL.createObjectURL(new w.Blob([text], { type: type }));
    var a = U.el('a', '', { href: url, download: name });
    d.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { w.URL.revokeObjectURL(url); }, 1000);
  }

  function panel() {
    var list = all();
    var body = U.el('div', 'aoc-data');
    body.appendChild(U.el('p', '', {
      text: AOC.config.surveyEndpoint
        ? 'Responses are being sent to the research team’s store. Nothing is kept in this browser.'
        : 'This demo has no server, so survey responses are kept in this browser to show what the research team would receive. On the live site they are sent to the team’s own store instead.'
    }));
    if (list.length) {
      var table = U.el('table', 'aoc-data__table');
      table.innerHTML = '<thead><tr><th scope="col">When</th><th scope="col">Row</th><th scope="col">Phase</th><th scope="col">Answers</th></tr></thead>';
      var tb = U.el('tbody');
      list.slice().reverse().forEach(function (r) {
        var tr = U.el('tr');
        tr.appendChild(U.el('td', '', { text: new Date(r.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) }));
        tr.appendChild(U.el('td', '', { text: String(r.row) }));
        tr.appendChild(U.el('td', '', { text: r.phase }));
        tr.appendChild(U.el('td', '', {
          text: Object.keys(r.answers).map(function (k) { return k + ': ' + (r.answers[k] === '' || r.answers[k] == null ? '—' : r.answers[k]); }).join('  ·  ')
        }));
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      var scroller = U.el('div', 'aoc-data__scroll', { tabindex: '0', role: 'region', 'aria-label': 'Survey responses' });
      scroller.appendChild(table);
      body.appendChild(scroller);
    } else {
      body.appendChild(U.el('p', 'aoc-data__empty', { text: 'No responses yet. Unlock a row to answer the first survey.' }));
    }
    var actions = U.el('div', 'aoc-survey__actions');
    var get = U.el('button', 'aoc-btn', { type: 'button', text: 'Download spreadsheet (CSV)' });
    var clear = U.el('button', 'aoc-btn aoc-btn--quiet', { type: 'button', text: 'Clear demo data' });
    if (!list.length) { get.disabled = true; clear.disabled = true; }
    actions.appendChild(get);
    actions.appendChild(clear);
    body.appendChild(actions);
    var sheet = AOC.sheet({ label: 'Demo', title: 'Research data', body: body, className: 'aoc-sheet--wide' });
    get.addEventListener('click', function () { download('art-of-consent-survey.csv', '﻿' + csv(), 'text/csv;charset=utf-8'); });
    clear.addEventListener('click', function () {
      AOC.store.remove('survey');
      sheet.close();
      AOC.say('Demo survey data cleared.');
    });
    return sheet;
  }

  AOC.Survey = { ask: ask, all: all, csv: csv, panel: panel, questions: QUESTIONS };
})(window, document);
