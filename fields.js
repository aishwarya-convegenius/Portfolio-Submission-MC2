/* AAI-E-MC2-S04-FORM01 · Portfolio Submission - MC2
   One field list and one set of rules, used by the form, the assessor view and the specification page. */
(function () {
  'use strict';
  var PF = window.PF = {
    schema: 'AAI-E-MC2-S04-FORM01',
    mc: 'AAI-E-MC2',
    pc: 'All PCs in this micro-credential',
    arenas: ['Work or trade', 'Study', 'Life administration'],
    languages: ['English', 'Gujarati', 'Other'],
    limits: { txt: 200 * 1024, pdf: 2 * 1024 * 1024, jpg: 2 * 1024 * 1024, png: 2 * 1024 * 1024, total: 8 * 1024 * 1024 },
    keepDays: 30,
    statuses: { review: 'Under review', returned: 'Returned for correction', accepted: 'Accepted for assessment' },
    reasons: ['Wrong file', 'Cannot be opened or read', 'A part is missing', 'No source named', 'Private detail to remove', 'Old version'],
    artifacts: [
      { k: 'map', n: 'Task map', from: 'Map Your Own Week and Pick', header: 'MAP YOUR OWN WEEK AND PICK', schema: 'AAI-E-MC2-S01-LAB01', req: true, source: false, why: 'Shows the tasks you listed and the arena you picked.' },
      { k: 'run', n: 'Decomposed task', from: 'Decompose and Run One Task', header: 'DECOMPOSE AND RUN ONE TASK', schema: 'AAI-E-MC2-S01-LAB02', req: false, source: false, why: 'Add it only if your assessor asks for it.' },
      { k: 'four', n: 'Four verified outputs', from: 'Produce Four Verified Outputs', header: 'PRODUCE FOUR VERIFIED OUTPUTS', schema: 'AAI-E-MC2-S02-LAB01', req: true, source: true, why: 'Shows four outputs and what you checked each one against.' },
      { k: 'num', n: 'Number check', from: 'The Number Has to Be Right', header: 'THE NUMBER HAS TO BE RIGHT', schema: 'AAI-E-MC2-S02-LAB02', req: true, source: true, why: 'Shows that you worked the numbers yourself.' },
      { k: 'ct1', n: 'Cold Task One record', from: 'Cold Task One', header: 'COLD TASK ONE: EVIDENCE', schema: 'AAI-E-MC2-S03-LAB01', req: true, source: true, why: 'Your first new task done alone.' },
      { k: 'ct2', n: 'Cold Task Two record', from: 'Cold Task Two and What Changed', header: 'COLD TASK TWO AND WHAT CHANGED', schema: 'AAI-E-MC2-S03-LAB02', req: true, source: true, why: 'Your second new task and what changed.' },
      { k: 'rule', n: 'Current Rulebook', from: 'My Transfer Rule', header: 'PERSONAL AI RULEBOOK', schema: 'AAI-E-MC2-S03-RULE01', req: true, source: false, why: 'The latest version of your rules, as they are today.' },
      { k: 'chk', n: 'Checkpoint 2 record', from: 'Checkpoint 2: The Cold Arena', header: 'CHECKPOINT 2: THE COLD ARENA', schema: 'AAI-E-MC2-S04-CHAL01', req: false, source: true, why: 'Add it only if your assessor asks for it.' }
    ]
  };

  PF.art = function (k) { return PF.artifacts.filter(function (a) { return a.k === k; })[0]; };
  PF.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  PF.words = function (s) { return String(s || '').split(/\s+/).filter(Boolean).length; };
  PF.codeOk = function (s) { return /^[A-Z]{0,4}-?\d{1,3}$/.test(s); };
  PF.kb = function (n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
  PF.kind = function (name) { var m = /\.([a-z0-9]+)$/i.exec(name || ''); var e = m ? m[1].toLowerCase() : ''; if (e === 'jpeg') { e = 'jpg'; } return ['txt', 'pdf', 'jpg', 'png'].indexOf(e) >= 0 ? e : ''; };
  PF.mime = { txt: 'text/plain;charset=utf-8', pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' };
  /* binary files must start the way their type says */
  PF.magicOk = function (kind, u8) {
    if (kind === 'pdf') { return u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46; }
    if (kind === 'jpg') { return u8[0] === 0xFF && u8[1] === 0xD8 && u8[2] === 0xFF; }
    if (kind === 'png') { return u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47; }
    return true;
  };
  /* which activity made this text? Only the first line counts: the Cold Task Two file also holds Task One. */
  PF.detect = function (text) {
    var first = String(text || '').replace(/^﻿/, '').trim().split('\n')[0].trim().toUpperCase();
    var hit = PF.artifacts.filter(function (a) { return first.indexOf(a.header) === 0; })[0];
    return hit ? hit.k : '';
  };
  PF.looksPrivate = function (s) {
    s = String(s || '').replace(/^RULEBOOK-DATA: .*$/m, '');
    return /(^|\D)[6-9]\d{4}[\s-]?\d{5}(\D|$)/.test(s) || /(^|\D)\d{4}\s?\d{4}\s?\d{4}(\D|$)/.test(s) || /\S@\S+\.\w/.test(s) || /\b(password|passcode|otp|aadhaar|aadhar)\s*(is|:|=|no\.?)/i.test(s);
  };
  PF.looksUnfinished = function (text) { return /NOT SUBMITTED|\(not answered\)|\(empty\)/i.test(String(text || '')); };
  PF.ruleVersion = function (text) { var m = String(text || '').match(/VERSION (\d+\.\d+)/g); return m ? m[m.length - 1].replace('VERSION ', '') : ''; };
  PF.schemaIn = function (text) { var m = /AAI-E-MC2-S\d\d-[A-Z]+\d\d/.exec(String(text || '')); return m ? m[0] : ''; };

  PF.hash = function (data) {
    var u8 = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
    return window.crypto.subtle.digest('SHA-256', u8).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  };
  PF.toB64 = function (buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i += 32768) { s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); } return btoa(s); };
  PF.fromB64 = function (b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) { u[i] = s.charCodeAt(i); } return u.buffer; };
  PF.stamp = function (iso) { if (!iso) { return '-'; } var d = new Date(iso); return isNaN(d) ? '-' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  PF.save = function (name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  };
})();
