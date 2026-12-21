// Pratibimb Academy - Live Google Sheets Sync (Apps Script)
var CFG = {
  PID: 'pratibimb-academy-a3859',
  DB: '(default)',
  KEY: 'AIzaSyC5Sa7RtdvNYDV8EBgYQmmJBjy2PeZuAFU',
  ADMIN: 'subodhkumar062005@gmail.com',
  TZ: 'Asia/Kolkata'
};

var H = {
  'Students': ['Student ID', 'Name', 'Mobile', 'Email', 'Registration Date', 'Updated At'],
  'Login History': ['Login Key', 'Student ID', 'Student Name', 'Login Date', 'Last Login', 'Login Count'],
  'Course Purchases': ['Entitlement ID', 'Student ID', 'Student Name', 'Item Type', 'Course Name', 'Price', 'Purchase Date', 'Payment ID', 'Status'],
  'Payment Records': ['Payment ID', 'Student ID', 'Student Name', 'Item Name', 'Amount', 'UTR', 'Payment Status', 'Approval Date', 'Reviewed By', 'Updated At'],
  'Test Results': ['Attempt ID', 'Student ID', 'Student Name', 'Test ID', 'Test Name', 'Attempt Date', 'Marks', 'Max Marks', 'Percentage', 'Accuracy %', 'Time Taken (sec)', 'Mode'],
  'Rankings': ['Ranking Key', 'Ranking Type', 'Test / Scope Name', 'Test ID', 'Rank', 'Student ID', 'Student Name', 'Attempts', 'Total Marks', 'Max Marks', 'Percentage', 'Time Taken (sec)', 'Updated At'],
  'Student Activity': ['Event ID', 'Timestamp', 'Student ID', 'Student Name', 'Activity Type', 'Details', 'Reference ID']
};

var TAB_ORDER = ['Students', 'Login History', 'Course Purchases', 'Payment Records', 'Test Results', 'Rankings', 'Student Activity'];

function c_() {
  var p = PropertiesService.getScriptProperties();
  return {
    pid: (p.getProperty('FIREBASE_PROJECT_ID') || CFG.PID).trim(),
    db: (p.getProperty('FIREBASE_DATABASE_ID') || CFG.DB).trim(),
    key: (p.getProperty('FIREBASE_WEB_API_KEY') || CFG.KEY).trim(),
    admin: (p.getProperty('ADMIN_EMAIL') || CFG.ADMIN).trim().toLowerCase(),
    ssId: (p.getProperty('SPREADSHEET_ID') || '').trim()
  };
}

function getSS_() {
  var id = c_().ssId;
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Open Extensions -> Apps Script from your Sheet.');
  return ss;
}

function setupAllSheets() {
  var ss = getSS_();
  for (var i = 0; i < TAB_ORDER.length; i++) tab_(ss, TAB_ORDER[i]);
  return { ok: true, sheets: TAB_ORDER };
}

function tab_(ss, name) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var h = H[name];
  var rng = sh.getRange(1, 1, 1, h.length);
  var cur = rng.getValues()[0];
  for (var i = 0; i < h.length; i++) {
    if (String(cur[i] || '').trim() !== h[i]) {
      rng.setValues([h]).setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
      sh.setFrozenRows(1);
      break;
    }
  }
  return sh;
}

function doGet() {
  return out_({ ok: true, service: 'Pratibimb Academy Sheets Sync' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (x) { return out_({ ok: false, error: 'Busy' }); }
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var tok = String(b.idToken || '').trim();
    var act = String(b.action || '').trim();
    if (!tok || !act) return out_({ ok: false, error: 'Missing token/action' });
    var u = auth_(tok);
    var adm = u.ev && u.em === c_().admin || Boolean(fsGet_('admins', u.uid, tok));
    var ss = getSS_();
    var r = {};
    if (act === 'test_connection') { need_(adm); r = setupAllSheets(); r.adminEmail = u.em; }
    else if (act === 'sync_student_profile') r = doProfile_(ss, u, tok, Boolean(b.isNew));
    else if (act === 'sync_login') r = doLogin_(ss, u, tok);
    else if (act === 'sync_payment_submitted') r = doPaySub_(ss, u, adm, tok, String(b.paymentId || ''));
    else if (act === 'sync_payment_reviewed') { need_(adm); r = doPayRev_(ss, tok, String(b.paymentId || '')); }
    else if (act === 'sync_test_submitted') r = doTest_(ss, u, adm, tok, String(b.attemptId || ''));
    else if (act === 'admin_backfill') { need_(adm); r = doBackfill_(ss, tok, String(b.collection || ''), String(b.pageToken || '')); }
    else return out_({ ok: false, error: 'Unknown action: ' + act });
    return out_({ ok: true, action: act, result: r });
  } catch (err) {
    return out_({ ok: false, error: err && err.message ? String(err.message) : 'Error' });
  } finally {
    try { lock.releaseLock(); } catch (y) {}
  }
}

function need_(adm) { if (!adm) throw new Error('Admin required'); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function auth_(tok) {
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(c_().key), {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: tok }), muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) throw new Error('Invalid ID Token');
  var u = (JSON.parse(r.getContentText() || '{}').users || [])[0];
  if (!u) throw new Error('User not found');
  return { uid: String(u.localId || ''), em: String(u.email || '').toLowerCase(), ev: Boolean(u.emailVerified), ph: String(u.phoneNumber || ''), nm: String(u.displayName || '') };
}

