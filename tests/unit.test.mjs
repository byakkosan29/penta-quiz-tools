// Checking rules, file loading, Word export, and the no-network promise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Core = require('../src/core.js'), Docx = require('../src/docx.js'), I18n = require('../src/i18n.js');
const Starters = require('../src/starters.js');

const q = (type, extra) => ({ ...Core.newQuestion(type), text: 'Q', ...extra });
const sample = () => ({ ...Core.newQuiz(), title: 'T <&>', questions: [
  q('single', { id: 'a', choices: ['x', 'y'], correct: [1] }),
  q('multi', { id: 'b', choices: ['x', 'y', 'z'], correct: [0, 2], points: 2 }),
  q('truefalse', { id: 'c', correct: false }),
  q('short', { id: 'd', accepted: ['1,5 meter', 'SECRETKEY'] }),
  q('essay', { id: 'e', guide: 'GUIDETEXT' })
] });
const good = { a: [1], b: [2, 0], c: false, d: '  1.5  Meter. ', e: 'long' };

test('all right, essay waits for marks', () => {
  const r = Core.grade(sample(), good);
  assert.deepEqual([r.earned, r.total, r.waiting, r.passed], [5, 10, 5, null]);
});
test('essay mark decides pass, and is capped', () => {
  assert.equal(Core.grade(sample(), good, { e: 99 }).earned, 10);
  assert.equal(Core.grade(sample(), good, { e: 2 }).passed, true);
  assert.equal(Core.grade(sample(), good, { e: 1 }).passed, false);
});
test('wrong, partial and empty answers get 0', () => {
  const r = Core.grade(sample(), { a: [0], b: [0], c: 'false', d: '15 meter' });
  assert.equal(r.earned, 0);
  assert.equal(r.passed, false);
  assert.equal(Core.grade(sample(), {}).earned, 0);
});
test('thousands separator is not read as a decimal', () => {
  assert.notEqual(Core.normalize('1,500'), Core.normalize('1.500x'));
  assert.equal(Core.normalize('1,500'), '1,500');
});
test('problems are reported', () => {
  assert.deepEqual(sample().questions.flatMap(Core.problems), []);
  assert.ok(Core.problems(Core.newQuestion('single')).includes('noCorrect'));
  assert.ok(Core.problems(q('single', { choices: ['a', 'A '], correct: [0] })).includes('sameChoice'));
});
test('save then open keeps the quiz; bad files are refused', () => {
  const quiz = sample();
  assert.deepEqual(Core.load(JSON.parse(JSON.stringify(quiz))), quiz);
  assert.throws(() => Core.load({ hello: 1 }));
  assert.throws(() => Core.load(null));
  const odd = Core.load({ format: 'penta-quiz', questions: [null, { type: 'x' }, { type: 'single', correct: [9] }] });
  assert.equal(odd.questions.length, 1);
  assert.deepEqual(odd.questions[0].correct, []);
});
test('versions: saved, opened, and picked per set', () => {
  const quiz = sample();
  quiz.questions[0].alts = [q('short', { id: 'a2', accepted: ['SETBANSWER'], points: 9 })];
  quiz.questions[1].alts = [q('truefalse', { id: 'b2', correct: true }), q('essay', { id: 'b3', guide: 'g' })];
  const opened = Core.load(JSON.parse(JSON.stringify(quiz)));
  assert.equal(Core.setCount(opened), 3);
  const ids = (set) => Core.variant(opened, set).questions.map((x) => x.id);
  assert.deepEqual(ids(0), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(ids(1), ['a2', 'b2', 'c', 'd', 'e']);
  assert.deepEqual(ids(2), ['a', 'b3', 'c', 'd', 'e']);
  for (const set of [0, 1, 2]) assert.equal(Core.grade(Core.variant(opened, set), {}).total, 10);
  const t = I18n.make('en');
  assert.ok(!Docx.plain(Core.variant(opened, 1), t, false).includes('SETBANSWER'));
  assert.ok(Docx.plain(Core.variant(opened, 1), t, true).includes('SETBANSWER'));
  assert.ok(!Docx.plain(Core.variant(opened, 0), t, true).includes('SETBANSWER'));
  quiz.questions[0].alts = Array.from({ length: 9 }, () => q('short'));
  assert.equal(Core.setCount(Core.load(quiz)), Core.MAX_VERSIONS);
});
test('question paper has no answers; answer key has them', () => {
  const t = I18n.make('en'), text = (key) => Buffer.from(Docx.build(sample(), t, key)).toString('utf8');
  for (const secret of ['SECRETKEY', 'GUIDETEXT', '✔']) {
    assert.ok(!text(false).includes(secret), secret + ' leaked');
    assert.ok(text(true).includes(secret), secret + ' missing');
  }
  assert.ok(text(false).includes('T &lt;&amp;&gt;'));
});
test('Google Docs copy: same rule, no answers on the question paper', () => {
  const t = I18n.make('en');
  for (const make of [Docx.html, Docx.plain]) {
    for (const secret of ['SECRETKEY', 'GUIDETEXT', '✔']) {
      assert.ok(!make(sample(), t, false).includes(secret), secret + ' leaked');
      assert.ok(make(sample(), t, true).includes(secret), secret + ' missing');
    }
  }
  assert.ok(Docx.html(sample(), t, false).includes('T &lt;&amp;&gt;'));
});
test('every type has starters in both languages, and a blank must be filled', () => {
  for (const type of Core.TYPES) {
    assert.ok(Starters.list(type, 'id').length >= 6, type);
    for (const row of Starters.STARTERS[type]) assert.ok(row.every((s) => s.includes(Starters.BLANK)), row[1]);
  }
  assert.ok(Core.problems(q('essay', { text: Starters.list('essay', 'en')[0] })).includes('blank'));
  assert.deepEqual(Core.problems(q('short', { text: 'The capital is ___', accepted: ['x'] })), []);
});
test('every text has both languages', () => {
  for (const [key, row] of Object.entries(I18n.T)) assert.ok(row.length === 2 && row[0] && row[1], key);
});
test('the built app is current and cannot use the network', () => {
  const app = readFileSync(new URL('../Quiz-Maker.html', import.meta.url), 'utf8');
  for (const f of ['core.js', 'docx.js', 'i18n.js', 'starters.js', 'app.js', 'styles.css']) {
    const src = readFileSync(new URL('../src/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(app.includes(src), f + ' changed: run node build.mjs');
    assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|@import/.test(src), f);
  }
  assert.ok(app.includes("default-src 'none'"));
});
