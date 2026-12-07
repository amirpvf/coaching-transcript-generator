/* هسته‌ی پردازش: از خروجی ایلون‌لبز تا ردیف‌های جدول و فایل ورد */
(function (root) {
  var ZW = '‌';
  var FA = '؀-ۿ';
  var LET = 'ء-يپچژکگیًٌٍَُِّْ'; // فقط حروف (نه علامت‌هایی مثل «،» و «؟»)
  var NB = '(?<![' + LET + '])';   // ابتدای کلمه‌ی فارسی
  var NA = '(?![' + LET + '])';    // انتهای کلمه‌ی فارسی
  var NBZ = '(?<![' + LET + ZW + '])'; // ابتدای کلمه (بعد از نیم‌فاصله، مثل «بی‌میلی»، ابتدای کلمه نیست)
  /* کلمه‌هایی که با «می» شروع می‌شوند ولی فعل نیستند */
  var NOTVERB = /^(میل|میلی|میون|میان|میز|میزان|میوه|میدان|میخ|میهن|میهمان|میراث|میلیون|میلیارد|میگو|میمون|میکروفون|میکرو|مینا|میترا|میلاد|میثم|میثاق|میرزا)(ها|های|ی|یه|ه|ای|مون|تون|شون|ش|م|ت|و|ام|ات|اش)?$/;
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
    t = t.replace(new RegExp(NBZ + '(ن?می)(?![' + ZW + '\\s])([' + LET + ']{2,})', 'g'), function (m, p, rest) {
      if ('اآ'.indexOf(rest[0]) >= 0) return m;
      if (!p.indexOf('می') && NOTVERB.test(m)) return m;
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

/* صفحه‌ی «تبدیل فایل قبلی به Word» — مستقل از صفحه‌ی اصلی. متن‌ها از window.T می‌آیند. */
(function () {
  var T = window.T;
  var $ = function (id) { return document.getElementById(id); };
  function store(op, k, v) { try { if (op === 'get') return localStorage.getItem(k); if (op === 'set') localStorage.setItem(k, v); } catch (e) { return null; } }
  var th = store('get', 'theme'); if (th) document.documentElement.setAttribute('data-theme', th);
  $('themeBtn').addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme');
    var dark = cur ? cur === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    var next = dark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next); store('set', 'theme', next);
  });
  var DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function canShareDocx() {
    try {
      var probe = new File([new Uint8Array(4)], 'a.docx', { type: DOCX });
      return !!(navigator.canShare && navigator.canShare({ files: [probe] }) && matchMedia('(pointer:coarse)').matches);
    } catch (e) { return false; }
  }
  (function () {
    var ua = navigator.userAgent || '';
    if (/Telegram|Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\/|; wv\)/i.test(ua)) $('iabWarn').classList.remove('hidden');
  })();
  /* ---------- تبدیل فایل قبلی به Word ----------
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
      var b = (n || '').replace(/\.(docx?|zip|bin|txt|html?|mhtml?|webarchive|dat|tmp)$/i, '').replace(/\.[^.\s]{1,6}$/, '').replace(/[\\/:*?"<>|]/g, '').trim();
      if (!b || /^(download|blob|file|document|unknown)[\s\-_()\d]*$/i.test(b) || /^[0-9a-f\-]{20,}$/i.test(b)) b = T.fileBase;
      return b + '.docx';
    }
    inp.addEventListener('change', function () {
      var f = inp.files[0]; fixed = null; msg('', '');
      ['fixShare', 'fixDl', 'fixGoMain', 'iosHint'].forEach(function (id) { $(id).classList.add('hidden'); });
      $('fixDrop').classList.toggle('has', !!f);
      $('fixTitle').textContent = f ? f.name : T.fx_pick;
      $('fixBtn').disabled = !f;
    });
    /* ---- پیدا کردن متن جلسه در هر نوع فایلی که مرورگر ساخته باشد ---- */
    function indexOf(u, sig, from) {
      outer: for (var i = from || 0; i <= u.length - sig.length; i++) {
        for (var j = 0; j < sig.length; j++) if (u[i + j] !== sig[j]) continue outer;
        return i;
      }
      return -1;
    }
    function lastIndexOf(u, sig) {
      outer: for (var i = u.length - sig.length; i >= 0; i--) {
        for (var j = 0; j < sig.length; j++) if (u[i + j] !== sig[j]) continue outer;
        return i;
      }
      return -1;
    }
    /* فایل Word که داخل فایل دیگری (مثل webarchive سافاری) گذاشته شده */
    function embeddedZip(u) {
      var s = indexOf(u, [0x50, 0x4B, 3, 4], 0); if (s < 0) return null;
      var e = lastIndexOf(u, [0x50, 0x4B, 5, 6]);
      if (e > s && e + 22 <= u.length) { var cl = u[e + 20] | (u[e + 21] << 8); return u.subarray(s, Math.min(u.length, e + 22 + cl)); }
      return u.subarray(s);
    }
    function b64(s) { var b = atob(s), o = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
    /* متن کدشده (base64) فایل Word، مثلاً در صفحه‌ی ذخیره‌شده‌ی mhtml */
    function base64Zip(text) {
      var m = text.match(/UEsDB[A-Za-z0-9+\/=\r\n]{200,}/); if (!m) return null;
      try { return b64(m[0].replace(/\s+/g, '')); } catch (e) { return null; }
    }
    /* صفحه‌ی ذخیره‌شده با کدگذاری quoted-printable (فرمت mhtml کروم) */
    function unQP(text) {
      var bin = text.replace(/=\r?\n/g, ''), out = [];
      for (var i = 0; i < bin.length; i++) {
        var c = bin.charCodeAt(i);
        if (bin[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(bin.substr(i + 1, 2))) { out.push(parseInt(bin.substr(i + 1, 2), 16)); i += 2; }
        else out.push(c & 0xFF);
      }
      return new TextDecoder().decode(new Uint8Array(out));
    }
    var FADIG = '۰۱۲۳۴۵۶۷۸۹';
    function latin(s) { return s.replace(/[۰-۹]/g, function (d) { return FADIG.indexOf(d); }); }
    /* جدول متن جلسه که سایت نشان داده بود، از داخل صفحه‌ی ذخیره‌شده (webarchive، html، mhtml) */
    function rowsFromPage(text) {
      /* صفحه‌ی mhtml کروم با quoted-printable کد شده؛ اول نسخه‌ی بازشده امتحان می‌شود */
      var tries = /quoted-printable/i.test(text) ? [unQP(text), text] : [text];
      for (var k = 0; k < tries.length; k++) {
        var t = tries[k], i = t.indexOf('id="tbody"');
        if (i < 0) continue;
        var e = t.indexOf('</tbody>', i); if (e < 0) continue;
        var html = '<table><tbody>' + t.slice(t.indexOf('>', i) + 1, e) + '</tbody></table>';
        var doc = new DOMParser().parseFromString(html, 'text/html'), rows = [];
        doc.querySelectorAll('tr').forEach(function (tr) {
          var td = tr.querySelectorAll('td'); if (td.length < 3) return;
          var time = latin(td[0].textContent.trim()), who = td[1].textContent.trim(), txt = td[2].textContent.replace(/\s+/g, ' ').trim();
          if (!/^\d{1,2}(:\d{2}){1,2}$/.test(time) || !txt) return;
          var role = /^(کوچ|coach)$/i.test(who) ? 'کوچ' : /^(مراجع|client)$/i.test(who) ? 'مراجع' : who;
          rows.push({ time: time, role: role, text: txt });
        });
        if (rows.length) return rows;
      }
      /* هر جدول دیگری که ستون اولش زمان است: پیش‌نمایش Word در آیفون (Quick Look)، خروجی HTML خود Word، Google Docs و مانند آن‌ها */
      for (var q = 0; q < tries.length; q++) {
        var tt = tries[q], a0 = tt.indexOf('<table'), a1 = tt.lastIndexOf('</table>');
        if (a0 < 0 || a1 < a0) continue;
        var dd = new DOMParser().parseFromString('<!doctype html><meta charset="utf-8">' + tt.slice(a0, a1 + 8), 'text/html'), out = [];
        dd.querySelectorAll('tr').forEach(function (tr) {
          var td = tr.querySelectorAll(':scope > td, :scope > th'); if (td.length < 3) return;
          var cell = function (c) {
            var ps = c.querySelectorAll('p');
            var s = ps.length ? Array.prototype.map.call(ps, function (p) { return p.textContent; }).join(' ') : c.textContent;
            return s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
          };
          var time = latin(cell(td[0])), who = cell(td[1]), txt = cell(td[2]);
          if (!/^\d{1,2}(:\d{2}){1,2}$/.test(time) || !txt) return;
          var role = /^(کوچ|coach)$/i.test(who) ? 'کوچ' : /^(مراجع|client)$/i.test(who) ? 'مراجع' : who;
          out.push({ time: time, role: role, text: txt });
        });
        if (out.length) return out;
      }
      return null;
    }
    function templateBytes() { return b64(window.TEMPLATE_B64); }
    function fromZipBytes(z) {
      return JSZip.loadAsync(z).then(function (zip) {
        if (!zip.file('word/document.xml')) throw 'notword';
        return { zip: zip, note: '' };
      }, function () { return recover(z).then(function (zip) { return { zip: zip, note: T.fx_recovered }; }); });
    }
    /* فایل صوتی یا ویدیویی (اشتباهی به این صفحه آمده) */
    function isAudio(u, f) {
      if (f && /^(audio|video)\//.test(f.type || '')) return true;
      if (f && /\.(m4a|mp3|ogg|oga|opus|wav|aac|amr|flac|wma|webm|mp4|mov|3gp)$/i.test(f.name || '')) return true;
      var h = String.fromCharCode.apply(null, u.subarray(0, 12));
      return h.slice(4, 8) === 'ftyp' || h.slice(0, 3) === 'ID3' || h.slice(0, 4) === 'OggS' || h.slice(0, 4) === 'fLaC' ||
        (h.slice(0, 4) === 'RIFF' && h.slice(8, 12) === 'WAVE') || h.slice(0, 5) === '#!AMR' ||
        (u[0] === 0x1A && u[1] === 0x45 && u[2] === 0xDF && u[3] === 0xA3) || (u[0] === 0xFF && (u[1] & 0xE0) === 0xE0);
    }
    function toDocx(u, f) {
      if (!u.length) return Promise.reject('empty');
      if (isAudio(u, f)) return Promise.reject('audio');
      if (isZip(u)) return fromZipBytes(u);
      var emb = embeddedZip(u);
      var viaZip = emb ? fromZipBytes(emb) : Promise.reject('notword');
      return viaZip.catch(function () {
        var text = new TextDecoder().decode(u);
        var z64 = fromText(u) || base64Zip(text);
        if (z64) return fromZipBytes(z64);
        var rows = rowsFromPage(text);
        if (!rows) throw 'notword';
        return CoachCore.buildDocx(JSZip, templateBytes(), rows).then(function (zip) { return { zip: zip, note: T.fx_page }; });
      });
    }
    $('fixBtn').addEventListener('click', function () {
      var f = inp.files[0]; if (!f) return;
      var btn = this; btn.disabled = true; msg('info', T.fx_working);
      f.arrayBuffer().then(function (ab) { return toDocx(new Uint8Array(ab), f); }).then(function (r) {
        return r.zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: DOCX })
          .then(function (blob) { return { blob: new Blob([blob], { type: DOCX }), name: outName(f.name), note: r.note }; });
      }).then(function (r) {
        fixed = r;
        /* آیفون دانلودی را که با تأخیر شروع شود قبول نمی‌کند؛ آنجا کاربر خودش دکمه‌ی دانلود را می‌زند */
        if (!IOS) saveLink(r);
        msg('ok', (IOS ? T.fx_ready : T.fx_ok) + ' «' + r.name + '»' + (r.note ? ' ' + r.note : ''));
        $('fixDl').classList.remove('hidden');
        if (IOS) $('iosHint').classList.remove('hidden');
        if (canShareDocx()) $('fixShare').classList.remove('hidden');
      }).catch(function (e) {
        msg('err', e === 'empty' ? T.fx_empty : e === 'broken' ? T.fx_broken : e === 'audio' ? T.fx_audio : T.fx_notword);
        if (e === 'audio') $('fixGoMain').classList.remove('hidden');
      }).then(function () { btn.disabled = false; });
    });
    function saveLink(r) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(r.blob); a.download = r.name; a.type = DOCX;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 120000);
    }
    function shareFile(r, fallback) {
      navigator.share({ files: [new File([r.blob], r.name, { type: DOCX })], title: r.name })
        .catch(function (e) { if (e && e.name === 'AbortError') return; if (fallback) saveLink(r); else msg('err', T.errDocx + ' ' + (e.message || e)); });
    }
    $('fixDl').addEventListener('click', function () { if (!fixed) return; if (IOS && canShareDocx()) shareFile(fixed, true); else saveLink(fixed); });
    $('fixShare').addEventListener('click', function () { if (fixed) shareFile(fixed, false); });
  })();
})();
