/* هسته‌ی پردازش: از خروجی ایلون‌لبز تا ردیف‌های جدول و فایل ورد */
(function (root) {
  var ZW = '‌';
  var FA = '؀-ۿ';
  var NB = '(?<![' + FA + '])';   // ابتدای کلمه‌ی فارسی
  var NA = '(?![' + FA + '])';    // انتهای کلمه‌ی فارسی
  var TANVIN = ['فعلا','مثلا','اصلا','قطعا','احتمالا','دقیقا','واقعا','تقریبا','کاملا','حتما','لزوما','معمولا','اتفاقا','اولا','ظاهرا','نسبتا','اساسا','شخصا','بعدا','قبلا'];
  var LOW = -0.6;

  function buildTurns(data) {
    var turns = [];
    (data.words || []).forEach(function (w) {
      if (w.type === 'spacing') { if (turns.length) turns[turns.length - 1].t += ' '; return; }
      if (w.type !== 'word') return;
      var s = w.speaker_id || 'speaker_0';
      var last = turns[turns.length - 1];
      if (!last || last.s !== s) { last = { s: s, st: w.start, t: '', low: [] }; turns.push(last); }
      last.t += w.text;
      if (typeof w.logprob === 'number' && w.logprob < LOW) last.low.push({ st: w.start, w: (w.text || '').trim() });
    });
    return turns;
  }

  /* کوچ: کسی که سؤال بیشتر و حرف کمتری دارد؛ در تساوی، کسی که جلسه را شروع کرده */
  function detectCoach(turns) {
    var st = {};
    turns.forEach(function (t, i) {
      var o = st[t.s] || (st[t.s] = { q: 0, w: 0, first: i });
      o.q += (t.t.match(/[؟?]/g) || []).length;
      o.w += t.t.split(/\s+/).filter(Boolean).length;
    });
    var ids = Object.keys(st);
    if (ids.length < 2) return ids[0];
    ids.sort(function (a, b) {
      var A = st[a], B = st[b];
      var sa = A.q / Math.max(A.w, 1), sb = B.q / Math.max(B.w, 1);
      if (Math.abs(sa - sb) > 0.002) return sb - sa;
      return A.first - B.first;
    });
    return ids[0];
  }

  function clean(t, stats) {
    stats = stats || {};
    var add = function (k, n) { stats[k] = (stats[k] || 0) + n; };
    t = t.replace(/\s+/g, ' ').trim();
    t = t.replace(/\s*--+/g, function () { add('cut', 1); return '...'; });
    t = t.replace(/([^\s\-])-(?=\s|$)/g, function (m, c) { add('cut', 1); return c + '...'; });
    TANVIN.forEach(function (a) {
      t = t.replace(new RegExp(NB + a + '(?!ً)' + NA, 'g'), function () { add('tanvin', 1); return a + 'ً'; });
    });
    t = t.replace(new RegExp(NB + '(ن?می)(?![' + ZW + '\\s])([' + FA + ']{2,})', 'g'), function (m, p, rest) {
      if ('اآ'.indexOf(rest[0]) >= 0) return m;
      add('zwnj', 1); return p + ZW + rest;
    });
    t = t.replace(/\s+([،.؟!؛:])/g, function (m, p) { add('space', 1); return p; });
    t = t.replace(new RegExp(ZW + '(?=\\s|$)', 'g'), '');
    return t.replace(/\s+/g, ' ').trim();
  }

  function mmss(s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  function process(data, coachId) {
    var turns = buildTurns(data);
    var coach = coachId || detectCoach(turns);
    var stats = {};
    var rows = turns.map(function (t) {
      return { time: mmss(t.st), role: t.s === coach ? 'کوچ' : 'مراجع', text: clean(t.t, stats),
               low: t.low.map(function (l) { return { time: mmss(l.st), w: l.w }; }) };
    });
    var speakers = []; turns.forEach(function (t) { if (speakers.indexOf(t.s) < 0) speakers.push(t.s); });
    var dur = turns.length ? (data.words.filter(function (w) { return w.type === 'word'; }).slice(-1)[0].end) : 0;
    return { rows: rows, coach: coach, speakers: speakers, stats: stats, duration: dur };
  }

  /* ---------- ساخت ورد روی قالب منتور ---------- */
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function cnf(b) {
    return '<w:cnfStyle w:val="000000' + b + '00000" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:oddVBand="0" w:evenVBand="0" w:oddHBand="' + b + '" w:evenHBand="0" w:firstRowFirstColumn="0" w:firstRowLastColumn="0" w:lastRowFirstColumn="0" w:lastRowLastColumn="0"/>';
  }
  function cell(w, text, band, align, firstCol) {
    var b = band ? '1' : '0';
    var tc = firstCol ? '<w:cnfStyle w:val="001000000000" w:firstRow="0" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:oddVBand="0" w:evenVBand="0" w:oddHBand="0" w:evenHBand="0" w:firstRowFirstColumn="0" w:firstRowLastColumn="0" w:lastRowFirstColumn="0" w:lastRowLastColumn="0"/>' : '';
    var p = firstCol ? '' : cnf(b);
    var run = text ? '<w:r><w:rPr><w:rFonts w:hint="cs"/><w:color w:val="auto"/><w:rtl/></w:rPr><w:t xml:space="preserve">' + esc(text) + '</w:t></w:r>' : '';
    return '<w:tc><w:tcPr>' + tc + '<w:tcW w:w="' + w + '" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:bidi/><w:jc w:val="' + align + '"/>' + p + '<w:rPr><w:color w:val="auto"/><w:rtl/></w:rPr></w:pPr>' + run + '</w:p></w:tc>';
  }
  function rowsXml(rows) {
    return rows.map(function (r, n) {
      var band = n % 2 === 0, b = band ? '1' : '0';
      var trpr = band ? '<w:trPr>' + cnf(b) + '</w:trPr>' : '<w:trPr/>';
      return '<w:tr>' + trpr + cell(1358, r.time, band, 'center', true) + cell(1648, r.role, band, 'center') +
             cell(8279, r.text, band, 'right') + cell(2018, '', band, 'center') + '</w:tr>';
    }).join('');
  }
  function fillTemplateXml(xml, rows) {
    var re = /<w:tr\b[\s\S]*?<\/w:tr>/g, m, list = [];
    while ((m = re.exec(xml))) list.push({ i: m.index, e: m.index + m[0].length });
    if (list.length < 2) throw new Error('قالب جدول پیدا نشد');
    return xml.slice(0, list[1].i) + rowsXml(rows) + xml.slice(list[list.length - 1].e);
  }
  function buildDocx(JSZip, templateData, rows) {
    return JSZip.loadAsync(templateData).then(function (zip) {
      return zip.file('word/document.xml').async('string').then(function (xml) {
        zip.file('word/document.xml', fillTemplateXml(xml, rows));
        return zip;
      });
    });
  }

  root.CoachCore = { buildTurns: buildTurns, detectCoach: detectCoach, clean: clean, process: process, buildDocx: buildDocx, fillTemplateXml: fillTemplateXml, mmss: mmss };
})(typeof window !== 'undefined' ? window : globalThis);

/* رابط کاربری — مشترک بین نسخه‌ی فارسی و انگلیسی. متن‌ها از window.T می‌آیند. */
(function () {
  var T = window.T;
  var KEY_NAME = 'el_key_v1', key = '', file = null, raw = null, result = null, coachId = null, timer = null, uploaded = false, busy = false, wl = null, leftPage = false, downloaded = false;
  /* هشدار مرورگر اگر متن ساخته شده ولی دانلود نشده، یا هنوز در حال ساخت است */
  window.addEventListener('beforeunload', function (e) { if (busy || (result && !downloaded)) { e.preventDefault(); e.returnValue = ''; return ''; } });
  function markDownloaded(v) { downloaded = v; $('keepBox').classList.toggle('done', v); $('dlOk').classList.toggle('hidden', !v); if (v) $('dlOk').textContent = T.downloaded; }
  function lockOn() { try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wl = l; }).catch(function () {}); } catch (e) {} }
  function lockOff() { try { if (wl) wl.release(); } catch (e) {} wl = null; }
  document.addEventListener('visibilitychange', function () { if (busy && document.hidden) leftPage = true; if (busy && !document.hidden) lockOn(); });
  var $ = function (id) { return document.getElementById(id); };
  var DIG = '۰۱۲۳۴۵۶۷۸۹';
  function num(s) { return T.faDigits ? String(s).replace(/\d/g, function (d) { return DIG[d]; }) : String(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function store(op, k, v) { try { if (op === 'get') return localStorage.getItem(k); if (op === 'set') localStorage.setItem(k, v); if (op === 'del') localStorage.removeItem(k); } catch (e) { return null; } }

  /* theme */
  var th = store('get', 'theme'); if (th) document.documentElement.setAttribute('data-theme', th);
  $('themeBtn').addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme');
    var dark = cur ? cur === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    var next = dark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next); store('set', 'theme', next);
  });

  /* بزرگ‌نمایی تصویرهای راهنما */
  var lb = null;
  function closeLB() { if (lb && lb.classList.contains('show')) { lb.classList.remove('show', 'big'); document.body.style.overflow = ''; if (lb._from) lb._from.focus(); } }
  function openLB(src, alt, from) {
    if (!lb) {
      lb = document.createElement('div'); lb.className = 'lb'; lb.dir = 'ltr';
      lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true');
      lb.innerHTML = '<button class="lb-x" type="button">×</button><img alt=""><div class="lb-hint"></div>';
      lb.querySelector('.lb-x').setAttribute('aria-label', T.close);
      lb.querySelector('.lb-hint').textContent = T.lbHint;
      lb.addEventListener('click', function (e) { if (e.target.tagName === 'IMG') { lb.classList.toggle('big'); return; } closeLB(); });
      document.body.appendChild(lb);
    }
    var im = lb.querySelector('img'); im.src = src; im.alt = alt || '';
    lb._from = from; lb.classList.remove('big'); lb.classList.add('show');
    if (window.innerWidth < 700) lb.classList.add('big');   /* روی گوشی تصویر پهن را بزرگ و قابل اسکرول نشان بده */
    lb.scrollLeft = 0; lb.scrollTop = 0;
    document.body.style.overflow = 'hidden'; lb.querySelector('.lb-x').focus();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLB(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.zoom') : null;
    if (b) { e.preventDefault(); openLB(b.getAttribute('data-full'), (b.querySelector('img') || {}).alt, b); }
  });

  /* لینک‌های داخل راهنما، بخش مقصد را باز می‌کنند */
  function openHash() { var h = location.hash; if (!h) return; var el = document.querySelector(h); if (el && el.tagName === 'DETAILS') el.open = true; }
  window.addEventListener('hashchange', openHash); openHash();

  /* key */
  function showKey() {
    $('keyForm').classList.toggle('hidden', !!key);
    $('keySaved').classList.toggle('hidden', !key);
    updateGo();
  }
  key = store('get', KEY_NAME) || '';
  $('saveKey').addEventListener('click', function () {
    var v = $('keyIn').value.trim();
    if (!/^sk_[A-Za-z0-9]{20,}$/.test(v)) { alert(T.badKey); return; }
    key = v; store('set', KEY_NAME, v); $('keyIn').value = ''; showKey();
  });
  $('removeKey').addEventListener('click', function () { key = ''; store('del', KEY_NAME); showKey(); });
  showKey();

  /* file */
  $('fileIn').addEventListener('change', function () {
    file = (this.files && this.files[0]) || null;
    $('drop').classList.toggle('has', !!file);
    $('chunkNote').classList.toggle('hidden', !(file && file.size > 12 * 1048576));
    $('dropTitle').textContent = file ? file.name : T.pickFile;
    $('dropSub').textContent = file ? num((file.size / 1048576).toFixed(1)) + ' ' + T.mb : T.tapToPick;
    updateGo();
  });
  function updateGo() { $('goBtn').disabled = !(key && file); }

  /* status */
  function status(kind, text, pct) {
    $('status').className = 'status show ' + kind;
    $('statusText').textContent = text;
    $('bar').classList.toggle('hidden', kind === 'err');
    $('bar').classList.toggle('indef', pct === null);
    if (pct != null) $('barFill').style.width = pct + '%';
  }
  function errorText(code, body) {
    var msg = '', st = ''; try { var j = JSON.parse(body); st = (j.detail && j.detail.status) || ''; msg = (j.detail && (j.detail.message || j.detail.status)) || ''; } catch (e) {}
    if (st === 'detected_unusual_activity' || /unusual activity|proxy|vpn/i.test(msg)) return T.errFlag;
    if (st === 'missing_permissions' || /missing the permission/i.test(msg)) return T.errPerm;
    if (code === 401) return T.err401 + (msg ? ' [' + msg + ']' : '');
    if (code === 402 || /quota|credit|limit/i.test(msg)) return T.errQuota;
    if (code === 413) return T.errSize;
    if (code === 0) return uploaded ? T.errLost : T.errNet;
    return T.errOther + ' (' + code + ') ' + msg;
  }

  /* run */
  var CHUNK_MB = 12, CHUNK_SEC = 480, TRIES = 3;

  /* یک فایل یا تکه را به ایلون‌لبز می‌فرستد؛ در صورت قطع شدن تا ۳ بار دوباره تلاش می‌کند */
  function send(blob, name, label) {
    return new Promise(function (resolve, reject) {
      var attempt = 0;
      (function go() {
        attempt++; uploaded = false;
        var fd = new FormData();
        fd.append('model_id', 'scribe_v2');
        fd.append('file', blob, name);
        fd.append('language_code', 'fas');
        fd.append('diarize', 'true');
        fd.append('num_speakers', '2');
        fd.append('timestamps_granularity', 'word');
        fd.append('tag_audio_events', 'false');
        var xhr = new XMLHttpRequest();
        xhr.open('POST', 'https://api.elevenlabs.io/v1/speech-to-text');
        xhr.setRequestHeader('xi-api-key', key);
        var pre = label ? label + ' — ' : '';
        var retry = attempt > 1 ? ' (' + T.retry + ' ' + num(attempt) + ')' : '';
        xhr.upload.onprogress = function (e) { if (e.lengthComputable) status('info', pre + T.uploading + ' ' + num(Math.round(e.loaded / e.total * 100)) + '%' + retry, e.loaded / e.total * 100); };
        xhr.upload.onload = function () {
          uploaded = true; clearInterval(timer);
          var t0 = Date.now();
          var tick = function () { var s = Math.round((Date.now() - t0) / 1000); status('info', pre + T.working + ' ' + num(Math.floor(s / 60)) + ':' + num(('0' + s % 60).slice(-2)) + ' — ' + T.dontClose, null); };
          tick(); timer = setInterval(tick, 1000);
        };
        xhr.onload = function () {
          clearInterval(timer);
          if (xhr.status === 200) { try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(T.errOther); } return; }
          if (xhr.status >= 500 && attempt < TRIES) { setTimeout(go, 3000); return; }
          reject(errorText(xhr.status, xhr.responseText));
        };
        xhr.onerror = function () {
          clearInterval(timer);
          if (attempt < TRIES) { status('info', pre + T.reconnect, null); setTimeout(go, 4000); return; }
          reject(errorText(0) + (leftPage ? ' ' + T.errLeft : ''));
        };
        status('info', pre + T.uploading + retry, 0);
        xhr.send(fd);
      })();
    });
  }

  /* ---------- حالت تکه‌تکه برای فایل‌های بلند ---------- */
  function wav(samples, rate) {
    var n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    if (samples instanceof Int16Array) new Int16Array(buf, 44).set(samples);
    else for (var i = 0, o = 44; i < n; i++, o += 2) { var x = Math.max(-1, Math.min(1, samples[i])); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    return new Blob([buf], { type: 'audio/wav' });
  }
  /* نقطه‌ی برش را در کم‌صداترین لحظه‌ی نزدیک به مرز انتخاب می‌کند تا کلمه‌ای نصف نشود */
  function quietCut(d, rate, target) {
    var win = Math.round(rate * 0.25), span = rate * 20, best = target, bestE = Infinity;
    for (var c = Math.max(win, target - span); c < Math.min(d.length - win, target + span); c += win) {
      var e = 0; for (var i = c - win; i < c; i += 4) e += d[i] * d[i];
      if (e < bestE) { bestE = e; best = c; }
    }
    return best;
  }
  /* ---------- باز کردن کم‌حافظه‌ی فایل صوتی ----------
     به‌جای باز کردن کل فایل در یک قدم (که برای جلسه‌های بلند چند گیگابایت حافظه می‌خواهد و مرورگر را از کار می‌اندازد)،
     فایل به برش‌های چنددقیقه‌ای تقسیم و هر برش جدا باز می‌شود. خروجی: صدای تک‌کاناله ۱۶ کیلوهرتز با دقت ۱۶ بیت. */
  var RATE = 16000, SLICE_SEC = 240;

  function decodeBuf(ab) {
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var ctx = new Ctx(1, RATE, RATE);
    return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
  }
  /* یک برش را باز می‌کند و به انتهای خروجی اضافه می‌کند؛ اگر طول دقیق برش معلوم باشد، به همان اندازه کوتاه/بلند می‌شود تا زمان‌ها جابه‌جا نشوند */
  function Sink(totalSec) {
    var cap = Math.ceil((totalSec || 60) * RATE) + RATE * 2, out = new Int16Array(cap), n = 0;
    function grow(k) { if (n + k <= out.length) return; var b = new Int16Array(Math.max(out.length * 2, n + k)); b.set(out.subarray(0, n)); out = b; }
    return {
      add: function (ab, expectSec) {
        return decodeBuf(ab).then(function (buf) {
          var ch = buf.numberOfChannels, len = buf.length, a = buf.getChannelData(0), b = ch > 1 ? buf.getChannelData(1) : null;
          var want = expectSec ? Math.round(expectSec * RATE) : len, m = Math.min(len, want);
          grow(want);
          for (var i = 0; i < m; i++) { var x = b ? (a[i] + b[i]) / 2 : a[i]; x = x > 1 ? 1 : x < -1 ? -1 : x; out[n + i] = x < 0 ? x * 0x8000 : x * 0x7fff; }
          for (; i < want; i++) out[n + i] = 0;
          n += want;
        });
      },
      done: function () { return { d: out.subarray(0, n), rate: RATE }; }
    };
  }
  function seq(items, fn) { var p = Promise.resolve(); items.forEach(function (it, i) { p = p.then(function () { return fn(it, i); }); }); return p; }
  function str4(u, o) { return String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]); }

  /* --- MP4 / M4A (AAC): بسته‌ها از جعبه‌ی moov خوانده و به صورت جریان ADTS برش زده می‌شوند --- */
  function mp4Boxes(u, s, e, cb) {
    var v = new DataView(u.buffer, u.byteOffset, u.byteLength);
    while (s + 8 <= e) {
      var size = v.getUint32(s), type = str4(u, s + 4), h = 8;
      if (size === 1) { size = v.getUint32(s + 8) * 4294967296 + v.getUint32(s + 12); h = 16; }
      else if (size === 0) size = e - s;
      if (size < h || s + size > e) break;
      if (cb(type, s + h, s + size) === false) return;
      s += size;
    }
  }
  function mp4Track(u) {
    var v = new DataView(u.buffer, u.byteOffset, u.byteLength), found = null;
    function walk(s, e, tr) {
      mp4Boxes(u, s, e, function (t, a, b) {
        if (t === 'moov' || t === 'mdia' || t === 'minf' || t === 'stbl') walk(a, b, tr);
        else if (t === 'trak') { var x = {}; walk(a, b, x); if (x.hdlr === 'soun' && x.asc && !found) found = x; }
        else if (t === 'hdlr') tr.hdlr = str4(u, a + 8);
        else if (t === 'stsd') { var i = a + 8; mp4Boxes(u, i, b, function (st, sa, sb) { if (st === 'mp4a') ascFrom(sa + 28, sb, tr); return false; }); }
        else if (t === 'stsz') { var fixed = v.getUint32(a + 4), n = v.getUint32(a + 8); tr.sizes = new Uint32Array(n); for (var k = 0; k < n; k++) tr.sizes[k] = fixed || v.getUint32(a + 12 + k * 4); }
        else if (t === 'stco' || t === 'co64') { var c = v.getUint32(a + 4), o = new Float64Array(c); for (var j = 0; j < c; j++) o[j] = t === 'stco' ? v.getUint32(a + 8 + j * 4) : v.getUint32(a + 8 + j * 8) * 4294967296 + v.getUint32(a + 12 + j * 8); tr.chunks = o; }
        else if (t === 'stsc') { var m = v.getUint32(a + 4), r = []; for (var q = 0; q < m; q++) r.push([v.getUint32(a + 8 + q * 12), v.getUint32(a + 12 + q * 12)]); tr.stsc = r; }
      });
    }
    function ascFrom(s, e, tr) {
      mp4Boxes(u, s, e, function (t, a, b) {
        if (t !== 'esds') return;
        for (var i = a + 4; i < b - 2; i++) if (u[i] === 0x05) {
          var j = i + 1, len = 0, k = 0;
          do { len = (len << 7) | (u[j] & 0x7f); } while ((u[j++] & 0x80) && ++k < 4);
          tr.asc = u.subarray(j, j + len); return false;
        }
      });
    }
    walk(0, u.length, {});
    if (!found || !found.sizes || !found.chunks || !found.stsc) return null;
    /* محل هر بسته در فایل */
    var off = new Float64Array(found.sizes.length), idx = 0, st = found.stsc;
    for (var c = 0; c < found.chunks.length && idx < off.length; c++) {
      var per = 0; for (var r = 0; r < st.length; r++) if (st[r][0] <= c + 1) per = st[r][1];
      var p = found.chunks[c];
      for (var s2 = 0; s2 < per && idx < off.length; s2++) { off[idx] = p; p += found.sizes[idx]; idx++; }
    }
    /* تنظیمات AAC */
    var asc = found.asc, bit = 0;
    function rd(n) { var x = 0; for (var i = 0; i < n; i++, bit++) x = (x << 1) | ((asc[bit >> 3] >> (7 - (bit & 7))) & 1); return x; }
    var aot = rd(5); if (aot === 31) aot = 32 + rd(6);
    var fi = rd(4), rate; var RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
    if (fi === 15) { rate = rd(24); fi = RATES.indexOf(rate); } else rate = RATES[fi];
    var chc = rd(4);
    if (aot === 5 || aot === 29) { var ef = rd(4); if (ef === 15) rd(24); aot = rd(5); }
    if (fi < 0 || aot < 1 || aot > 4 || !chc) return null;
    return { off: off, sizes: found.sizes, prof: aot - 1, fi: fi, ch: chc, rate: rate };
  }
  function adts(u, tr, a, b) {
    var tot = 0, i; for (i = a; i < b; i++) tot += tr.sizes[i] + 7;
    var o = new Uint8Array(tot), p = 0;
    for (i = a; i < b; i++) {
      var sz = tr.sizes[i], L = sz + 7, s = tr.off[i];
      o[p] = 0xFF; o[p + 1] = 0xF1; o[p + 2] = (tr.prof << 6) | (tr.fi << 2) | (tr.ch >> 2);
      o[p + 3] = ((tr.ch & 3) << 6) | (L >> 11); o[p + 4] = (L >> 3) & 0xFF; o[p + 5] = ((L & 7) << 5) | 0x1F; o[p + 6] = 0xFC;
      o.set(u.subarray(s, s + sz), p + 7); p += L;
    }
    return o.buffer;
  }
  function liteMp4(u, onPct) {
    var tr = mp4Track(u); if (!tr) return null;
    var per = 1024 / tr.rate, n = tr.sizes.length, step = Math.round(SLICE_SEC / per), sl = [];
    for (var a = 0; a < n; a += step) sl.push([a, Math.min(n, a + step)]);
    var sink = Sink(n * per);
    return seq(sl, function (r, i) { onPct(i / sl.length); return sink.add(adts(u, tr, r[0], r[1]), (r[1] - r[0]) * per); }).then(sink.done);
  }

  /* --- MP3: برش روی مرز فریم‌ها --- */
  function liteMp3(u, onPct) {
    var BR = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]];
    var SR = [[44100, 48000, 32000], [22050, 24000, 16000], [11025, 12000, 8000]];
    var i = 0, frames = [];
    if (str4(u, 0).slice(0, 3) === 'ID3') i = 10 + ((u[6] & 0x7f) << 21 | (u[7] & 0x7f) << 14 | (u[8] & 0x7f) << 7 | (u[9] & 0x7f));
    while (i + 4 < u.length) {
      if (u[i] === 0xFF && (u[i + 1] & 0xE0) === 0xE0) {
        var ver = (u[i + 1] >> 3) & 3, lay = (u[i + 1] >> 1) & 3, bi = u[i + 2] >> 4, si = (u[i + 2] >> 2) & 3, pad = (u[i + 2] >> 1) & 1;
        if (ver !== 1 && lay === 1 && bi > 0 && bi < 15 && si < 3) {
          var v1 = ver === 3, sr = SR[v1 ? 0 : ver === 2 ? 1 : 2][si], br = BR[v1 ? 0 : 1][bi] * 1000;
          var len = Math.floor((v1 ? 144 : 72) * br / sr) + pad, spf = v1 ? 1152 : 576;
          if (len > 4) { frames.push([i, spf / sr]); i += len; continue; }
        }
      }
      i++;
    }
    if (frames.length < 10) return null;
    var sl = [], acc = 0, s0 = 0, total = 0;
    frames.forEach(function (f, k) { total += f[1]; acc += f[1]; if (acc >= SLICE_SEC) { sl.push([frames[s0][0], k + 1 < frames.length ? frames[k + 1][0] : u.length]); s0 = k + 1; acc = 0; } });
    if (s0 < frames.length) sl.push([frames[s0][0], u.length]);
    var sink = Sink(total);
    return seq(sl, function (r, k) { onPct(k / sl.length); return sink.add(u.slice(r[0], r[1]).buffer, 0); }).then(sink.done);
  }

  /* --- WAV: هر برش یک فایل WAV کوچک با همان سربرگ --- */
  function liteWav(u, onPct) {
    var v = new DataView(u.buffer, u.byteOffset, u.byteLength), p = 12, fmt = null, data = null;
    while (p + 8 <= u.length) { var id = str4(u, p), sz = v.getUint32(p + 4, true); if (id === 'fmt ') fmt = [p + 8, sz]; if (id === 'data') { data = [p + 8, Math.min(sz, u.length - p - 8)]; break; } p += 8 + sz + (sz & 1); }
    if (!fmt || !data) return null;
    var align = v.getUint16(fmt[0] + 12, true), bps = v.getUint32(fmt[0] + 8, true); if (!align || !bps) return null;
    var step = Math.floor(bps * SLICE_SEC / align) * align, sl = [];
    for (var a = 0; a < data[1]; a += step) sl.push([a, Math.min(data[1], a + step)]);
    var sink = Sink(data[1] / bps);
    return seq(sl, function (r, k) {
      onPct(k / sl.length);
      var n = r[1] - r[0], h = new Uint8Array(20 + fmt[1] + 8 + n), hv = new DataView(h.buffer);
      h.set([82, 73, 70, 70]); hv.setUint32(4, h.length - 8, true); h.set([87, 65, 86, 69, 102, 109, 116, 32], 8);
      hv.setUint32(16, fmt[1], true); h.set(u.subarray(fmt[0], fmt[0] + fmt[1]), 20);
      var q = 20 + fmt[1]; h.set([100, 97, 116, 97], q); hv.setUint32(q + 4, n, true); h.set(u.subarray(data[0] + r[0], data[0] + r[1]), q + 8);
      return sink.add(h.buffer, n / bps);
    }).then(sink.done);
  }

  /* --- OGG (Opus/Vorbis، مثل ویس تلگرام و واتساپ): برش روی مرز صفحه‌ها با تکرار سربرگ --- */
  function liteOgg(u, onPct) {
    var v = new DataView(u.buffer, u.byteOffset, u.byteLength), pages = [], p = 0;
    while (p + 27 <= u.length && str4(u, p) === 'OggS') {
      var ns = u[p + 26], body = 0, ends = 0;
      for (var k = 0; k < ns; k++) { body += u[p + 27 + k]; if (u[p + 27 + k] < 255) ends++; }
      var g = v.getUint32(p + 6, true) + v.getUint32(p + 10, true) * 4294967296;
      pages.push({ s: p, e: p + 27 + ns + body, g: g, ends: ends });
      p += 27 + ns + body;
    }
    if (pages.length < 4) return null;
    var first = u.subarray(pages[0].s + 27 + u[pages[0].s + 26], pages[0].e), opus = str4(first, 0) === 'Opus', need = opus ? 2 : 3;
    var rate = opus ? 48000 : v.getUint32(pages[0].s + 27 + u[pages[0].s + 26] + 12, true);
    var hp = 0, got = 0; while (hp < pages.length && got < need) got += pages[hp++].ends;
    if (got < need || hp >= pages.length) return null;
    var head = u.subarray(0, pages[hp - 1].e), sl = [], s0 = hp, g0 = 0;
    for (var i = hp; i < pages.length; i++) {
      if ((pages[i].g - g0) / rate >= SLICE_SEC || i === pages.length - 1) { sl.push([s0, i, g0, pages[i].g]); s0 = i + 1; g0 = pages[i].g; }
    }
    var sink = Sink(pages[pages.length - 1].g / rate);
    return seq(sl, function (r, k) {
      onPct(k / sl.length);
      var a = pages[r[0]].s, b = pages[r[1]].e, o = new Uint8Array(head.length + b - a);
      o.set(head); o.set(u.subarray(a, b), head.length);
      return sink.add(o.buffer, k === 0 ? 0 : (r[3] - r[2]) / rate);
    }).then(sink.done);
  }

  /* نوع فایل را از چند بایت اول تشخیص می‌دهد؛ اگر نوع ناشناخته بود null برمی‌گرداند */
  function liteDecode(f, onPct) {
    return f.arrayBuffer().then(function (ab) {
      var u = new Uint8Array(ab), h = str4(u, 0), r = null;
      if (str4(u, 4) === 'ftyp') r = liteMp4(u, onPct);
      else if (h === 'RIFF' && str4(u, 8) === 'WAVE') r = liteWav(u, onPct);
      else if (h === 'OggS') r = liteOgg(u, onPct);
      else if (h.slice(0, 3) === 'ID3' || (u[0] === 0xFF && (u[1] & 0xE0) === 0xE0)) r = liteMp3(u, onPct);
      return r;
    });
  }

  /* گوینده‌های هر تکه را جداگانه به کوچ (C) و مراجع (K) نگاشت می‌کند، سپس همه را با زمان درست کنار هم می‌گذارد */
  function merge(parts) {
    var words = [];
    parts.forEach(function (p) {
      var turns = CoachCore.buildTurns(p.data), ids = {};
      turns.forEach(function (t) { ids[t.s] = 1; });
      var coach = CoachCore.detectCoach(turns);
      if (Object.keys(ids).length === 1) {
        var q = 0, w = 0; turns.forEach(function (t) { q += (t.t.match(/[؟?]/g) || []).length; w += t.t.split(/\s+/).length; });
        coach = q / Math.max(w, 1) > 0.02 ? coach : null;
      }
      (p.data.words || []).forEach(function (x) {
        var y = {}; for (var k in x) y[k] = x[k];
        y.start = (x.start || 0) + p.offset; y.end = (x.end || 0) + p.offset;
        if (x.type === 'word') y.speaker_id = x.speaker_id === coach ? 'C' : 'K';
        words.push(y);
      });
      words.push({ type: 'spacing', text: ' ' });
    });
    return { words: words };
  }
  function runChunked() {
    status('info', T.preparing, 0);
    return liteDecode(file, function (p) { status('info', T.preparing + ' ' + num(Math.round(p * 100)) + '%', p * 100); }).catch(function () { return null; }).then(function (a) {
      /* نوع فایل برای برش شناخته نشد: کل فایل یک‌جا فرستاده می‌شود (بدون باز کردن در حافظه) */
      if (!a) return send(file, file.name, '');
      var d = a.d, rate = a.rate, step = CHUNK_SEC * rate, cuts = [0];
      while (d.length - cuts[cuts.length - 1] > step * 1.25) cuts.push(quietCut(d, rate, cuts[cuts.length - 1] + step));
      cuts.push(d.length);
      var total = cuts.length - 1, parts = [], i = 0;
      function next() {
        if (i >= total) return Promise.resolve(merge(parts));
        var a0 = cuts[i], a1 = cuts[i + 1], idx = i;
        var blob = wav(d.subarray(a0, a1), rate);
        var label = T.part + ' ' + num(idx + 1) + ' ' + T.of + ' ' + num(total);
        return send(blob, 'part' + (idx + 1) + '.wav', label).then(function (data) {
          parts.push({ data: data, offset: a0 / rate }); i++; return next();
        });
      }
      return next();
    });
  }

  $('goBtn').addEventListener('click', function () {
    var btn = this; btn.disabled = true; busy = true; leftPage = false; lockOn();
    $('resultCard').classList.add('hidden');
    var job = file.size > CHUNK_MB * 1048576
      ? runChunked().catch(function (e) { if (typeof e === 'string') throw e; throw T.errDecode; })
      : send(file, file.name, '');
    job.then(function (data) {
      raw = data; coachId = null; $('status').className = 'status'; render();
    }).catch(function (msg) {
      status('err', typeof msg === 'string' ? msg : T.errOther);
    }).then(function () { clearInterval(timer); btn.disabled = false; busy = false; lockOff(); });
  });

  function render() {
    result = CoachCore.process(raw, coachId);
    markDownloaded(false);
    coachId = result.coach;
    var low = [];
    result.rows.forEach(function (r) { r.low.forEach(function (l) { if (l.w.replace(/[.،؟!?,]/g, '').length > 1) low.push(l); }); });
    $('sDur').textContent = num(CoachCore.mmss(result.duration));
    $('sRows').textContent = num(result.rows.length);
    $('sLow').textContent = num(low.length);
    $('chips').innerHTML = low.map(function (l) { return '<span class="chip"><time>' + num(l.time) + '</time>' + esc(l.w) + '</span>'; }).join('');
    $('reviewBox').classList.toggle('hidden', !low.length);
    $('tbody').innerHTML = result.rows.map(function (r) {
      var txt = esc(r.text);
      r.low.forEach(function (l) {
        var w = esc(l.w.replace(/[.،؟!?,]+$/, ''));
        if (w.length > 1) txt = txt.replace(w, '<mark>' + w + '</mark>');
      });
      var role = r.role === 'کوچ' ? T.coach : T.client;
      return '<tr class="' + (r.role === 'کوچ' ? 'coach' : '') + '"><td class="t">' + num(r.time) + '</td><td class="r">' + role + '</td><td dir="rtl">' + txt + '</td></tr>';
    }).join('');
    $('resultCard').classList.remove('hidden');
    $('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('swapBtn').addEventListener('click', function () {
    if (!result) return;
    var other = result.speakers.filter(function (s) { return s !== coachId; })[0];
    if (other) { coachId = other; render(); }
  });

  /* ساخت فایل ورد؛ نوع فایل صریحاً docx اعلام می‌شود تا گوشی آن را با پسوند درست ذخیره کند */
  var DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  function makeDocx() {
    var bin = atob(window.TEMPLATE_B64), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    var name = [T.fileBase, $('coachIn').value.trim()].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]/g, '') + '.docx';
    return CoachCore.buildDocx(JSZip, u8, result.rows)
      .then(function (z) { return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: DOCX }); })
      .then(function (blob) { return { blob: new Blob([blob], { type: DOCX }), name: name }; });
  }
  $('dlBtn').addEventListener('click', function () {
    if (!result) return;
    makeDocx().then(function (f) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(f.blob); a.download = f.name; a.type = DOCX;
      document.body.appendChild(a); a.click();
      /* بعضی گوشی‌ها فایل را با تأخیر می‌خوانند؛ پیوند موقت تا دو دقیقه باز می‌ماند تا فایل ناقص ذخیره نشود */
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 120000);
      markDownloaded(true);
    }).catch(function (e) { alert(T.errDocx + ' ' + e.message); });
  });
  function canShareDocx() {
    try {
      var probe = new File([new Uint8Array(4)], 'a.docx', { type: DOCX });
      return !!(navigator.canShare && navigator.canShare({ files: [probe] }) && matchMedia('(pointer:coarse)').matches);
    } catch (e) { return false; }
  }
  /* در گوشی: ذخیره یا ارسال مستقیم فایل از منوی اشتراک‌گذاری خود گوشی */
  (function () {
    var btn = $('shareBtn');
    if (!canShareDocx()) return;
    btn.classList.remove('hidden');
    btn.addEventListener('click', function () {
      if (!result) return;
      makeDocx().then(function (f) {
        return navigator.share({ files: [new File([f.blob], f.name, { type: DOCX })], title: f.name }).then(function () { markDownloaded(true); });
      }).catch(function (e) { if (e && e.name !== 'AbortError') alert(T.errDocx + ' ' + (e.message || e)); });
    });
  })();
  /* ---------- بخش «تبدیل فایل قبلی به ورد» ----------
     فایلی که قبلاً از همین سایت گرفته شده ولی گوشی آن را بدون پسوند یا با پسوند اشتباه ذخیره کرده، دوباره به فایل ورد سالم تبدیل می‌شود.
     همه‌چیز داخل مرورگر انجام می‌شود؛ نه کلید لازم است و نه چیزی به جایی فرستاده می‌شود. */
  (function () {
    var inp = $('fixIn'); if (!inp) return;
    var fixed = null;
    function msg(kind, t) { var el = $('fixStatus'); el.className = 'status' + (t ? ' show ' + kind : ''); $('fixText').textContent = t || ''; $('fixBar').classList.add('hidden'); }
    function isZip(u) { return u.length > 4 && u[0] === 0x50 && u[1] === 0x4B && u[2] === 3 && u[3] === 4; }
    /* بعضی مرورگرهای داخلی فایل را به‌صورت متن base64 ذخیره می‌کنند */
    function fromText(u) {
      try {
        var s = new TextDecoder().decode(u).trim().replace(/^data:[^,]*;base64,/, '').replace(/\s+/g, '');
        if (!/^UEsDB/.test(s)) return null;
        var b = atob(s), o = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o;
      } catch (e) { return null; }
    }
    function inflate(data) {
      if (!window.DecompressionStream) return Promise.reject();
      var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter();
      w.write(data); w.close();
      return new Response(ds.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
    }
    /* فایل ناقص: سند اصلی (word/document.xml) از سربرگ‌های داخلی بیرون کشیده و روی قالب سالم گذاشته می‌شود */
    function recover(u) {
      var v = new DataView(u.buffer, u.byteOffset, u.byteLength), p = 0, hit = null;
      while (p + 30 <= u.length) {
        if (v.getUint32(p, true) !== 0x04034b50) { p++; continue; }
        var method = v.getUint16(p + 8, true), cs = v.getUint32(p + 18, true), nl = v.getUint16(p + 26, true), xl = v.getUint16(p + 28, true);
        var name = new TextDecoder().decode(u.subarray(p + 30, p + 30 + nl)), d0 = p + 30 + nl + xl;
        if (name === 'word/document.xml' && cs > 0 && d0 + cs <= u.length) { hit = { m: method, d: u.subarray(d0, d0 + cs) }; break; }
        p = cs > 0 ? d0 + cs : p + 4;
      }
      if (!hit) return Promise.reject('broken');
      return (hit.m === 0 ? Promise.resolve(hit.d) : inflate(hit.d)).then(function (x) {
        var xml = new TextDecoder().decode(x);
        if (!/<\/w:document>\s*$/.test(xml)) throw 'broken';
        var bin = atob(window.TEMPLATE_B64), t = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) t[i] = bin.charCodeAt(i);
        return JSZip.loadAsync(t).then(function (z) { z.file('word/document.xml', xml); return z; });
      }, function () { throw 'broken'; });
    }
    function outName(n) {
      var b = (n || '').replace(/\.[^.\s]{1,6}$/, '').replace(/[\\/:*?"<>|]/g, '').trim();
      if (!b || /^(download|blob|file|document|unknown)[\s\-_()\d]*$/i.test(b) || /^[0-9a-f\-]{20,}$/i.test(b)) b = T.fileBase;
      return b + '.docx';
    }
    inp.addEventListener('change', function () {
      var f = inp.files[0]; fixed = null; $('fixShare').classList.add('hidden'); msg('', '');
      $('fixDrop').classList.toggle('has', !!f);
      $('fixTitle').textContent = f ? f.name : T.fx_pick;
      $('fixBtn').disabled = !f;
    });
    $('fixBtn').addEventListener('click', function () {
      var f = inp.files[0]; if (!f) return;
      var btn = this; btn.disabled = true; msg('info', T.fx_working);
      f.arrayBuffer().then(function (ab) {
        var u = new Uint8Array(ab), note = '';
        if (!u.length) throw 'empty';
        if (!isZip(u)) { var t = fromText(u); if (!t) throw 'notword'; u = t; }
        return JSZip.loadAsync(u).then(function (z) {
          if (!z.file('word/document.xml')) throw 'notword';
          return z;
        }, function () { note = T.fx_recovered; return recover(u); }).then(function (z) {
          return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: DOCX });
        }).then(function (blob) { return { blob: new Blob([blob], { type: DOCX }), name: outName(f.name), note: note }; });
      }).then(function (r) {
        fixed = r;
        var a = document.createElement('a');
        a.href = URL.createObjectURL(r.blob); a.download = r.name; a.type = DOCX;
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 120000);
        msg('ok', T.fx_ok + ' «' + r.name + '»' + (r.note ? ' ' + r.note : ''));
        if (canShareDocx()) $('fixShare').classList.remove('hidden');
      }).catch(function (e) {
        msg('err', e === 'empty' ? T.fx_empty : e === 'notword' ? T.fx_notword : T.fx_broken);
      }).then(function () { btn.disabled = false; });
    });
    $('fixShare').addEventListener('click', function () {
      if (!fixed) return;
      navigator.share({ files: [new File([fixed.blob], fixed.name, { type: DOCX })], title: fixed.name })
        .catch(function (e) { if (e && e.name !== 'AbortError') msg('err', T.errDocx + ' ' + (e.message || e)); });
    });
  })();
  /* مرورگر داخلی تلگرام، اینستاگرام و مانند آن‌ها معمولاً فایل را درست ذخیره نمی‌کنند */
  (function () {
    var ua = navigator.userAgent || '';
    if (/Telegram|Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\/|; wv\)/i.test(ua)) $('iabWarn').classList.remove('hidden');
  })();
})();
