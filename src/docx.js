// Question paper and answer key: Word (.docx) files, and HTML to paste into Google Docs.
// No libraries. Both come from content(), so they always show the same lines.
(function (root) {
  'use strict';
  const enc = new TextEncoder();

  const CRC = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const crc32 = (b) => {
    let c = 0xffffffff;
    for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  // A zip without compression is enough for Word.
  function zip(files) {
    const parts = [], central = [];
    let offset = 0;
    const header = (sig, fields, name) => {
      const size = 4 + fields.reduce((n, f) => n + f[1], 0);
      const buf = new Uint8Array(size + name.length), v = new DataView(buf.buffer);
      v.setUint32(0, sig, true);
      let p = 4;
      for (const [val, len] of fields) {
        if (len === 2) v.setUint16(p, val, true); else v.setUint32(p, val, true);
        p += len;
      }
      buf.set(name, p);
      return buf;
    };
    for (const [path, text] of files) {
      const name = enc.encode(path), data = enc.encode(text), crc = crc32(data), n = data.length;
      const common = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc, 4], [n, 4], [n, 4], [name.length, 2], [0, 2]];
      const local = header(0x04034b50, common, name);
      central.push(header(0x02014b50, [[20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]], name));
      parts.push(local, data);
      offset += local.length + n;
    }
    const cdSize = central.reduce((s, c) => s + c.length, 0);
    const end = header(0x06054b50, [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [cdSize, 4], [offset, 4], [0, 2]], new Uint8Array(0));
    const all = [...parts, ...central, end];
    const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
    let p = 0;
    for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  }

  const xml = (s) => String(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function para(text, opt = {}) {
    const rpr = (opt.bold ? '<w:b/>' : '') + `<w:sz w:val="${opt.size || 22}"/>`;
    const ppr = `<w:spacing w:before="${opt.before || 0}" w:after="${opt.after ?? 60}"/>` +
      (opt.indent ? `<w:ind w:left="${opt.indent}"/>` : '') + (opt.keep ? '<w:keepNext/>' : '');
    const runs = String(text).split('\n').map((line, i) =>
      (i ? '<w:br/>' : '') + `<w:t xml:space="preserve">${xml(line)}</w:t>`).join('');
    return `<w:p><w:pPr>${ppr}</w:pPr><w:r><w:rPr>${rpr}</w:rPr>${runs}</w:r></w:p>`;
  }

  const letter = (i) => String.fromCharCode(65 + (i % 26));

  // withKey false = paper for takers: no correct answers anywhere in the file.
  function content(quiz, t, withKey) {
    const body = [];
    const add = (text, opt = {}) => body.push({ text: String(text), opt });
    add(quiz.title || t('untitled'), { bold: true, size: 32, after: 120 });
    if (withKey) add(t('keyHeading'), { bold: true });
    else {
      add(`${t('name')}: ______________________    ${t('staffId')}: ______________`, { before: 120 });
      add(`${t('date')}: ______________`, { after: 120 });
    }
    if (quiz.instructions.trim()) add(quiz.instructions, { after: 120 });
    quiz.questions.forEach((q, n) => {
      add(`${n + 1}. ${q.text}  (${q.points} ${t('points')})`, { bold: true, before: 160, keep: true });
      if (q.choices) {
        if (q.type === 'multi' && !withKey) add(t('chooseAll'), { indent: 360 });
        q.choices.forEach((c, i) => {
          const mark = withKey && q.correct.includes(i);
          add(`${letter(i)}. ${c}${mark ? '  ✔' : ''}`, { indent: 360, bold: mark });
        });
      } else if (q.type === 'truefalse') {
        add(withKey ? (q.correct === null ? '-' : t(q.correct ? 'true' : 'false')) : `${t('true')}  /  ${t('false')}`, { indent: 360, bold: withKey });
      } else if (q.type === 'short') {
        add(withKey ? q.accepted.filter((a) => a.trim()).join('  |  ') : '______________________________', { indent: 360, bold: withKey });
      } else if (withKey) {
        add(q.guide || t('markByHand'), { indent: 360 });
      } else {
        for (let i = 0; i < 6; i++) add('_______________________________________________________________________', { indent: 360, before: 120 });
      }
    });
    return body;
  }

  // For the clipboard. Sizes are half points, indents are twentieths of a point.
  function html(quiz, t, withKey) {
    return '<meta charset="utf-8">' + content(quiz, t, withKey).map(({ text, opt }) =>
      `<p style="font-family:Arial;font-size:${(opt.size || 22) / 2}pt;font-weight:${opt.bold ? 'bold' : 'normal'};` +
      `margin:${(opt.before || 0) / 20}pt 0 ${(opt.after ?? 60) / 20}pt ${(opt.indent || 0) / 20}pt">` +
      `${xml(text).replace(/\n/g, '<br>')}</p>`).join('');
  }

  const plain = (quiz, t, withKey) => content(quiz, t, withKey).map((l) => l.text).join('\n');

  function build(quiz, t, withKey) {
    const body = content(quiz, t, withKey).map((l) => para(l.text, l.opt));
    const ns = 'http://schemas.openxmlformats.org';
    return zip([
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
      ['word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${ns}/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`]
    ]);
  }

  const api = { build, html, plain, zip, xml };
  if (typeof module !== 'undefined') module.exports = api; else root.Docx = api;
})(this);
