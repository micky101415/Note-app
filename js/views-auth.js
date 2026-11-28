/* views-auth.js - API setup, login, register, password reset */
(function () {
  'use strict';
  var A = window.A, esc = A.esc;

  function brand(sub) {
    return '<div class="brand"><img src="icons/icon-192.png" alt=""><h1>\u5206\u5E33</h1><p>' + esc(sub || '\u591A\u4EBA\u5206\u5E33\u8207\u5171\u540C\u652F\u51FA\u7BA1\u7406') + '</p></div>';
  }

  function afterLogin(d) {
    A.token = d.token;
    A.LS.set('token', d.token);
    var pending = A.LS.get('pending_join', null);
    if (pending) { A.LS.del('pending_join'); A.go('#/join/' + pending, true); }
    else A.go('#/home', true);
  }

  // ---------------------------------------------------- setup (API URL)
  A.route('/setup', function () {
    return {
      html: '<div class="auth">' + brand('\u7B2C\u4E00\u6B21\u4F7F\u7528\uFF1A\u9023\u63A5\u4F60\u7684\u5F8C\u7AEF') +
        '<div class="field"><label for="api">Apps Script \u7DB2\u9801\u61C9\u7528\u7A0B\u5F0F\u7DB2\u5740</label>' +
        '<input id="api" class="input" type="url" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="https://script.google.com/macros/s/.../exec" value="' + esc(A.apiUrl()) + '">' +
        '<p class="hint">\u90E8\u7F72 Apps Script \u5F8C\u53D6\u5F97\u7684\u7DB2\u5740\uFF0C\u7D50\u5C3E\u662F /exec\u3002\u8A2D\u5B9A\u4E00\u6B21\u5373\u53EF\uFF0C\u6703\u4FDD\u5B58\u5728\u9019\u652F\u624B\u6A5F\u3002</p></div>' +
        '<button class="btn block" id="save">\u9023\u7DDA\u4E26\u5132\u5B58</button></div>',
      mount: function (root) {
        root.querySelector('#save').onclick = function () {
          var btn = this;
          var url = root.querySelector('#api').value.trim();
          if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(url)) { A.toast('\u7DB2\u5740\u683C\u5F0F\u4E0D\u6B63\u78BA\uFF0C\u61C9\u8A72\u662F https://script.google.com/... \u958B\u982D', true); return; }
          A.LS.set('api_url', url);
          A.busy(btn, function () {
            return A.api('ping').then(function () { A.toast('\u9023\u7DDA\u6210\u529F'); A.go(A.token ? '#/home' : '#/login', true); });
          });
        };
      }
    };
  });

  // ---------------------------------------------------- login
  A.route('/login', function () {
    if (!A.apiUrl()) return { redirect: '#/setup' };
    return {
      html: '<div class="auth">' + brand() +
        '<form id="f" novalidate>' +
        '<div class="field"><label for="email">E-mail</label><input id="email" class="input" type="email" autocomplete="username" autocapitalize="off" required></div>' +
        '<div class="field"><label for="pw">\u5BC6\u78BC</label><input id="pw" class="input" type="password" autocomplete="current-password" required></div>' +
        '<p class="err-text hidden" id="err"></p>' +
        '<button class="btn block" type="submit" id="go">\u767B\u5165</button></form>' +
        '<div class="row mt16" style="justify-content:space-between"><a href="#/forgot">\u5FD8\u8A18\u5BC6\u78BC\uFF1F</a><a href="#/register">\u5EFA\u7ACB\u65B0\u5E33\u865F</a></div>' +
        '<p class="center mt24"><a class="small muted" href="#/setup">\u5F8C\u7AEF\u8A2D\u5B9A</a></p></div>',
      mount: function (root) {
        var f = root.querySelector('#f');
        f.onsubmit = function (e) {
          e.preventDefault();
          var email = root.querySelector('#email').value.trim(), pw = root.querySelector('#pw').value;
          var err = root.querySelector('#err');
          err.classList.add('hidden');
          if (!email || !pw) { err.textContent = '\u8ACB\u8F38\u5165 E-mail \u548C\u5BC6\u78BC'; err.classList.remove('hidden'); return; }
          A.busy(root.querySelector('#go'), function () {
            return A.api('auth.login', { email: email, password: pw }).then(afterLogin).catch(function (x) {
              err.textContent = x.message; err.classList.remove('hidden'); x.handled = true; throw x;
            });
          });
        };
      }
    };
  });

  // ---------------------------------------------------- register
  A.route('/register', function () {
    if (!A.apiUrl()) return { redirect: '#/setup' };
    return {
      html: '<div class="auth">' + A.topbar('\u5EFA\u7ACB\u5E33\u865F') +
        '<form id="f" novalidate>' +
        '<div class="field"><label for="name">\u986F\u793A\u540D\u7A31</label><input id="name" class="input" maxlength="40" autocomplete="nickname" required><p class="err-text hidden" data-e="name"></p></div>' +
        '<div class="field"><label for="email">E-mail</label><input id="email" class="input" type="email" autocomplete="email" autocapitalize="off" required><p class="err-text hidden" data-e="email"></p></div>' +
        '<div class="field"><label for="pw">\u5BC6\u78BC</label><input id="pw" class="input" type="password" autocomplete="new-password" required><p class="hint">\u81F3\u5C11 10 \u500B\u5B57\uFF0C\u9700\u5305\u542B\u82F1\u6587\u5B57\u6BCD\u548C\u6578\u5B57</p><p class="err-text hidden" data-e="pw"></p></div>' +
        '<div class="field"><label for="pw2">\u78BA\u8A8D\u5BC6\u78BC</label><input id="pw2" class="input" type="password" autocomplete="new-password" required><p class="err-text hidden" data-e="pw2"></p></div>' +
        '<div class="field"><label for="cur">\u9810\u8A2D\u8CA8\u5E63</label><select id="cur" class="input">' + A.curOptions('TWD') + '</select></div>' +
        '<label class="check"><input type="checkbox" id="terms"><span>\u6211\u5DF2\u95B1\u8B80\u4E26\u540C\u610F\u670D\u52D9\u689D\u6B3E\u53CA\u96B1\u79C1\u6B0A\u653F\u7B56\uFF08\u8CC7\u6599\u5B58\u653E\u5728\u4F60\u5011\u81EA\u5DF1\u7684 Google \u8A66\u7B97\u8868\uFF0C\u53EA\u6709\u6709\u6B0A\u9650\u7684\u6210\u54E1\u770B\u5F97\u5230\uFF09</span></label>' +
        '<p class="err-text hidden" data-e="terms"></p><p class="err-text hidden" id="err"></p>' +
        '<button class="btn block mt16" type="submit" id="go">\u8A3B\u518A</button></form></div>',
      mount: function (root) {
        var $ = function (s) { return root.querySelector(s); };
        function showErr(k, msg) { var el = root.querySelector('[data-e="' + k + '"]'); el.textContent = msg; el.classList.remove('hidden'); }
        $('#f').onsubmit = function (e) {
          e.preventDefault();
          root.querySelectorAll('.err-text').forEach(function (x) { x.classList.add('hidden'); });
          var name = $('#name').value.trim(), email = $('#email').value.trim(), pw = $('#pw').value, pw2 = $('#pw2').value;
          var bad = false;
          if (!name) { showErr('name', '\u8ACB\u8F38\u5165\u986F\u793A\u540D\u7A31'); bad = true; }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { showErr('email', 'E-mail \u683C\u5F0F\u4E0D\u6B63\u78BA'); bad = true; }
          if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) { showErr('pw', A.MSG.WEAK_PASSWORD); bad = true; }
          if (pw !== pw2) { showErr('pw2', '\u5169\u6B21\u8F38\u5165\u7684\u5BC6\u78BC\u4E0D\u4E00\u6A23'); bad = true; }
          if (!$('#terms').checked) { showErr('terms', A.MSG.TERMS_REQUIRED); bad = true; }
          if (bad) return;
          A.busy($('#go'), function () {
            return A.api('auth.register', { name: name, email: email, password: pw, currency: $('#cur').value, terms: true }).then(function (d) {
              A.toast('\u8A3B\u518A\u6210\u529F\uFF0C\u6B61\u8FCE\uFF01'); afterLogin(d);
            }).catch(function (x) { var el = $('#err'); el.textContent = x.message; el.classList.remove('hidden'); x.handled = true; throw x; });
          });
        };
      }
    };
  });

  // ---------------------------------------------------- forgot / reset
  A.route('/forgot', function () {
    return {
      html: '<div class="auth">' + A.topbar('\u5FD8\u8A18\u5BC6\u78BC') +
        '<div id="step1"><div class="field"><label for="email">\u8A3B\u518A\u6642\u7684 E-mail</label><input id="email" class="input" type="email" autocapitalize="off" autocomplete="email"></div>' +
        '<button class="btn block" id="send">\u5BC4\u9001\u9A57\u8B49\u78BC</button><p class="hint">\u5982\u679C\u9019\u500B E-mail \u6709\u8A3B\u518A\uFF0C\u4F60\u6703\u6536\u5230 6 \u4F4D\u6578\u9A57\u8B49\u78BC\uFF0815 \u5206\u9418\u5167\u6709\u6548\uFF09\u3002</p></div>' +
        '<div id="step2" class="hidden"><div class="field"><label for="code">\u9A57\u8B49\u78BC</label><input id="code" class="input" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></div>' +
        '<div class="field"><label for="pw">\u65B0\u5BC6\u78BC</label><input id="pw" class="input" type="password" autocomplete="new-password"><p class="hint">\u81F3\u5C11 10 \u500B\u5B57\uFF0C\u9700\u5305\u542B\u82F1\u6587\u5B57\u6BCD\u548C\u6578\u5B57</p></div>' +
        '<button class="btn block" id="reset">\u8A2D\u5B9A\u65B0\u5BC6\u78BC</button><p class="hint">\u8A2D\u5B9A\u5F8C\uFF0C\u5176\u4ED6\u88DD\u7F6E\u4E0A\u7684\u767B\u5165\u6703\u88AB\u767B\u51FA\u3002</p></div></div>',
      mount: function (root) {
        var $ = function (s) { return root.querySelector(s); };
        $('#send').onclick = function () {
          var email = $('#email').value.trim();
          if (!email) { A.toast('\u8ACB\u8F38\u5165 E-mail', true); return; }
          A.busy(this, function () {
            return A.api('auth.forgot', { email: email }).then(function () {
              A.toast('\u5982\u679C\u5E33\u865F\u5B58\u5728\uFF0C\u9A57\u8B49\u78BC\u5DF2\u5BC4\u51FA');
              $('#step1').classList.add('hidden'); $('#step2').classList.remove('hidden');
            });
          });
        };
        $('#reset').onclick = function () {
          var pw = $('#pw').value;
          if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) { A.toast(A.MSG.WEAK_PASSWORD, true); return; }
          A.busy(this, function () {
            return A.api('auth.reset', { email: $('#email').value.trim(), code: $('#code').value.trim(), password: pw }).then(function (d) {
              A.toast('\u5BC6\u78BC\u5DF2\u66F4\u65B0'); afterLogin(d);
            });
          });
        };
      }
    };
  });

  // ---------------------------------------------------- join via invite link
  A.route('/join/:code', function (p) {
    if (!A.token) { A.LS.set('pending_join', p.code); return { redirect: '#/login' }; }
    return {
      html: A.topbar('\u52A0\u5165\u7FA4\u7D44') + '<div id="box" class="card"><div class="spinner-page" style="min-height:120px"><div class="spinner"></div></div></div>',
      mount: function (root) {
        var box = root.querySelector('#box');
        A.api('group.linkPreview', { code: p.code }).then(function (d) {
          var g = d.group;
          if (d.already) { A.go('#/groups/' + g.id, true); return; }
          box.innerHTML = '<div class="hero"><div class="group-ico" style="margin:0 auto 10px;width:64px;height:64px;font-size:30px">' + A.gtype(g.type).icon + '</div>' +
            '<div class="t">' + esc(g.name) + '</div><div class="muted small">' + g.members + ' \u4F4D\u6210\u54E1</div></div>' +
            '<button class="btn block" id="join">\u52A0\u5165\u9019\u500B\u7FA4\u7D44</button>';
          box.querySelector('#join').onclick = function () {
            A.busy(this, function () {
              return A.api('group.linkJoin', { code: p.code }).then(function (r) { A.toast('\u5DF2\u52A0\u5165\u7FA4\u7D44'); A.go('#/groups/' + r.id, true); });
            });
          };
        }).catch(function (e) {
          box.innerHTML = A.empty('\uD83D\uDD17', '\u7121\u6CD5\u52A0\u5165', e.message, '<button class="btn" data-go="#/home">\u56DE\u9996\u9801</button>');
        });
      }
    };
  });
})();
