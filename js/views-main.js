/* views-main.js - home, friends, groups list, activity, notifications, profile */
(function () {
  'use strict';
  var A = window.A, esc = A.esc;

  function needAuth() { if (!A.token) return '#/login'; if (!A.data) return '#/loading'; return null; }
  A.needAuth = needAuth;

  // ---------------------------------------------------- shared list items
  A.payerText = function (e) {
    var ids = Object.keys(e.payers);
    if (ids.length === 1) return A.uname(ids[0]) + ' \u4ED8\u4E86 ' + A.fmt(e.total, e.currency);
    return ids.length + ' \u4EBA\u4ED8\u4E86 ' + A.fmt(e.total, e.currency);
  };
  A.scopeName = function (gid) {
    if (!gid) return '\u597D\u53CB\u9593\u652F\u51FA';
    var g = A.group(gid);
    return g ? g.name : '\u7FA4\u7D44';
  };
  A.expenseItem = function (e, opts) {
    opts = opts || {};
    var c = A.cat(e.category);
    var d = A.myDelta(e);
    var sub = A.payerText(e) + (opts.noScope ? '' : ' \u00B7 ' + A.scopeName(e.group_id)) + ' \u00B7 ' + A.fdate(e.date);
    var right = e.status === 'voided' ? '<span class="small muted">\u5DF2\u522A\u9664</span>' : A.deltaHtml(d, e.base_currency);
    return '<button class="item' + (e.status === 'voided' ? ' voided' : '') + '" data-go="#/expense/' + e.id + '">' +
      '<span class="cat-ico" aria-hidden="true">' + c.icon + '</span>' +
      '<span class="grow"><span class="title" style="display:block">' + esc(e.description) + (e.recurring_id ? ' \uD83D\uDD01' : '') + '</span>' +
      '<span class="sub" style="display:block">' + esc(sub) + '</span></span>' +
      '<span class="right">' + right + '</span></button>';
  };
  A.settleItem = function (s, opts) {
    opts = opts || {};
    var me = A.me().id;
    var st = s.status === 'pending' ? '\u5F85\u78BA\u8A8D' : s.status === 'voided' ? '\u5DF2\u64A4\u92B7' : s.status === 'rejected' ? '\u5C0D\u65B9\u672A\u6536\u5230' : '';
    var right;
    if (s.status !== 'recorded' && s.status !== 'pending') right = '<span class="small muted">' + st + '</span>';
    else if (s.payer_id === me) right = '<span class="amt neg"><span class="amt-label">\u4F60\u4ED8\u51FA</span>' + A.fmt(s.amount, s.currency) + '</span>';
    else if (s.payee_id === me) right = '<span class="amt pos"><span class="amt-label">\u4F60\u6536\u5230</span>' + A.fmt(s.amount, s.currency) + '</span>';
    else right = '<span class="amt zero">' + A.fmt(s.amount, s.currency) + '</span>';
    var sub = A.method(s.method) + (opts.noScope ? '' : ' \u00B7 ' + A.scopeName(s.group_id)) + ' \u00B7 ' + A.fdate(s.date) + (st && s.status === 'pending' ? ' \u00B7 ' + st : '');
    return '<button class="item' + (s.status === 'voided' || s.status === 'rejected' ? ' voided' : '') + '" data-go="#/settlement/' + s.id + '">' +
      '<span class="cat-ico settle" aria-hidden="true">\uD83D\uDCB8</span>' +
      '<span class="grow"><span class="title" style="display:block">' + esc(A.uname(s.payer_id)) + ' \u4ED8\u7D66 ' + esc(A.uname(s.payee_id)) + '</span>' +
      '<span class="sub" style="display:block">' + esc(sub) + '</span></span><span class="right">' + right + '</span></button>';
  };

  /** Merge expenses + settlements into one dated list grouped by month. */
  A.txList = function (exps, sets, opts) {
    opts = opts || {};
    var rows = exps.map(function (e) { return { d: e.date, c: e.created_at, h: A.expenseItem(e, opts) }; })
      .concat(sets.map(function (s) { return { d: s.date, c: s.created_at, h: A.settleItem(s, opts) }; }));
    rows.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : (a.c < b.c ? 1 : -1); });
    if (opts.limit) rows = rows.slice(0, opts.limit);
    if (!rows.length) return '';
    if (opts.flat) return '<div class="list">' + rows.map(function (r) { return r.h; }).join('') + '</div>';
    var out = '', cur = null, buf = [];
    rows.forEach(function (r) {
      var m = r.d.slice(0, 7);
      if (m !== cur) { if (buf.length) out += '<div class="list">' + buf.join('') + '</div>'; buf = []; cur = m; out += '<div class="month-label">' + A.monthLabel(m) + '</div>'; }
      buf.push(r.h);
    });
    if (buf.length) out += '<div class="list">' + buf.join('') + '</div>';
    return out;
  };

  /** Balance summary for a friend: [{cur, total, scopes}] non-zero only. */
  A.friendBal = function (uid) {
    var fb = (A.data.balances.friends || {})[uid] || {};
    return Object.keys(fb).filter(function (c) { return fb[c].total !== 0; }).map(function (c) { return { cur: c, total: fb[c].total, scopes: fb[c].scopes }; });
  };
  A.friendBalHtml = function (uid) {
    var b = A.friendBal(uid);
    if (!b.length) return A.balHtml(0);
    var main = A.balHtml(b[0].total, b[0].cur);
    if (b.length > 1) main += '<span class="small muted" style="display:block">\u53E6\u6709 ' + (b.length - 1) + ' \u7A2E\u5E63\u5225</span>';
    return main;
  };

  // ---------------------------------------------------- pending items (invites, requests, confirmations)
  function pendingHtml() {
    var d = A.data, me = d.me.id, out = [];
    d.friends.filter(function (f) { return f.incoming; }).forEach(function (f) {
      out.push('<div class="item static">' + A.avatar(f.user_id) + '<span class="grow"><span class="title" style="display:block">' + esc(A.uname(f.user_id)) + '</span><span class="sub" style="display:block">\u60F3\u52A0\u4F60\u70BA\u597D\u53CB</span></span>' +
        '<button class="btn sm secondary" data-act="friendRespond" data-id="' + f.id + '" data-accept="0">\u5A49\u62D2</button><button class="btn sm" data-act="friendRespond" data-id="' + f.id + '" data-accept="1">\u63A5\u53D7</button></div>');
    });
    d.invites.forEach(function (i) {
      out.push('<div class="item static"><span class="group-ico" aria-hidden="true">' + A.gtype(i.type).icon + '</span><span class="grow"><span class="title" style="display:block">' + esc(i.name) + '</span><span class="sub" style="display:block">' + esc(i.by) + ' \u9080\u8ACB\u4F60\u52A0\u5165</span></span>' +
        '<button class="btn sm secondary" data-act="inviteRespond" data-id="' + i.group_id + '" data-accept="0">\u5A49\u62D2</button><button class="btn sm" data-act="inviteRespond" data-id="' + i.group_id + '" data-accept="1">\u52A0\u5165</button></div>');
    });
    d.settlements.filter(function (s) { return s.status === 'pending' && s.payee_id === me; }).forEach(function (s) {
      out.push('<button class="item" data-go="#/settlement/' + s.id + '"><span class="cat-ico settle">\uD83D\uDCB8</span><span class="grow"><span class="title" style="display:block">' + esc(A.uname(s.payer_id)) + ' \u8AAA\u5DF2\u4ED8\u4F60 ' + A.fmt(s.amount, s.currency) + '</span><span class="sub" style="display:block">\u8ACB\u78BA\u8A8D\u662F\u5426\u6536\u5230</span></span><span class="right small muted">\u78BA\u8A8D \u203A</span></button>');
    });
    return out.length ? '<h2 class="section">\u5F85\u8655\u7406</h2><div class="list">' + out.join('') + '</div>' : '';
  }

  A.acts.friendRespond = function (el) {
    A.busy(el, function () {
      return A.api('friend.respond', { id: el.getAttribute('data-id'), accept: el.getAttribute('data-accept') === '1' }).then(function () { A.render(); });
    });
  };
  A.acts.inviteRespond = function (el) {
    var accept = el.getAttribute('data-accept') === '1', gid = el.getAttribute('data-id');
    A.busy(el, function () {
      return A.api('group.respondInvite', { groupId: gid, accept: accept }).then(function () {
        if (accept) { A.toast('\u5DF2\u52A0\u5165\u7FA4\u7D44'); A.go('#/groups/' + gid); } else A.render();
      });
    });
  };
  A.acts.refresh = function (el) {
    A.busy(el, function () { return A.api('bootstrap').then(function () { A.render(); A.toast('\u5DF2\u66F4\u65B0'); }); });
  };

  // ---------------------------------------------------- home
  A.route('/home', function () {
    var r = needAuth(); if (r) return { redirect: r };
    var d = A.data, me = d.me;
    var unread = d.notifications.filter(function (n) { return !n.read; }).length;
    var right = '<button class="icon-btn" data-act="refresh" aria-label="\u91CD\u65B0\u6574\u7406">' + A.icon('refresh') + '</button>' +
      '<button class="icon-btn" data-go="#/notifications" aria-label="\u901A\u77E5' + (unread ? '\uFF0C' + unread + ' \u5247\u672A\u8B80' : '') + '">' + A.icon('bell') + (unread ? '<span class="badge-dot">' + Math.min(unread, 99) + '</span>' : '') + '</button>';
    var h = '<div class="topbar">' + A.avatar(me.id) + '<h1>\u55E8\uFF0C' + esc(me.name) + '</h1>' + right + '</div>';
    h += A.offlineBanner();

    var totals = d.balances.totals || {};
    var primary = me.currency;
    var t = totals[primary] || { owe: 0, owed: 0, net: 0 };
    var others = Object.keys(totals).filter(function (c) { return c !== primary && (totals[c].owe || totals[c].owed); });
    var netText = t.net > 0 ? '\u6574\u9AD4\u4F86\u8AAA\uFF0C\u5225\u4EBA\u6B20\u4F60' : t.net < 0 ? '\u6574\u9AD4\u4F86\u8AAA\uFF0C\u4F60\u6B20\u5225\u4EBA' : '\u76EE\u524D\u6C92\u6709\u672A\u7D50\u6E05\u7684\u6B3E\u9805';
    h += '<div class="balance-card" role="region" aria-label="\u7E3D\u9918\u984D">' +
      '<div class="bl">' + netText + '</div>' +
      '<div class="big">' + (t.net < 0 ? '\u2212' : '') + A.fmt(Math.abs(t.net), primary) + '</div>' +
      '<div class="split"><div><div class="bl">\u5225\u4EBA\u6B20\u6211</div><div class="v">' + A.fmt(t.owed, primary) + '</div></div>' +
      '<div><div class="bl">\u6211\u6B20\u5225\u4EBA</div><div class="v">' + A.fmt(t.owe, primary) + '</div></div></div>' +
      (others.length ? '<div class="other">\u5176\u4ED6\u5E63\u5225\uFF1A' + others.map(function (c) { var x = totals[c]; return c + ' \u6DE8\u984D ' + A.fmt(x.net, c, { signed: true }); }).join('\u3001') + '</div>' : '') +
      '<a class="detail-link" href="#/balances">\u67E5\u770B\u9918\u984D\u660E\u7D30 \u203A</a></div>';

    h += '<div class="quick"><button data-go="#/expense/new"><span class="q">\u2795</span>\u65B0\u589E\u652F\u51FA</button>' +
      '<button data-go="#/groups/new"><span class="q">\uD83D\uDC65</span>\u5EFA\u7ACB\u7FA4\u7D44</button>' +
      '<button data-act="addFriend"><span class="q">\uD83D\uDE4B</span>\u65B0\u589E\u597D\u53CB</button></div>';

    h += pendingHtml();

    var groups = A.activeGroups().slice().sort(function (a, b) { return lastAct(b) < lastAct(a) ? -1 : 1; });
    var friends = A.friendIds();
    if (!groups.length && !friends.length && !d.expenses.length) {
      h += '<div class="card mt16">' + A.empty('\uD83D\uDC4B', '\u958B\u59CB\u7B2C\u4E00\u6B21\u5206\u5E33', '\u5148\u5EFA\u7ACB\u4E00\u500B\u7FA4\u7D44\uFF08\u65C5\u904A\u3001\u5BA4\u53CB\u3001\u60C5\u4FB6\u2026\u2026\uFF09\uFF0C\u6216\u65B0\u589E\u597D\u53CB\uFF0C\u5C31\u80FD\u8A18\u9304\u5171\u540C\u652F\u51FA\u3001\u81EA\u52D5\u7B97\u51FA\u8AB0\u6B20\u8AB0\u3002',
        '<div class="btn-row"><button class="btn" data-go="#/groups/new">\u5EFA\u7ACB\u7B2C\u4E00\u500B\u7FA4\u7D44</button><button class="btn secondary" data-act="addFriend">\u65B0\u589E\u597D\u53CB</button></div>') + '</div>';
      return { html: h, tab: 'home' };
    }

    if (groups.length) {
      h += '<h2 class="section">\u6700\u8FD1\u7FA4\u7D44<a href="#/groups">\u5168\u90E8</a></h2><div class="list">' + groups.slice(0, 3).map(groupItem).join('') + '</div>';
    }
    var recent = A.txList(d.expenses.filter(function (e) { return e.status === 'active'; }),
      d.settlements.filter(function (s) { return s.status !== 'voided'; }), { limit: 8, flat: true });
    h += '<h2 class="section">\u6700\u8FD1\u4EA4\u6613<a href="#/search">\u641C\u5C0B</a></h2>' + (recent || '<div class="card muted small center">\u9084\u6C92\u6709\u4EA4\u6613\u7D00\u9304</div>');
    h += '<div class="row mt16 gap6"><button class="btn soft sm grow" data-go="#/activity">\u6D3B\u52D5\u7D00\u9304</button><button class="btn soft sm grow" data-go="#/reports">\u7D71\u8A08\u5831\u8868</button><button class="btn soft sm grow" data-go="#/recurring">\u5B9A\u671F\u652F\u51FA</button></div>';
    return { html: h, tab: 'home' };
  });

  function lastAct(g) {
    var t = g.updated_at || g.created_at || '';
    A.data.expenses.forEach(function (e) { if (e.group_id === g.id && e.created_at > t) t = e.created_at; });
    return t;
  }
  A.lastAct = lastAct;

  function groupItem(g) {
    var b = A.data.balances.groups[g.id] || { my: 0 };
    var ids = A.activeMemberIds(g);
    return '<button class="item" data-go="#/groups/' + g.id + '"><span class="group-ico" aria-hidden="true">' + A.gtype(g.type).icon + '</span>' +
      '<span class="grow"><span class="title" style="display:block">' + esc(g.name) + (g.status === 'archived' ? '\uFF08\u5DF2\u5C01\u5B58\uFF09' : '') + '</span>' +
      '<span class="sub row gap6" style="margin-top:3px">' + A.avatars(ids, 4) + '<span>' + ids.length + ' \u4EBA \u00B7 ' + A.ftime(lastAct(g)) + '</span></span></span>' +
      '<span class="right">' + A.balHtml(b.my, g.currency) + '</span></button>';
  }
  A.groupItem = groupItem;

  // ---------------------------------------------------- add friend sheet
  A.acts.addFriend = function () {
    var appUrl = location.origin + location.pathname;
    A.sheet('<h3>\u65B0\u589E\u597D\u53CB</h3><div class="field"><label for="fe">\u5C0D\u65B9\u7684 E-mail</label><input id="fe" class="input" type="email" autocapitalize="off" placeholder="friend@example.com"></div>' +
      '<p class="hint">\u5C0D\u65B9\u5DF2\u8A3B\u518A\uFF1A\u6703\u6536\u5230\u597D\u53CB\u9080\u8ACB\u3002\u5C1A\u672A\u8A3B\u518A\uFF1A\u6703\u5BC4\u4E00\u5C01\u9080\u8ACB\u4FE1\uFF0C\u5C0D\u65B9\u7528\u9019\u500B E-mail \u8A3B\u518A\u5F8C\u81EA\u52D5\u770B\u5230\u9080\u8ACB\u3002</p>' +
      '<div id="res"></div><div class="btn-row mt16"><button class="btn secondary" data-close>\u53D6\u6D88</button><button class="btn" id="send">\u9001\u51FA\u9080\u8ACB</button></div>' +
      (navigator.share ? '<button class="btn soft block mt12" id="share">\u5206\u4EAB App \u7DB2\u5740</button>' : ''),
    function (el, sh) {
      var share = el.querySelector('#share');
      if (share) share.onclick = function () { navigator.share({ title: '\u5206\u5E33 App', text: '\u4E00\u8D77\u7528\u9019\u500B App \u5206\u5E33\u5427\uFF01', url: appUrl }).catch(function () { }); };
      el.querySelector('#send').onclick = function () {
        var email = el.querySelector('#fe').value.trim();
        if (!email) { A.toast('\u8ACB\u8F38\u5165 E-mail', true); return; }
        A.busy(this, function () {
          return A.api('friend.add', { email: email, appUrl: appUrl }, { idem: A.idem() }).then(function (r) {
            if (r.invitedEmail) {
              el.querySelector('#res').innerHTML = '<div class="status-line ok">\u5C0D\u65B9\u5C1A\u672A\u8A3B\u518A\uFF0C\u5DF2\u5BC4\u51FA\u9080\u8ACB\u4FE1\u5230 ' + esc(r.invitedEmail) + '\u3002</div>';
            } else { A.toast('\u5DF2\u9001\u51FA\u597D\u53CB\u9080\u8ACB'); sh.close(); A.render(); }
          });
        });
      };
      setTimeout(function () { el.querySelector('#fe').focus(); }, 80);
    });
  };

  // ---------------------------------------------------- friends list
  A.route('/friends', function (p, q) {
    var r = needAuth(); if (r) return { redirect: r };
    var d = A.data;
    var sort = q.sort || A.LS.get('friend_sort', 'recent');
    var h = A.topbar('\u597D\u53CB', { back: false, right: '<button class="btn sm" data-act="addFriend">\uFF0B \u65B0\u589E</button>' });
    h += A.offlineBanner();
    h += '<div class="row"><input id="fq" class="input grow" type="search" placeholder="\u641C\u5C0B\u597D\u53CB\u540D\u7A31\u6216 E-mail" aria-label="\u641C\u5C0B\u597D\u53CB">' +
      '<select id="fs" class="input" style="width:118px;flex:none" aria-label="\u6392\u5E8F">' +
      [['recent', '\u6700\u8FD1\u4E92\u52D5'], ['name', '\u59D3\u540D'], ['owe', '\u6211\u6B20\u6700\u591A'], ['owed', '\u6B20\u6211\u6700\u591A']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === sort ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>';

    var incoming = d.friends.filter(function (f) { return f.incoming; });
    if (incoming.length) {
      h += '<h2 class="section">\u597D\u53CB\u9080\u8ACB</h2><div class="list">' + incoming.map(function (f) {
        return '<div class="item static">' + A.avatar(f.user_id) + '<span class="grow"><span class="title" style="display:block">' + esc(A.uname(f.user_id)) + '</span><span class="sub" style="display:block">' + esc(A.user(f.user_id).email) + '</span></span>' +
          '<button class="btn sm secondary" data-act="friendRespond" data-id="' + f.id + '" data-accept="0">\u5A49\u62D2</button><button class="btn sm" data-act="friendRespond" data-id="' + f.id + '" data-accept="1">\u63A5\u53D7</button></div>';
      }).join('') + '</div>';
    }
    var acc = d.friends.filter(function (f) { return f.status === 'accepted'; });
    if (!acc.length && !incoming.length) {
      h += '<div class="card mt16">' + A.empty('\uD83D\uDE4B', '\u9084\u6C92\u6709\u597D\u53CB', '\u7528 E-mail \u9080\u8ACB\u670B\u53CB\uFF0C\u5C31\u80FD\u76F4\u63A5\u4E00\u5C0D\u4E00\u5206\u5E33\uFF0C\u6216\u628A\u4ED6\u5011\u52A0\u9032\u7FA4\u7D44\u3002', '<button class="btn" data-act="addFriend">\u65B0\u589E\u597D\u53CB</button>') + '</div>';
    } else {
      h += '<h2 class="section">\u6211\u7684\u597D\u53CB\uFF08' + acc.length + '\uFF09</h2><div class="list" id="flist"></div>';
    }
    var outgoing = d.friends.filter(function (f) { return f.status === 'pending' && !f.incoming; });
    if (outgoing.length) {
      h += '<h2 class="section">\u7B49\u5F85\u5C0D\u65B9\u63A5\u53D7</h2><div class="list">' + outgoing.map(function (f) {
        return '<div class="item static">' + A.avatar(f.user_id) + '<span class="grow"><span class="title" style="display:block">' + esc(A.uname(f.user_id)) + '</span><span class="sub" style="display:block">\u9080\u8ACB\u5DF2\u9001\u51FA</span></span></div>';
      }).join('') + '</div>';
    }
    // People I still have balances with but who are no longer friends
    var formerIds = Object.keys(d.balances.friends).filter(function (u) { return acc.every(function (f) { return f.user_id !== u; }) && A.friendBal(u).length; });
    if (formerIds.length) {
      h += '<h2 class="section">\u5176\u4ED6\u672A\u7D50\u6E05\u5C0D\u8C61</h2><div class="list">' + formerIds.map(function (u) {
        return '<button class="item" data-go="#/friends/' + u + '">' + A.avatar(u) + '<span class="grow title">' + esc(A.uname(u)) + '</span><span class="right">' + A.friendBalHtml(u) + '</span></button>';
      }).join('') + '</div>';
    }
    var blocked = d.friends.filter(function (f) { return f.status === 'blocked'; });
    if (blocked.length) {
      h += '<h2 class="section">\u5DF2\u5C01\u9396</h2><div class="list">' + blocked.map(function (f) {
        return '<div class="item static">' + A.avatar(f.user_id) + '<span class="grow title">' + esc(A.uname(f.user_id)) + '</span><button class="btn sm secondary" data-act="unblock" data-id="' + f.user_id + '">\u89E3\u9664\u5C01\u9396</button></div>';
      }).join('') + '</div>';
    }

    return {
      html: h, tab: 'friends',
      mount: function (root) {
        var list = root.querySelector('#flist');
        function draw() {
          if (!list) return;
          var qq = root.querySelector('#fq').value.trim().toLowerCase();
          var s = root.querySelector('#fs').value;
          A.LS.set('friend_sort', s);
          var rows = acc.map(function (f) {
            var u = A.user(f.user_id);
            var b = A.friendBal(f.user_id);
            var primary = b.filter(function (x) { return x.cur === d.me.currency; })[0] || b[0];
            var last = f.updated_at || '';
            d.expenses.forEach(function (e) { if ((e.payers[f.user_id] !== undefined || e.splits[f.user_id] !== undefined) && e.created_at > last) last = e.created_at; });
            return { f: f, u: u, v: primary ? primary.total : 0, last: last };
          }).filter(function (x) { return !qq || x.u.name.toLowerCase().indexOf(qq) >= 0 || (x.u.email || '').toLowerCase().indexOf(qq) >= 0; });
          rows.sort(function (a, b) {
            if (s === 'name') return a.u.name.localeCompare(b.u.name, 'zh-Hant');
            if (s === 'owe') return a.v - b.v;
            if (s === 'owed') return b.v - a.v;
            return a.last < b.last ? 1 : -1;
          });
          list.innerHTML = rows.length ? rows.map(function (x) {
            return '<button class="item" data-go="#/friends/' + x.u.id + '">' + A.avatar(x.u.id) + '<span class="grow"><span class="title" style="display:block">' + esc(x.u.name) + '</span><span class="sub" style="display:block">' + esc(x.u.email) + '</span></span><span class="right">' + A.friendBalHtml(x.u.id) + '</span></button>';
          }).join('') : '<div class="item static muted small">\u627E\u4E0D\u5230\u7B26\u5408\u7684\u597D\u53CB</div>';
        }
        var fq = root.querySelector('#fq'); if (fq) fq.oninput = draw;
        var fs = root.querySelector('#fs'); if (fs) fs.onchange = draw;
        draw();
      }
    };
  });

  A.acts.unblock = function (el) {
    A.busy(el, function () { return A.api('friend.block', { userId: el.getAttribute('data-id'), block: false }).then(function () { A.render(); }); });
  };

  // ---------------------------------------------------- friend detail
  A.route('/friends/:id', function (p) {
    var r = needAuth(); if (r) return { redirect: r };
    var d = A.data, uid = p.id, me = d.me.id;
    var u = A.user(uid);
    var fr = d.friends.filter(function (f) { return f.user_id === uid; })[0];
    var isFriend = fr && fr.status === 'accepted';
    var bal = A.friendBal(uid);
    var h = A.topbar(u.deleted ? '\u5DF2\u522A\u9664\u7684\u4F7F\u7528\u8005' : u.name, { right: fr ? '<button class="icon-btn" data-act="friendMenu" data-id="' + uid + '" aria-label="\u66F4\u591A">' + A.icon('more') + '</button>' : '' });
    h += '<div class="hero"><div style="display:flex;justify-content:center;margin-bottom:8px">' + A.avatar(uid, 'lg') + '</div>' +
      '<div class="t">' + esc(A.uname(uid)) + '</div><div class="muted small">' + esc(u.email || '') + '</div></div>';

    if (!bal.length) {
      h += '<div class="card center"><div class="muted">\u4F60\u5011\u4E4B\u9593\u76EE\u524D\u6C92\u6709\u672A\u7D50\u6E05\u7684\u6B3E\u9805 \u2705</div></div>';
    } else {
      bal.forEach(function (b) {
        h += '<div class="card"><div class="row"><span class="grow"><span class="small muted">' + (b.total > 0 ? esc(u.name) + ' \u7E3D\u5171\u6B20\u4F60' : '\u4F60\u7E3D\u5171\u6B20 ' + esc(u.name)) + '</span><div class="amt ' + (b.total > 0 ? 'pos' : 'neg') + '" style="font-size:26px">' + A.fmt(Math.abs(b.total), b.cur) + '</div></span></div>' +
          '<div class="mt8">' + b.scopes.map(function (s) {
            return '<div class="kv"><span class="k">' + esc(A.scopeName(s.group_id)) + '</span><span class="v">' + (s.amount > 0 ? '\u6B20\u4F60 ' : '\u4F60\u6B20 ') + A.fmt(Math.abs(s.amount), b.cur) + '</span></div>';
          }).join('') + '</div><p class="hint">\u4E0D\u540C\u7FA4\u7D44\u7684\u6B20\u6B3E\u5206\u958B\u5217\u51FA\uFF1B\u5728\u5404\u7FA4\u7D44\u4E2D\u7D50\u6E05\u6703\u66F4\u65B0\u8A72\u7FA4\u7D44\u7684\u9918\u984D\u3002</p></div>';
      });
    }
    h += '<div class="btn-row mt12">' + (isFriend ? '<button class="btn" data-go="#/expense/new?friend=' + uid + '">\u65B0\u589E\u652F\u51FA</button>' : '') +
      (bal.length ? '<button class="btn soft" data-act="settleFriend" data-id="' + uid + '">\u7D50\u6E05</button>' : '') + '</div>';

    var exps = d.expenses.filter(function (e) { return (e.payers[uid] !== undefined || e.splits[uid] !== undefined) && (e.payers[me] !== undefined || e.splits[me] !== undefined || !e.group_id); });
    var sets = d.settlements.filter(function (s) { return (s.payer_id === uid && s.payee_id === me) || (s.payer_id === me && s.payee_id === uid); });
    var list = A.txList(exps, sets);
    h += '<h2 class="section">\u5171\u540C\u4EA4\u6613\u8207\u9084\u6B3E</h2>' + (list || '<div class="card muted small center">\u9084\u6C92\u6709\u5171\u540C\u4EA4\u6613</div>');
    return { html: h };
  });

  A.acts.settleFriend = function (el) {
    var uid = el.getAttribute('data-id');
    var bal = A.friendBal(uid);
    var scopes = [];
    bal.forEach(function (b) { b.scopes.forEach(function (s) { scopes.push({ gid: s.group_id, cur: b.cur, amount: s.amount }); }); });
    function go(s) {
      var me = A.me().id;
      var from = s.amount < 0 ? me : uid, to = s.amount < 0 ? uid : me;
      A.go('#/settle?group=' + (s.gid || '') + '&from=' + from + '&to=' + to + '&amount=' + Math.abs(s.amount) + '&cur=' + s.cur);
    }
    if (scopes.length === 1) { go(scopes[0]); return; }
    A.sheet('<h3>\u8981\u7D50\u6E05\u54EA\u4E00\u7B46\uFF1F</h3><div class="list">' + scopes.map(function (s, i) {
      return '<button class="item" data-i="' + i + '"><span class="grow title">' + esc(A.scopeName(s.gid)) + '</span><span class="right">' + A.balHtml(s.amount, s.cur) + '</span></button>';
    }).join('') + '</div>', function (sheetEl, sh) {
      sheetEl.querySelectorAll('[data-i]').forEach(function (b) { b.onclick = function () { sh.close(); go(scopes[Number(b.getAttribute('data-i'))]); }; });
    });
  };

  A.acts.friendMenu = function (el) {
    var uid = el.getAttribute('data-id');
    var fr = A.data.friends.filter(function (f) { return f.user_id === uid; })[0];
    A.sheet('<h3>' + esc(A.uname(uid)) + '</h3><div class="list">' +
      (fr && fr.status === 'accepted' ? '<button class="item" id="rm"><span class="grow title">\u79FB\u9664\u597D\u53CB</span></button>' : '') +
      '<button class="item" id="bl"><span class="grow title" style="color:var(--danger)">\u5C01\u9396</span></button></div><p class="hint">\u79FB\u9664\u6216\u5C01\u9396\u90FD\u4E0D\u6703\u522A\u9664\u904E\u53BB\u7684\u652F\u51FA\u7D00\u9304\u3002</p>',
    function (sel, sh) {
      var rm = sel.querySelector('#rm');
      if (rm) rm.onclick = function () {
        sh.close();
        var bal = A.friendBal(uid);
        var warn = bal.length ? '\u4F60\u5011\u4E4B\u9593\u9084\u6709\u672A\u7D50\u6E05\u91D1\u984D\uFF1A' + bal.map(function (b) { return A.fmt(b.total, b.cur, { signed: true }); }).join('\u3001') + '\u3002\n\u79FB\u9664\u5F8C\u6B77\u53F2\u7D00\u9304\u8207\u6B20\u6B3E\u4ECD\u6703\u4FDD\u7559\u3002' : '\u79FB\u9664\u5F8C\u6B77\u53F2\u7D00\u9304\u4ECD\u6703\u4FDD\u7559\u3002';
        A.confirm({ title: '\u79FB\u9664\u597D\u53CB\uFF1F', body: warn, ok: '\u79FB\u9664', danger: true }).then(function (ok) {
          if (!ok) return;
          A.api('friend.remove', { userId: uid, confirm: true }).then(function () { A.toast('\u5DF2\u79FB\u9664'); A.go('#/friends', true); }).catch(function (e) { A.toast(e.message, true); });
        });
      };
      sel.querySelector('#bl').onclick = function () {
        sh.close();
        A.confirm({ title: '\u5C01\u9396 ' + A.uname(uid) + '\uFF1F', body: '\u5C01\u9396\u5F8C\u5C0D\u65B9\u7121\u6CD5\u518D\u9080\u8ACB\u4F60\u6216\u50B3\u9001\u901A\u77E5\u7D66\u4F60\u3002\u6B77\u53F2\u7D00\u9304\u6703\u4FDD\u7559\u3002', ok: '\u5C01\u9396', danger: true }).then(function (ok) {
          if (!ok) return;
          A.api('friend.block', { userId: uid, block: true }).then(function () { A.toast('\u5DF2\u5C01\u9396'); A.go('#/friends', true); }).catch(function (e) { A.toast(e.message, true); });
        });
      };
    });
  };

  // ---------------------------------------------------- groups list
  A.route('/groups', function () {
    var r = needAuth(); if (r) return { redirect: r };
    var d = A.data;
    var h = A.topbar('\u7FA4\u7D44', { back: false, right: '<button class="btn sm" data-go="#/groups/new">\uFF0B \u5EFA\u7ACB</button>' });
    h += A.offlineBanner();
    if (d.invites.length) {
      h += '<h2 class="section">\u7FA4\u7D44\u9080\u8ACB</h2><div class="list">' + d.invites.map(function (i) {
        return '<div class="item static"><span class="group-ico">' + A.gtype(i.type).icon + '</span><span class="grow"><span class="title" style="display:block">' + esc(i.name) + '</span><span class="sub" style="display:block">' + esc(i.by) + ' \u9080\u8ACB\u4F60\u52A0\u5165</span></span>' +
          '<button class="btn sm secondary" data-act="inviteRespond" data-id="' + i.group_id + '" data-accept="0">\u5A49\u62D2</button><button class="btn sm" data-act="inviteRespond" data-id="' + i.group_id + '" data-accept="1">\u52A0\u5165</button></div>';
      }).join('') + '</div>';
    }
    var sorted = d.groups.slice().sort(function (a, b) { return A.lastAct(b) < A.lastAct(a) ? -1 : 1; });
    var active = sorted.filter(function (g) { return g.myStatus === 'active' && g.status === 'active'; });
    var archived = sorted.filter(function (g) { return g.myStatus === 'active' && g.status === 'archived'; });
    var left = sorted.filter(function (g) { return g.myStatus !== 'active'; });
    if (!active.length && !archived.length && !d.invites.length) {
      h += '<div class="card mt16">' + A.empty('\uD83E\uDDF3', '\u9084\u6C92\u6709\u7FA4\u7D44', '\u65C5\u904A\u3001\u5BA4\u53CB\u3001\u60C5\u4FB6\u3001\u805A\u9910\u90FD\u53EF\u4EE5\u5EFA\u4E00\u500B\u7FA4\u7D44\uFF0C\u652F\u51FA\u6703\u81EA\u52D5\u7B97\u597D\u6BCF\u500B\u4EBA\u7684\u4EFD\u3002', '<button class="btn" data-go="#/groups/new">\u5EFA\u7ACB\u7FA4\u7D44</button>') + '</div>';
    }
    if (active.length) h += '<div class="list mt12">' + active.map(A.groupItem).join('') + '</div>';
    if (archived.length) h += '<h2 class="section">\u5DF2\u5C01\u5B58</h2><div class="list">' + archived.map(A.groupItem).join('') + '</div>';
    if (left.length) h += '<h2 class="section">\u5DF2\u96E2\u958B\u7684\u7FA4\u7D44</h2><div class="list">' + left.map(A.groupItem).join('') + '</div>';
    return { html: h, tab: 'groups' };
  });

  // ---------------------------------------------------- activity
  A.route('/activity', function (p, q) {
    var r = needAuth(); if (r) return { redirect: r };
    var acts = A.data.activity.filter(function (a) { return !q.group || a.group_id === q.group; });
    var h = A.topbar('\u6D3B\u52D5\u7D00\u9304');
    h += acts.length ? '<div class="list">' + acts.map(A.actItem).join('') + '</div>' : A.empty('\uD83D\uDDD2\uFE0F', '\u9084\u6C92\u6709\u6D3B\u52D5', '');
    return { html: h };
  });
  A.actItem = function (a) {
    var link = A.actLink(a);
    var scope = a.group_id ? A.scopeName(a.group_id) : '';
    return '<button class="item"' + (link ? ' data-go="' + link + '"' : '') + '>' + A.avatar(a.actor, 'sm') +
      '<span class="grow"><span style="display:block;font-size:14px;white-space:normal">' + A.actText(a) + '</span>' +
      '<span class="sub" style="display:block">' + esc(scope ? scope + ' \u00B7 ' : '') + A.ftime(a.created_at) + '</span></span></button>';
  };

  // ---------------------------------------------------- notifications
  A.route('/notifications', function () {
    var r = needAuth(); if (r) return { redirect: r };
    var ns = A.data.notifications;
    var h = A.topbar('\u901A\u77E5');
    h += ns.length ? '<div class="list">' + ns.map(function (n) {
      return '<button class="item"' + (n.link ? ' data-go="' + esc(n.link) + '"' : '') + ' style="' + (n.read ? '' : 'background:var(--primary-light)') + '">' +
        '<span class="grow"><span style="display:block;font-size:14px;white-space:normal">' + (n.read ? '' : '<span class="sr-only">\u672A\u8B80\uFF1A</span>') + A.notifText(n) + '</span>' +
        '<span class="sub" style="display:block">' + A.ftime(n.created_at) + '</span></span></button>';
    }).join('') + '</div>' : A.empty('\uD83D\uDD14', '\u6C92\u6709\u901A\u77E5', '\u6709\u4EBA\u65B0\u589E\u652F\u51FA\u3001\u9084\u6B3E\u6216\u9080\u8ACB\u4F60\u6642\uFF0C\u6703\u51FA\u73FE\u5728\u9019\u88E1\u3002');
    return {
      html: h,
      mount: function () {
        if (ns.some(function (n) { return !n.read; })) A.api('notif.read', {}).catch(function () { });
      }
    };
  });

  // ---------------------------------------------------- profile
  A.route('/profile', function () {
    var r = needAuth(); if (r) return { redirect: r };
    var me = A.data.me;
    var colors = ['#218B50', '#2F6FB2', '#B4523A', '#7A4FB0', '#C08A1E', '#2E8C8C', '#B0457A', '#5B6B2E'];
    var h = A.topbar('\u5E33\u6236', { back: false });
    h += '<div class="hero"><span class="avatar lg" style="background:' + esc(me.color) + ';margin:0 auto 8px">' + esc(A.initials(me.name)) + '</span>' +
      '<div class="t">' + esc(me.name) + '</div><div class="muted small">' + esc(me.email) + '</div></div>';
    h += '<h2 class="section">\u500B\u4EBA\u8CC7\u6599</h2><div class="card">' +
      '<div class="field"><label for="pn">\u986F\u793A\u540D\u7A31</label><input id="pn" class="input" maxlength="40" value="' + esc(me.name) + '"></div>' +
      '<div class="field"><label for="pc">\u9810\u8A2D\u8CA8\u5E63</label><select id="pc" class="input">' + A.curOptions(me.currency) + '</select></div>' +
      '<div class="field"><span class="label">\u982D\u50CF\u984F\u8272</span><div class="chips">' + colors.map(function (c) {
        return '<button class="avatar sm" data-color="' + c + '" style="background:' + c + ';border:3px solid ' + (c === me.color ? 'var(--text)' : 'transparent') + '" aria-label="\u984F\u8272 ' + c + '"></button>';
      }).join('') + '</div></div>' +
      '<button class="btn block" id="psave">\u5132\u5B58</button></div>';
    h += '<h2 class="section">\u901A\u77E5</h2><div class="list"><div class="switch-row"><span><b>E-mail \u901A\u77E5</b><br><span class="small muted">\u6709\u65B0\u652F\u51FA\u3001\u9084\u6B3E\u6216\u9080\u8ACB\u6642\u5BC4\u4FE1\u7D66\u6211</span></span>' +
      '<label class="switch"><input type="checkbox" id="pem"' + (me.prefs && me.prefs.emailNotify ? ' checked' : '') + '><span></span></label></div>' +
      '<div class="switch-row small muted">App \u5167\u901A\u77E5\u4E00\u5F8B\u958B\u555F\uFF0C\u53EF\u5728\u9996\u9801\u53F3\u4E0A\u89D2\u67E5\u770B\u3002</div></div>';
    h += '<h2 class="section">\u529F\u80FD</h2><div class="list">' +
      '<button class="item" data-go="#/balances"><span class="grow title">\u9918\u984D\u7E3D\u89BD</span><span class="muted">\u203A</span></button>' +
      '<button class="item" data-go="#/search"><span class="grow title">\u641C\u5C0B\u3001\u7BE9\u9078\u8207 CSV \u532F\u51FA</span><span class="muted">\u203A</span></button>' +
      '<button class="item" data-go="#/reports"><span class="grow title">\u7D71\u8A08\u5831\u8868</span><span class="muted">\u203A</span></button>' +
      '<button class="item" data-go="#/recurring"><span class="grow title">\u5B9A\u671F\u652F\u51FA</span><span class="muted">\u203A</span></button>' +
      '<button class="item" data-go="#/activity"><span class="grow title">\u6D3B\u52D5\u7D00\u9304</span><span class="muted">\u203A</span></button></div>';
    h += '<h2 class="section">\u5B89\u5168\u8207\u96B1\u79C1</h2><div class="list">' +
      '<button class="item" data-act="changePw"><span class="grow title">\u8B8A\u66F4\u5BC6\u78BC</span><span class="muted">\u203A</span></button>' +
      '<button class="item" data-act="exportMe"><span class="grow title">\u532F\u51FA\u6211\u7684\u8CC7\u6599\uFF08JSON\uFF09</span><span class="muted">\u203A</span></button>' +
      '<button class="item" data-act="logout"><span class="grow title">\u767B\u51FA</span></button>' +
      '<button class="item" data-act="deleteMe"><span class="grow title" style="color:var(--danger)">\u522A\u9664\u5E33\u865F</span></button></div>';
    h += '<h2 class="section">\u95DC\u65BC</h2><div class="card small muted">\u7248\u672C ' + esc(window.APP_CONFIG.VERSION) + '<br>\u5F8C\u7AEF\uFF1A<span class="code-box" style="display:block;margin-top:6px">' + esc(A.apiUrl()) + '</span>' +
      '<button class="link" data-go="#/setup">\u8B8A\u66F4\u5F8C\u7AEF\u7DB2\u5740</button><br>App \u53EA\u8A18\u9304\u5206\u5E33\u8207\u9084\u6B3E\u8CC7\u8A0A\uFF0C\u4E0D\u6703\u4EE3\u4F60\u8F49\u5E33\uFF1B\u9084\u6B3E\u8ACB\u5728\u9280\u884C\u3001\u73FE\u91D1\u6216\u652F\u4ED8 App \u5B8C\u6210\u5F8C\u518D\u8A18\u9304\u3002</div>';
    return {
      html: h, tab: 'profile',
      mount: function (root) {
        var color = me.color;
        root.querySelectorAll('[data-color]').forEach(function (b) {
          b.onclick = function () {
            color = b.getAttribute('data-color');
            root.querySelectorAll('[data-color]').forEach(function (x) { x.style.borderColor = x === b ? 'var(--text)' : 'transparent'; });
          };
        });
        root.querySelector('#psave').onclick = function () {
          var name = root.querySelector('#pn').value.trim();
          if (!name) { A.toast('\u8ACB\u8F38\u5165\u540D\u7A31', true); return; }
          A.busy(this, function () {
            return A.api('me.update', { name: name, currency: root.querySelector('#pc').value, color: color }).then(function () { A.toast('\u5DF2\u5132\u5B58'); A.render(); });
          });
        };
        root.querySelector('#pem').onchange = function () {
          var v = this.checked, cb = this;
          A.api('me.update', { prefs: { emailNotify: v } }).then(function () { A.toast(v ? '\u5DF2\u958B\u555F E-mail \u901A\u77E5' : '\u5DF2\u95DC\u9589 E-mail \u901A\u77E5'); })
            .catch(function (e) { cb.checked = !v; A.toast(e.message, true); });
        };
      }
    };
  });

  A.acts.logout = function () {
    A.confirm({ title: '\u767B\u51FA\uFF1F', ok: '\u767B\u51FA' }).then(function (ok) {
      if (!ok) return;
      A.api('auth.logout', {}).catch(function () { }).finally(function () { A.logoutLocal(); A.go('#/login', true); });
    });
  };

  A.acts.changePw = function () {
    A.sheet('<h3>\u8B8A\u66F4\u5BC6\u78BC</h3><div class="field"><label for="o">\u76EE\u524D\u5BC6\u78BC</label><input id="o" class="input" type="password" autocomplete="current-password"></div>' +
      '<div class="field"><label for="n">\u65B0\u5BC6\u78BC</label><input id="n" class="input" type="password" autocomplete="new-password"><p class="hint">\u81F3\u5C11 10 \u500B\u5B57\uFF0C\u9700\u5305\u542B\u82F1\u6587\u5B57\u6BCD\u548C\u6578\u5B57\u3002\u8B8A\u66F4\u5F8C\u5176\u4ED6\u88DD\u7F6E\u6703\u88AB\u767B\u51FA\u3002</p></div>' +
      '<div class="btn-row"><button class="btn secondary" data-close>\u53D6\u6D88</button><button class="btn" id="ok">\u8B8A\u66F4</button></div>', function (el, sh) {
      el.querySelector('#ok').onclick = function () {
        A.busy(this, function () {
          return A.api('me.password', { old: el.querySelector('#o').value, password: el.querySelector('#n').value }).then(function () { A.toast('\u5BC6\u78BC\u5DF2\u66F4\u65B0'); sh.close(); });
        });
      };
    });
  };

  A.acts.exportMe = function (el) {
    A.busy(el, function () {
      return A.api('me.export', {}).then(function (d) {
        A.download('splitapp-export-' + A.today() + '.json', JSON.stringify(d.export, null, 2), 'application/json');
      });
    });
  };

  A.acts.deleteMe = function () {
    var t = A.data.balances.totals, open = Object.keys(t).filter(function (c) { return t[c].owe || t[c].owed; });
    var warn = open.length ? '\u4F60\u9084\u6709\u672A\u7D50\u6E05\u7684\u6B3E\u9805\uFF08' + open.map(function (c) { return c + ' \u6DE8\u984D ' + A.fmt(t[c].net, c, { signed: true }); }).join('\u3001') + '\uFF09\u3002\u522A\u9664\u5F8C\uFF0C\u5176\u4ED6\u4EBA\u7684\u6B77\u53F2\u7D00\u9304\u4ECD\u6703\u4FDD\u7559\uFF0C\u4F46\u4F60\u7684\u540D\u5B57\u6703\u986F\u793A\u70BA\u300C\u5DF2\u522A\u9664\u7684\u4F7F\u7528\u8005\u300D\u3002' :
      '\u522A\u9664\u5F8C\u7121\u6CD5\u5FA9\u539F\u3002\u70BA\u4E86\u8B93\u5176\u4ED6\u4EBA\u7684\u5E33\u76EE\u7DAD\u6301\u6B63\u78BA\uFF0C\u5171\u540C\u652F\u51FA\u7D00\u9304\u6703\u4FDD\u7559\u4E26\u533F\u540D\u5316\u3002';
    A.confirm({ title: '\u522A\u9664\u5E33\u865F', body: warn + '\n\n\u8ACB\u8F38\u5165\u5BC6\u78BC\u78BA\u8A8D\uFF1A', input: true, html: '<div class="field"><input class="input" type="password" autocomplete="current-password"></div>', ok: '\u522A\u9664\u5E33\u865F', danger: true }).then(function (pw) {
      if (!pw) return;
      A.api('me.delete', { password: pw, confirm: true }).then(function () { A.logoutLocal(); A.toast('\u5E33\u865F\u5DF2\u522A\u9664'); A.go('#/login', true); }).catch(function (e) { A.toast(e.message, true); });
    });
  };

  /** Save text as a file (CSV/JSON). iOS Safari opens a share/preview sheet. */
  A.download = function (name, text, mime) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    if (navigator.canShare && navigator.share) {
      try {
        var file = new File([blob], name, { type: mime });
        if (navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(function () { }); return; }
      } catch (e) { /* fall through */ }
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
})();
