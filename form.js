/* AAI-E-MC2-S04-FORM01 · learner form. Everything stays on this device (IndexedDB). Nothing is sent. */
(function () {
  'use strict';
  var PF = window.PF, esc = PF.esc;
  var $ = function (id) { return document.getElementById(id); };

  function blank() { return { code: '', arena: '', decl: false, files: {}, submissions: [], reviews: [], audit: [], updated: '' }; }
  var S = blank(), db = null, errors = {}, lastPackage = null;

  /* ---------- storage ---------- */
  function openDb() {
    return new Promise(function (res) {
      try {
        var r = indexedDB.open('aai_mc2_portfolio', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('draft'); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  function store(mode, fn) {
    return new Promise(function (res, rej) {
      if (!db) { rej(new Error('nodb')); return; }
      var tx = db.transaction('draft', mode), rq = fn(tx.objectStore('draft'));
      tx.oncomplete = function () { res(rq && rq.result); };
      tx.onerror = tx.onabort = function () { rej(tx.error || new Error('tx')); };
    });
  }
  function persist() {
    S.updated = new Date().toISOString();
    return store('readwrite', function (o) { return o.put(S, 'current'); }).then(function () {
      $('saved').textContent = 'Saved on this device · ' + new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
      $('saved').className = 'saved';
    }).catch(function () {
      $('saved').textContent = 'Not saved. Use “Save progress to a file” before you close.';
      $('saved').className = 'saved bad';
    });
  }
  function log(event, detail) { S.audit.push({ at: new Date().toISOString(), event: event, detail: detail || '' }); if (S.audit.length > 300) { S.audit.shift(); } }

  /* ---------- modal ---------- */
  var modal = $('modal'), wrap = $('wrap'), back = null;
  function ask(title, text, buttons) {
    back = document.activeElement;
    $('modal-h').textContent = title; $('modal-p').textContent = text;
    var box = $('modal-btns'); box.innerHTML = '';
    buttons.forEach(function (b, i) {
      var el = document.createElement('button'); el.type = 'button'; el.className = i === 0 ? 'saa-btn-primary' : 'saa-btn-secondary'; el.textContent = b.t;
      el.addEventListener('click', function () { modal.hidden = true; wrap.inert = false; if (back && back.focus) { back.focus(); } if (b.go) { b.go(); } });
      box.appendChild(el);
    });
    modal.hidden = false; wrap.inert = true; box.firstChild.focus();
  }

  /* ---------- files ---------- */
  function addFile(k, file) {
    var art = PF.art(k), kind = PF.kind(file.name);
    errors[k] = '';
    if (!kind) { return fail(k, 'This type is not allowed. Use a .txt, .pdf, .jpg or .png file.'); }
    if (!file.size) { return fail(k, 'This file is empty.'); }
    if (file.size > PF.limits[kind]) { return fail(k, 'This file is ' + PF.kb(file.size) + '. The limit for .' + kind + ' is ' + PF.kb(PF.limits[kind]) + '.'); }
    var total = Object.keys(S.files).reduce(function (a, x) { return a + (x === k ? 0 : S.files[x].size); }, 0);
    if (total + file.size > PF.limits.total) { return fail(k, 'All files together must be under ' + PF.kb(PF.limits.total) + '. Use a smaller photo or a text file.'); }
    var reader = new FileReader();
    reader.onerror = function () { fail(k, 'The file could not be read. Try again.'); };
    reader.onload = function () {
      var rec = { name: file.name.slice(0, 120), kind: kind, size: file.size };
      if (kind === 'txt') {
        rec.text = String(reader.result).replace(/^﻿/, '');
        if (!rec.text.trim()) { return fail(k, 'This file is empty.'); }
      } else {
        rec.buf = reader.result;
        if (!PF.magicOk(kind, new Uint8Array(rec.buf.slice(0, 8)))) { return fail(k, 'This is not a real .' + kind + ' file. Make the photo or PDF again.'); }
      }
      accept(k, art, rec);
    };
    if (kind === 'txt') { reader.readAsText(file); } else { reader.readAsArrayBuffer(file); }
  }
  function accept(k, art, rec) {
    if (rec.kind === 'txt') {
      var found = PF.detect(rec.text);
      if (found && found !== k) {
        fail(k, 'This looks like your ' + PF.art(found).n + ' file.');
        ask('Wrong box?', 'This looks like your ' + PF.art(found).n + ' file, not your ' + art.n + '.', [{ t: 'Move it to ' + PF.art(found).n, go: function () { errors[k] = ''; accept(found, PF.art(found), rec); } }, { t: 'Cancel', go: render }]);
        return;
      }
      if (!found) { return fail(k, 'This is not the file from “' + art.from + '”. Choose the file you downloaded there.'); }
    }
    PF.hash(rec.kind === 'txt' ? rec.text : rec.buf).then(function (h) {
      var same = Object.keys(S.files).filter(function (x) { return x !== k && S.files[x].hash === h; })[0];
      if (same) { return fail(k, 'You already added this exact file as “' + PF.art(same).n + '”.'); }
      var old = S.files[k];
      if (old && old.hash === h) { return fail(k, 'This is the same file that is already here.'); }
      rec.hash = h;
      rec.lang = old ? old.lang : 'English';
      rec.sources = old ? old.sources : '';
      rec.version = old ? old.version + 1 : 1;
      rec.priv = rec.kind === 'txt' && PF.looksPrivate(rec.text);
      rec.privOk = false;
      rec.open = rec.kind === 'txt' && PF.looksUnfinished(rec.text);
      rec.schema = (rec.kind === 'txt' && PF.schemaIn(rec.text)) || art.schema;
      rec.rv = k === 'rule' && rec.kind === 'txt' ? PF.ruleVersion(rec.text) : '';
      rec.added = new Date().toISOString();
      S.files[k] = rec; S.decl = false; errors[k] = '';
      log(old ? 'File replaced' : 'File added', art.n + ' · version ' + rec.version + ' · ' + rec.name);
      lastPackage = null; persist(); render();
      var c = document.querySelector('[data-card="' + k + '"] [data-lang]'); if (c) { c.focus(); }
    });
  }
  function fail(k, msg) { errors[k] = msg; render(); }

  /* ---------- what is still needed ---------- */
  function returned() {
    var r = S.reviews[S.reviews.length - 1], s = S.submissions[S.submissions.length - 1];
    return r && s && r.packageId === s.id && r.status === 'returned' ? r : null;
  }
  function problems() {
    var out = [];
    if (!PF.codeOk(S.code)) { out.push('Type your learner code.'); }
    if (!S.arena) { out.push('Pick the arena you chose.'); }
    PF.artifacts.forEach(function (a) {
      var f = S.files[a.k];
      if (!f) { if (a.req) { out.push('Add your ' + a.n + '.'); } return; }
      if (a.source && !String(f.sources || '').trim()) { out.push('Name the source for your ' + a.n + '.'); }
      if (f.priv && !f.privOk) { out.push('Check the private detail warning on your ' + a.n + '.'); }
    });
    var r = returned(), s = S.submissions[S.submissions.length - 1];
    if (r) {
      Object.keys(r.reasons || {}).forEach(function (k) {
        var a = PF.art(k), f = S.files[k];
        if (a && !f && !s.hashes[k]) { out.push('Add your ' + a.n + '. The assessor asked for it.'); }
        if (a && f && s.hashes[k] === f.hash && String(s.sources[k] || '') === String(f.sources || '')) { out.push('Change your ' + a.n + '. The assessor returned it.'); }
      });
    }
    if (!S.decl) { out.push('Tick the declaration.'); }
    return out;
  }

  /* ---------- draw ---------- */
  function card(a) {
    var f = S.files[a.k], r = returned(), why = r && r.reasons && r.reasons[a.k], id = 'a-' + a.k;
    var h = '<article class="art' + (f ? ' has' : '') + (why ? ' ret' : '') + '" data-card="' + a.k + '">' +
      '<div class="art-h"><h3 id="' + id + '">' + esc(a.n) + '</h3><span class="tag ' + (a.req ? 'req' : '') + '">' + (a.req ? 'Required' : 'Optional') + '</span></div>' +
      '<p class="why">' + esc(a.why) + ' <span>From: ' + esc(a.from) + '.</span></p>';
    if (why) { h += '<p class="retline"><b>Returned:</b> ' + esc(why) + '</p>'; }
    if (f) {
      h += '<p class="fname"><b>' + esc(f.name) + '</b> · ' + PF.kb(f.size) + ' · version ' + f.version + (f.rv ? ' · Rulebook ' + esc(f.rv) : '') + ' · ' + esc(f.schema) + '</p>';
      if (f.open) { h += '<p class="warnl">Some parts of this file look empty. Check it before you send.</p>'; }
      if (f.priv) { h += '<label class="tick warn"><input type="checkbox" data-priv="' + a.k + '"' + (f.privOk ? ' checked' : '') + '><span>This file may hold a phone number, ID number, email or password. I checked: there is nothing private in it.</span></label>'; }
      h += '<div class="grid2"><label class="f">Language of this work<select data-lang="' + a.k + '">' + PF.languages.map(function (l) { return '<option' + (f.lang === l ? ' selected' : '') + '>' + l + '</option>'; }).join('') + '</select></label>' +
        '<label class="f">Source you checked against' + (a.source ? '' : ' (optional)') + '<input type="text" maxlength="160" data-src="' + a.k + '" value="' + esc(f.sources) + '" placeholder="Like: rate list, 1 June"></label></div>';
    }
    h += '<div class="row"><label class="filebtn saa-btn-secondary">' + (f ? 'Replace file' : 'Choose file') + '<input type="file" class="sr" data-file="' + a.k + '" accept=".txt,.pdf,.jpg,.jpeg,.png" aria-describedby="' + id + '"></label>' +
      (f ? '<button type="button" class="saa-btn-link danger" data-remove="' + a.k + '">Remove</button>' : '') + '</div>' +
      '<details class="more"><summary>I copied it as text instead</summary><textarea rows="3" data-paste="' + a.k + '" aria-label="Paste text for ' + esc(a.n) + '"></textarea><button type="button" class="saa-btn-link" data-usepaste="' + a.k + '">Use this text</button></details>' +
      '<p class="err" role="alert">' + esc(errors[a.k] || '') + '</p></article>';
    return h;
  }
  function drawStatus() {
    var s = S.submissions[S.submissions.length - 1], r = S.reviews[S.reviews.length - 1], el = $('status'), cls = '', txt;
    if (!s) { txt = '<b>Not packaged yet.</b> Your assessor cannot see anything until you give them your package.'; }
    else if (r && r.packageId === s.id) {
      cls = r.status;
      txt = '<b>' + esc(PF.statuses[r.status]) + '</b> · version ' + s.v + ' · ' + PF.stamp(r.at) + ' · assessor ' + esc(r.assessor || '-') +
        (r.note ? '<br>' + esc(r.note) : '') +
        (r.status === 'returned' ? '<br>Change the marked items. Then make a new package.' : r.status === 'accepted' ? '<br>Your portfolio is complete. This is not a pass mark. Results come from your assessor.' : '<br>Nothing to do. Wait for your assessor.');
    } else { cls = 'review'; txt = '<b>Package version ' + s.v + ' made</b> · ' + PF.stamp(s.at) + '<br>Give the file to your assessor. This page cannot send it.'; }
    el.className = 'status ' + cls; el.innerHTML = txt;
  }
  function drawProgress() {
    var req = PF.artifacts.filter(function (a) { return a.req; }), have = req.filter(function (a) { return S.files[a.k]; }).length;
    $('meter').style.width = Math.round(have / req.length * 100) + '%';
    $('prog').textContent = have + ' of ' + req.length + ' required files added';
    var p = problems();
    $('todo').innerHTML = p.length ? p.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') : '<li class="ok">Everything needed is here.</li>';
  }
  function drawAudit() {
    $('audit').innerHTML = S.audit.length ? S.audit.slice().reverse().map(function (e) { return '<li><span>' + PF.stamp(e.at) + '</span><b>' + esc(e.event) + '</b> ' + esc(e.detail) + '</li>'; }).join('') : '<li>Nothing yet.</li>';
  }
  function drawDone() {
    var el = $('done');
    if (!lastPackage) { el.hidden = true; el.innerHTML = ''; return; }
    var canShare = false;
    try { canShare = !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] })); } catch (e) {}
    el.hidden = false;
    el.innerHTML = '<h3>Your package is ready</h3><p><b>' + esc(lastPackage.name) + '</b><br>Submission ID ' + esc(lastPackage.id) + ' · version ' + lastPackage.v + '</p>' +
      '<p><b>What happens next</b></p><ol><li>Find the file in your Downloads.</li><li>Give it to your assessor the way your centre tells you.</li><li>Keep a copy.</li><li>Your assessor gives you a review file. Open it in step 4.</li><li>On a shared device, save progress to a file, then clear this device and delete your files from Downloads.</li></ol>' +
      '<div class="row"><button type="button" class="saa-btn-secondary" id="again">Download again</button>' + (canShare ? '<button type="button" class="saa-btn-secondary" id="share">Share the file</button>' : '') + '</div>';
  }
  function render() {
    var active = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-src');
    $('arts').innerHTML = PF.artifacts.map(card).join('');
    $('code').value = S.code;
    $('arena').innerHTML = '<option value="">Choose one</option>' + PF.arenas.map(function (a) { return '<option' + (S.arena === a ? ' selected' : '') + '>' + a + '</option>'; }).join('');
    $('decl').checked = S.decl;
    drawStatus(); drawProgress(); drawAudit(); drawDone();
    if (active) { var el = document.querySelector('[data-src="' + active + '"]'); if (el) { el.focus(); } }
  }

  /* ---------- events ---------- */
  $('code').addEventListener('input', function () {
    S.code = this.value.toUpperCase().trim();
    $('code-err').textContent = S.code && !PF.codeOk(S.code) ? 'Use a short code like L07. No names or ID numbers.' : '';
    lastPackage = null; persist(); drawProgress();
  });
  $('arena').addEventListener('change', function () { S.arena = this.value; log('Arena set', S.arena); lastPackage = null; persist(); drawProgress(); drawAudit(); });
  $('decl').addEventListener('change', function () { S.decl = this.checked; log(S.decl ? 'Declaration ticked' : 'Declaration unticked'); persist(); drawProgress(); drawAudit(); });
  $('arts').addEventListener('change', function (e) {
    var t = e.target, k;
    if ((k = t.getAttribute('data-file'))) { if (t.files[0]) { addFile(k, t.files[0]); } t.value = ''; return; }
    if ((k = t.getAttribute('data-lang'))) { S.files[k].lang = t.value; persist(); return; }
    if ((k = t.getAttribute('data-priv'))) { S.files[k].privOk = t.checked; log('Private detail check', PF.art(k).n + (t.checked ? ' confirmed' : ' not confirmed')); persist(); drawProgress(); drawAudit(); }
  });
  $('arts').addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-src'); if (!k) { return; }
    S.files[k].sources = e.target.value; lastPackage = null; persist(); drawProgress();
  });
  $('arts').addEventListener('click', function (e) {
    var k;
    if ((k = e.target.getAttribute('data-remove'))) {
      ask('Remove this file?', 'This takes your ' + PF.art(k).n + ' out of the draft. The file on your device is not deleted.', [{ t: 'Keep it' }, { t: 'Remove it', go: function () { log('File removed', PF.art(k).n); delete S.files[k]; S.decl = false; errors[k] = ''; lastPackage = null; persist(); render(); } }]);
      return;
    }
    if ((k = e.target.getAttribute('data-usepaste'))) {
      var box = document.querySelector('[data-paste="' + k + '"]'), text = box.value;
      if (!text.trim()) { errors[k] = 'Paste the text first.'; box.closest('.art').querySelector('.err').textContent = errors[k]; return; }
      addFile(k, new File([text], 'pasted-' + k + '.txt', { type: 'text/plain' }));
    }
  });

  /* ---------- package ---------- */
  function filesOut() {
    return Object.keys(S.files).map(function (k) {
      var f = S.files[k], a = PF.art(k);
      return { key: k, artifactName: f.schema + '_' + S.code + '_' + k + '_v' + f.version + '.' + f.kind, label: a.n, schema: f.schema, version: f.version, rulebookVersion: f.rv, language: f.lang, sources: f.sources, name: f.name, kind: f.kind, size: f.size, sha256: f.hash, added: f.added, privateFlag: f.priv, privateConfirmed: f.privOk, unfinishedFlag: f.open, declaredOwnWork: S.decl, data: f.kind === 'txt' ? f.text : PF.toB64(f.buf) };
    });
  }
  function build(sub) {
    return JSON.stringify({ type: 'mc2-portfolio', schema: PF.schema, microCredential: PF.mc, criteria: PF.pc, packageId: sub.id, packageVersion: sub.v, madeAt: sub.at, learnerCode: S.code, arena: S.arena, rulebookVersion: (S.files.rule && S.files.rule.rv) || '', declaration: true, previous: S.submissions.slice(0, -1).map(function (s) { return { packageId: s.id, version: s.v, madeAt: s.at }; }), reviews: S.reviews, audit: S.audit, files: filesOut() });
  }
  function make() {
    $('make-err').textContent = '';
    var p = problems();
    if (p.length) { $('make-err').textContent = 'Not ready: ' + p[0]; return; }
    var last = S.submissions[S.submissions.length - 1];
    var sig = PF.artifacts.map(function (a) { var f = S.files[a.k]; return f ? a.k + f.hash + f.sources + f.lang : ''; }).join('|') + S.arena + S.code;
    function go() {
      var at = new Date().toISOString(), v = last ? last.v + 1 : 1;
      PF.hash(sig + at).then(function (h) {
        var sub = { id: 'MC2-' + S.code + '-V' + v + '-' + h.slice(0, 6).toUpperCase(), v: v, at: at, sig: sig, hashes: {}, sources: {} };
        Object.keys(S.files).forEach(function (k) { sub.hashes[k] = S.files[k].hash; sub.sources[k] = S.files[k].sources; });
        S.submissions.push(sub); log(v > 1 ? 'Resubmission package made' : 'Package made', sub.id);
        lastPackage = { id: sub.id, v: v, name: 'MC2-portfolio_' + S.code + '_v' + v + '.json', text: build(sub) };
        PF.save(lastPackage.name, lastPackage.text);
        persist(); render(); $('done').focus();
      });
    }
    if (last && last.sig === sig) {
      ask('Nothing has changed', 'You already made version ' + last.v + ' with these same files. A second copy can confuse your assessor.', [{ t: 'Download version ' + last.v + ' again', go: function () { lastPackage = { id: last.id, v: last.v, name: 'MC2-portfolio_' + S.code + '_v' + last.v + '.json', text: build(last) }; PF.save(lastPackage.name, lastPackage.text); render(); $('done').focus(); } }, { t: 'Cancel' }]);
      return;
    }
    go();
  }
  $('make').addEventListener('click', make);
  $('done').addEventListener('click', function (e) {
    if (e.target.id === 'again') { PF.save(lastPackage.name, lastPackage.text); }
    if (e.target.id === 'share') { navigator.share({ files: [new File([lastPackage.text], lastPackage.name.replace(/\.json$/, '.txt'), { type: 'text/plain' })], title: lastPackage.name }).catch(function () {}); }
  });

  /* ---------- review file ---------- */
  function readJson(input, cb, errEl) {
    var f = input.files[0]; input.value = ''; if (!f) { return; }
    errEl.textContent = '';
    if (f.size > PF.limits.total * 2) { errEl.textContent = 'This file is too big.'; return; }
    var r = new FileReader();
    r.onload = function () { var o; try { o = JSON.parse(String(r.result).replace(/^﻿/, '')); } catch (e) { errEl.textContent = 'This file cannot be read. Choose the .json file.'; return; } cb(o || {}); };
    r.readAsText(f);
  }
  $('review').addEventListener('change', function () {
    var err = $('rev-err');
    readJson(this, function (o) {
      var s = S.submissions[S.submissions.length - 1];
      if (o.type !== 'mc2-portfolio-review' || !['review', 'returned', 'accepted'].includes(o.status)) { err.textContent = 'This is not a review file.'; return; }
      if (o.learnerCode !== S.code) { err.textContent = 'This review is for another learner code. Give it back to your assessor.'; return; }
      if (!s || o.packageId !== s.id) { err.textContent = 'This review is for a different package version.'; return; }
      var reasons = {};
      Object.keys(o.reasons || {}).forEach(function (k) { if (PF.art(k)) { reasons[k] = String(o.reasons[k]).slice(0, 300); } });
      S.reviews.push({ packageId: o.packageId, status: o.status, reasons: reasons, note: String(o.note || '').slice(0, 600), assessor: String(o.assessor || '').slice(0, 12), at: String(o.at || '') });
      log('Review opened', PF.statuses[o.status] + ' · ' + o.packageId);
      S.decl = false; lastPackage = null; persist(); render(); $('status').scrollIntoView({ block: 'center' });
    }, err);
  });

  /* ---------- progress file, clear ---------- */
  function exportDraft() {
    var copy = { type: 'mc2-portfolio-progress', savedAt: new Date().toISOString(), draft: { code: S.code, arena: S.arena, decl: S.decl, submissions: S.submissions, reviews: S.reviews, audit: S.audit, files: {} } };
    Object.keys(S.files).forEach(function (k) { var f = S.files[k], c = {}; for (var x in f) { if (x !== 'buf') { c[x] = f[x]; } } if (f.buf) { c.b64 = PF.toB64(f.buf); } copy.draft.files[k] = c; });
    PF.save('MC2-progress_' + (PF.codeOk(S.code) ? S.code : 'draft') + '.json', JSON.stringify(copy));
  }
  $('export').addEventListener('click', exportDraft);
  $('import').addEventListener('change', function () {
    var err = $('dev-err');
    readJson(this, function (o) {
      var d = o.draft;
      if (o.type !== 'mc2-portfolio-progress' || !d || typeof d.files !== 'object') { err.textContent = 'This is not a progress file.'; return; }
      function load() {
        var n = blank();
        n.code = PF.codeOk(String(d.code)) ? d.code : ''; n.arena = PF.arenas.indexOf(d.arena) >= 0 ? d.arena : ''; n.decl = false;
        ['submissions', 'reviews', 'audit'].forEach(function (x) { if (Array.isArray(d[x])) { n[x] = d[x].filter(Boolean); } });
        n.submissions = n.submissions.filter(function (s) { return s.hashes && s.sources; }).map(function (s) { s.v = Number(s.v) || 1; s.id = String(s.id).replace(/[^\w-]/g, ''); return s; });
        try {
          Object.keys(d.files).forEach(function (k) {
            var f = d.files[k]; if (!PF.art(k) || ['txt', 'pdf', 'jpg', 'png'].indexOf(f.kind) < 0) { return; }
            if (f.kind !== 'txt') { f.buf = PF.fromB64(f.b64); delete f.b64; }
            f.size = Number(f.size) || 0; f.version = Number(f.version) || 1;
            n.files[k] = f;
          });
        } catch (e) { err.textContent = 'This progress file is damaged.'; return; }
        S = n; errors = {}; lastPackage = null; log('Progress file opened'); persist(); render();
      }
      if (S.code || Object.keys(S.files).length) { ask('Replace the draft on this device?', 'The draft here will be replaced by the one in the file.', [{ t: 'Cancel' }, { t: 'Replace it', go: load }]); } else { load(); }
    }, err);
  });
  function wipe() {
    S = blank(); errors = {}; lastPackage = null;
    store('readwrite', function (o) { return o.delete('current'); }).catch(function () {});
    try { sessionStorage.removeItem('aai_mc2_mine'); } catch (e) {}
    render(); $('saved').textContent = 'This device is clear.';
  }
  $('clear').addEventListener('click', function () {
    var made = S.submissions.length;
    ask('Clear this device?', (made ? 'Your package file stays in Downloads. ' : 'You have not made a package. ') + 'This removes the draft and its history from this page.', [{ t: 'Cancel' }, { t: 'Save progress to a file first', go: function () { exportDraft(); } }, { t: 'Clear it', go: wipe }]);
  });

  /* ---------- connection ---------- */
  function net() { var on = navigator.onLine; $('net').textContent = on ? 'Online' : 'Offline. You can keep working.'; $('net').className = 'net' + (on ? '' : ' off'); }
  window.addEventListener('online', net); window.addEventListener('offline', net);
  if ('serviceWorker' in navigator && window.isSecureContext) { navigator.serviceWorker.register('sw.js').catch(function () {}); }

  /* ---------- start ---------- */
  openDb().then(function (d) {
    db = d;
    return store('readonly', function (o) { return o.get('current'); }).catch(function () { return null; });
  }).then(function (old) {
    var expired = false;
    if (old && old.updated && Date.now() - new Date(old.updated).getTime() > PF.keepDays * 86400000) { expired = true; store('readwrite', function (o) { return o.delete('current'); }).catch(function () {}); old = null; }
    if (old) { S = Object.assign(blank(), old); }
    render(); net();
    if (!db) { $('saved').textContent = 'This browser cannot save. Use “Save progress to a file”.'; $('saved').className = 'saved bad'; }
    else if (expired) { $('saved').textContent = 'An old draft, over ' + PF.keepDays + ' days, was removed.'; }
    else if (old) { $('saved').textContent = 'Your saved draft is back.'; }
    var mine = false; try { mine = sessionStorage.getItem('aai_mc2_mine') === '1'; } catch (e) {}
    var set = function () { try { sessionStorage.setItem('aai_mc2_mine', '1'); } catch (e) {} };
    if (old && old.code && !mine) {
      ask('Is this your draft?', 'A draft for learner code ' + old.code + ' is on this device.', [{ t: 'Yes, it is mine', go: set }, { t: 'No, it is not mine', go: function () {
        ask('Do not change it', 'Ask your facilitator. They can save it to a file for its owner, then clear the device.', [{ t: 'Facilitator: save it and clear', go: function () { exportDraft(); wipe(); } }, { t: 'This is mine after all', go: set }]);
      } }]);
    } else { set(); }
    window.__pf = { get S() { return S; }, problems: problems, addFile: addFile, build: build };
  });
})();