function fsUrl_() {
  var x = c_();
  return 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(x.pid) + '/databases/' + encodeURIComponent(x.db) + '/documents/';
}

function okId_(id) {
  var s = String(id || '').trim();
  if (!s || s.length > 300) return false;
  var a = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';
  for (var i = 0; i < s.length; i++) if (a.indexOf(s.charAt(i)) === -1) return false;
  return true;
}

function fsGet_(col, id, tok) {
  if (!okId_(id)) throw new Error('Invalid ID');
  var r = UrlFetchApp.fetch(fsUrl_() + col + '/' + encodeURIComponent(String(id).trim()), { method: 'get', headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('Read denied: ' + col);
  return parse_(JSON.parse(r.getContentText()));
}

function fsList_(col, tok, pt) {
  var url = fsUrl_() + col + '?pageSize=100' + (pt ? '&pageToken=' + encodeURIComponent(pt) : '');
  var r = UrlFetchApp.fetch(url, { method: 'get', headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('List denied: ' + col);
  var j = JSON.parse(r.getContentText() || '{}');
  var d = (j.documents || []), res = [];
  for (var i = 0; i < d.length; i++) res.push(parse_(d[i]));
  return { docs: res, next: j.nextPageToken || '' };
}

function parse_(doc) {
  var p = String(doc.name || '').split('/'), o = { docId: p[p.length - 1] || '' }, f = doc.fields || {}, ks = Object.keys(f);
  for (var i = 0; i < ks.length; i++) {
    var k = ks[i], v = f[k];
    o[k] = !v ? '' : (v.stringValue !== undefined ? v.stringValue : (v.integerValue !== undefined ? Number(v.integerValue) : (v.doubleValue !== undefined ? Number(v.doubleValue) : (v.booleanValue !== undefined ? Boolean(v.booleanValue) : (v.timestampValue !== undefined ? v.timestampValue : '')))));
  }
  return o;
}

function safe_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v;
  var s = String(v), ch = s.length ? s.charCodeAt(0) : 0;
  return (ch === 61 || ch === 43 || ch === 45 || ch === 64 || ch === 9 || ch === 13) ? "'" + s : s;
}

function row_(a) { var o = []; for (var i = 0; i < a.length; i++) o.push(safe_(a[i])); return o; }

function find_(sh, key) {
  var n = sh.getLastRow();
  if (n < 2) return -1;
  var vs = sh.getRange(2, 1, n - 1, 1).getValues(), t = String(key);
  for (var i = 0; i < vs.length; i++) if (String(vs[i][0]) === t) return i + 2;
  return -1;
}

function put_(sh, key, vals) {
  var a = row_(vals), idx = find_(sh, key);
  if (idx > 0) sh.getRange(idx, 1, 1, a.length).setValues([a]);
  else sh.appendRow(a);
}

function dt_(v) {
  if (!v) return '';
  var d = v instanceof Date ? v : new Date(v);
  return isNaN(d.getTime()) ? '' : Utilities.formatDate(d, CFG.TZ, 'yyyy-MM-dd HH:mm:ss');
}
function now_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss'); }
function day_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd'); }
function r2_(n) { return Math.round((Number(n) || 0) * 100) / 100; }

function log_(ss, id, uid, nm, type, msg, ref) {
  put_(tab_(ss, 'Student Activity'), id, [id, now_(), uid, nm || 'Student', type, String(msg || '').slice(0, 500), String(ref || '')]);
}

function saveStu_(ss, d) {
  var uid = d.uid || d.docId;
  put_(tab_(ss, 'Students'), uid, [uid, d.name || 'Student', d.phone || '', d.email || '', dt_(d.createdAt) || now_(), dt_(d.updatedAt) || now_()]);
}

function savePay_(ss, p) {
  put_(tab_(ss, 'Payment Records'), p.docId, [p.docId, p.userId || '', p.studentName || 'Student', p.itemTitle || '', Number(p.amount) || 0, p.utr || '', String(p.status || 'pending').toUpperCase(), p.status === 'approved' ? dt_(p.reviewedAt) : '', p.reviewedBy || '', dt_(p.updatedAt) || now_()]);
}

function savePur_(ss, e, nm) {
  var id = e.docId || (e.userId + '__' + e.itemType + '__' + e.itemId);
  var t = e.itemType === 'course' ? 'Course' : (e.itemType === 'series' ? 'Test Series' : 'Paid Note');
  put_(tab_(ss, 'Course Purchases'), id, [id, e.userId || '', nm || 'Student', t, e.itemTitle || '', Number(e.amount) || 0, dt_(e.grantedAt) || now_(), e.paymentId || '', 'Confirmed']);
}

function saveRes_(ss, a) {
  var sc = Number(a.score) || 0, mx = Number(a.maxScore) || 0, pct = mx > 0 ? r2_((sc / mx) * 100) : 0;
  put_(tab_(ss, 'Test Results'), a.docId, [a.docId, a.userId || '', a.studentName || 'Student', a.testId || '', a.testName || '', dt_(a.submittedAt) || now_(), r2_(sc), r2_(mx), pct, r2_(a.accuracy || 0), Math.max(0, Math.round(Number(a.timeTakenSec) || 0)), a.attemptMode || 'live']);
}

function doProfile_(ss, u, tok, isNew) {
  var d = fsGet_('users', u.uid, tok);
  if (!d) throw new Error('Profile not found');
  saveStu_(ss, d);
  var id = isNew ? 'reg_' + u.uid : 'profile_' + u.uid + '_' + day_();
  log_(ss, id, u.uid, d.name || u.nm, isNew ? 'Registration' : 'Profile Update', isNew ? 'Registered' : 'Profile updated', u.uid);
  return { synced: 'profile' };
}

function doLogin_(ss, u, tok) {
  var d = fsGet_('users', u.uid, tok);
  var nm = (d && d.name) || u.nm || u.em || 'Student';
  if (d) saveStu_(ss, d); else put_(tab_(ss, 'Students'), u.uid, [u.uid, nm, u.ph, u.em, now_(), now_()]);
  var dy = day_(), k = u.uid + '__' + dy, sh = tab_(ss, 'Login History'), idx = find_(sh, k);
  var cnt = (idx > 0 ? Number(sh.getRange(idx, 6).getValue()) || 0 : 0) + 1;
  put_(sh, k, [k, u.uid, nm, dy, now_(), cnt]);
  log_(ss, 'login_' + k, u.uid, nm, 'Login', 'Count today: ' + cnt, k);
  return { synced: 'login' };
}

function doPaySub_(ss, u, adm, tok, pid) {
  var p = fsGet_('payments', pid, tok);
  if (!p) throw new Error('Payment not found');
  if (!adm && p.userId !== u.uid) throw new Error('Unauthorized');
  savePay_(ss, p);
  log_(ss, 'pay_sub_' + p.docId, p.userId, p.studentName, 'Payment Submitted', 'Rs ' + (p.amount || 0) + ' ' + (p.itemTitle || ''), p.docId);
  return { synced: 'payment_submitted' };
}

function doPayRev_(ss, tok, pid) {
  var p = fsGet_('payments', pid, tok);
  if (!p) throw new Error('Payment not found');
  savePay_(ss, p);
  if (p.status === 'approved') {
    var eid = p.userId + '__' + p.itemType + '__' + p.itemId;
    var e = fsGet_('entitlements', eid, tok);
    if (!e) throw new Error('Entitlement missing');
    savePur_(ss, e, p.studentName || 'Student');
    log_(ss, 'pay_app_' + p.docId, p.userId, p.studentName, 'Purchase Confirmed', 'Rs ' + (p.amount || 0) + ' ' + (p.itemTitle || ''), eid);
  } else if (p.status === 'rejected') {
    log_(ss, 'pay_rej_' + p.docId, p.userId, p.studentName, 'Payment Rejected', 'Rs ' + (p.amount || 0) + ' ' + (p.itemTitle || ''), p.docId);
  }
  return { synced: 'payment_reviewed', status: p.status };
}

function doTest_(ss, u, adm, tok, aid) {
  var a = fsGet_('attempts', aid, tok);
  if (!a) throw new Error('Attempt not found');
  if (!adm && a.userId !== u.uid) throw new Error('Unauthorized');
  if (a.status !== 'submitted') throw new Error('Not submitted');
  saveRes_(ss, a);
  rank_(ss);
  var sc = Number(a.score) || 0, mx = Number(a.maxScore) || 0, pct = mx > 0 ? r2_((sc / mx) * 100) : 0;
  log_(ss, 'test_sub_' + a.docId, a.userId, a.studentName, 'Test Attempt', (a.testName || '') + ' ' + sc + '/' + mx + ' (' + pct + '%)', a.docId);
  return { synced: 'test_submitted' };
}

function rank_(ss) {
  var rs = tab_(ss, 'Test Results'), rk = tab_(ss, 'Rankings');
  if (rk.getLastRow() > 1) rk.getRange(2, 1, rk.getLastRow() - 1, H['Rankings'].length).clearContent();
  if (rs.getLastRow() < 2) return;
  var data = rs.getRange(2, 1, rs.getLastRow() - 1, H['Test Results'].length).getValues();
  var best = {}, nms = {};
  for (var i = 0; i < data.length; i++) {
    var rw = data[i], uid = String(rw[1] || ''), tid = String(rw[3] || '');
    if (!uid || !tid) continue;
    var mk = Number(rw[6]) || 0, mm = Number(rw[7]) || 0, tm = Number(rw[10]) || 0, k = uid + '__' + tid;
    nms[uid] = String(rw[2] || 'Student');
    if (!best[k] || mk > best[k].mk || (mk === best[k].mk && tm < best[k].tm)) {
      best[k] = { uid: uid, nm: nms[uid], tid: tid, tn: String(rw[4] || tid), mk: mk, mm: mm, tm: tm };
    }
  }
  var om = {}, bk = {}, tnMap = {}, bks = Object.keys(best);
  for (var j = 0; j < bks.length; j++) {
    var e = best[bks[j]];
    if (!om[e.uid]) om[e.uid] = { uid: e.uid, nm: nms[e.uid], att: 0, tot: 0, max: 0, tm: 0, pct: 0 };
    om[e.uid].att += 1; om[e.uid].tot += e.mk; om[e.uid].max += e.mm; om[e.uid].tm += e.tm;
    if (!bk[e.tid]) { bk[e.tid] = []; tnMap[e.tid] = e.tn; }
    bk[e.tid].push(e);
  }
  var ts = now_(), out = [], oa = [], oks = Object.keys(om);
  for (var oi = 0; oi < oks.length; oi++) { var o = om[oks[oi]]; o.pct = o.max > 0 ? r2_((o.tot / o.max) * 100) : 0; oa.push(o); }
  oa.sort(function (a, b) { return (b.tot - a.tot) || (b.pct - a.pct) || (a.tm - b.tm); });
  for (var r = 0; r < oa.length; r++) {
    var x = oa[r];
    out.push(row_(['overall__' + x.uid, 'Overall', 'ALL TESTS', 'ALL', r + 1, x.uid, x.nm, x.att, r2_(x.tot), r2_(x.max), x.pct, Math.round(x.tm), ts]));
  }
  var tids = Object.keys(bk).sort();
  for (var ti = 0; ti < tids.length; ti++) {
    var id2 = tids[ti], ls = bk[id2].sort(function (a, b) { return (b.mk - a.mk) || (a.tm - b.tm); });
    for (var tr = 0; tr < ls.length; tr++) {
      var it = ls[tr];
      out.push(row_(['test__' + id2 + '__' + it.uid, 'Test-wise', tnMap[id2] || id2, id2, tr + 1, it.uid, it.nm, 1, r2_(it.mk), r2_(it.mm), it.mm > 0 ? r2_((it.mk / it.mm) * 100) : 0, Math.round(it.tm), ts]));
    }
  }
  if (out.length) rk.getRange(2, 1, out.length, H['Rankings'].length).setValues(out);
}

function doBackfill_(ss, tok, col, pt) {
  if (['users', 'payments', 'entitlements', 'attempts'].indexOf(col) === -1) throw new Error('Invalid col');
  var r = fsList_(col, tok, pt), n = 0;
  if (col === 'users') for (var i = 0; i < r.docs.length; i++) { saveStu_(ss, r.docs[i]); n++; }
  else if (col === 'payments') for (var j = 0; j < r.docs.length; j++) { savePay_(ss, r.docs[j]); n++; }
  else if (col === 'entitlements') {
    var nm = {}, sh = tab_(ss, 'Students');
    if (sh.getLastRow() >= 2) {
      var vs = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
      for (var v = 0; v < vs.length; v++) nm[String(vs[v][0])] = String(vs[v][1] || 'Student');
    }
    for (var k = 0; k < r.docs.length; k++) { savePur_(ss, r.docs[k], nm[r.docs[k].userId] || 'Student'); n++; }
  } else {
    for (var m = 0; m < r.docs.length; m++) if (r.docs[m].status === 'submitted') { saveRes_(ss, r.docs[m]); n++; }
    if (!r.next) rank_(ss);
  }
  return { collection: col, processed: n, nextPageToken: r.next };
}
