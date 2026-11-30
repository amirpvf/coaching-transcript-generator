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
})();
