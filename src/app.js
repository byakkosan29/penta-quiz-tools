// The screen: write questions, then try them and see the checking.
(function () {
  'use strict';
  const DRAFT = 'penta-quiz-draft', LANG = 'penta-quiz-lang';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }
  };
  let lang = store.get(LANG) === 'en' ? 'en' : 'id';
  let t = I18n.make(lang);
  let quiz = Core.newQuiz();
  try { quiz = Core.load(JSON.parse(store.get(DRAFT))); } catch { /* no draft */ }
  let tab = 'edit', attempt = null, draftOk = true, setIndex = 0;
  const shown = {}; // topic id -> which version is open

  // Text always goes in as text, never as HTML.
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...kids.flat().filter((c) => c !== null && c !== false && c !== undefined));
    return el;
  }
  const btn = (label, onclick, cls) => h('button', { type: 'button', class: cls || '', onclick }, label);
  const letter = (i) => String.fromCharCode(65 + (i % 26));
  const area = (value, oninput, props) => {
    const el = h('textarea', { rows: 2, ...props, oninput: (e) => oninput(e.target.value) });
    el.value = value;
    return el;
  };
  const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);

  function save() {
    draftOk = store.set(DRAFT, JSON.stringify(quiz));
  }
  // Typing: save and update the messages only, so the cursor does not jump.
  function changed(q, card) {
    attempt = null;
    save();
    if (q) showProblems(q, card);
    showTotals();
  }
  function redraw(focusId) {
    render();
    if (focusId) document.getElementById(focusId)?.focus();
  }

  const unfinished = (q) => Core.problems(q).length > 0;
  const openVersion = (topic) => Math.min(shown[topic.id] || 0, Core.versions(topic).length - 1);
  function showProblems(topic, card) {
    const all = Core.versions(topic);
    card.querySelector('.problems').replaceChildren(...Core.problems(all[openVersion(topic)]).map((p) => h('li', {}, t(p))));
    card.querySelectorAll('.version').forEach((b, i) => {
      const bad = unfinished(all[i]);
      b.textContent = letter(i) + (bad ? ' !' : '');
      b.setAttribute('aria-label', `${t('version')} ${letter(i)}${bad ? ', ' + t('notDone') : ''}`);
    });
    card.classList.toggle('unfinished', all.some(unfinished));
  }
  function showTotals() {
    const el = document.getElementById('totals');
    const points = quiz.questions.reduce((s, q) => s + q.points, 0);
    const bad = quiz.questions.filter((q) => Core.versions(q).some(unfinished)).length;
    el.textContent = t('total', { n: quiz.questions.length, p: points }) +
      (bad ? ' · ' + t('unfinished', { n: bad }) : '') + (draftOk ? '' : ' · ' + t('draftFail'));
  }

  // The chosen set as a plain quiz, with "Set B" in its title.
  function chosenSet() {
    const paper = Core.variant(quiz, setIndex);
    if (Core.setCount(quiz) > 1) paper.title = `${quiz.title || t('untitled')} - ${t('set')} ${letter(setIndex)}`;
    return paper;
  }
  function setPicker() {
    const count = Core.setCount(quiz);
    setIndex = Math.min(setIndex, count - 1);
    if (count === 1) return null;
    return h('fieldset', { class: 'sets' }, h('legend', {}, t('set')), Array.from({ length: count }, (_, i) =>
      h('label', {}, h('input', { type: 'radio', name: 'set', id: 'set-' + i, checked: i === setIndex, onchange: () => { setIndex = i; attempt = null; redraw('set-' + i); } }), ' ' + letter(i))));
  }

  function download(name, data, type) {
    const a = h('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const fileName = () => (chosenSet().title.trim().replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'quiz').slice(0, 60);
  const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  // Uses the copy event, which also works when the app is opened from a file.
  function copyDoc(withKey) {
    let ok = false;
    const onCopy = (e) => {
      e.clipboardData.setData('text/html', Docx.html(chosenSet(), t, withKey));
      e.clipboardData.setData('text/plain', Docx.plain(chosenSet(), t, withKey));
      e.preventDefault();
      ok = true;
    };
    document.addEventListener('copy', onCopy);
    try { document.execCommand('copy'); } catch { ok = false; }
    document.removeEventListener('copy', onCopy);
    document.getElementById('copystate').textContent = t(ok ? 'copied' : 'copyFail');
  }

  async function openFile(input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    let next;
    try { next = Core.load(JSON.parse(await file.text())); } catch { alert(t('notQuiz')); return; }
    if (quiz.questions.length && !confirm(t('confirmOpen'))) return;
    quiz = next; attempt = null; save(); render();
  }

  // Version controls of one topic: tabs A, B, C, add, remove, and the type.
  function versionBar(topic, n, q, vi) {
    const count = Core.versions(topic).length;
    const done = (focus) => { attempt = null; save(); redraw(focus); };
    const tabs = count > 1 ? Core.versions(topic).map((v, i) => h('button', {
      type: 'button', class: 'version', id: `${topic.id}-v${i}`, 'aria-pressed': String(i === vi),
      onclick: () => { shown[topic.id] = i; redraw(`${topic.id}-v${i}`); }
    }, letter(i))) : [];
    const add = count < Core.MAX_VERSIONS && btn(t('addVersion'), () => {
      const next = { ...Core.newQuestion(q.type), points: topic.points };
      topic.alts = [...(topic.alts || []), next];
      shown[topic.id] = count;
      done(next.id + '-text');
    }, 'quiet');
    const remove = count > 1 && btn(t('removeVersion'), () => {
      if (q.text.trim() && !confirm(t('confirmVersion'))) return;
      const all = Core.versions(topic).filter((_, i) => i !== vi);
      const first = all[0], rest = all.slice(1);
      delete first.alts;
      if (rest.length) first.alts = rest;
      shown[first.id] = Math.max(0, vi - 1);
      quiz.questions[n] = first;
      done();
    }, 'quiet danger');
    const type = count > 1 && h('select', { id: q.id + '-type', onchange: (e) => {
      const old = q.choices ? q.choices.some((c) => c.trim()) : unfinished(q) === false;
      const keep = q.choices && ['single', 'multi'].includes(e.target.value);
      if (old && !keep && !confirm(t('confirmType'))) { e.target.value = q.type; return; }
      const next = { ...Core.newQuestion(e.target.value), id: q.id, text: q.text, points: topic.points };
      if (keep) { next.choices = q.choices; next.correct = e.target.value === 'single' ? q.correct.slice(0, 1) : q.correct; }
      if (vi === 0) { if (topic.alts) next.alts = topic.alts; quiz.questions[n] = next; } else topic.alts[vi - 1] = next;
      done(q.id + '-type');
    } }, Core.TYPES.map((v) => h('option', { value: v, selected: v === q.type }, t(v))));
    const sets = Core.setCount(quiz);
    const repeats = [];
    for (let i = count; i < sets; i++) repeats.push(h('p', { class: 'hint' }, t('repeats', { s: letter(i), v: letter(i % count) })));
    return [h('div', { class: 'versions' }, tabs, add, remove), type && field(t('versionType'), type), ...repeats];
  }

  function card(topic, n) {
    const vi = openVersion(topic);
    const q = Core.versions(topic)[vi];
    const el = h('section', { class: 'card', 'aria-label': `${t('question')} ${n + 1}` });
    const touch = () => changed(topic, el);
    const body = [];

    if (q.choices) {
      body.push(h('p', { class: 'hint' }, t('markHint')));
      q.choices.forEach((c, i) => {
        const mark = h('input', {
          type: q.type === 'single' ? 'radio' : 'checkbox', name: 'key-' + q.id,
          checked: q.correct.includes(i), 'aria-label': `${t('correct')} ${letter(i)}`,
          onchange: (e) => {
            if (q.type === 'single') q.correct = [i];
            else q.correct = e.target.checked ? [...q.correct, i].sort((a, b) => a - b) : q.correct.filter((x) => x !== i);
            touch();
          }
        });
        const text = h('input', {
          type: 'text', id: `${q.id}-c${i}`, value: c, 'aria-label': `${t('choice')} ${letter(i)}`,
          placeholder: `${t('choice')} ${letter(i)}`,
          oninput: (e) => { q.choices[i] = e.target.value; touch(); }
        });
        const remove = btn('✕', () => {
          q.choices.splice(i, 1);
          q.correct = q.correct.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x));
          attempt = null; save(); redraw();
        }, 'icon');
        remove.setAttribute('aria-label', `${t('remove')} ${t('choice')} ${letter(i)}`);
        body.push(h('div', { class: 'choice' }, h('label', { class: 'bubble' }, mark, h('b', {}, letter(i))), text, remove));
      });
      if (q.choices.length < 8) body.push(btn('+ ' + t('addChoice'), () => {
        q.choices.push(''); attempt = null; save(); redraw(`${q.id}-c${q.choices.length - 1}`);
      }, 'quiet'));
    } else if (q.type === 'truefalse') {
      body.push(h('fieldset', { class: 'tf' }, h('legend', {}, t('correct')), [true, false].map((v) =>
        h('label', {}, h('input', { type: 'radio', name: 'key-' + q.id, checked: q.correct === v, onchange: () => { q.correct = v; touch(); } }), ' ' + t(String(v))))));
    } else if (q.type === 'short') {
      body.push(field(t('accepted'), area(q.accepted.join('\n'), (v) => { q.accepted = v.split('\n'); touch(); })));
    } else {
      body.push(field(t('guide'), area(q.guide, (v) => { q.guide = v; touch(); }, { rows: 3 })));
    }

    const move = (d) => {
      const list = quiz.questions;
      [list[n], list[n + d]] = [list[n + d], list[n]];
      attempt = null; save(); redraw();
    };
    const suggest = h('details', { class: 'suggest' }, h('summary', {}, t('suggest')),
      Starters.list(q.type, lang).map((text) => btn(text, () => {
        if (q.text.trim() && !confirm(t('confirmReplace'))) return;
        const box = el.querySelector('#' + q.id + '-text');
        q.text = box.value = text;
        suggest.open = false;
        touch();
        box.focus();
        const at = text.indexOf(Starters.BLANK);
        if (at >= 0) box.setSelectionRange(at, at + Starters.BLANK.length);
      }, 'starter')));

    el.append(...[
      h('div', { class: 'cardhead' },
        h('h2', {}, `${n + 1}. ${t(q.type)}`),
        field(t('pointsLabel'), h('input', { type: 'number', class: 'points', min: '0', max: '1000', step: '1', value: String(topic.points), oninput: (e) => {
          const p = Math.max(0, Number(e.target.value) || 0);
          Core.versions(topic).forEach((v) => { v.points = p; });
          touch();
        } }))),
      ...versionBar(topic, n, q, vi),
      field(t('question'), area(q.text, (v) => { q.text = v; touch(); }, { id: q.id + '-text' })),
      suggest,
      ...body,
      h('ul', { class: 'problems' }),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'quiet', disabled: n === 0, onclick: () => move(-1) }, '↑ ' + t('up')),
        h('button', { type: 'button', class: 'quiet', disabled: n === quiz.questions.length - 1, onclick: () => move(1) }, '↓ ' + t('down')),
        btn(t('copy'), () => {
          const c = JSON.parse(JSON.stringify(topic));
          Core.versions(c).forEach((v) => { v.id = Core.newQuestion(v.type).id; });
          shown[c.id] = vi;
          quiz.questions.splice(n + 1, 0, c); attempt = null; save(); redraw(Core.versions(c)[vi].id + '-text');
        }, 'quiet'),
        btn(t('delete'), () => {
          if (Core.versions(topic).some((v) => v.text.trim()) && !confirm(t('confirmDelete'))) return;
          quiz.questions.splice(n, 1); attempt = null; save(); redraw();
        }, 'quiet danger'))].filter(Boolean));
    showProblems(topic, el);
    return el;
  }

  function editView() {
    const s = quiz.settings;
    const number = (key, max) => h('input', { type: 'number', min: '0', max: String(max), value: String(s[key]), oninput: (e) => { s[key] = Math.min(max, Math.max(0, Number(e.target.value) || 0)); changed(); } });
    const picker = h('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'picker', onchange: (e) => openFile(e.target) });
    return [
      setPicker(),
      Core.setCount(quiz) > 1 && h('p', { class: 'hint' }, t('setHint')),
      h('div', { class: 'row files' },
        btn(t('save'), () => download((quiz.title.trim().replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 60) || 'quiz') + '.quiz.json', JSON.stringify(quiz, null, 1), 'application/json'), 'primary'),
        btn(t('open'), () => picker.click()),
        btn(t('paper'), () => download(fileName() + ' - ' + (lang === 'en' ? 'questions' : 'soal') + '.docx', Docx.build(chosenSet(), t, false), WORD)),
        btn(t('key'), () => download(fileName() + ' - ' + (lang === 'en' ? 'ANSWER KEY' : 'KUNCI') + '.docx', Docx.build(chosenSet(), t, true), WORD)),
        btn(t('copyPaper'), () => copyDoc(false)),
        btn(t('copyKey'), () => copyDoc(true)),
        btn(t('newQuiz'), () => {
          if (quiz.questions.length && !confirm(t('confirmNew'))) return;
          quiz = Core.newQuiz(); attempt = null; save(); render();
        }, 'quiet'),
        picker),
      h('p', { id: 'copystate', class: 'copystate', role: 'status' }),
      h('p', { class: 'hint' }, t('fileWarn') + ' ' + t('draftNote')),
      h('section', { class: 'card' },
        field(t('title'), h('input', { type: 'text', value: quiz.title, oninput: (e) => { quiz.title = e.target.value; changed(); } })),
        field(t('instructions'), area(quiz.instructions, (v) => { quiz.instructions = v; changed(); })),
        h('details', {}, h('summary', {}, t('rules')),
          field(t('passing'), number('passingScore', 100)),
          )),
      ...(quiz.questions.length ? quiz.questions.map(card) : [h('p', { class: 'empty' }, t('empty'))]),
      h('section', { class: 'adder' }, h('h2', {}, t('add')), h('div', { class: 'row' }, Core.TYPES.map((type) =>
        btn('+ ' + t(type), () => {
          const q = Core.newQuestion(type);
          quiz.questions.push(q); attempt = null; save(); redraw(q.id + '-text');
        })))),
      h('p', { id: 'totals', class: 'totals', role: 'status' })
    ];
  }

  function keyText(q) {
    if (q.choices) return q.correct.map((i) => q.choices[i]).join(', ');
    if (q.type === 'truefalse') return t(String(q.correct));
    return q.accepted.filter((a) => a.trim()).join(' / ');
  }

  function tryView() {
    if (!quiz.questions.length) return [h('p', { class: 'empty' }, t('tryEmpty'))];
    const picker = setPicker();
    const paper = chosenSet();
    if (paper.questions.some(unfinished)) return [picker, h('p', { class: 'empty' }, t('tryUnfinished'))];
    const a = attempt || (attempt = { answers: {}, marks: {}, done: false });
    const result = a.done ? Core.grade(paper, a.answers, a.marks) : null;
    const summary = () => {
      const r = Core.grade(paper, a.answers, a.marks);
      const word = r.passed === null ? 'pending' : r.passed ? 'pass' : 'fail';
      return [h('strong', { class: 'stamp ' + word }, t(word)), h('span', {}, t('score', { e: r.earned, t: r.total, p: r.percent }))];
    };
    const banner = a.done && h('div', { class: 'result', id: 'result', role: 'status', tabindex: '-1' }, summary());

    const cards = paper.questions.map((q, n) => {
      const kids = [h('h2', {}, `${n + 1}. `, h('span', { class: 'qtext' }, q.text)), h('p', { class: 'hint' }, `${q.points} ${t('points')} ${q.type === 'multi' ? t('chooseAll') : ''}`)];
      if (q.choices) {
        q.choices.forEach((choice, i) => kids.push(h('label', { class: 'pick' },
          h('input', {
            type: q.type === 'single' ? 'radio' : 'checkbox', name: 'try-' + q.id, disabled: a.done,
            checked: (a.answers[q.id] || []).includes(i),
            onchange: (e) => {
              const cur = q.type === 'single' ? [] : (a.answers[q.id] || []).filter((x) => x !== i);
              a.answers[q.id] = e.target.checked ? [...cur, i] : cur;
            }
          }), h('b', {}, letter(i)), h('span', {}, choice))));
      } else if (q.type === 'truefalse') {
        [true, false].forEach((v) => kids.push(h('label', { class: 'pick' },
          h('input', { type: 'radio', name: 'try-' + q.id, disabled: a.done, checked: a.answers[q.id] === v, onchange: () => { a.answers[q.id] = v; } }),
          h('span', {}, t(String(v))))));
      } else {
        const props = { disabled: a.done, 'aria-label': `${t('yourAnswer')} ${n + 1}`, rows: q.type === 'essay' ? 5 : 1 };
        kids.push(area(a.answers[q.id] || '', (v) => { a.answers[q.id] = v; }, props));
      }
      let state = '';
      if (result) {
        const got = result.items.find((x) => x.id === q.id).got;
        if (q.type === 'essay') {
          if (q.guide) kids.push(h('p', { class: 'hint' }, q.guide));
          kids.push(field(t('essayMark', { m: q.points }), h('input', {
            type: 'number', class: 'points', min: '0', max: String(q.points), value: typeof a.marks[q.id] === 'number' ? String(a.marks[q.id]) : '',
            oninput: (e) => {
              if (e.target.value === '') delete a.marks[q.id]; else a.marks[q.id] = Number(e.target.value);
              document.getElementById('result').replaceChildren(...summary());
            }
          })));
        } else {
          state = got > 0 ? 'right' : 'wrong';
          kids.push(h('p', { class: 'verdict' }, (got > 0 ? '✔ ' + t('right') : '✘ ' + t('wrong')) + ` (${got}/${q.points})`));
          if (!got) kids.push(h('p', {}, t('correctIs', { a: keyText(q) })));
        }
      }
      return h('section', { class: 'card ' + state }, kids);
    });

    const action = a.done
      ? btn(t('again'), () => { attempt = null; render(); window.scrollTo(0, 0); }, 'primary')
      : btn(t('submit'), () => { a.done = true; render(); document.getElementById('result').focus(); window.scrollTo(0, 0); }, 'primary');
    return [picker, banner, h('h2', {}, paper.title || t('untitled')), quiz.instructions && h('p', { class: 'pre' }, quiz.instructions), ...cards, h('div', { class: 'row' }, action)];
  }

  function render() {
    t = I18n.make(lang);
    document.documentElement.lang = lang;
    document.title = 'Penta Quiz Tools - ' + t('app');
    const scroll = window.scrollY;
    const tabBtn = (name, label) => h('button', { type: 'button', class: 'tab', 'aria-pressed': String(tab === name), onclick: () => { tab = name; render(); window.scrollTo(0, 0); } }, label);
    const langBtn = btn(lang === 'id' ? 'English' : 'Bahasa Indonesia', () => { lang = lang === 'id' ? 'en' : 'id'; store.set(LANG, lang); render(); }, 'quiet');
    const main = h('main', {}, (tab === 'edit' ? editView() : tryView()).filter(Boolean));
    document.getElementById('app').replaceChildren(
      h('header', {}, h('h1', {}, t('app')), langBtn, h('nav', {}, tabBtn('edit', t('tabEdit')), tabBtn('try', t('tabTry')))),
      main);
    if (tab === 'edit') showTotals();
    window.scrollTo(0, scroll);
  }

  render();
})();
