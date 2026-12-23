// Quiz rules: data shape, sets, checking and scoring. No screen code here.
(function (root) {
  'use strict';
  const TYPES = ['single', 'multi', 'truefalse', 'short', 'essay'];

  const MAX_SETS = 5;

  const uid = () => 'q' + Math.random().toString(36).slice(2, 9);

  function newQuestion(type) {
    const q = { id: uid(), type, text: '', points: 1 };
    if (type === 'single' || type === 'multi') { q.choices = ['', '', '', '']; q.correct = []; }
    if (type === 'truefalse') q.correct = null;
    if (type === 'short') q.accepted = [''];
    if (type === 'essay') { q.guide = ''; q.points = 5; }
    return q;
  }

  function newQuiz() {
    return {
      format: 'penta-quiz', version: 2, title: '', instructions: '',
      settings: { timeLimit: 0, passingScore: 70, shuffle: true, oneAttempt: true },
      sets: [[]] // Set A, B, C... each its own list of questions
    };
  }

  const str = (v) => (typeof v === 'string' ? v : '');
  const num = (v, def, min, max) =>
    (typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, v)) : def);

  // Turns an opened file into a safe quiz object. Throws if it is not a quiz.
  function load(data) {
    if (!data || data.format !== 'penta-quiz' || !(Array.isArray(data.sets) || Array.isArray(data.questions))) throw new Error('notQuiz');
    const s = data.settings || {};
    const quiz = newQuiz();
    quiz.title = str(data.title);
    quiz.instructions = str(data.instructions);
    quiz.settings = {
      timeLimit: num(s.timeLimit, 0, 0, 600),
      passingScore: num(s.passingScore, 70, 0, 100),
      shuffle: s.shuffle !== false,
      oneAttempt: s.oneAttempt !== false
    };
    const sets = Array.isArray(data.sets) ? data.sets : fromOld(data.questions);
    quiz.sets = sets.filter(Array.isArray).slice(0, MAX_SETS).map((list) => list.filter(valid).map(clean));
    if (!quiz.sets.length) quiz.sets = [[]];
    return quiz;
  }

  const valid = (q) => q && TYPES.includes(q.type);

  // Older files had one list, sometimes with per-question versions in "alts".
  function fromOld(questions) {
    const topics = questions.filter(valid).map((q) => [q, ...(Array.isArray(q.alts) ? q.alts.filter(valid) : [])]);
    const count = Math.min(MAX_SETS, Math.max(1, ...topics.map((all) => all.length)));
    return Array.from({ length: count }, (_, i) =>
      topics.map((all) => ({ ...all[i % all.length], points: all[0].points })));
  }

  function clean(q) {
    const out = newQuestion(q.type);
    if (str(q.id)) out.id = q.id;
    out.text = str(q.text);
    out.points = num(q.points, out.points, 0, 1000);
    if (out.choices) {
      out.choices = (Array.isArray(q.choices) ? q.choices : []).map(str);
      out.correct = (Array.isArray(q.correct) ? q.correct : [])
        .filter((i) => Number.isInteger(i) && i >= 0 && i < out.choices.length);
      if (q.type === 'single') out.correct = out.correct.slice(0, 1);
    }
    if (q.type === 'truefalse') out.correct = typeof q.correct === 'boolean' ? q.correct : null;
    if (q.type === 'short') out.accepted = (Array.isArray(q.accepted) ? q.accepted : []).map(str);
    if (q.type === 'essay') out.guide = str(q.guide);
    return out;
  }

  // One set (0 = A) as a plain quiz, ready to check or export.
  function variant(quiz, set) {
    return { ...quiz, questions: quiz.sets[set] };
  }

  // What is still missing, as message codes the screen translates.
  function problems(q) {
    const out = [];
    if (!q.text.trim()) out.push('noText');
    if (q.text.includes('[___]')) out.push('blank');
    if (q.choices) {
      const filled = q.choices.filter((c) => c.trim());
      if (filled.length < 2) out.push('fewChoices');
      if (filled.length !== q.choices.length) out.push('emptyChoice');
      if (new Set(filled.map(normalize)).size !== filled.length) out.push('sameChoice');
      if (!q.correct.length) out.push('noCorrect');
    }
    if (q.type === 'truefalse' && q.correct === null) out.push('noCorrect');
    if (q.type === 'short' && !q.accepted.some((a) => a.trim())) out.push('noAccepted');
    if (!(q.points > 0)) out.push('noPoints');
    return out;
  }

  // Short answers ignore capitals, extra spaces, a final dot, and "1,5" = "1.5".
  function normalize(s) {
    return String(s).normalize('NFKC').toLowerCase()
      .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')
      .replace(/\s+/g, ' ').trim().replace(/[.!?;]+$/, '').trim();
  }

  // Returns points earned, or null when a person must mark it (essay).
  function checkOne(q, answer) {
    if (q.type === 'essay') return null;
    let ok = false;
    if (q.type === 'single' || q.type === 'multi') {
      const a = Array.isArray(answer) ? answer : [];
      ok = q.correct.length > 0 && a.length === q.correct.length && q.correct.every((i) => a.includes(i));
    } else if (q.type === 'truefalse') {
      ok = typeof answer === 'boolean' && answer === q.correct;
    } else if (q.type === 'short') {
      const a = normalize(answer || '');
      ok = a !== '' && q.accepted.some((x) => normalize(x) === a);
    }
    return ok ? q.points : 0;
  }

  // answers: { questionId: answer }. marks: { essayId: points given by hand }.
  function grade(quiz, answers, marks) {
    let earned = 0, total = 0, waiting = 0;
    const items = quiz.questions.map((q) => {
      let got = checkOne(q, answers[q.id]);
      if (got === null && marks && typeof marks[q.id] === 'number') got = Math.min(q.points, Math.max(0, marks[q.id]));
      total += q.points;
      if (got === null) waiting += q.points; else earned += got;
      return { id: q.id, points: q.points, got };
    });
    const pct = (n) => (total ? Math.round((n / total) * 1000) / 10 : 0);
    const need = quiz.settings.passingScore;
    let passed = null;
    if (total && pct(earned) >= need) passed = true;
    else if (total && pct(earned + waiting) < need) passed = false;
    return { earned, total, waiting, percent: pct(earned), passed, items };
  }

  const api = { TYPES, MAX_SETS, newQuestion, newQuiz, load, variant, problems, normalize, checkOne, grade };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
