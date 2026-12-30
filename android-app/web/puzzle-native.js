/* Puzzle on the phone.
 *
 * This file is added to the copy of the app that goes inside the APK and is
 * never loaded by the site. It does two things the browser cannot do by itself:
 *
 *   - a backup the app exports becomes a real file, through Android's own
 *     "save to" picker, instead of a download the WebView would throw away
 *   - the hardware back button asks the app what it wants: close a popup,
 *     leave a page, or nothing left to do and the app may exit
 *
 * Nothing else in the app is touched.
 */
(function () {
  var C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) return;
  var Files = (C.Plugins && C.Plugins.PuzzleFiles) || null;

  /* ---- back button ---------------------------------------------------- */
  window.__pzBack = function () {
    try {
      var open = typeof layers === 'function' ? layers() : [];
      var page = typeof currentPage === 'function' ? currentPage() : null;
      if ((open && open.length) || (page && page !== 'watched')) {
        history.back();   /* the app's own handler closes the layer or goes home */
        return true;
      }
    } catch (e) {}
    return false;
  };

  /* ---- messages ------------------------------------------------------- */
  function say(msg) {
    try {
      var d = document.createElement('div');
      d.textContent = msg;
      d.style.cssText =
        'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483647;' +
        'background:#1d1b19;color:#f4e9d8;border:1px solid #6d6250;border-radius:12px;' +
        'padding:12px 16px;font:500 14px/1.35 system-ui,sans-serif;max-width:82vw;text-align:center';
      document.body.appendChild(d);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 4200);
    } catch (e) {}
  }

  /* ---- saving a file -------------------------------------------------- */
  var blobs = new Map();
  var makeURL = URL.createObjectURL.bind(URL);
  var dropURL = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = function (b) {
    var u = makeURL(b);
    try { blobs.set(u, b); } catch (e) {}
    return u;
  };
  URL.revokeObjectURL = function (u) {
    try { blobs.delete(u); } catch (e) {}
    return dropURL(u);
  };

  function toBase64(u8) {
    var out = '';
    var step = 0x8000;
    for (var i = 0; i < u8.length; i += step) {
      out += String.fromCharCode.apply(null, u8.subarray(i, i + step));
    }
    return btoa(out);
  }

  var busy = false;
  function save(blob, name) {
    if (!Files) { say('Saving needs the Puzzle app.'); return; }
    if (busy) { say('One save at a time.'); return; }
    busy = true;
    var token = null;
    Files.open({ filename: name, mime: blob.type || 'application/zip' })
      .then(function (opened) {
        token = opened && opened.token;
        if (!token) return null;                      /* the picker was dismissed */
        var step = 1024 * 1024;
        var chain = Promise.resolve();
        for (var off = 0; off < blob.size; off += step) {
          (function (o) {
            chain = chain.then(function () {
              return blob.slice(o, o + step).arrayBuffer().then(function (buf) {
                return Files.write({ token: token, data: toBase64(new Uint8Array(buf)) });
              });
            });
          })(off);
        }
        return chain.then(function () { return Files.close({ token: token }); })
          .then(function (done) {
            token = null;
            say(done && done.name ? 'Saved ' + done.name : 'Saved');
          });
      })
      .catch(function () {
        if (token) { Files.cancel({ token: token }).catch(function () {}); }
        say('That file could not be saved.');
      })
      .then(function () { busy = false; });
  }

  /* the app exports its backup through a link with a blob behind it */
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    try {
      var dl = this.getAttribute('download');
      var href = this.getAttribute('href') || '';
      if (dl && href.indexOf('blob:') === 0) {
        var b = blobs.get(href);
        if (b) { save(b, dl); return; }
        fetch(href).then(function (r) { return r.blob(); })
          .then(function (bb) { save(bb, dl); })
          .catch(function () { say('The backup could not be read.'); });
        return;
      }
    } catch (e) {}
    return click.apply(this, arguments);
  };

  /* a picture the app draws into the page: press and hold to save it */
  document.addEventListener('contextmenu', function (e) {
    var el = e.target;
    while (el && el.tagName !== 'IMG') el = el.parentElement;
    if (!el) return;
    var src = el.getAttribute('src') || '';
    if (src.indexOf('data:image/') !== 0) return;
    e.preventDefault();
    try {
      var head = src.slice(5, src.indexOf(';'));
      var bin = atob(src.slice(src.indexOf(',') + 1));
      var u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      save(new Blob([u8], { type: head || 'image/jpeg' }), 'puzzle-' + Date.now() + '.jpg');
    } catch (x) { say('That picture could not be saved.'); }
  }, true);
})();
