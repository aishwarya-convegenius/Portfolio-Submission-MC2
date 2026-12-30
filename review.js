/* AAI-E-MC2-S04-FORM01 · assessor view. A learner file is untrusted: every value is escaped,
   types come from our own list, and nothing inside a file is ever run. */
(function () {
  'use strict';
  var PF = window.PF, esc = PF.esc;
  var $ = function (id) { return document.getElementById(id); };
  var P = null, urls = [], dirty = false;

  function str(v, n) { return String(v == null ? '' : v).slice(0, n || 200); }
  function clean(o) {
    if (!o || o.type !== 'mc2-portfolio' || !Array.isArray(o.files)) { return null; }
    var p = { id: str(o.packageId, 60), v: Number(o.packageVersion) || 1, at: str(o.madeAt, 40), code: str(o.learnerCode, 12), arena: str(o.arena, 40), mc: str(o.microCredential, 20), rv: str(o.rulebookVersion, 10), previous: Array.isArray(o.previous) ? o.previous : [], reviews: Array.isArray(o.reviews) ? o.reviews : [], audit: Array.isArray(o.audit) ? o.audit.slice(-300) : [], files: [] };
    o.files.slice(0, 12).forEach(function (f) {
      var a = f && PF.art(f.key);
      if (!a || ['txt', 'pdf', 'jpg', 'png'].indexOf(f.kind) < 0 || typeof f.data !== 'string') { return; }
      p.files.push({ art: str(f.artifactName, 90).replace(/[^\w.-]/g, ''), key: a.k, label: a.n, schema: str(f.schema, 40), version: Number(f.version) || 1, rv: str(f.rulebookVersion, 10), lang: str(f.language, 20), sources: str(f.sources, 200), name: str(f.name, 120), kind: f.kind, size: Number(f.size) || 0, sha: str(f.sha256, 64), priv: !!f.privateFlag, privOk: !!f.privateConfirmed, open: !!f.unfinishedFlag, declared: !!f.declaredOwnWork, data: f.data, intact: null });
    });
    return p;
  }

  $('pkg').addEventListener('change', function () {
    var f = this.files[0]; this.value = ''; if (!f) { return; }
    $('err').textContent = '';
    if (dirty && !window.confirm('The review on screen is not downloaded. Open another package?')) { return; }
    if (f.size > PF.limits.total * 2) { $('err').textContent = 'This file is too big to be a portfolio package.'; return; }
    var r = new FileReader();
    r.onload = function () {
      var p; try { p = clean(JSON.parse(String(r.result).replace(/^﻿/, ''))); } catch (e) { p = null; }
      if (!p) { $('err').textContent = 'This is not a portfolio package. Ask the learner for the MC2-portfolio .json file.'; return; }
      Promise.all(p.files.map(function (x) {
        var data; try { data = x.kind === 'txt' ? x.data : PF.fromB64(x.data); } catch (e) { x.intact = false; return Promise.resolve(); }
        x.raw = data;
        return PF.hash(data).then(function (h) { x.intact = h === x.sha; });
      })).then(function () { P = p; dirty = false; render(); });
    };
    r.readAsText(f);
  });

  function body(x, i) {
    if (x.raw === undefined) { return '<p class="err">This file is damaged.</p>'; }
    if (x.kind === 'txt') { return '<pre class="doc" tabindex="0" data-doc="' + i + '"></pre>'; }
    var url = URL.createObjectURL(new Blob([x.raw], { type: PF.mime[x.kind] })); urls.push(url);
    if (x.kind === 'pdf') { return '<p><a class="saa-btn-secondary linkbtn" href="' + url + '" download="' + esc(x.art || x.key + '.pdf') + '">Download the PDF to read it</a></p>'; }
    return '<img class="docimg" src="' + url + '" alt="' + esc(x.label) + ' photo from the learner">';
  }
  function render() {
    urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = [];
    var missing = PF.artifacts.filter(function (a) { return a.req && !P.files.some(function (x) { return x.key === a.k; }); });
    var h = '<div class="status review"><b>Learner ' + esc(P.code) + '</b> · ' + esc(P.mc) + ' · ' + esc(P.arena) + '<br>Submission ' + esc(P.id) + ' · package version ' + P.v + ' · made ' + PF.stamp(P.at) + '<br>Rulebook version: <b>' + esc(P.rv || 'not read (check the file)') + '</b></div>';
    if (missing.length) { h += '<p class="warnl">Missing required: ' + missing.map(function (a) { return esc(a.n); }).join(', ') + '.</p>'; }
    h += '<div class="tw"><table><tr><th>Artifact</th><th>Schema</th><th>Version</th><th>Language</th><th>Source named</th><th>Flags</th></tr>' + P.files.map(function (x) {
      var flags = [];
      if (x.intact === false) { flags.push('Changed after packaging'); }
      if (x.priv) { flags.push('Possible private detail'); }
      if (x.open) { flags.push('Looks unfinished'); }
      if (x.kind === 'txt' && x.raw !== undefined && PF.detect(x.raw) !== x.key) { flags.push('Header does not match'); }
      return '<tr><td>' + esc(x.label) + '</td><td>' + esc(x.schema) + '</td><td>' + x.version + (x.rv ? ' (Rulebook ' + esc(x.rv) + ')' : '') + '</td><td>' + esc(x.lang) + '</td><td>' + esc(x.sources || '-') + '</td><td>' + (flags.length ? '<span class="warnl">' + flags.join(', ') + '</span>' : 'None') + '</td></tr>';
    }).join('') + '</table></div>';
    h += '<h2>Files</h2>' + P.files.map(function (x, i) {
      return '<article class="art has"><div class="art-h"><h3>' + esc(x.label) + '</h3></div><p class="fname">' + esc(x.name) + ' · ' + PF.kb(x.size) + (x.art ? '<br>' + esc(x.art) : '') + '</p><details class="more"><summary>Open</summary>' + body(x, i) + '</details>' +
        '<label class="f">Return this item (leave as “No” if it is fine)<select data-ret="' + x.key + '"><option value="">No</option>' + PF.reasons.map(function (r) { return '<option>' + r + '</option>'; }).join('') + '</select></label>' +
        '<label class="f">What the learner should fix (optional)<input type="text" maxlength="200" data-fix="' + x.key + '"></label></article>';
    }).join('');
    h += PF.artifacts.filter(function (a) { return !a.req && !P.files.some(function (x) { return x.key === a.k; }); }).map(function (a) { return '<label class="tick"><input type="checkbox" data-ask="' + a.k + '"><span>Ask the learner to add: ' + esc(a.n) + ' (optional, not in this package)</span></label>'; }).join('');
    h += '<h2>Decision on the portfolio</h2><div class="grid2"><label class="f">Status<select id="st"><option value="">Choose</option>' + Object.keys(PF.statuses).map(function (k) { return '<option value="' + k + '">' + PF.statuses[k] + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">Assessor code<input type="text" id="who" maxlength="12" autocomplete="off"></label></div>' +
      '<label class="f">Note to the learner<textarea id="note" rows="3" maxlength="600"></textarea></label>' +
      '<p class="lead">“Accepted for assessment” means the portfolio is complete. It is not a pass mark.</p>' +
      '<button type="button" class="saa-btn-primary" id="dl">Download review file</button><p class="err" id="dl-err" role="alert"></p>' +
      '<details class="more"><summary>Audit trail from the learner</summary><ul class="audit">' + P.audit.map(function (e) { return '<li><span>' + PF.stamp(e && e.at) + '</span><b>' + esc(e && e.event) + '</b> ' + esc(e && e.detail) + '</li>'; }).join('') + '</ul>' +
      (P.reviews.length ? '<p><b>Earlier reviews</b></p><ul class="audit">' + P.reviews.map(function (r) { return '<li><span>' + PF.stamp(r && r.at) + '</span><b>' + esc((r && PF.statuses[r.status]) || '-') + '</b> ' + esc(r && r.packageId) + ' ' + esc(r && r.note) + '</li>'; }).join('') + '</ul>' : '') + '</details>';
    $('view').innerHTML = h;
    Array.prototype.forEach.call(document.querySelectorAll('[data-doc]'), function (el) { el.textContent = P.files[+el.getAttribute('data-doc')].data; });
  }

  $('view').addEventListener('input', function () { dirty = true; });
  $('view').addEventListener('click', function (e) {
    if (e.target.id !== 'dl') { return; }
    var st = $('st').value, who = $('who').value.trim(), reasons = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-ret]'), function (s) {
      var k = s.getAttribute('data-ret'), fix = document.querySelector('[data-fix="' + k + '"]').value.trim();
      if (s.value || fix) { reasons[k] = (s.value || 'Please fix') + (fix ? ': ' + fix : ''); }
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ask]:checked'), function (c) { reasons[c.getAttribute('data-ask')] = 'Please add this file'; });
    var err = $('dl-err'); err.textContent = '';
    if (!st) { err.textContent = 'Choose a status.'; return; }
    if (!who) { err.textContent = 'Type your assessor code.'; return; }
    if (st === 'returned' && !Object.keys(reasons).length) { err.textContent = 'Mark at least one item and why, so the learner knows what to fix.'; return; }
    if (st === 'accepted' && Object.keys(reasons).length) { err.textContent = 'You marked items to return. Choose “Returned for correction” or clear them.'; return; }
    PF.save('MC2-review_' + P.code.replace(/[^\w-]/g, '') + '_v' + P.v + '.json', JSON.stringify({ type: 'mc2-portfolio-review', schema: PF.schema, packageId: P.id, packageVersion: P.v, learnerCode: P.code, status: st, reasons: reasons, note: $('note').value.trim(), assessor: who, at: new Date().toISOString() }, null, 1));
    dirty = false;
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
