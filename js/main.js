/* main.js - boot sequence */
(function () {
  'use strict';
  var A = window.A;

  A.route('/loading', function () {
    if (!A.token) return { redirect: '#/login' };
    if (A.data) return { redirect: '#/home' };
    return {
      html: '<div class="spinner-page"><div class="spinner" aria-label="\u8F09\u5165\u4E2D"></div></div>',
      mount: function () {
        A.api('bootstrap').then(function () { A.go('#/home', true); }).catch(function (e) {
          document.getElementById('app').innerHTML = '<div class="page no-nav">' + A.empty('\uD83D\uDCE1', '\u7121\u6CD5\u8F09\u5165\u8CC7\u6599', e.message,
            '<button class="btn" onclick="location.reload()">\u91CD\u8A66</button> <button class="btn secondary" onclick="location.hash=\'#/setup\'">\u5F8C\u7AEF\u8A2D\u5B9A</button>') + '</div>';
        });
      }
    };
  });

  function boot() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(function () { });
    }
    var h = location.hash || '';
    var open = /^#\/(login|register|forgot|setup|join\/)/.test(h);
    if (!A.apiUrl()) { if (!/^#\/setup/.test(h)) history.replaceState(null, '', '#/setup'); A.render(); return; }
    if (!A.token) {
      if (/^#\/join\//.test(h)) { A.render(); return; }
      if (!open) history.replaceState(null, '', '#/login');
      A.render(); return;
    }
    A.loadCachedState();
    if (A.data) {
      if (!h || open && !/^#\/join\//.test(h)) history.replaceState(null, '', '#/home');
      A.render();
      A.refresh(true);
    } else {
      var target = h && !open ? h : '#/home';
      document.getElementById('app').innerHTML = '<div class="spinner-page"><div class="spinner" aria-label="\u8F09\u5165\u4E2D"></div></div>';
      A.api('bootstrap').then(function () {
        history.replaceState(null, '', target);
        A.render();
      }).catch(function (e) {
        if (e.code === 'UNAUTHORIZED') return;
        document.getElementById('app').innerHTML = '<div class="page no-nav">' + A.empty('\uD83D\uDCE1', '\u7121\u6CD5\u8F09\u5165\u8CC7\u6599', e.message,
          '<button class="btn" onclick="location.reload()">\u91CD\u8A66</button>') + '</div>';
      });
    }
  }

  // Refresh when the app comes back to the foreground (iOS keeps home-screen apps suspended).
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && A.token && Date.now() - A.lastSync > 30000) A.refresh(true);
  });
  window.addEventListener('online', function () { if (A.token) A.refresh(true); });
  window.addEventListener('offline', function () { A.setOffline(true); });

  boot();
})();
