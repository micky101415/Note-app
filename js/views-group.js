/* views-group.js - create group, group detail, group settings & members */
(function () {
  'use strict';
  var A = window.A, esc = A.esc;

  // ---------------------------------------------------- create group
  A.route('/groups/new', function () {
    var r = A.needAuth(); if (r) return { redirect: r };
    var d = A.data, friends = A.friendIds();
    var F = { type: 'trip', members: {} };
    var h = A.topbar('\u5EFA\u7ACB\u7FA4\u7D44');
    h += '<div class="card"><div class="field"><label for="g-name">\u7FA4\u7D44\u540D\u7A31</label><input id="g-name" class="input" maxlength="60" placeholder="\u4F8B\u5982\uFF1A2026 \u6771\u4EAC\u65C5\u884C\u3001\u548C\u5E73\u6771\u8DEF\u7684\u5BB6"></div>' +
      '<div class="field"><span class="label">\u985E\u578B</span><div class="chips" id="g-type">' + A.GTYPES.map(function (t) { return '<button class="chip plain' + (t[0] === F.type ? ' on' : '') + '" data-t="' + t[0] + '">' + t[2] + ' ' + t[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label for="g-desc">\u63CF\u8FF0\uFF08\u9078\u586B\uFF09</label><input id="g-desc" class="input" maxlength="300"></div>' +
      '<div class="field" style="margin-bottom:0"><label for="g-cur">\u9810\u8A2D\u7D50\u7B97\u5E63\u5225</label><select id="g-cur" class="input">' + A.curOptions(d.me.currency) + '</select><p class="hint">\u7FA4\u7D44\u9918\u984D\u90FD\u4EE5\u9019\u500B\u5E63\u5225\u8A08\u7B97\uFF1B\u6709\u652F\u51FA\u5F8C\u5C31\u4E0D\u80FD\u66F4\u6539\u3002\u5916\u5E63\u652F\u51FA\u6703\u4F9D\u7576\u6642\u532F\u7387\u63DB\u7B97\u3002</p></div></div>';
    h += '<h2 class="section">\u52A0\u5165\u6210\u54E1</h2><div class="card">' +
      (friends.length ? '<div class="chips" id="g-mem">' + friends.map(function (u) { return '<button class="chip" data-u="' + u + '" aria-pressed="false">' + A.avatar(u, 'sm') + esc(A.uname(u)) + '<span class="tick"></span></button>'; }).join('') + '</div><p class="hint">\u597D\u53CB\u6703\u76F4\u63A5\u52A0\u5165\u7FA4\u7D44\u3002</p>' : '<p class="small muted" style="margin-top:0">\u4F60\u9084\u6C92\u6709\u597D\u53CB\uFF0C\u53EF\u4EE5\u7528 E-mail \u9080\u8ACB\uFF0C\u6216\u5EFA\u7ACB\u5F8C\u5206\u4EAB\u9080\u8ACB\u9023\u7D50\u3002</p>') +
      '<div class="field" style="margin:10px 0 0"><label for="g-emails">\u7528 E-mail \u9080\u8ACB\uFF08\u9078\u586B\uFF0C\u591A\u500B\u7528\u9017\u865F\u5206\u958B\uFF09</label><input id="g-emails" class="input" type="email" multiple autocapitalize="off" placeholder="a@example.com, b@example.com"><p class="hint">\u5C0D\u65B9\u9700\u8981\u63A5\u53D7\u9080\u8ACB\u624D\u6703\u52A0\u5165\u3002</p></div></div>';
    h += '<div class="sticky-save"><div class="inner"><button class="btn block" id="g-save">\u5EFA\u7ACB\u7FA4\u7D44</button></div></div>';
    return {
      html: h, form: true,
      mount: function (root) {
        root.querySelectorAll('#g-type [data-t]').forEach(function (b) { b.onclick = function () { F.type = b.getAttribute('data-t'); root.querySelectorAll('#g-type [data-t]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
        root.querySelectorAll('#g-mem [data-u]').forEach(function (b) {
          b.onclick = function () { var u = b.getAttribute('data-u'); F.members[u] = !F.members[u]; b.classList.toggle('on', F.members[u]); b.setAttribute('aria-pressed', String(F.members[u])); };
        });
        var idem = A.idem();
        root.querySelector('#g-save').onclick = function () {
          var name = root.querySelector('#g-name').value.trim();
          if (!name) { A.toast('\u8ACB\u8F38\u5165\u7FA4\u7D44\u540D\u7A31', true); root.querySelector('#g-name').focus(); return; }
          var emails = root.querySelector('#g-emails').value.split(/[,\s;]+/).filter(Boolean);
          A.busy(this, function () {
            return A.api('group.create', {
              name: name, type: F.type, description: root.querySelector('#g-desc').value, currency: root.querySelector('#g-cur').value,
              userIds: Object.keys(F.members).filter(function (u) { return F.members[u]; }), emails: emails, appUrl: location.origin + location.pathname
            }, { idem: idem }).then(function (res) { A.dirty = false; A.toast('\u7FA4\u7D44\u5DF2\u5EFA\u7ACB'); A.go('#/groups/' + res.id, true); });
          });
        };
      }
    };
  });

  // ---------------------------------------------------- group detail
  A.route('/groups/:id', function (p, q) {
    var r = A.needAuth(); if (r) return { redirect: r };
    var g = A.group(p.id);
    if (!g) return { html: A.topbar('\u7FA4\u7D44') + A.empty('\uD83D\uDD0D', '\u627E\u4E0D\u5230\u9019\u500B\u7FA4\u7D44', '\u53EF\u80FD\u5DF2\u89E3\u6563\uFF0C\u6216\u4F60\u4E0D\u662F\u6210\u54E1\u3002') };
    var d = A.data, me = d.me.id;
    var tab = q.tab || 'expenses';
    var b = d.balances.groups[g.id] || { nets: {}, pairs: {}, simplified: [], relations: [], total: 0, my: 0 };
    var active = g.myStatus === 'active';
    var canAdd = active && g.status === 'active';
    var ids = A.activeMemberIds(g);
    var h = A.topbar(g.name, { right: active ? '<button class="icon-btn" data-go="#/groups/' + g.id + '/settings" aria-label="\u7FA4\u7D44\u8A2D\u5B9A">' + A.icon('gear') + '</button>' : '' });
    h += A.offlineBanner();
    if (g.status === 'archived') h += '<div class="banner">\u6B64\u7FA4\u7D44\u5DF2\u5C01\u5B58\uFF0C\u53EA\u80FD\u67E5\u770B\u7D00\u9304\u8207\u8A18\u9304\u9084\u6B3E\u3002' + (g.myRole === 'admin' && active ? '\u53EF\u5728\u8A2D\u5B9A\u4E2D\u91CD\u65B0\u555F\u7528\u3002' : '') + '</div>';
    if (!active) h += '<div class="banner">\u4F60\u5DF2\u96E2\u958B\u9019\u500B\u7FA4\u7D44\uFF0C\u4EE5\u4E0B\u70BA\u6B77\u53F2\u7D00\u9304\uFF08\u552F\u8B80\uFF09\u3002</div>';
    h += '<div class="card"><div class="row"><span class="group-ico" aria-hidden="true">' + A.gtype(g.type).icon + '</span><span class="grow"><b>' + esc(g.name) + '</b><div class="small muted">' + A.gtype(g.type).name + ' \u00B7 ' + ids.length + ' \u4F4D\u6210\u54E1 \u00B7 ' + g.currency + '</div></span>' + A.avatars(ids, 5) + '</div>' +
      (g.description ? '<p class="small muted" style="margin:10px 0 0">' + esc(g.description) + '</p>' : '') + '</div>';
    h += '<div class="stat-row mt12"><div class="card"><div class="k">\u7FA4\u7D44\u7E3D\u652F\u51FA</div><div class="v">' + A.fmt(b.total, g.currency) + '</div></div>' +
      '<div class="card"><div class="k">\u6211\u7684\u9918\u984D</div><div class="v ' + (b.my > 0 ? 'pos' : b.my < 0 ? 'neg' : 'zero') + '">' + (b.my > 0 ? '\u61C9\u6536 ' : b.my < 0 ? '\u61C9\u4ED8 ' : '') + A.fmt(Math.abs(b.my), g.currency) + '</div></div></div>';
    h += '<div class="btn-row mt12">' + (canAdd ? '<button class="btn" data-go="#/expense/new?group=' + g.id + '">\u65B0\u589E\u652F\u51FA</button>' : '') +
      '<button class="btn soft" data-go="#/groups/' + g.id + '?tab=balances">\u7D50\u6E05</button></div>';
    var tabs = [['expenses', '\u652F\u51FA'], ['balances', '\u9918\u984D'], ['activity', '\u6D3B\u52D5'], ['recurring', '\u5B9A\u671F']];
    h += '<div class="tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" aria-selected="' + (t[0] === tab) + '" class="' + (t[0] === tab ? 'on' : '') + '" data-go="#/groups/' + g.id + '?tab=' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';

    if (tab === 'expenses') {
      var showVoid = q.voided === '1';
      var exps = d.expenses.filter(function (e) { return e.group_id === g.id && (showVoid || e.status === 'active'); });
      var sets = d.settlements.filter(function (s) { return s.group_id === g.id && (showVoid || s.status !== 'voided'); });
      var list = A.txList(exps, sets, { noScope: true });
      h += list || '<div class="card">' + A.empty('\uD83E\uDDFE', '\u9084\u6C92\u6709\u652F\u51FA', '\u7B2C\u4E00\u7B46\u652F\u51FA\u65B0\u589E\u5F8C\uFF0C\u7CFB\u7D71\u6703\u81EA\u52D5\u7B97\u51FA\u6BCF\u500B\u4EBA\u7684\u61C9\u4ED8\u8207\u61C9\u6536\u3002', canAdd ? '<button class="btn" data-go="#/expense/new?group=' + g.id + '">\u65B0\u589E\u7B2C\u4E00\u7B46\u652F\u51FA</button>' : '') + '</div>';
      h += '<p class="center"><a class="small" href="#/groups/' + g.id + '?tab=expenses' + (showVoid ? '' : '&voided=1') + '">' + (showVoid ? '\u96B1\u85CF\u5DF2\u522A\u9664\uFF0F\u64A4\u92B7\u7684\u7D00\u9304' : '\u986F\u793A\u5DF2\u522A\u9664\uFF0F\u64A4\u92B7\u7684\u7D00\u9304') + '</a></p>';
    }

    if (tab === 'balances') {
      var all = A.memberIds(g).concat(Object.keys(b.nets)).filter(function (v, i, a) { return a.indexOf(v) === i; });
      all.sort(function (x, y) { return (b.nets[y] || 0) - (b.nets[x] || 0); });
      h += '<h2 class="section">\u6BCF\u4F4D\u6210\u54E1\u6DE8\u984D</h2><div class="list">' + all.map(function (u) {
        var v = b.nets[u] || 0;
        var m = g.members.filter(function (x) { return x.user_id === u; })[0];
        return '<div class="item static">' + A.avatar(u) + '<span class="grow"><span class="title" style="display:block">' + esc(A.uname(u, { full: true })) + '</span>' +
          (m && m.status !== 'active' ? '<span class="sub" style="display:block">\u5DF2\u96E2\u958B\u7FA4\u7D44</span>' : '') + '</span><span class="right">' +
          (v ? '<span class="amt ' + (v > 0 ? 'pos' : 'neg') + '"><span class="amt-label">' + (v > 0 ? '\u61C9\u6536' : '\u61C9\u4ED8') + '</span>' + A.fmt(Math.abs(v), g.currency) + '</span>' : '<span class="amt zero"><span class="amt-label">\u5DF2\u7D50\u6E05</span></span>') + '</span></div>';
      }).join('') + '</div>';
      var view = q.view || (g.settings.simplify ? 'simple' : 'raw');
      var rel = view === 'simple' ? b.simplified : Object.keys(b.pairs).map(function (k) { var ab = k.split('|'); return { from: ab[0], to: ab[1], amount: b.pairs[k] }; });
      h += '<h2 class="section">' + (view === 'simple' ? '\u5EFA\u8B70\u9084\u6B3E\uFF08\u5DF2\u7C21\u5316\uFF09' : '\u539F\u59CB\u50B5\u52D9\u95DC\u4FC2') + '</h2>';
      h += '<div class="seg" style="margin-bottom:8px"><button class="' + (view === 'simple' ? 'on' : '') + '" data-go="#/groups/' + g.id + '?tab=balances&view=simple">\u7C21\u5316\u5F8C</button><button class="' + (view === 'raw' ? 'on' : '') + '" data-go="#/groups/' + g.id + '?tab=balances&view=raw">\u539F\u59CB\u660E\u7D30</button></div>';
      if (!rel.length) h += '<div class="card center muted">\uD83C\uDF89 \u5927\u5BB6\u90FD\u7D50\u6E05\u4E86</div>';
      else h += '<div class="list">' + rel.map(function (x) {
        return '<div class="suggest">' + A.avatar(x.from, 'sm') + '<span class="grow" style="font-size:14px"><b>' + esc(A.uname(x.from)) + '</b> <span class="arrow">\u4ED8\u7D66 \u2192</span> <b>' + esc(A.uname(x.to)) + '</b><div class="amt" style="font-size:16px">' + A.fmt(x.amount, g.currency) + '</div></span>' +
          (active || x.from === me || x.to === me ? '<button class="btn sm soft" data-go="#/settle?group=' + g.id + '&from=' + x.from + '&to=' + x.to + '&amount=' + x.amount + '">\u8A18\u9304\u9084\u6B3E</button>' : '') + '</div>';
      }).join('') + '</div>';
      h += '<p class="hint">' + (view === 'simple' ? '\u7C21\u5316\u53EA\u6703\u6E1B\u5C11\u8F49\u5E33\u6B21\u6578\uFF0C\u4E0D\u6703\u6539\u8B8A\u4EFB\u4F55\u4EBA\u7684\u6DE8\u984D\u3002\u9019\u662F\u5EFA\u8B70\uFF0C\u8A18\u9304\u9084\u6B3E\u5F8C\u624D\u6703\u66F4\u65B0\u9918\u984D\u3002' : '\u4F9D\u6BCF\u7B46\u652F\u51FA\u76F4\u63A5\u8A08\u7B97\u7684\u300C\u8AB0\u6B20\u8AB0\u300D\uFF0C\u6C92\u6709\u5408\u4F75\u6216\u7C21\u5316\u3002') + '</p>';
    }

    if (tab === 'activity') {
      var acts = d.activity.filter(function (a) { return a.group_id === g.id; });
      h += acts.length ? '<div class="list">' + acts.map(A.actItem).join('') + '</div>' : '<div class="card center muted">\u9084\u6C92\u6709\u6D3B\u52D5</div>';
    }

    if (tab === 'recurring') {
      var recs = d.recurring.filter(function (x) { return x.group_id === g.id; });
      h += recs.length ? '<div class="list">' + recs.map(A.recurringItem).join('') + '</div>' : '<div class="card">' + A.empty('\uD83D\uDD01', '\u6C92\u6709\u5B9A\u671F\u652F\u51FA', '\u65B0\u589E\u652F\u51FA\u6642\u6253\u958B\u300C\u8A2D\u70BA\u5B9A\u671F\u652F\u51FA\u300D\uFF0C\u4F8B\u5982\u6BCF\u6708\u623F\u79DF\u3001\u6C34\u96FB\u3001\u7DB2\u8DEF\u8CBB\u3002', canAdd ? '<button class="btn" data-go="#/expense/new?group=' + g.id + '">\u65B0\u589E\u652F\u51FA</button>' : '') + '</div>';
    }
    return { html: h };
  });

  // ---------------------------------------------------- group settings
  A.route('/groups/:id/settings', function (p) {
    var r = A.needAuth(); if (r) return { redirect: r };
    var g = A.group(p.id);
    if (!g || g.myStatus !== 'active') return { redirect: '#/groups' };
    var d = A.data, me = d.me.id, admin = g.myRole === 'admin';
    var canInvite = g.status === 'active' && (admin || g.settings.membersCanInvite);
    var h = A.topbar('\u7FA4\u7D44\u8A2D\u5B9A');
    if (admin) {
      h += '<h2 class="section">\u57FA\u672C\u8CC7\u8A0A</h2><div class="card">' +
        '<div class="field"><label for="s-name">\u7FA4\u7D44\u540D\u7A31</label><input id="s-name" class="input" maxlength="60" value="' + esc(g.name) + '"></div>' +
        '<div class="field"><label for="s-desc">\u63CF\u8FF0</label><input id="s-desc" class="input" maxlength="300" value="' + esc(g.description) + '"></div>' +
        '<div class="field"><label for="s-type">\u985E\u578B</label><select id="s-type" class="input">' + A.GTYPES.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === g.type ? ' selected' : '') + '>' + t[2] + ' ' + t[1] + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="s-cur">\u7D50\u7B97\u5E63\u5225</label><select id="s-cur" class="input">' + A.curOptions(g.currency) + '</select><p class="hint">\u5DF2\u6709\u652F\u51FA\u6216\u9084\u6B3E\u5F8C\u4E0D\u80FD\u66F4\u6539\uFF0C\u4EE5\u514D\u820A\u5E33\u91D1\u984D\u88AB\u91CD\u65B0\u63DB\u7B97\u3002</p></div>' +
        '<button class="btn block" id="s-save">\u5132\u5B58</button></div>';
      var st = g.settings;
      var sw = function (k, title, sub) { return '<div class="switch-row"><span><b>' + title + '</b><br><span class="small muted">' + sub + '</span></span><label class="switch"><input type="checkbox" data-set="' + k + '"' + (st[k] ? ' checked' : '') + '><span></span></label></div>'; };
      h += '<h2 class="section">\u6B0A\u9650\u8207\u898F\u5247</h2><div class="list">' +
        sw('allowEditOthers', '\u6210\u54E1\u53EF\u7DE8\u8F2F\u4ED6\u4EBA\u652F\u51FA', '\u95DC\u9589\u6642\uFF0C\u53EA\u6709\u5EFA\u7ACB\u8005\u8207\u7BA1\u7406\u8005\u80FD\u7DE8\u8F2F') +
        sw('allowDelete', '\u6210\u54E1\u53EF\u522A\u9664\u652F\u51FA', '\u95DC\u9589\u6642\uFF0C\u53EA\u6709\u5EFA\u7ACB\u8005\u8207\u7BA1\u7406\u8005\u80FD\u522A\u9664') +
        sw('membersCanInvite', '\u6210\u54E1\u53EF\u9080\u8ACB\u65B0\u6210\u54E1', '\u95DC\u9589\u6642\uFF0C\u53EA\u6709\u7BA1\u7406\u8005\u80FD\u9080\u8ACB') +
        sw('confirmSettlements', '\u9084\u6B3E\u9700\u6536\u6B3E\u4EBA\u78BA\u8A8D', '\u958B\u555F\u5F8C\uFF0C\u9084\u6B3E\u8981\u5C0D\u65B9\u6309\u300C\u78BA\u8A8D\u6536\u5230\u300D\u624D\u6703\u8A08\u5165') +
        sw('simplify', '\u9810\u8A2D\u986F\u793A\u7C21\u5316\u50B5\u52D9', '\u7528\u6700\u5C11\u7684\u8F49\u5E33\u6B21\u6578\u7D50\u6E05\uFF08\u4E0D\u6539\u8B8A\u4EFB\u4F55\u4EBA\u7684\u6DE8\u984D\uFF09') + '</div>';
    } else {
      h += '<div class="card"><b>' + esc(g.name) + '</b><div class="small muted">' + esc(g.description || '') + '</div><p class="hint">\u53EA\u6709\u7BA1\u7406\u8005\u53EF\u4EE5\u4FEE\u6539\u7FA4\u7D44\u8CC7\u8A0A\u8207\u898F\u5247\u3002</p></div>';
    }
    // members
    h += '<h2 class="section">\u6210\u54E1\uFF08' + A.activeMemberIds(g).length + '\uFF09</h2><div class="list">' + g.members.filter(function (m) { return m.status === 'active' || m.status === 'invited'; }).map(function (m) {
      var bal = (d.balances.groups[g.id] || { nets: {} }).nets[m.user_id] || 0;
      return '<div class="item static">' + A.avatar(m.user_id) + '<span class="grow"><span class="title" style="display:block">' + esc(A.uname(m.user_id, { full: true })) + '</span>' +
        '<span class="sub" style="display:block">' + (m.status === 'invited' ? '\u5DF2\u9080\u8ACB\uFF0C\u7B49\u5F85\u63A5\u53D7' : (m.role === 'admin' ? '\u7BA1\u7406\u8005' : '\u6210\u54E1') + (bal ? ' \u00B7 ' + (bal > 0 ? '\u61C9\u6536 ' : '\u61C9\u4ED8 ') + A.fmt(Math.abs(bal), g.currency) : '')) + '</span></span>' +
        (admin && m.user_id !== me ? '<button class="icon-btn" data-act="memberMenu" data-g="' + g.id + '" data-u="' + m.user_id + '" data-role="' + m.role + '" data-st="' + m.status + '" aria-label="\u7BA1\u7406\u6210\u54E1">' + A.icon('more') + '</button>' : '') + '</div>';
    }).join('') + '</div>';
    if (canInvite) {
      var nonMembers = A.friendIds().filter(function (u) { return !g.members.some(function (m) { return m.user_id === u && (m.status === 'active' || m.status === 'invited'); }); });
      h += '<h2 class="section">\u9080\u8ACB\u6210\u54E1</h2><div class="card">' +
        (nonMembers.length ? '<span class="label">\u5F9E\u597D\u53CB\u52A0\u5165</span><div class="chips" id="inv-f">' + nonMembers.map(function (u) { return '<button class="chip" data-u="' + u + '">' + A.avatar(u, 'sm') + esc(A.uname(u)) + '<span class="tick"></span></button>'; }).join('') + '</div>' : '') +
        '<div class="field mt12"><label for="inv-e">\u6216\u7528 E-mail \u9080\u8ACB</label><input id="inv-e" class="input" type="email" multiple autocapitalize="off" placeholder="\u591A\u500B\u7528\u9017\u865F\u5206\u958B"></div>' +
        '<button class="btn block" id="inv-go">\u9001\u51FA\u9080\u8ACB</button></div>';
    }
    if (admin && g.status === 'active') {
      h += '<h2 class="section">\u9080\u8ACB\u9023\u7D50</h2><div class="card">' +
        (g.links.length ? g.links.map(function (l) {
          var url = location.origin + location.pathname + '#/join/' + l.code;
          return '<div class="code-box">' + esc(url) + '</div><div class="row mt8"><span class="small muted grow">\u5DF2\u4F7F\u7528 ' + l.uses + '/' + l.max_uses + ' \u6B21 \u00B7 ' + A.fdate(l.expires_at.slice(0, 10)) + ' \u5230\u671F</span>' +
            '<button class="btn sm soft" data-act="shareLink" data-url="' + esc(url) + '">\u5206\u4EAB</button><button class="btn sm danger-soft" data-act="revokeLink" data-code="' + l.code + '">\u64A4\u92B7</button></div><hr style="border:0;border-top:1px solid var(--line);margin:12px 0">';
        }).join('') : '<p class="small muted" style="margin-top:0">\u6709\u9023\u7D50\u7684\u4EBA\u767B\u5165\u5F8C\u5C31\u80FD\u76F4\u63A5\u52A0\u5165\u7FA4\u7D44\u3002</p>') +
        '<div class="row"><select id="l-days" class="input grow" aria-label="\u6709\u6548\u671F\u9650"><option value="1">1 \u5929\u6709\u6548</option><option value="7" selected>7 \u5929\u6709\u6548</option><option value="30">30 \u5929\u6709\u6548</option></select>' +
        '<select id="l-uses" class="input grow" aria-label="\u4F7F\u7528\u6B21\u6578"><option value="1">\u53EF\u7528 1 \u6B21</option><option value="5">\u53EF\u7528 5 \u6B21</option><option value="10" selected>\u53EF\u7528 10 \u6B21</option><option value="50">\u53EF\u7528 50 \u6B21</option></select></div>' +
        '<button class="btn soft block mt8" id="l-new">\u7522\u751F\u65B0\u9023\u7D50</button></div>';
    }
    h += '<h2 class="section">\u5176\u4ED6</h2><div class="list">' +
      '<button class="item" data-go="#/activity?group=' + g.id + '"><span class="grow title">\u7FA4\u7D44\u6D3B\u52D5\u7D00\u9304</span><span class="muted">\u203A</span></button>' +
      '<button class="item" data-go="#/search?group=' + g.id + '"><span class="grow title">\u641C\u5C0B\u8207\u532F\u51FA\u6B64\u7FA4\u7D44\u652F\u51FA</span><span class="muted">\u203A</span></button>' +
      (admin ? '<button class="item" id="g-arch"><span class="grow title">' + (g.status === 'archived' ? '\u91CD\u65B0\u555F\u7528\u7FA4\u7D44' : '\u5C01\u5B58\u7FA4\u7D44') + '</span></button>' : '') +
      '<button class="item" id="g-leave"><span class="grow title" style="color:var(--danger)">\u96E2\u958B\u7FA4\u7D44</span></button>' +
      (admin ? '<button class="item" id="g-del"><span class="grow title" style="color:var(--danger)">\u89E3\u6563\u7FA4\u7D44</span></button>' : '') + '</div>';

    return {
      html: h,
      mount: function (root) {
        var $ = function (s) { return root.querySelector(s); };
        if ($('#s-save')) $('#s-save').onclick = function () {
          var payload = { groupId: g.id, name: $('#s-name').value, description: $('#s-desc').value, type: $('#s-type').value };
          if ($('#s-cur').value !== g.currency) payload.currency = $('#s-cur').value;
          A.busy(this, function () { return A.api('group.update', payload).then(function () { A.toast('\u5DF2\u5132\u5B58'); A.render(); }); });
        };
        root.querySelectorAll('[data-set]').forEach(function (cb) {
          cb.onchange = function () {
            var s = {}; s[cb.getAttribute('data-set')] = cb.checked;
            A.api('group.update', { groupId: g.id, settings: s }).then(function () { A.toast('\u5DF2\u66F4\u65B0'); }).catch(function (e) { cb.checked = !cb.checked; A.toast(e.message, true); });
          };
        });
        var sel = {};
        root.querySelectorAll('#inv-f [data-u]').forEach(function (b) { b.onclick = function () { var u = b.getAttribute('data-u'); sel[u] = !sel[u]; b.classList.toggle('on', sel[u]); }; });
        if ($('#inv-go')) $('#inv-go').onclick = function () {
          var userIds = Object.keys(sel).filter(function (u) { return sel[u]; });
          var emails = $('#inv-e').value.split(/[,\s;]+/).filter(Boolean);
          if (!userIds.length && !emails.length) { A.toast('\u8ACB\u9078\u64C7\u597D\u53CB\u6216\u8F38\u5165 E-mail', true); return; }
          A.busy(this, function () {
            return A.api('group.addMembers', { groupId: g.id, userIds: userIds, emails: emails, appUrl: location.origin + location.pathname }).then(function (res) {
              var rr = res.result || {};
              A.toast((rr.added && rr.added.length ? '\u5DF2\u52A0\u5165 ' + rr.added.length + ' \u4EBA' : '') + (rr.invited && rr.invited.length ? (rr.added && rr.added.length ? '\uFF0C' : '') + '\u5DF2\u9080\u8ACB ' + rr.invited.length + ' \u4EBA' : '') || '\u5B8C\u6210');
              A.render();
            });
          });
        };
        if ($('#l-new')) $('#l-new').onclick = function () {
          A.busy(this, function () { return A.api('group.linkCreate', { groupId: g.id, days: Number($('#l-days').value), maxUses: Number($('#l-uses').value) }).then(function () { A.toast('\u5DF2\u7522\u751F\u9080\u8ACB\u9023\u7D50'); A.render(); }); });
        };
        if ($('#g-arch')) $('#g-arch').onclick = function () {
          var arch = g.status !== 'archived';
          A.confirm({ title: arch ? '\u5C01\u5B58\u7FA4\u7D44\uFF1F' : '\u91CD\u65B0\u555F\u7528\u7FA4\u7D44\uFF1F', body: arch ? '\u5C01\u5B58\u5F8C\u4E0D\u80FD\u65B0\u589E\u652F\u51FA\uFF0C\u4F46\u6B77\u53F2\u7D00\u9304\u4ECD\u53EF\u67E5\u770B\uFF0C\u4E5F\u9084\u80FD\u8A18\u9304\u9084\u6B3E\u3002\u4E4B\u5F8C\u53EF\u4EE5\u91CD\u65B0\u555F\u7528\u3002' : '\u91CD\u65B0\u555F\u7528\u5F8C\u53EF\u4EE5\u7E7C\u7E8C\u65B0\u589E\u652F\u51FA\u3002', ok: arch ? '\u5C01\u5B58' : '\u555F\u7528' }).then(function (ok) {
            if (ok) A.api('group.archive', { groupId: g.id, archived: arch }).then(function () { A.toast(arch ? '\u5DF2\u5C01\u5B58' : '\u5DF2\u91CD\u65B0\u555F\u7528'); A.render(); }).catch(function (e) { A.toast(e.message, true); });
          });
        };
        $('#g-leave').onclick = function () {
          var my = (d.balances.groups[g.id] || { my: 0 }).my;
          var body = my ? '\u4F60\u5728\u9019\u500B\u7FA4\u7D44\u9084\u6709\u672A\u7D50\u6E05\u91D1\u984D\uFF1A' + (my > 0 ? '\u61C9\u6536 ' : '\u61C9\u4ED8 ') + A.fmt(Math.abs(my), g.currency) + '\u3002\n\u5EFA\u8B70\u5148\u5B8C\u6210\u7D50\u7B97\u3002\u96E2\u958B\u5F8C\u50B5\u52D9\u6703\u4FDD\u7559\u5728\u6B77\u53F2\u7D00\u9304\u4E2D\uFF0C\u4F60\u4E5F\u4E0D\u80FD\u518D\u65B0\u589E\u9019\u500B\u7FA4\u7D44\u7684\u652F\u51FA\u3002' :
            '\u96E2\u958B\u5F8C\u4E0D\u80FD\u518D\u65B0\u589E\u9019\u500B\u7FA4\u7D44\u7684\u652F\u51FA\uFF0C\u6B77\u53F2\u7D00\u9304\u6703\u4FDD\u7559\u3002';
          A.confirm({ title: '\u96E2\u958B\u300C' + g.name + '\u300D\uFF1F', body: body, ok: '\u96E2\u958B\u7FA4\u7D44', danger: true, cancel: my ? '\u5148\u53BB\u7D50\u7B97' : '\u53D6\u6D88' }).then(function (ok) {
            if (!ok) { if (my) A.go('#/groups/' + g.id + '?tab=balances'); return; }
            A.api('group.leave', { groupId: g.id, confirm: true }).then(function () { A.toast('\u5DF2\u96E2\u958B\u7FA4\u7D44'); A.go('#/groups', true); }).catch(function (e) { A.toast(e.message, true); });
          });
        };
        if ($('#g-del')) $('#g-del').onclick = function () {
          var nets = (d.balances.groups[g.id] || { nets: {} }).nets;
          var open = Object.keys(nets).length;
          A.confirm({ title: '\u89E3\u6563\u300C' + g.name + '\u300D\uFF1F', body: (open ? '\u26A0\uFE0F \u7FA4\u7D44\u5167\u9084\u6709 ' + open + ' \u4EBA\u6709\u672A\u7D50\u6E05\u91D1\u984D\u3002\n' : '') + '\u89E3\u6563\u5F8C\u6240\u6709\u6210\u54E1\u90FD\u770B\u4E0D\u5230\u9019\u500B\u7FA4\u7D44\u3002\u8CA1\u52D9\u7D00\u9304\u4E0D\u6703\u88AB\u522A\u9664\uFF0C\u6703\u4FDD\u7559\u4F5C\u70BA\u7A3D\u6838\u7D00\u9304\u3002\n\n\u8ACB\u8F38\u5165\u7FA4\u7D44\u540D\u7A31\u78BA\u8A8D\uFF1A', input: true,
            html: '<div class="field"><input class="input" placeholder="' + esc(g.name) + '"></div>', ok: '\u89E3\u6563', danger: true }).then(function (v) {
            if (v === null) return;
            if (v.trim() !== g.name) { A.toast('\u7FA4\u7D44\u540D\u7A31\u4E0D\u7B26\uFF0C\u5DF2\u53D6\u6D88', true); return; }
            A.api('group.delete', { groupId: g.id, confirm: true }).then(function () { A.toast('\u7FA4\u7D44\u5DF2\u89E3\u6563'); A.go('#/groups', true); }).catch(function (e) { A.toast(e.message, true); });
          });
        };
      }
    };
  });

  A.acts.shareLink = function (el) {
    var url = el.getAttribute('data-url');
    if (navigator.share) navigator.share({ title: '\u52A0\u5165\u6211\u7684\u5206\u5E33\u7FA4\u7D44', url: url }).catch(function () { });
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { A.toast('\u5DF2\u8907\u88FD\u9023\u7D50'); });
  };
  A.acts.revokeLink = function (el) {
    A.confirm({ title: '\u64A4\u92B7\u9019\u500B\u9080\u8ACB\u9023\u7D50\uFF1F', body: '\u64A4\u92B7\u5F8C\u9023\u7D50\u7ACB\u5373\u5931\u6548\u3002', ok: '\u64A4\u92B7', danger: true }).then(function (ok) {
      if (ok) A.api('group.linkRevoke', { code: el.getAttribute('data-code') }).then(function () { A.toast('\u5DF2\u64A4\u92B7'); A.render(); }).catch(function (e) { A.toast(e.message, true); });
    });
  };

  A.acts.memberMenu = function (el) {
    var gid = el.getAttribute('data-g'), uid = el.getAttribute('data-u'), role = el.getAttribute('data-role'), st = el.getAttribute('data-st');
    var g = A.group(gid);
    A.sheet('<h3>' + esc(A.uname(uid)) + '</h3><div class="list">' +
      (st === 'active' ? '<button class="item" id="m-role"><span class="grow title">' + (role === 'admin' ? '\u6539\u70BA\u4E00\u822C\u6210\u54E1' : '\u8A2D\u70BA\u7BA1\u7406\u8005') + '</span></button>' : '') +
      '<button class="item" id="m-rm"><span class="grow title" style="color:var(--danger)">' + (st === 'invited' ? '\u53D6\u6D88\u9080\u8ACB' : '\u79FB\u51FA\u7FA4\u7D44') + '</span></button></div>', function (sel, sh) {
      var rb = sel.querySelector('#m-role');
      if (rb) rb.onclick = function () {
        sh.close();
        A.api('group.setRole', { groupId: gid, userId: uid, role: role === 'admin' ? 'member' : 'admin' }).then(function () { A.toast('\u5DF2\u66F4\u65B0'); A.render(); }).catch(function (e) { A.toast(e.message, true); });
      };
      sel.querySelector('#m-rm').onclick = function () {
        sh.close();
        var bal = (A.data.balances.groups[gid] || { nets: {} }).nets[uid] || 0;
        A.confirm({ title: st === 'invited' ? '\u53D6\u6D88\u9080\u8ACB\uFF1F' : '\u5C07 ' + A.uname(uid) + ' \u79FB\u51FA\u7FA4\u7D44\uFF1F',
          body: bal ? '\u5C0D\u65B9\u5728\u7FA4\u7D44\u5167\u9084\u6709\u672A\u7D50\u6E05\u91D1\u984D ' + A.fmt(bal, g.currency, { signed: true }) + '\u3002\u79FB\u51FA\u5F8C\u6B77\u53F2\u7D00\u9304\u8207\u50B5\u52D9\u6703\u4FDD\u7559\u3002' : '\u6B77\u53F2\u7D00\u9304\u6703\u4FDD\u7559\u3002', ok: '\u78BA\u5B9A', danger: true }).then(function (ok) {
          if (ok) A.api('group.removeMember', { groupId: gid, userId: uid, confirm: true }).then(function () { A.toast('\u5DF2\u5B8C\u6210'); A.render(); }).catch(function (e) { A.toast(e.message, true); });
        });
      };
    });
  };
})();
