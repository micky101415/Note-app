/* views-more.js - balance overview, search & CSV, reports, recurring */
(function () {
  'use strict';
  var A = window.A, esc = A.esc, S = window.SplitEngine;

  // ---------------------------------------------------- balance overview
  A.route('/balances', function () {
    var r = A.needAuth(); if (r) return { redirect: r };
    var d = A.data;
    var fr = d.balances.friends;
    var curs = Object.keys(d.balances.totals);
    var h = A.topbar('\u9918\u984D\u7E3D\u89BD');
    if (!curs.length || curs.every(function (c) { return !d.balances.totals[c].owe && !d.balances.totals[c].owed; })) {
      return { html: h + '<div class="card">' + A.empty('\u2705', '\u5168\u90E8\u7D50\u6E05', '\u76EE\u524D\u6C92\u6709\u4EFB\u4F55\u672A\u7D50\u6E05\u7684\u6B3E\u9805\u3002') + '</div>' };
    }
    curs.forEach(function (c) {
      var t = d.balances.totals[c];
      if (!t.owe && !t.owed) return;
      h += '<h2 class="section">' + c + ' ' + A.curNames[c] + '</h2>';
      h += '<div class="stat-row"><div class="card"><div class="k">\u5225\u4EBA\u6B20\u6211</div><div class="v pos">' + A.fmt(t.owed, c) + '</div></div><div class="card"><div class="k">\u6211\u6B20\u5225\u4EBA</div><div class="v neg">' + A.fmt(t.owe, c) + '</div></div>' +
        '<div class="card"><div class="k">\u6DE8\u984D</div><div class="v">' + A.fmt(t.net, c, { signed: true }) + '</div></div></div>';
      var rows = Object.keys(fr).filter(function (u) { return fr[u][c] && fr[u][c].total; }).sort(function (a, b) { return fr[a][c].total - fr[b][c].total; });
      h += '<div class="list mt8">' + rows.map(function (u) {
        var x = fr[u][c];
        return '<button class="item" data-go="#/friends/' + u + '">' + A.avatar(u) + '<span class="grow"><span class="title" style="display:block">' + esc(A.uname(u)) + '</span>' +
          '<span class="sub" style="display:block;white-space:normal">' + x.scopes.map(function (s) { return esc(A.scopeName(s.group_id)) + ' ' + A.fmt(s.amount, c, { signed: true }); }).join('\u3001') + '</span></span>' +
          '<span class="right">' + A.balHtml(x.total, c) + '</span></button>';
      }).join('') + '</div>';
    });
    h += '<p class="hint">\u300C+\u300D\u4EE3\u8868\u5C0D\u65B9\u6B20\u4F60\uFF0C\u300C\u2212\u300D\u4EE3\u8868\u4F60\u6B20\u5C0D\u65B9\u3002\u4E0D\u540C\u5E63\u5225\u5206\u958B\u8A08\u7B97\uFF0C\u4E0D\u6703\u76F4\u63A5\u76F8\u52A0\u3002</p>';
    return { html: h };
  });

  // ---------------------------------------------------- search & filters & CSV
  A.route('/search', function (p, q) {
    var r = A.needAuth(); if (r) return { redirect: r };
    var d = A.data, me = d.me.id;
    var F = { text: '', from: '', to: '', group: q.group || '', cat: '', payer: '', part: '', cur: '', min: '', max: '', voided: false, settled: '' };
    var people = Object.keys(d.users).sort(function (a, b) { return a === me ? -1 : b === me ? 1 : A.uname(a).localeCompare(A.uname(b), 'zh-Hant'); });
    var sel = function (id, label, opts) { return '<div class="field grow" style="min-width:140px"><label for="' + id + '">' + label + '</label><select id="' + id + '" class="input"><option value="">\u5168\u90E8</option>' + opts + '</select></div>'; };
    var h = A.topbar('\u641C\u5C0B\u8207\u7BE9\u9078');
    h += '<div class="field"><input id="q" class="input" type="search" placeholder="\u641C\u5C0B\u652F\u51FA\u540D\u7A31\u3001\u7FA4\u7D44\u3001\u597D\u53CB\u3001\u5099\u8A3B\u3001\u91D1\u984D" aria-label="\u641C\u5C0B"></div>';
    h += '<details class="card" id="filters"' + (q.group ? ' open' : '') + '><summary style="font-weight:700;cursor:pointer">\u7BE9\u9078\u689D\u4EF6</summary><div class="mt12">' +
      '<div class="row wrap gap6"><div class="field grow"><label for="f-from">\u958B\u59CB\u65E5\u671F</label><input id="f-from" type="date" class="input"></div><div class="field grow"><label for="f-to">\u7D50\u675F\u65E5\u671F</label><input id="f-to" type="date" class="input"></div></div>' +
      '<div class="row wrap gap6">' + sel('f-group', '\u7FA4\u7D44', '<option value="-">\u597D\u53CB\u9593\u652F\u51FA</option>' + d.groups.map(function (g) { return '<option value="' + g.id + '"' + (g.id === F.group ? ' selected' : '') + '>' + esc(g.name) + '</option>'; }).join('')) +
      sel('f-cat', '\u5206\u985E', A.CATS.map(function (c) { return '<option value="' + c[0] + '">' + c[2] + ' ' + c[1] + '</option>'; }).join('')) + '</div>' +
      '<div class="row wrap gap6">' + sel('f-payer', '\u4ED8\u6B3E\u8005', people.map(function (u) { return '<option value="' + u + '">' + esc(A.uname(u)) + '</option>'; }).join('')) +
      sel('f-part', '\u53C3\u8207\u8005', people.map(function (u) { return '<option value="' + u + '">' + esc(A.uname(u)) + '</option>'; }).join('')) + '</div>' +
      '<div class="row wrap gap6">' + sel('f-cur', '\u5E63\u5225', A.curs.map(function (c) { return '<option>' + c + '</option>'; }).join('')) +
      sel('f-settled', '\u7FA4\u7D44\u7D50\u6E05\u72C0\u614B', '<option value="open">\u7FA4\u7D44\u5C1A\u672A\u7D50\u6E05</option><option value="done">\u7FA4\u7D44\u5DF2\u7D50\u6E05</option>') + '</div>' +
      '<div class="row wrap gap6"><div class="field grow"><label for="f-min">\u6700\u4F4E\u91D1\u984D</label><input id="f-min" class="input" inputmode="decimal"></div><div class="field grow"><label for="f-max">\u6700\u9AD8\u91D1\u984D</label><input id="f-max" class="input" inputmode="decimal"></div></div>' +
      '<label class="check"><input type="checkbox" id="f-void"><span>\u5305\u542B\u5DF2\u522A\u9664\u7684\u652F\u51FA</span></label>' +
      '<button class="link" id="f-reset">\u6E05\u9664\u7BE9\u9078</button></div></details>';
    h += '<div class="row mt12"><span class="small muted grow" id="count"></span><button class="btn sm soft" id="csv">\u532F\u51FA CSV</button></div><div id="results" class="mt8"></div>';

    return {
      html: h,
      mount: function (root) {
        var $ = function (s) { return root.querySelector(s); };
        var results = [];
        function read() {
          F.text = $('#q').value.trim().toLowerCase(); F.from = $('#f-from').value; F.to = $('#f-to').value; F.group = $('#f-group').value;
          F.cat = $('#f-cat').value; F.payer = $('#f-payer').value; F.part = $('#f-part').value; F.cur = $('#f-cur').value;
          F.min = $('#f-min').value; F.max = $('#f-max').value; F.voided = $('#f-void').checked; F.settled = $('#f-settled').value;
        }
        function match(e) {
          if (!F.voided && e.status !== 'active') return false;
          if (F.from && e.date < F.from) return false;
          if (F.to && e.date > F.to) return false;
          if (F.group === '-' && e.group_id) return false;
          if (F.group && F.group !== '-' && e.group_id !== F.group) return false;
          if (F.cat && e.category !== F.cat) return false;
          if (F.payer && e.payers[F.payer] === undefined) return false;
          if (F.part && e.splits[F.part] === undefined) return false;
          if (F.cur && e.currency !== F.cur) return false;
          if (F.min !== '' && e.total < S.parse(F.min, e.currency)) return false;
          if (F.max !== '' && e.total > S.parse(F.max, e.currency)) return false;
          if (F.settled) {
            var b = e.group_id ? d.balances.groups[e.group_id] : null;
            var done = b ? !Object.keys(b.nets).length : false;
            if (F.settled === 'done' && !done) return false;
            if (F.settled === 'open' && done) return false;
          }
          if (F.text) {
            var hay = [e.description, e.notes, A.scopeName(e.group_id), S.toInput(e.total, e.currency), String(e.total)]
              .concat(Object.keys(e.payers).concat(Object.keys(e.splits)).map(function (u) { return A.uname(u); })).join(' ').toLowerCase();
            if (hay.indexOf(F.text) < 0) return false;
          }
          return true;
        }
        function draw() {
          read();
          results = d.expenses.filter(match).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
          $('#count').textContent = '\u5171 ' + results.length + ' \u7B46\u652F\u51FA';
          $('#results').innerHTML = results.length ? A.txList(results, []) : '<div class="card center muted small">\u6C92\u6709\u7B26\u5408\u689D\u4EF6\u7684\u652F\u51FA</div>';
        }
        root.querySelectorAll('input,select').forEach(function (el) { el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'date' ? 'change' : 'input', draw); });
        $('#f-reset').onclick = function () { root.querySelectorAll('#filters input').forEach(function (i) { if (i.type === 'checkbox') i.checked = false; else i.value = ''; }); root.querySelectorAll('#filters select').forEach(function (s) { s.value = ''; }); draw(); };
        $('#csv').onclick = function () {
          if (!results.length) { A.toast('\u6C92\u6709\u8CC7\u6599\u53EF\u4EE5\u532F\u51FA', true); return; }
          var cell = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? '"' + v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : v; };
          var rows = [['Expense ID', 'Date', 'Description', 'Group', 'Category', 'Currency', 'Amount', 'Payer', 'Participants', 'Split Type', 'Current User Share', 'Base Currency', 'Base Amount', 'Status', 'Notes']];
          results.forEach(function (e) {
            rows.push([e.id, e.date, e.description, A.scopeName(e.group_id), A.cat(e.category).name, e.currency, S.toInput(e.total, e.currency),
              Object.keys(e.payers).map(function (u) { return A.uname(u, { full: true }) + ' ' + S.toInput(e.payers[u], e.currency); }).join('; '),
              Object.keys(e.splits).map(function (u) { return A.uname(u, { full: true }) + ' ' + S.toInput(e.splits[u], e.currency); }).join('; '),
              A.splitName(e.split_type), S.toInput(e.splits[me] || 0, e.currency), e.base_currency, S.toInput(e.base_total, e.base_currency),
              e.status === 'active' ? '\u6709\u6548' : '\u5DF2\u522A\u9664', e.notes]);
          });
          var csv = '\uFEFF' + rows.map(function (r) { return r.map(cell).join(','); }).join('\r\n');
          A.download('splitapp-expenses-' + A.today() + '.csv', csv, 'text/csv');
        };
        draw();
      }
    };
  });

  // ---------------------------------------------------- reports
  A.route('/reports', function (p, q) {
    var r = A.needAuth(); if (r) return { redirect: r };
    var d = A.data, me = d.me.id;
    var curs = d.expenses.filter(function (e) { return e.status === 'active'; }).map(function (e) { return e.base_currency; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    var cur = q.cur || (curs.indexOf(d.me.currency) >= 0 ? d.me.currency : curs[0] || d.me.currency);
    var period = q.period || 'm6';
    var h = A.topbar('\u7D71\u8A08\u5831\u8868');
    h += '<div class="row gap6"><select id="r-period" class="input grow" aria-label="\u671F\u9593"><option value="m6"' + (period === 'm6' ? ' selected' : '') + '>\u8FD1 6 \u500B\u6708</option><option value="m12"' + (period === 'm12' ? ' selected' : '') + '>\u8FD1 12 \u500B\u6708</option><option value="y"' + (period === 'y' ? ' selected' : '') + '>\u4ECA\u5E74</option><option value="all"' + (period === 'all' ? ' selected' : '') + '>\u5168\u90E8</option></select>' +
      '<select id="r-cur" class="input" style="width:110px" aria-label="\u5E63\u5225">' + (curs.length ? curs : [cur]).map(function (c) { return '<option' + (c === cur ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>';
    var now = new Date();
    var months = [];
    var n = period === 'm6' ? 6 : period === 'm12' ? 12 : period === 'y' ? now.getMonth() + 1 : 0;
    for (var i = n - 1; i >= 0; i--) { var dt = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push(dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2)); }
    var exps = d.expenses.filter(function (e) { return e.status === 'active' && e.base_currency === cur && (n === 0 || e.date.slice(0, 7) >= months[0]); });
    if (n === 0) {
      var ms = exps.map(function (e) { return e.date.slice(0, 7); }).sort();
      if (ms.length) { var m = ms[0]; while (m <= ms[ms.length - 1]) { months.push(m); var pp = m.split('-').map(Number); m = (pp[1] === 12 ? pp[0] + 1 : pp[0]) + '-' + ('0' + (pp[1] === 12 ? 1 : pp[1] + 1)).slice(-2); } }
    }
    var fmt = function (v) { return A.fmt(v, cur); };
    if (!exps.length) return { html: h + '<div class="card mt12">' + A.empty('\uD83D\uDCCA', '\u9019\u6BB5\u671F\u9593\u6C92\u6709\u8CC7\u6599', '\u65B0\u589E\u652F\u51FA\u5F8C\u5C31\u80FD\u770B\u5230\u6D88\u8CBB\u8DA8\u52E2\u8207\u5206\u985E\u5360\u6BD4\u3002') + '</div>', mount: bindFilters };

    var myShare = 0, myPaid = 0, byMonth = {}, paidMonth = {}, byCat = {}, byGroup = {};
    exps.forEach(function (e) {
      var share = e.base_splits[me] || 0, paid = e.base_payers[me] || 0, mk = e.date.slice(0, 7);
      myShare += share; myPaid += paid;
      byMonth[mk] = (byMonth[mk] || 0) + share;
      paidMonth[mk] = (paidMonth[mk] || 0) + paid;
      if (share) byCat[e.category] = (byCat[e.category] || 0) + share;
      var gk = e.group_id || '-';
      byGroup[gk] = (byGroup[gk] || 0) + e.base_total;
    });
    h += '<div class="stat-row mt12"><div class="card"><div class="k">\u6211\u7684\u6D88\u8CBB\uFF08\u5206\u6524\uFF09</div><div class="v">' + fmt(myShare) + '</div></div><div class="card"><div class="k">\u6211\u5148\u4ED8\u7684\u9322</div><div class="v">' + fmt(myPaid) + '</div></div></div>';
    h += '<h2 class="section">\u6BCF\u6708\u6211\u7684\u6D88\u8CBB</h2><div class="card">' + A.lineChart(months.map(function (mm) { return { label: A.monthLabel(mm), short: Number(mm.slice(5)) + '\u6708', value: byMonth[mm] || 0 }; }), fmt, { label: '\u6BCF\u6708\u6D88\u8CBB\u8DA8\u52E2' }) + '</div>';
    var cats = Object.keys(byCat).map(function (k) { return { label: A.cat(k).icon + ' ' + A.cat(k).name, value: byCat[k] }; }).sort(function (a, b) { return b.value - a.value; });
    h += '<h2 class="section">\u985E\u5225\u5360\u6BD4</h2><div class="card">' + (cats.length ? A.donut(cats, fmt) : '<span class="small muted">\u6C92\u6709\u8CC7\u6599</span>') + '</div>';
    var groups = Object.keys(byGroup).map(function (k) { return { label: k === '-' ? '\u597D\u53CB\u9593' : A.scopeName(k), value: byGroup[k] }; }).sort(function (a, b) { return b.value - a.value; }).slice(0, 8);
    h += '<h2 class="section">\u7FA4\u7D44\u652F\u51FA\u6392\u884C</h2><div class="card">' + A.bars(groups, fmt) + '</div>';
    h += '<h2 class="section">\u6BCF\u6708\u4ED8\u6B3E\u8207\u5206\u6524\u6BD4\u8F03</h2><div class="card">' + months.slice(-6).map(function (mm) {
      return '<div class="small" style="font-weight:700;margin-top:6px">' + A.monthLabel(mm) + '</div>' + A.bars([{ label: '\u6211\u4ED8\u6B3E', value: paidMonth[mm] || 0, color: '#2F6FB2' }, { label: '\u6211\u5206\u6524', value: byMonth[mm] || 0, color: '#218B50' }], fmt);
    }).join('') + '</div>';
    var t = d.balances.totals[cur];
    if (t) h += '<h2 class="section">\u672A\u7D50\u6E05\u9918\u984D</h2><div class="card">' + A.bars([{ label: '\u5225\u4EBA\u6B20\u6211', value: t.owed, color: '#218B50' }, { label: '\u6211\u6B20\u5225\u4EBA', value: t.owe, color: '#D94C4C' }], fmt) + '</div>';
    h += '<p class="hint">\u5831\u8868\u4F9D\u4F60\u7684\u5206\u6524\u91D1\u984D\u8A08\u7B97\uFF0C\u5916\u5E63\u652F\u51FA\u4EE5\u7576\u6642\u4FDD\u5B58\u7684\u532F\u7387\u63DB\u7B97\u6210 ' + cur + '\u3002</p>';
    return { html: h, mount: bindFilters };

    function bindFilters(root) {
      var go = function () { A.go('#/reports?period=' + root.querySelector('#r-period').value + '&cur=' + root.querySelector('#r-cur').value, true); };
      root.querySelector('#r-period').onchange = go;
      root.querySelector('#r-cur').onchange = go;
    }
  });

  // ---------------------------------------------------- recurring
  A.recurringItem = function (x) {
    var st = { active: '\u9032\u884C\u4E2D', paused: '\u5DF2\u66AB\u505C', ended: '\u5DF2\u7D50\u675F' }[x.status];
    return '<button class="item" data-act="recurringMenu" data-id="' + x.id + '"><span class="cat-ico" aria-hidden="true">\uD83D\uDD01</span><span class="grow"><span class="title" style="display:block">' + esc(x.description) + '</span>' +
      '<span class="sub" style="display:block">' + A.freq(x.frequency) + ' \u00B7 ' + esc(A.scopeName(x.group_id)) + ' \u00B7 ' + (x.status === 'active' ? '\u4E0B\u6B21 ' + A.fdate(x.next_run) : st) + (x.end_date ? ' \u00B7 \u81F3 ' + A.fdate(x.end_date) : '') + '</span></span>' +
      '<span class="right"><span class="amt">' + A.fmt(x.total, x.currency) + '</span><span class="small muted" style="display:block">' + st + '</span></span></button>';
  };

  A.route('/recurring', function () {
    var r = A.needAuth(); if (r) return { redirect: r };
    var recs = A.data.recurring;
    var h = A.topbar('\u5B9A\u671F\u652F\u51FA');
    h += recs.length ? '<div class="list">' + recs.map(A.recurringItem).join('') + '</div><p class="hint">\u7CFB\u7D71\u6BCF\u5929\u65E9\u4E0A\u81EA\u52D5\u5EFA\u7ACB\u5230\u671F\u7684\u652F\u51FA\u3002\u4FEE\u6539\u91D1\u984D\u53EA\u6703\u5F71\u97FF\u4E4B\u5F8C\u7684\u652F\u51FA\uFF0C\u4E0D\u6703\u6539\u5230\u5DF2\u5EFA\u7ACB\u7684\u7D00\u9304\u3002</p>' :
      '<div class="card">' + A.empty('\uD83D\uDD01', '\u6C92\u6709\u5B9A\u671F\u652F\u51FA', '\u65B0\u589E\u652F\u51FA\u6642\u6253\u958B\u300C\u8A2D\u70BA\u5B9A\u671F\u652F\u51FA\u300D\uFF0C\u4F8B\u5982\u6BCF\u6708\u623F\u79DF\u3001\u6C34\u96FB\u3001\u7DB2\u8DEF\u8CBB\u3002', '<button class="btn" data-go="#/expense/new">\u65B0\u589E\u652F\u51FA</button>') + '</div>';
    return { html: h };
  });

  A.acts.recurringMenu = function (el) {
    var x = A.data.recurring.filter(function (r) { return r.id === el.getAttribute('data-id'); })[0];
    if (!x) return;
    var tpl = x.template || {};
    var split = tpl.split || {};
    var canAmt = ['equal', 'percent', 'shares'].indexOf(split.type) >= 0;
    var h = '<h3>\uD83D\uDD01 ' + esc(x.description) + '</h3><div class="card" style="box-shadow:none;background:var(--bg)">' +
      '<div class="kv"><span class="k">\u91D1\u984D</span><span class="v">' + A.fmt(x.total, x.currency) + '</span></div>' +
      '<div class="kv"><span class="k">\u9031\u671F</span><span class="v">' + A.freq(x.frequency) + '\uFF0C\u5F9E ' + A.fdate(x.start_date, true) + ' \u958B\u59CB</span></div>' +
      '<div class="kv"><span class="k">\u4ED8\u6B3E\u8005</span><span class="v">' + Object.keys(tpl.payers || {}).map(function (u) { return esc(A.uname(u)); }).join('\u3001') + '</span></div>' +
      '<div class="kv"><span class="k">\u5206\u5E33\u65B9\u5F0F</span><span class="v">' + A.splitName(split.type) + '</span></div>' +
      '<div class="kv"><span class="k">\u7BC4\u570D</span><span class="v">' + esc(A.scopeName(x.group_id)) + '</span></div>' +
      '<div class="kv"><span class="k">\u4E0B\u6B21\u5EFA\u7ACB</span><span class="v">' + (x.status === 'active' ? A.fdate(x.next_run, true) : '\u2014') + '</span></div></div>';
    if (x.canManage && x.status !== 'ended') {
      h += '<div class="field mt12"><label for="r-amt">\u4FEE\u6539\u4E4B\u5F8C\u6BCF\u6B21\u7684\u91D1\u984D</label><div class="input-group"><input id="r-amt" class="input" inputmode="decimal" value="' + S.toInput(x.total, x.currency) + '"' + (canAmt ? '' : ' disabled') + '><button class="btn sm" id="r-save"' + (canAmt ? '' : ' disabled') + '>\u66F4\u65B0</button></div>' +
        (canAmt ? '' : '<p class="hint">' + A.MSG.RECURRING_AMOUNT_LOCKED + '</p>') + '</div>' +
        '<div class="field"><label for="r-end">\u7D50\u675F\u65E5\u671F</label><div class="input-group"><input id="r-end" class="input" type="date" value="' + esc(x.end_date) + '"><button class="btn sm secondary" id="r-end-save">\u66F4\u65B0</button></div></div>' +
        '<div class="btn-row">' + (x.status === 'active' ? '<button class="btn secondary" id="r-pause">\u66AB\u505C</button>' : '<button class="btn" id="r-resume">\u6062\u5FA9</button>') +
        '<button class="btn danger-soft" id="r-stop">\u7D42\u6B62</button></div>';
    } else if (!x.canManage) h += '<p class="hint">\u53EA\u6709\u5EFA\u7ACB\u8005\u6216\u7FA4\u7D44\u7BA1\u7406\u8005\u53EF\u4EE5\u7BA1\u7406\u9019\u500B\u5B9A\u671F\u652F\u51FA\u3002</p>';
    A.sheet(h, function (s, sh) {
      function upd(payload, msg) {
        payload.id = x.id;
        return A.api('recurring.update', payload).then(function () { A.toast(msg); sh.close(); A.render(); }).catch(function (e) { A.toast(e.message, true); });
      }
      var q = function (id) { return s.querySelector(id); };
      if (q('#r-save')) q('#r-save').onclick = function () {
        var v = S.parse(q('#r-amt').value, x.currency);
        if (isNaN(v) || v <= 0) { A.toast(A.MSG.INVALID_AMOUNT, true); return; }
        upd({ total: v }, '\u5DF2\u66F4\u65B0\uFF0C\u4E4B\u5F8C\u7684\u652F\u51FA\u6703\u4F7F\u7528\u65B0\u91D1\u984D');
      };
      if (q('#r-end-save')) q('#r-end-save').onclick = function () { upd({ endDate: q('#r-end').value }, '\u5DF2\u66F4\u65B0\u7D50\u675F\u65E5\u671F'); };
      if (q('#r-pause')) q('#r-pause').onclick = function () { upd({ status: 'paused' }, '\u5DF2\u66AB\u505C'); };
      if (q('#r-resume')) q('#r-resume').onclick = function () { upd({ status: 'active' }, '\u5DF2\u6062\u5FA9\uFF0C\u4E0D\u6703\u88DC\u5EFA\u66AB\u505C\u671F\u9593\u7684\u652F\u51FA'); };
      if (q('#r-stop')) q('#r-stop').onclick = function () {
        A.confirm({ title: '\u7D42\u6B62\u5B9A\u671F\u652F\u51FA\uFF1F', body: '\u4E4B\u5F8C\u4E0D\u6703\u518D\u81EA\u52D5\u5EFA\u7ACB\u3002\u5DF2\u5EFA\u7ACB\u7684\u652F\u51FA\u4E0D\u53D7\u5F71\u97FF\u3002', ok: '\u7D42\u6B62', danger: true }).then(function (ok) { if (ok) upd({ status: 'ended' }, '\u5DF2\u7D42\u6B62'); });
      };
    });
  };
})();
