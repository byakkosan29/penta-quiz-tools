// Ready question patterns. The blank [___] must be filled before the quiz can be used.
(function (root) {
  'use strict';
  // [Indonesian, English]
  const choice = [
    ['Apa tujuan dari [___]?', 'What is the purpose of [___]?'],
    ['Manakah yang termasuk [___]?', 'Which of these is part of [___]?'],
    ['Manakah yang BUKAN termasuk [___]?', 'Which of these is NOT part of [___]?'],
    ['Apa yang harus dilakukan pertama kali saat [___]?', 'What must you do first when [___]?'],
    ['Siapa yang bertanggung jawab atas [___]?', 'Who is responsible for [___]?'],
    ['Apa akibatnya jika [___]?', 'What happens if [___]?']
  ];
  const STARTERS = {
    single: choice,
    multi: [
      ['Manakah saja yang termasuk [___]?', 'Which of these belong to [___]?'],
      ['Apa saja yang wajib disiapkan sebelum [___]?', 'What must be ready before [___]?'],
      ['Apa saja yang harus diperiksa saat [___]?', 'What must be checked when [___]?'],
      ['Apa saja tanda-tanda [___]?', 'What are the signs of [___]?'],
      ['Manakah saja yang dilarang saat [___]?', 'Which actions are not allowed when [___]?'],
      ['Siapa saja yang harus diberi tahu jika [___]?', 'Who must be told if [___]?']
    ],
    truefalse: [
      ['[___] wajib dilakukan sebelum bekerja.', '[___] must be done before work starts.'],
      ['[___] boleh dilakukan tanpa izin atasan.', '[___] is allowed without a supervisor\'s permission.'],
      ['Jika [___], pekerjaan harus dihentikan.', 'If [___], work must stop.'],
      ['[___] hanya tanggung jawab atasan.', '[___] is only the supervisor\'s job.'],
      ['[___] harus dicatat setiap hari.', '[___] must be recorded every day.'],
      ['Tujuan [___] adalah mencegah kecelakaan.', 'The purpose of [___] is to prevent accidents.']
    ],
    short: [
      ['Apa kepanjangan dari [___]?', 'What does [___] stand for?'],
      ['Berapa batas maksimal [___]?', 'What is the maximum [___]?'],
      ['Berapa lama [___]?', 'How long does [___] take?'],
      ['Sebutkan nama dokumen untuk [___].', 'Name the document used for [___].'],
      ['Siapa yang menyetujui [___]?', 'Who approves [___]?'],
      ['Seberapa sering [___] harus diperiksa?', 'How often must [___] be checked?']
    ],
    essay: [
      ['Jelaskan langkah-langkah [___].', 'Explain the steps of [___].'],
      ['Mengapa [___] penting? Berikan contoh.', 'Why is [___] important? Give an example.'],
      ['Apa yang akan Anda lakukan jika [___]? Jelaskan alasannya.', 'What would you do if [___]? Explain why.'],
      ['Bandingkan [___] dengan [___].', 'Compare [___] with [___].'],
      ['Ceritakan pengalaman Anda saat [___] dan apa yang Anda pelajari.', 'Describe a time you [___] and what you learned.'],
      ['Usulkan cara memperbaiki [___].', 'Suggest a way to improve [___].']
    ]
  };
  const BLANK = '[___]';
  const list = (type, lang) => (STARTERS[type] || []).map((r) => r[lang === 'en' ? 1 : 0]);
  const api = { STARTERS, BLANK, list };
  if (typeof module !== 'undefined') module.exports = api; else root.Starters = api;
})(this);
