/* core.js - state, API client, helpers, UI primitives, router */
(function () {
  'use strict';
  var S = window.SplitEngine;
  var A = window.A = {
    data: null, token: null, routes: [], acts: {}, view: null, offline: false, lastSync: 0, dirty: false
  };

  // ------------------------------------------------------------ storage
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem('sa_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('sa_' + k, JSON.stringify(v)); } catch (e) { /* storage full or private mode */ } },
    del: function (k) { try { localStorage.removeItem('sa_' + k); } catch (e) { } }
  };
  A.LS = LS;
  A.apiUrl = function () { return LS.get('api_url', '') || (window.APP_CONFIG && window.APP_CONFIG.API_URL) || ''; };
  A.token = LS.get('token', null);

  // ------------------------------------------------------------ errors
  var MSG = {
    NETWORK: '\u7DB2\u8DEF\u9023\u7DDA\u5931\u6557\uFF0C\u8ACB\u78BA\u8A8D\u7DB2\u8DEF\u5F8C\u518D\u8A66\u4E00\u6B21',
    BAD_RESPONSE: '\u4F3A\u670D\u5668\u56DE\u61C9\u7570\u5E38\uFF0C\u8ACB\u7A0D\u5F8C\u518D\u8A66',
    SERVER_ERROR: '\u4F3A\u670D\u5668\u767C\u751F\u932F\u8AA4\uFF0C\u8ACB\u7A0D\u5F8C\u518D\u8A66',
    BUSY: '\u7CFB\u7D71\u5FD9\u788C\u4E2D\uFF0C\u8ACB\u7A0D\u5F8C\u518D\u8A66',
    NOT_SET_UP: '\u5F8C\u7AEF\u5C1A\u672A\u521D\u59CB\u5316\uFF0C\u8ACB\u5148\u5728 Apps Script \u57F7\u884C setup',
    UNKNOWN_ACTION: '\u5F8C\u7AEF\u7248\u672C\u4E0D\u7B26\uFF0C\u8ACB\u91CD\u65B0\u90E8\u7F72 Apps Script',
    UNAUTHORIZED: '\u767B\u5165\u5DF2\u904E\u671F\uFF0C\u8ACB\u91CD\u65B0\u767B\u5165',
    INVALID_CREDENTIALS: 'E-mail \u6216\u5BC6\u78BC\u4E0D\u6B63\u78BA',
    TOO_MANY_ATTEMPTS: '\u5617\u8A66\u6B21\u6578\u904E\u591A\uFF0C\u8ACB 15 \u5206\u9418\u5F8C\u518D\u8A66',
    WEAK_PASSWORD: '\u5BC6\u78BC\u81F3\u5C11 10 \u500B\u5B57\uFF0C\u4E14\u9700\u540C\u6642\u5305\u542B\u82F1\u6587\u5B57\u6BCD\u548C\u6578\u5B57',
    EMAIL_TAKEN: '\u9019\u500B E-mail \u5DF2\u7D93\u8A3B\u518A\u904E\u4E86',
    INVALID_EMAIL: 'E-mail \u683C\u5F0F\u4E0D\u6B63\u78BA',
    INVALID_NAME: '\u8ACB\u8F38\u5165\u540D\u7A31',
    TERMS_REQUIRED: '\u8ACB\u5148\u540C\u610F\u670D\u52D9\u689D\u6B3E\u53CA\u96B1\u79C1\u6B0A\u653F\u7B56',
    RESET_CODE_INVALID: '\u9A57\u8B49\u78BC\u932F\u8AA4\u6216\u5DF2\u904E\u671F',
    CANNOT_ADD_SELF: '\u4E0D\u80FD\u52A0\u81EA\u5DF1\u70BA\u597D\u53CB',
    ALREADY_FRIENDS: '\u4F60\u5011\u5DF2\u7D93\u662F\u597D\u53CB\u4E86',
    FRIEND_UNAVAILABLE: '\u76EE\u524D\u7121\u6CD5\u5C0D\u9019\u4F4D\u4F7F\u7528\u8005\u9001\u51FA\u9080\u8ACB',
    NOT_FRIEND: '\u5C0D\u65B9\u9084\u4E0D\u662F\u4F60\u7684\u597D\u53CB',
    NOT_FOUND: '\u627E\u4E0D\u5230\u8CC7\u6599\uFF0C\u53EF\u80FD\u5DF2\u88AB\u522A\u9664\u6216\u4F60\u6C92\u6709\u6B0A\u9650',
    FORBIDDEN: '\u4F60\u6C92\u6709\u6B0A\u9650\u57F7\u884C\u9019\u500B\u64CD\u4F5C',
    GROUP_ARCHIVED: '\u7FA4\u7D44\u5DF2\u5C01\u5B58\uFF0C\u7121\u6CD5\u65B0\u589E\u6216\u4FEE\u6539\u652F\u51FA',
    CURRENCY_LOCKED: '\u7FA4\u7D44\u5DF2\u6709\u652F\u51FA\u6216\u9084\u6B3E\u7D00\u9304\uFF0C\u4E0D\u80FD\u66F4\u6539\u9810\u8A2D\u5E63\u5225',
    UNSETTLED_BALANCE: '\u9084\u6709\u672A\u7D50\u6E05\u7684\u91D1\u984D',
    USE_LEAVE: '\u8981\u96E2\u958B\u7FA4\u7D44\u8ACB\u4F7F\u7528\u300C\u96E2\u958B\u7FA4\u7D44\u300D',
    LAST_ADMIN: '\u7FA4\u7D44\u81F3\u5C11\u8981\u4FDD\u7559\u4E00\u4F4D\u7BA1\u7406\u8005',
    INVITE_INVALID: '\u9080\u8ACB\u9023\u7D50\u7121\u6548\u3001\u5DF2\u904E\u671F\u6216\u5DF2\u9054\u4F7F\u7528\u4E0A\u9650',
    INVALID_DESCRIPTION: '\u8ACB\u8F38\u5165\u652F\u51FA\u540D\u7A31',
    INVALID_CURRENCY: '\u5E63\u5225\u4E0D\u6B63\u78BA',
    INVALID_AMOUNT: '\u91D1\u984D\u5FC5\u9808\u5927\u65BC 0',
    INVALID_DATE: '\u65E5\u671F\u4E0D\u6B63\u78BA',
    INVALID_SPLIT_TYPE: '\u5206\u5E33\u65B9\u5F0F\u4E0D\u6B63\u78BA',
    NO_PARTICIPANTS: '\u8ACB\u81F3\u5C11\u9078\u64C7\u4E00\u4F4D\u5206\u6524\u8005',
    NO_PAYER: '\u8ACB\u9078\u64C7\u4ED8\u6B3E\u8005',
    PAYER_TOTAL_MISMATCH: '\u4ED8\u6B3E\u91D1\u984D\u7E3D\u548C\u8207\u652F\u51FA\u91D1\u984D\u4E0D\u4E00\u81F4',
    SPLIT_TOTAL_MISMATCH: '\u5206\u6524\u91D1\u984D\u7E3D\u548C\u8207\u652F\u51FA\u91D1\u984D\u4E0D\u4E00\u81F4',
    PERCENT_TOTAL_MISMATCH: '\u767E\u5206\u6BD4\u52A0\u7E3D\u5FC5\u9808\u662F 100%',
    ITEM_TOTAL_MISMATCH: '\u54C1\u9805\u52A0\u7A05\u91D1\u3001\u5C0F\u8CBB\u3001\u6298\u6263\u5F8C\u8207\u7E3D\u91D1\u984D\u4E0D\u4E00\u81F4',
    INVALID_SPLIT_AMOUNT: '\u5206\u6524\u91D1\u984D\u683C\u5F0F\u4E0D\u6B63\u78BA',
    INVALID_PAYER_AMOUNT: '\u4ED8\u6B3E\u91D1\u984D\u683C\u5F0F\u4E0D\u6B63\u78BA',
    INVALID_PERCENT: '\u767E\u5206\u6BD4\u683C\u5F0F\u4E0D\u6B63\u78BA',
    INVALID_SHARES: '\u4EFD\u6578\u5FC5\u9808\u5927\u65BC 0',
    NO_ITEMS: '\u8ACB\u81F3\u5C11\u65B0\u589E\u4E00\u500B\u54C1\u9805',
    INVALID_ITEM_AMOUNT: '\u54C1\u9805\u91D1\u984D\u5FC5\u9808\u5927\u65BC 0',
    ITEM_NO_PARTICIPANTS: '\u6BCF\u500B\u54C1\u9805\u81F3\u5C11\u8981\u6709\u4E00\u4F4D\u5206\u6524\u8005',
    INVALID_ADJUSTMENT: '\u7A05\u91D1\uFF0F\u5C0F\u8CBB\uFF0F\u6298\u6263\u683C\u5F0F\u4E0D\u6B63\u78BA',
    NOT_GROUP_MEMBER: '\u6709\u4EBA\u4E0D\u662F\u9019\u500B\u7FA4\u7D44\u7684\u6210\u54E1',
    MUST_INVOLVE_SELF: '\u597D\u53CB\u9593\u7684\u652F\u51FA\u5FC5\u9808\u5305\u542B\u4F60\u81EA\u5DF1',
    NEED_TWO_PEOPLE: '\u81F3\u5C11\u8981\u6709\u5169\u500B\u4EBA\u624D\u80FD\u5206\u5E33',
    INVALID_FX_RATE: '\u8ACB\u8F38\u5165\u6709\u6548\u7684\u532F\u7387',
    FX_UNAVAILABLE: '\u66AB\u6642\u7121\u6CD5\u53D6\u5F97\u532F\u7387\uFF0C\u8ACB\u7A0D\u5F8C\u91CD\u8A66\u6216\u624B\u52D5\u8F38\u5165',
    VERSION_CONFLICT: '\u9019\u7B46\u652F\u51FA\u5DF2\u88AB\u5176\u4ED6\u4EBA\u4FEE\u6539\uFF0C\u8ACB\u91CD\u65B0\u8F09\u5165\u5F8C\u518D\u7DE8\u8F2F',
    INVALID_SETTLEMENT: '\u4ED8\u6B3E\u8005\u8207\u6536\u6B3E\u8005\u4E0D\u80FD\u662F\u540C\u4E00\u4EBA',
    CONFIRM_OUTSIDE_PAYMENT: '\u8ACB\u5148\u78BA\u8A8D\u6B3E\u9805\u5DF2\u5728 App \u4EE5\u5916\u5B8C\u6210\u4ED8\u6B3E',
    OVERPAYMENT: '\u9084\u6B3E\u91D1\u984D\u8D85\u904E\u672A\u7D50\u6E05\u91D1\u984D',
    REASON_REQUIRED: '\u8ACB\u8F38\u5165\u539F\u56E0',
    EMPTY_COMMENT: '\u7559\u8A00\u4E0D\u80FD\u662F\u7A7A\u7684',
    FILE_TOO_LARGE: '\u6A94\u6848\u592A\u5927\uFF08\u4E0A\u9650 3MB\uFF09',
    INVALID_FILE_TYPE: '\u53EA\u652F\u63F4 JPG\u3001PNG\u3001PDF \u6A94\u6848',
    INVALID_FREQUENCY: '\u9031\u671F\u4E0D\u6B63\u78BA',
    RECURRING_AMOUNT_LOCKED: '\u6307\u5B9A\u91D1\u984D\u6216\u54C1\u9805\u5206\u5E33\u7684\u5B9A\u671F\u652F\u51FA\u7121\u6CD5\u76F4\u63A5\u6539\u91D1\u984D\uFF0C\u8ACB\u7D50\u675F\u5F8C\u91CD\u65B0\u5EFA\u7ACB',
    NO_API: '\u5C1A\u672A\u8A2D\u5B9A\u5F8C\u7AEF\u7DB2\u5740'
  };
  A.MSG = MSG;

  function ApiError(code, details) { this.code = code; this.details = details || {}; this.message = MSG[code] || ('\u932F\u8AA4\uFF1A' + code); }
  ApiError.prototype = Object.create(Error.prototype);
  A.ApiError = ApiError;

  // ------------------------------------------------------------ API
  A.api = function (action, payload, opts) {
    opts = opts || {};
    var url = A.apiUrl();
    if (!url) return Promise.reject(new ApiError('NO_API'));
    var body = JSON.stringify({ action: action, payload: payload || {}, token: A.token, idem: opts.idem || undefined });
    return fetch(url, { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' })
      .catch(function () { A.setOffline(true); throw new ApiError('NETWORK'); })
      .then(function (res) {
        return res.json().catch(function () { throw new ApiError('BAD_RESPONSE'); });
      })
      .then(function (j) {
        A.setOffline(false);
        if (!j.ok) {
          var code = (j.error && j.error.code) || 'SERVER_ERROR';
          if (code === 'UNAUTHORIZED' && action.indexOf('auth.') !== 0) { A.logoutLocal(); A.go('#/login'); }
          throw new ApiError(code, j.error && j.error.details);
        }
        if (j.data && j.data.state) A.setState(j.data.state);
        return j.data || {};
      });
  };

  A.setOffline = function (v) {
    if (A.offline === v) return;
    A.offline = v;
    var b = document.getElementById('offline-banner');
    if (b) b.classList.toggle('hidden', !v);
  };

  A.setState = function (s) {
    A.data = s;
    A.lastSync = Date.now();
    if (s && s.me) { LS.set('state_' + s.me.id, s); LS.set('last_user', s.me.id); }
    A.renderNav();
  };

  A.loadCachedState = function () {
    var uid = LS.get('last_user', null);
    if (uid) { var s = LS.get('state_' + uid, null); if (s) A.data = s; }
  };

  A.refresh = function (silent) {
    if (!A.token) return Promise.resolve();
    return A.api('bootstrap').then(function () {
      if (!A.dirty) A.render();
    }).catch(function (e) {
      if (!silent) A.toast(e.message, true);
    });
  };

  A.logoutLocal = function () {
    if (A.data && A.data.me) LS.del('state_' + A.data.me.id);
    A.token = null; A.data = null; LS.del('token'); LS.del('last_user');
  };

  A.idem = function () { return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); };

  // ------------------------------------------------------------ helpers
  A.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var esc = A.esc;

  A.fmt = function (minor, cur, opts) { return S.format(minor, cur, opts); };
  A.curs = Object.keys(S.CURRENCIES);
  A.curNames = { TWD: '\u65B0\u53F0\u5E63', JPY: '\u65E5\u5713', USD: '\u7F8E\u5143', KRW: '\u97D3\u5143', EUR: '\u6B50\u5143', HKD: '\u6E2F\u5E63', CNY: '\u4EBA\u6C11\u5E63', SGD: '\u65B0\u52A0\u5761\u5E63', THB: '\u6CF0\u9296' };
  A.curOptions = function (sel) {
    return A.curs.map(function (c) { return '<option value="' + c + '"' + (c === sel ? ' selected' : '') + '>' + c + ' ' + A.curNames[c] + '</option>'; }).join('');
  };

  A.CATS = [
    ['food', '\u9910\u98F2', '\uD83C\uDF7D\uFE0F'], ['transport', '\u4EA4\u901A', '\uD83D\uDE95'], ['lodging', '\u4F4F\u5BBF', '\uD83C\uDFE8'], ['shopping', '\u8CFC\u7269', '\uD83D\uDECD\uFE0F'],
    ['entertainment', '\u5A1B\u6A02', '\uD83C\uDFAC'], ['groceries', '\u65E5\u5E38\u63A1\u8CB7', '\uD83D\uDED2'], ['utilities', '\u6C34\u96FB\u74E6\u65AF', '\uD83D\uDCA1'], ['rent', '\u623F\u79DF', '\uD83C\uDFE0'],
    ['health', '\u91AB\u7642', '\uD83D\uDC8A'], ['travel', '\u65C5\u904A', '\u2708\uFE0F'], ['other', '\u5176\u4ED6', '\uD83D\uDCE6']
  ];
  A.cat = function (k) { for (var i = 0; i < A.CATS.length; i++) if (A.CATS[i][0] === k) return { key: k, name: A.CATS[i][1], icon: A.CATS[i][2] }; return { key: 'other', name: '\u5176\u4ED6', icon: '\uD83D\uDCE6' }; };
  A.GTYPES = [['trip', '\u65C5\u904A', '\uD83E\uDDF3'], ['home', '\u5BA4\u53CB\uFF0F\u5BB6\u5EAD', '\uD83C\uDFE0'], ['couple', '\u60C5\u4FB6', '\uD83D\uDC91'], ['event', '\u6D3B\u52D5', '\uD83C\uDF89'], ['other', '\u5176\u4ED6', '\uD83D\uDC65']];
  A.gtype = function (k) { for (var i = 0; i < A.GTYPES.length; i++) if (A.GTYPES[i][0] === k) return { name: A.GTYPES[i][1], icon: A.GTYPES[i][2] }; return { name: '\u5176\u4ED6', icon: '\uD83D\uDC65' }; };
  A.METHODS = [['cash', '\u73FE\u91D1'], ['bank', '\u9280\u884C\u8F49\u5E33'], ['linepay', 'LINE Pay'], ['jko', '\u8857\u53E3\u652F\u4ED8'], ['other', '\u5176\u4ED6']];
  A.method = function (k) { for (var i = 0; i < A.METHODS.length; i++) if (A.METHODS[i][0] === k) return A.METHODS[i][1]; return '\u5176\u4ED6'; };
  A.FREQS = [['daily', '\u6BCF\u5929'], ['weekly', '\u6BCF\u9031'], ['biweekly', '\u6BCF\u5169\u9031'], ['monthly', '\u6BCF\u6708'], ['quarterly', '\u6BCF\u5B63'], ['yearly', '\u6BCF\u5E74']];
  A.freq = function (k) { for (var i = 0; i < A.FREQS.length; i++) if (A.FREQS[i][0] === k) return A.FREQS[i][1]; return k; };
  A.SPLITS = [['equal', '\u5E73\u5747'], ['exact', '\u91D1\u984D'], ['percent', '\u767E\u5206\u6BD4'], ['shares', '\u4EFD\u6578'], ['itemized', '\u54C1\u9805']];
  A.splitName = function (k) { return ({ equal: '\u5E73\u5747\u5206\u6524', exact: '\u6307\u5B9A\u91D1\u984D', percent: '\u767E\u5206\u6BD4', shares: '\u4EFD\u6578', itemized: '\u54C1\u9805\u5206\u5E33' })[k] || k; };

  A.me = function () { return A.data && A.data.me; };
  A.user = function (id) { return (A.data && A.data.users[id]) || { id: id, name: '\u672A\u77E5\u4F7F\u7528\u8005', color: '#9AA39D', deleted: true }; };
  A.uname = function (id, opts) {
    if (A.data && A.data.me && id === A.data.me.id) return (opts && opts.full) ? A.data.me.name + '\uFF08\u4F60\uFF09' : '\u4F60';
    var u = A.user(id);
    return u.deleted ? '\u5DF2\u522A\u9664\u7684\u4F7F\u7528\u8005' : u.name;
  };
  A.initials = function (name) {
    name = String(name || '?').trim();
    if (/^[\x00-\x7F]/.test(name)) {
      var parts = name.split(/\s+/);
      return ((parts[0] || '?')[0] + (parts[1] ? parts[1][0] : (parts[0][1] || ''))).toUpperCase();
    }
    return Array.from(name).slice(-2).join('');
  };
  A.avatar = function (id, size) {
    var u = A.user(id);
    var name = u.deleted ? '?' : u.name;
    return '<span class="avatar ' + (size || '') + (u.deleted ? ' gone' : '') + '" style="background:' + esc(u.color || '#218B50') + '" aria-hidden="true">' + esc(A.initials(name)) + '</span>';
  };
  A.avatars = function (ids, max) {
    max = max || 4;
    var h = ids.slice(0, max).map(function (id) { return A.avatar(id, 'sm'); }).join('');
    if (ids.length > max) h += '<span class="avatar sm more">+' + (ids.length - max) + '</span>';
    return '<span class="avatars">' + h + '</span>';
  };

  A.group = function (id) { return A.data && A.data.groups.filter(function (g) { return g.id === id; })[0]; };
  A.activeGroups = function () { return (A.data ? A.data.groups : []).filter(function (g) { return g.myStatus === 'active'; }); };
  A.activeMemberIds = function (g) { return g.members.filter(function (m) { return m.status === 'active'; }).map(function (m) { return m.user_id; }); };
  A.memberIds = function (g) { return g.members.filter(function (m) { return m.status !== 'invited'; }).map(function (m) { return m.user_id; }); };
  A.friendIds = function () { return (A.data ? A.data.friends : []).filter(function (f) { return f.status === 'accepted'; }).map(function (f) { return f.user_id; }); };
  A.expense = function (id) { return A.data && A.data.expenses.filter(function (e) { return e.id === id; })[0]; };
  A.settlement = function (id) { return A.data && A.data.settlements.filter(function (s) { return s.id === id; })[0]; };

  /** Change in MY balance caused by an expense, in base currency. */
  A.myDelta = function (e) {
    var me = A.me().id;
    return (e.base_payers[me] || 0) - (e.base_splits[me] || 0);
  };

  /** Small amount summary: "\u4F60\u501F\u51FA NT$300" / "\u4F60\u6B20 NT$250" / "\u4E0D\u76F8\u95DC". */
  A.deltaHtml = function (amount, cur, opts) {
    opts = opts || {};
    if (!amount) return '<span class="amt zero"><span class="amt-label">' + (opts.zeroText || '\u4E0D\u76F8\u95DC') + '</span>' + (opts.showZero ? A.fmt(0, cur) : '') + '</span>';
    var pos = amount > 0;
    var label = pos ? (opts.posText || '\u4F60\u501F\u51FA') : (opts.negText || '\u4F60\u501F\u5165');
    return '<span class="amt ' + (pos ? 'pos' : 'neg') + '"><span class="amt-label">' + label + '</span>' + A.fmt(Math.abs(amount), cur) + '</span>';
  };

  /** Balance text for a friend/group: "\u6B20\u4F60 / \u4F60\u6B20 / \u5DF2\u7D50\u6E05". */
  A.balHtml = function (amount, cur) {
    if (!amount) return '<span class="amt zero"><span class="amt-label">\u5DF2\u7D50\u6E05</span></span>';
    return A.deltaHtml(amount, cur, { posText: '\u6B20\u4F60', negText: '\u4F60\u6B20' });
  };

  // dates
  A.today = function () {
    var d = new Date(); var o = d.getTimezoneOffset();
    return new Date(d.getTime() - o * 60000).toISOString().slice(0, 10);
  };
  A.fdate = function (s, withYear) {
    if (!s) return '';
    var p = s.slice(0, 10).split('-');
    var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
    var thisY = new Date().getFullYear();
    return (withYear || y !== thisY ? y + '\u5E74' : '') + m + '\u6708' + d + '\u65E5';
  };
  A.ftime = function (iso) {
    if (!iso) return '';
    var t = new Date(iso).getTime(), diff = (Date.now() - t) / 1000;
    if (diff < 60) return '\u525B\u525B';
    if (diff < 3600) return Math.floor(diff / 60) + ' \u5206\u9418\u524D';
    if (diff < 86400) return Math.floor(diff / 3600) + ' \u5C0F\u6642\u524D';
    if (diff < 86400 * 7) return Math.floor(diff / 86400) + ' \u5929\u524D';
    var d = new Date(iso);
    return A.fdate(d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate());
  };
  A.fdatetime = function (iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  };
  A.monthKey = function (date) { return date.slice(0, 7); };
  A.monthLabel = function (k) { var p = k.split('-'); return p[0] + '\u5E74' + Number(p[1]) + '\u6708'; };

  // ------------------------------------------------------------ activity / notification texts
  A.actText = function (a) {
    var p = a.params || {};
    var who = '<b>' + esc(A.uname(a.actor)) + '</b>';
    var amt = p.amount !== undefined && p.currency ? ' ' + A.fmt(p.amount, p.currency) : '';
    var d = '\u300C' + esc(p.description || '') + '\u300D';
    switch (a.type) {
      case 'expense_created': return who + ' \u65B0\u589E\u4E86' + (p.recurring ? '\u5B9A\u671F' : '') + '\u652F\u51FA' + d + amt;
      case 'expense_updated': return who + ' \u4FEE\u6539\u4E86\u652F\u51FA' + d + changesText(p.changes);
      case 'expense_voided': return who + ' \u522A\u9664\u4E86\u652F\u51FA' + d + amt + (p.reason ? '\uFF08\u539F\u56E0\uFF1A' + esc(p.reason) + '\uFF09' : '');
      case 'settlement_created': return who + ' \u8A18\u9304\u9084\u6B3E\uFF1A' + esc(p.from) + ' \u2192 ' + esc(p.to) + amt + (p.pending ? '\uFF08\u5F85\u78BA\u8A8D\uFF09' : '') + (p.partial ? '\uFF08\u90E8\u5206\u9084\u6B3E\uFF09' : '');
      case 'settlement_voided': return who + ' \u64A4\u92B7\u4E86\u4E00\u7B46\u9084\u6B3E' + amt + (p.reason ? '\uFF08\u539F\u56E0\uFF1A' + esc(p.reason) + '\uFF09' : '');
      case 'settlement_confirmed': return who + ' \u78BA\u8A8D\u6536\u5230\u9084\u6B3E' + amt;
      case 'settlement_rejected': return who + ' \u8868\u793A\u6C92\u6709\u6536\u5230\u9084\u6B3E' + amt;
      case 'member_joined': return '<b>' + esc(p.name) + '</b> \u52A0\u5165\u4E86\u7FA4\u7D44' + (p.via === 'link' ? '\uFF08\u9080\u8ACB\u9023\u7D50\uFF09' : '');
      case 'member_left': return '<b>' + esc(p.name) + '</b> \u96E2\u958B\u4E86\u7FA4\u7D44';
      case 'member_removed': return who + ' \u5C07 <b>' + esc(p.name) + '</b> \u79FB\u51FA\u7FA4\u7D44';
      case 'group_created': return who + ' \u5EFA\u7ACB\u4E86\u7FA4\u7D44\u300C' + esc(p.name) + '\u300D';
      case 'group_updated': return who + ' \u66F4\u65B0\u4E86\u7FA4\u7D44\u8A2D\u5B9A';
      case 'group_archived': return who + ' \u5C01\u5B58\u4E86\u7FA4\u7D44';
      case 'group_unarchived': return who + ' \u91CD\u65B0\u555F\u7528\u4E86\u7FA4\u7D44';
      case 'group_deleted': return who + ' \u89E3\u6563\u4E86\u7FA4\u7D44\u300C' + esc(p.name) + '\u300D';
      case 'invitation_sent': return who + ' \u9080\u8ACB\u4E86 ' + esc(p.name);
      case 'invitation_accepted': return '<b>' + esc(p.name) + '</b> \u63A5\u53D7\u9080\u8ACB\u52A0\u5165\u7FA4\u7D44';
      case 'comment_added': return who + ' \u5728' + d + '\u7559\u8A00\uFF1A' + esc(p.text);
      case 'recurring_created': return who + ' \u8A2D\u5B9A\u4E86\u5B9A\u671F\u652F\u51FA' + d + '\uFF08' + A.freq(p.frequency) + '\uFF09';
      case 'recurring_updated': return who + ' \u4FEE\u6539\u4E86\u5B9A\u671F\u652F\u51FA' + d;
      case 'friend_added': return who + ' \u548C\u4F60\u6210\u70BA\u597D\u53CB';
    }
    return who + ' ' + esc(a.type);
  };
  function changesText(ch) {
    if (!ch || !ch.length) return '';
    var parts = [];
    ch.forEach(function (c) {
      if (c.f === 'amount') parts.push('\u91D1\u984D ' + A.fmt(c.from, c.fromCurrency || c.currency) + ' \u2192 ' + A.fmt(c.to, c.currency));
      if (c.f === 'description') parts.push('\u540D\u7A31\u6539\u70BA\u300C' + esc(c.to) + '\u300D');
      if (c.f === 'date') parts.push('\u65E5\u671F ' + A.fdate(c.from) + ' \u2192 ' + A.fdate(c.to));
      if (c.f === 'category') parts.push('\u5206\u985E ' + A.cat(c.from).name + ' \u2192 ' + A.cat(c.to).name);
    });
    return parts.length ? '\uFF1A' + parts.join('\u3001') : '\uFF08\u4ED8\u6B3E\uFF0F\u5206\u6524\uFF09';
  }
  A.actLink = function (a) {
    if (a.target_type === 'expense') return '#/expense/' + a.target_id;
    if (a.target_type === 'settlement') return '#/settlement/' + a.target_id;
    if (a.group_id) return '#/groups/' + a.group_id;
    return '';
  };

  A.notifText = function (n) {
    var p = n.params || {};
    var amt = p.amount !== undefined && p.currency ? ' ' + A.fmt(p.amount, p.currency) : '';
    var d = '\u300C' + esc(p.description || '') + '\u300D';
    switch (n.type) {
      case 'expense_created': return '<b>' + esc(p.by) + '</b> \u65B0\u589E\u4E86\u652F\u51FA' + d + amt;
      case 'expense_updated': return '<b>' + esc(p.by) + '</b> \u4FEE\u6539\u4E86\u652F\u51FA' + d;
      case 'expense_voided': return '<b>' + esc(p.by) + '</b> \u522A\u9664\u4E86\u652F\u51FA' + d;
      case 'comment_added': return '<b>' + esc(p.by) + '</b> \u5728' + d + '\u7559\u8A00\uFF1A' + esc(p.text);
      case 'settlement_created': return '<b>' + esc(p.by) + '</b> \u8A18\u9304\u4E86\u9084\u6B3E\uFF1A' + esc(p.from) + ' \u2192 ' + esc(p.to) + amt;
      case 'settlement_pending': return '<b>' + esc(p.from) + '</b> \u8A18\u9304\u4E86\u4E00\u7B46\u7D66\u4F60\u7684\u9084\u6B3E' + amt + '\uFF0C\u8ACB\u78BA\u8A8D\u662F\u5426\u6536\u5230';
      case 'settlement_confirmed': return '<b>' + esc(p.by) + '</b> \u78BA\u8A8D\u6536\u5230\u9084\u6B3E' + amt;
      case 'settlement_rejected': return '<b>' + esc(p.by) + '</b> \u8868\u793A\u6C92\u6709\u6536\u5230\u9084\u6B3E' + amt;
      case 'settlement_voided': return '<b>' + esc(p.by) + '</b> \u64A4\u92B7\u4E86\u4E00\u7B46\u9084\u6B3E' + amt;
      case 'friend_request': return '<b>' + esc(p.name) + '</b> \u60F3\u52A0\u4F60\u70BA\u597D\u53CB';
      case 'friend_accepted': return '<b>' + esc(p.name) + '</b> \u63A5\u53D7\u4E86\u4F60\u7684\u597D\u53CB\u9080\u8ACB';
      case 'group_invited': return '<b>' + esc(p.by) + '</b> \u9080\u8ACB\u4F60\u52A0\u5165\u7FA4\u7D44\u300C' + esc(p.group) + '\u300D';
      case 'group_added': return '<b>' + esc(p.by) + '</b> \u628A\u4F60\u52A0\u5165\u4E86\u7FA4\u7D44\u300C' + esc(p.group) + '\u300D';
      case 'invite_accepted': return '<b>' + esc(p.name) + '</b> \u63A5\u53D7\u9080\u8ACB\uFF0C\u52A0\u5165\u4E86\u300C' + esc(p.group) + '\u300D';
      case 'member_joined': return '<b>' + esc(p.name) + '</b> \u52A0\u5165\u4E86\u300C' + esc(p.group) + '\u300D';
      case 'member_removed': return '\u4F60\u5DF2\u88AB\u79FB\u51FA\u7FA4\u7D44\u300C' + esc(p.group) + '\u300D';
      case 'group_deleted': return '<b>' + esc(p.by) + '</b> \u89E3\u6563\u4E86\u7FA4\u7D44\u300C' + esc(p.group) + '\u300D';
      case 'recurring_paused': return '\u5B9A\u671F\u652F\u51FA' + d + '\u7121\u6CD5\u81EA\u52D5\u5EFA\u7ACB\uFF0C\u5DF2\u66AB\u505C';
    }
    return '\u65B0\u901A\u77E5';
  };

  // ------------------------------------------------------------ UI primitives
  var toastTimer = null;
  A.toast = function (msg, isErr) {
    var old = document.querySelector('.toast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.className = 'toast' + (isErr ? ' err' : '');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, isErr ? 4200 : 2400);
  };

  /** Bottom sheet. Returns { el, close }. */
  A.sheet = function (html, mount) {
    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    var api = {
      el: ov.firstChild,
      close: function () { ov.remove(); if (!document.querySelector('.overlay')) document.body.style.overflow = ''; if (api.onclose) api.onclose(); }
    };
    ov.addEventListener('click', function (e) { if (e.target === ov) api.close(); });
    ov.addEventListener('click', function (e) { var c = e.target.closest('[data-close]'); if (c) api.close(); });
    if (mount) mount(api.el, api);
    return api;
  };

  /** Confirm dialog. Resolves true/false. */
  A.confirm = function (opts) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div');
      ov.className = 'overlay center';
      ov.innerHTML = '<div class="dialog" role="alertdialog" aria-modal="true"><h3>' + esc(opts.title || '\u78BA\u8A8D') + '</h3>' +
        (opts.body ? '<p>' + esc(opts.body) + '</p>' : '') + (opts.html || '') +
        '<div class="btn-row"><button class="btn secondary" data-r="0">' + esc(opts.cancel || '\u53D6\u6D88') + '</button>' +
        '<button class="btn ' + (opts.danger ? 'danger' : '') + '" data-r="1">' + esc(opts.ok || '\u78BA\u5B9A') + '</button></div></div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', function (e) {
        var b = e.target.closest('[data-r]');
        if (b || e.target === ov) {
          var r = b ? b.getAttribute('data-r') === '1' : false;
          var inp = ov.querySelector('input,textarea');
          ov.remove();
          resolve(opts.input ? (r ? (inp ? inp.value : '') : null) : r);
        }
      });
      var f = ov.querySelector('input,textarea'); if (f) setTimeout(function () { f.focus(); }, 50);
    });
  };
  /** Prompt with a text field; resolves string or null (cancel). */
  A.prompt = function (opts) {
    opts.input = true;
    opts.html = '<div class="field"><input class="input" maxlength="' + (opts.max || 200) + '" placeholder="' + esc(opts.placeholder || '') + '" value="' + esc(opts.value || '') + '"></div>';
    return A.confirm(opts);
  };

  /** Run an async action with a loading button and error toast. */
  A.busy = function (btn, fn) {
    if (btn && btn.classList.contains('loading')) return Promise.resolve();
    if (btn) btn.classList.add('loading');
    return Promise.resolve().then(fn).catch(function (e) {
      if (!e || !e.handled) A.toast((e && e.message) || '\u767C\u751F\u932F\u8AA4', true);
      throw e;
    }).finally(function () { if (btn) btn.classList.remove('loading'); }).catch(function () { });
  };

  A.icon = function (name) {
    var P = {
      home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
      friends: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.6.2 4.4 1.9 5 4.9"/>',
      groups: '<rect x="3" y="4" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="4" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
      profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      back: '<path d="M15 5l-7 7 7 7"/>',
      bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
      gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
      search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
      refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/>',
      chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
      more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
    };
    var fill = name === 'more';
    return '<svg viewBox="0 0 24 24" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="' + (fill ? 0 : 1.9) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  };

  A.topbar = function (title, opts) {
    opts = opts || {};
    var back = opts.back === false ? '' : '<button class="back" data-act="back" aria-label="\u8FD4\u56DE">' + A.icon('back') + '</button>';
    return '<div class="topbar">' + back + '<h1>' + esc(title) + '</h1>' + (opts.right || '') + '</div>';
  };

  A.empty = function (icon, title, text, actions) {
    return '<div class="empty"><div class="big">' + icon + '</div><h3>' + esc(title) + '</h3>' + (text ? '<p>' + esc(text) + '</p>' : '') + (actions || '') + '</div>';
  };

  A.offlineBanner = function () {
    return '<div id="offline-banner" class="banner ' + (A.offline ? '' : 'hidden') + '">\u26A0\uFE0F \u76EE\u524D\u96E2\u7DDA\uFF0C\u756B\u9762\u662F\u4E0A\u6B21\u540C\u6B65\u7684\u8CC7\u6599\uFF0C\u66AB\u6642\u7121\u6CD5\u5132\u5B58\u8B8A\u66F4\u3002</div>';
  };

  // ------------------------------------------------------------ router
  A.route = function (pattern, view) {
    var keys = [];
    var re = new RegExp('^' + pattern.replace(/:([a-zA-Z]+)/g, function (_, k) { keys.push(k); return '([^/]+)'; }) + '$');
    A.routes.push({ re: re, keys: keys, view: view });
  };

  A.parseHash = function () {
    var h = location.hash.replace(/^#/, '') || '/home';
    var qi = h.indexOf('?');
    var path = qi >= 0 ? h.slice(0, qi) : h;
    var query = {};
    if (qi >= 0) h.slice(qi + 1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) query[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
    return { path: path, query: query };
  };

  A.go = function (hash, replace) {
    if (replace) { history.replaceState(null, '', hash); A.render(); }
    else if (location.hash === hash) A.render();
    else location.hash = hash;
  };

  A.back = function (fallback) {
    if (history.length > 1 && A.navCount > 1) history.back();
    else A.go(fallback || '#/home', true);
  };
  A.navCount = 0;

  A.render = function () {
    var r = A.parseHash();
    var root = document.getElementById('app');
    var match = null, params = {};
    for (var i = 0; i < A.routes.length; i++) {
      var m = A.routes[i].re.exec(r.path);
      if (m) { match = A.routes[i]; match.keys.forEach(function (k, j) { params[k] = decodeURIComponent(m[j + 1]); }); break; }
    }
    if (!match) { A.go('#/home', true); return; }
    var v;
    try { v = match.view(params, r.query) || {}; } catch (e) { console.error(e); v = { html: A.topbar('\u767C\u751F\u932F\u8AA4') + A.empty('\uD83D\uDE35', '\u756B\u9762\u8F09\u5165\u5931\u6557', String(e.message || e)) }; }
    if (v.redirect) { A.go(v.redirect, true); return; }
    A.view = v;
    A.dirty = !!v.form;
    A.currentTab = v.tab || null;
    root.innerHTML = '<div class="page' + (v.tab ? '' : ' no-nav') + '">' + (v.html || '') + '</div>';
    if (v.mount) v.mount(root);
    A.renderNav();
    if (!v.keepScroll) window.scrollTo(0, 0);
  };

  A.renderNav = function () {
    var nr = document.getElementById('nav-root');
    if (!nr) return;
    var tab = A.currentTab;
    if (!tab || !A.data) { nr.innerHTML = ''; return; }
    var reqs = A.data.friends.filter(function (f) { return f.incoming; }).length;
    var inv = A.data.invites.length;
    function it(key, href, label, icon, badge) {
      return '<a href="' + href + '" class="' + (tab === key ? 'on' : '') + '"' + (tab === key ? ' aria-current="page"' : '') + '>' + A.icon(icon) +
        '<span>' + label + '</span>' + (badge ? '<span class="badge-dot">' + badge + '</span>' : '') + '</a>';
    }
    nr.innerHTML = '<nav class="nav" aria-label="\u4E3B\u9078\u55AE">' +
      it('home', '#/home', '\u9996\u9801', 'home') +
      it('friends', '#/friends', '\u597D\u53CB', 'friends', reqs) +
      '<a href="#/expense/new" class="add-btn" aria-label="\u65B0\u589E\u652F\u51FA"><span class="plus">' + A.icon('plus') + '</span></a>' +
      it('groups', '#/groups', '\u7FA4\u7D44', 'groups', inv) +
      it('profile', '#/profile', '\u5E33\u6236', 'profile') +
      '</nav>';
  };

  // Global delegated handlers: data-go="#/x" navigates, data-act="name" calls A.acts[name](el, ev)
  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]');
    if (g && !e.target.closest('[data-act]')) { e.preventDefault(); A.go(g.getAttribute('data-go')); return; }
    var a = e.target.closest('[data-act]');
    if (a) {
      var fn = A.acts[a.getAttribute('data-act')];
      if (fn) { e.preventDefault(); fn(a, e); }
    }
  });
  A.acts.back = function () { A.back(); };

  window.addEventListener('hashchange', function () { A.navCount++; A.render(); });
})();
