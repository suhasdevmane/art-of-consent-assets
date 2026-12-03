/*!
 * The Art of Consent - custom site code
 * aoc-books.js : the list of books, which pages each one holds, and the
 *                words of every page (for screen readers and the "read as text" view).
 *
 * TO ADD OR CHANGE A BOOK
 *   1. Build its page images with tools/build_book_pages.py (see tools/README.md).
 *   2. Add a block below with AOC.Books.define('my-book', { ... }).
 *   3. Point a tile at it in aoc-tiles.js (book: 'my-book').
 */
(function (w) {
  'use strict';

  var AOC = w.AOC;
  var defs = {};

  /* Words for each page of the People-Pleasing document, in page order.
     The text is the document's own wording; images are described. */
  var PEOPLE_PLEASING = {
    1: {
      title: 'Cover',
      html: '<p>A black playing card lies on a sheet of stained parchment. Ten gold rays spread out from the centre of the card, and each ray ends in a small blue star.</p>'
    },
    2: {
      title: 'People-Pleasing',
      html: '<p>The title page. The words “People-Pleasing” sit in the top left corner of an otherwise empty sheet of paper.</p>'
    },
    3: {
      title: 'People-Pleasing Data Collection',
      html:
        '<p>You are going to reflect on times you remember people-pleasing <strong>in sexual situations.</strong> A ‘sexual situation’ can be anything from a stranger talking to you in a café, to texting, to being naked with someone you’ve been in a long-term relationship with or with a group of strangers. This data collection is for you. There are no rules about the kind of situations you focus on – choose any situations that feel relevant to you.</p>' +
        '<p>Think back into the past. You can go far back, or focus on recent situations, or a mixture of both.</p>' +
        '<p>Use the table below to help you remember. You can note down aspects of the situation in the right-hand column. Note down the name of the person/people you were with (or the type of person – like ‘stranger’, ‘long-term boyfriend’, ‘guys from club’) in the middle column.</p>' +
        '<p><strong>Choose 16 different moments</strong> that stand out in your memory where you remember people-pleasing during a sexual situation. These moments might all be related to your interactions with one person, or describe interactions with lots of different people. It’s completely up to you.</p>' +
        '<p>The table has three columns and sixteen numbered rows to fill in:</p>' +
        '<ul><li><strong>Moment</strong> of people-pleasing. <em>E.g. let him hold my face in his hands</em></li>' +
        '<li><strong>Person</strong> you were with. <em>Use abbreviations / code names if you wish. E.g. Daniel</em></li>' +
        '<li><strong>Situation.</strong> <em>Where were you? What was happening? Make notes to help you remember. E.g. my old flat, everyone had left</em></li></ul>'
    },
    4: {
      title: 'People-Pleasing Data Collection: reasons and feelings',
      html:
        '<p>Now, for each of these moments of people-pleasing, you are going to reflect on why you think you prioritised the other person’s feelings or desires, and how it made you feel.</p>' +
        '<p>The table repeats the three columns from the page before (moment, person, situation) and adds two more, again with sixteen numbered rows.</p>' +
        '<p><strong>The reasons why you people-pleased.</strong> <em>Choose one or two of the reasons below.</em></p>' +
        '<ol><li>I didn’t want the other person to feel bad / their needs felt more important than mine</li>' +
        '<li>I felt pressured / obligated / afraid e.g. afraid of what would happen if I didn’t do what they wanted</li>' +
        '<li>I felt shameful / self-conscious / undeserving</li>' +
        '<li>I didn’t know what I wanted instead / I didn’t know how to ask for what I wanted</li>' +
        '<li>I wanted to feel validated / connected / loved</li>' +
        '<li>I wanted to get something ‘in exchange’ (money, affection, their good mood)</li>' +
        '<li>Any other reason? (To get it out of the way? I didn’t mind doing it so I may as well? …). Write another reason here if you wish.</li></ol>' +
        '<p><strong>How the people-pleasing made you feel afterwards.</strong> <em>Write down the main feeling you can remember having afterwards, or the feeling you have now when you recall the memory. Use the emotion wheel on the next page to put your emotion into one of the six main categories. E.g. resentful - angry</em></p>' +
        '<p>The six categories: Happy, Surprised, Fearful, Angry, Disgusted, Sad.</p>'
    },
    5: {
      title: 'The emotion wheel',
      html:
        '<p>A hand-coloured wheel. Six main feelings sit around the centre, and each one opens out into more exact feelings at the rim.</p>' +
        '<ul><li><strong>Happy:</strong> optimistic, trusting, peaceful, powerful, accepted, proud, interested, content, playful</li>' +
        '<li><strong>Surprised:</strong> startled, confused, amazed, excited</li>' +
        '<li><strong>Fearful:</strong> scared, anxious, insecure, weak, rejected, threatened, stressed, busy</li>' +
        '<li><strong>Angry:</strong> let down, humiliated, bitter, mad, aggressive, frustrated, distant, critical</li>' +
        '<li><strong>Disgusted:</strong> disapproving, disappointed, awful, repelled</li>' +
        '<li><strong>Sad:</strong> hurt, depressed, guilty, despair, vulnerable, lonely, tired, bored</li></ul>'
    },
    6: {
      title: 'Prepare Your Data Drawing',
      html:
        '<ol><li>Place <strong>a blank sheet of A4 paper</strong> horizontally in front of you.</li>' +
        '<li>Using a black pen, draw a <strong>cross</strong> in the middle of the paper.</li>' +
        '<li>Add <strong>two</strong> more <strong>diagonal</strong> lines.</li>' +
        '<li>Add <strong>two</strong> more <strong>diagonal</strong> lines.</li>' +
        '<li>And <strong>two</strong> more <strong>diagonal</strong> lines, giving you a 16 pointed star.</li>' +
        '<li>Draw a lighter, longer line, radiating out from each of the 16 points. Use a pencil or make dashes with your pen.</li></ol>' +
        '<p>Each step has a small hand-drawn picture of the sheet: first empty, then with a cross, then with more lines added until it is a star with sixteen points and a faint longer line running out from each point.</p>'
    },
    7: {
      title: 'Draw Your Data',
      html:
        '<p>Each dotted line represents one of your moments of people-pleasing.</p>' +
        '<p>Using your data collection table, draw your reasons for each moment of people-pleasing on each dotted line.</p>' +
        '<p><strong>1. Each flower shape = a reason for people-pleasing.</strong></p>' +
        '<ul><li>An open triangle on a stem = I didn’t want the other person to feel bad / their needs felt more important than mine</li>' +
        '<li>A filled triangle on a stem = I felt pressured / obligated / afraid</li>' +
        '<li>A small sprig = I felt shameful / self-conscious / undeserving</li>' +
        '<li>A large many-pronged sprig = I didn’t know what I wanted instead or how to ask</li>' +
        '<li>A stem with two round buds = I wanted to feel validated / connected / loved</li>' +
        '<li>A branching stem = I wanted to get something in exchange</li>' +
        '<li>A blank line = Create your own symbol here if you have another people-pleasing reason.</li></ul>' +
        '<p><strong>2. The colour of each shape = your feelings about each moment of people-pleasing.</strong> Choose any six colours. The example uses one colour each for happy, angry, surprised, disgusted, fearful and sad.</p>' +
        '<p>A finished example shows the sixteen-pointed star with coloured flower shapes drawn along its dotted lines.</p>'
    },
    8: {
      title: 'Your data drawing',
      html: '<p>A blank sheet of paper for your own drawing.</p>'
    },
    /* Not in the Word document: the same activity, done on screen. PLACEHOLDER WORDING - for Dr Saunders to approve. */
    9: {
      title: 'Draw Your Data Online',
      html:
        '<p>Your sheet of paper is ready. The star is drawn, with its sixteen dotted lines.</p>' +
        '<p>Each dotted line represents one of your moments of people-pleasing.</p>' +
        '<ol><li>Pick a <strong>flower shape</strong> from the drawing pad. Each shape = a <strong>reason</strong> for people-pleasing.</li>' +
        '<li>Pick a <strong>colour</strong>. Each colour = your <strong>feelings</strong> about that moment.</li>' +
        '<li><strong>Place</strong> the shape on a dotted line. Click the line, or drag the shape on to it.</li>' +
        '<li>Use one line for each moment. If a moment had two reasons, add a second shape to its line.</li>' +
        '<li>Drag a shape to move it. Click a shape to take it off again.</li>' +
        '<li>When your drawing is finished, <strong>download</strong> it to keep.</li></ol>' +
        '<p>Your drawing stays on this device for seven days. Then it is erased. Nobody else can see it.</p>' +
        '<p>If you would rather draw on paper, follow the two pages before this one.</p>' +
        '<p>On the page: a sheet of paper with the sixteen-pointed star and its sixteen dotted lines, and under it a drawing pad. ' +
        'The pad holds the six flower shapes (open triangle, filled triangle, small sprig, large sprig, two buds, branching twig), ' +
        'a pencil for drawing a symbol of your own, and six colours for happy, angry, surprised, disgusted, fearful and sad. ' +
        'With the keyboard: move to the sheet, choose a line with the left and right arrows, move along it with up and down, press Enter to place the shape and Delete to take one off.</p>'
    }
  };

  function define(id, def) { defs[id] = def; }

  /* Turn a definition into the options AOC.Book.create() expects. */
  function resolve(id) {
    var def = defs[id];
    if (!def) throw new Error('Unknown book: ' + id);
    var manifest = (w.AOC_BOOKS || {})[def.manifest];
    if (!manifest) throw new Error('Book data not loaded: ' + def.manifest + ' (assets/data/book-' + def.manifest + '.js)');
    var dir = 'img/books/' + def.manifest + '/';
    var byNumber = {};
    manifest.pages.forEach(function (p) { byNumber[p.n] = p; });
    var pages = def.pages.map(function (ref) {
      var blankBack = typeof ref === 'string';              // 'v3' = use the plain back of sheet 3 as a blank page
      var p = byNumber[blankBack ? parseInt(ref.slice(1), 10) : ref];
      var words = (def.words && def.words[p.n]) || {};
      if (blankBack) {
        return { n: p.n, src: dir + p.verso, small: dir + p.verso, verso: dir + p.verso, title: 'Blank page',
          html: '<p>A blank page. The pages of this book are still to come.</p>', fields: [] };
      }
      return {
        n: p.n, src: dir + p.src, small: dir + p.small, verso: dir + p.verso,
        title: words.title || 'Page ' + p.n, html: words.html || null, text: p.text, fields: p.fields || [],
        pad: p.pad || null                                    // a drawing pad on this page (see aoc-workbook.js)
      };
    });
    return {
      id: id, title: def.title, label: def.label || def.title, aspect: manifest.aspect, pages: pages,
      pack: 'book-' + def.manifest, interactive: !!def.interactive
    };
  }

  /* ---- the books ---------------------------------------------------------- */

  /* Every page of the People-Pleasing document, in order, then one more:
     page 9, where the drawing can be made on screen with the drawing pad. */
  define('people-pleasing', {
    title: 'People-Pleasing', manifest: 'people-pleasing', words: PEOPLE_PLEASING,
    pages: [1, 2, 3, 4, 5, 6, 7, 9]
  });

  /* Blue tile (interactive): the pages to write on, the wheel and key to refer to,
     and a clean sheet to draw on.  PLACEHOLDER SPLIT - confirm with Dr Saunders. */
  define('people-pleasing-workbook', {
    title: 'People-Pleasing · your pages', manifest: 'people-pleasing', words: PEOPLE_PLEASING,
    pages: [3, 4, 5, 7, 9, 8], interactive: true
  });

  /* "i" tile (static): reference pages.  PLACEHOLDER SPLIT - confirm with Dr Saunders. */
  define('people-pleasing-info', {
    title: 'People-Pleasing · information', manifest: 'people-pleasing', words: PEOPLE_PLEASING,
    pages: [5, 7]
  });

  /* Rows whose books have not been written yet open this: three blank sheets. */
  define('blank', {
    title: 'Pages to come', manifest: 'people-pleasing', words: PEOPLE_PLEASING,
    pages: ['v2', 'v3', 'v4']
  });

  AOC.Books = {
    define: define,
    resolve: resolve,
    has: function (id) { return !!defs[id]; },
    /* Open a book inside an element. Returns the book (see aoc-book.js). */
    open: function (id, el, extra) {
      var opts = Object.assign(resolve(id), extra || {});
      var writeOn = opts.interactive && AOC.Workbook;
      var hasPad = AOC.Workbook && opts.pages.some(function (p) { return p.pad; });
      if (writeOn) {
        /* a book to write in: one page at a time, small corner grips so the whole
           page is free for drawing, and room underneath for the tools */
        opts.mode = 'single';
        opts.allowSpread = false;
        opts.cornerSize = [0.085, 0.085];
        opts.extraBottom = 60;
        opts.hint = false;
      }
      var book = AOC.Book.create(el, opts);
      /* a book to write in gets the whole write-on layer; a book to read gets it only for its drawing-pad page */
      if (writeOn || hasPad) AOC.Workbook.attach(book, opts);
      return book;
    }
  };
})(window);
