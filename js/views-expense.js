/* views-expense.js - add/edit expense, expense detail, settle up, settlement detail */
(function () {
  'use strict';
  var A = window.A, esc = A.esc, S = window.SplitEngine;

  // ================================================================ expense form
  function poolFor(F) {
    var d = A.data, me = d.me.id, ids = [];
    if (F.groupId) {
      var g = A.group(F.groupId);
      ids = g ? A.activeMemberIds(g) : [];
    } else {
      ids = [me].concat(A.friendIds());
    }
    (F.prevUsers || []).forEach(function (u) { if (ids.indexOf(u) < 0) ids.push(u); });
    // me first, then by name
    return ids.sort(function (a, b) { if (a === me) return -1; if (b === me) return 1; return A.uname(a).localeCompare(A.uname(b), 'zh-Hant'); });
  }

  function baseCur(F) {
    if (F.groupId) { var g = A.group(F.groupId); return g ? g.currency : F.currency; }
    return F.currency;
  }

  function newForm(q) {
    var d = A.data, me = d.me.id;
    var gid = q.group || '';
    if (!gid && !q.friend) {
      var last = A.LS.get('last_scope', null);
      var act = A.activeGroups().filter(function (g) { return g.status === 'active'; });
      if (last && act.some(function (g) { return g.id === last; })) gid = last;
      else if (act.length && !A.friendIds().length) gid = act[0].id;
    }
    var g = gid ? A.group(gid) : null;
    var F = {
      id: null, version: null, groupId: gid, scopeLocked: !!(q.group || q.friend),
      description: '', amountStr: '', currency: g ? g.currency : d.me.currency, date: A.today(), category: 'food', notes: '',
      payerMode: 'single', payer: me, payerAmts: {}, participants: {}, type: 'equal',
      exact: {}, percent: {}, shares: {}, items: [{ name: '', amountStr: '', participants: {} }], tax: '', tip: '', discount: '',
      fxRate: '', fxSource: '', fxTime: '', recurring: false, freq: 'monthly', endDate: '', files: []
    };
    if (g) A.activeMemberIds(g).forEach(function (u) { F.participants[u] = true; });
    else { F.participants[me] = true; if (q.friend) F.participants[q.friend] = true; }
    return F;
  }

  function formFromExpense(e) {
    var F = {
      id: e.id, version: e.version, groupId: e.group_id, scopeLocked: true,
      description: e.description, amountStr: S.toInput(e.total, e.currency), currency: e.currency, date: e.date, category: e.category, notes: e.notes || '',
      payerMode: Object.keys(e.payers).length > 1 ? 'multi' : 'single', payer: Object.keys(e.payers)[0], payerAmts: {},
      participants: {}, type: e.split_type, exact: {}, percent: {}, shares: {},
      items: [{ name: '', amountStr: '', participants: {} }], tax: '', tip: '', discount: '',
      fxRate: e.fx_rate || '', fxSource: e.fx_source || '', fxTime: e.fx_time || '', recurring: false, freq: 'monthly', endDate: '', files: [],
      prevUsers: Object.keys(e.payers).concat(Object.keys(e.splits))
    };
    Object.keys(e.payers).forEach(function (u) { F.payerAmts[u] = S.toInput(e.payers[u], e.currency); });
    Object.keys(e.splits).forEach(function (u) { F.participants[u] = true; F.exact[u] = S.toInput(e.splits[u], e.currency); });
    var m = e.split_meta || {};
    if (m.percent) Object.keys(m.percent).forEach(function (u) { F.percent[u] = String(m.percent[u]); });
    if (m.shares) Object.keys(m.shares).forEach(function (u) { F.shares[u] = String(m.shares[u]); });
    if (e.split_type === 'itemized' && m.items) {
      F.items = m.items.map(function (it) { var p = {}; (it.participants || []).forEach(function (u) { p[u] = true; }); return { name: it.name, amountStr: S.toInput(it.amount, e.currency), participants: p }; });
      F.tax = m.tax ? S.toInput(m.tax, e.currency) : ''; F.tip = m.tip ? S.toInput(m.tip, e.currency) : ''; F.discount = m.discount ? S.toInput(m.discount, e.currency) : '';
    }
    return F;
  }

  function parts(F) { return Object.keys(F.participants).filter(function (u) { return F.participants[u]; }); }
  function money(str, cur) { var v = S.parse(str, cur); return isNaN(v) ? NaN : v; }

  /** Compute everything for preview / validation. Returns {ok, code, details, total, payers, splits}. */
  function compute(F) {
    var cur = F.currency;
    var total = money(F.amountStr, cur);
    var res = { ok: false, total: total };
    if (!F.description.trim()) return fail('INVALID_DESCRIPTION');
    if (isNaN(total) || total <= 0) return fail('INVALID_AMOUNT');
    // payers
    var payers = {};
    if (F.payerMode === 'single') payers[F.payer] = total;
    else {
      var bad = false;
      Object.keys(F.payerAmts).forEach(function (u) {
        if (F.payerAmts[u] === '' || F.payerAmts[u] == null) return;
        var v = money(F.payerAmts[u], cur);
        if (isNaN(v)) bad = true; else if (v > 0) payers[u] = v;
      });
      if (bad) return fail('INVALID_PAYER_AMOUNT');
    }
    res.payers = payers;
    try { S.validatePayers(total, payers); } catch (e) { return fail(e.code, e.details); }
    // splits
    var spec = specOf(F, total);
    if (spec.error) return fail(spec.error);
    try { res.splits = S.computeSplits(spec).splits; } catch (e) { return fail(e.code, e.details); }
    if (Object.keys(payers).concat(Object.keys(res.splits)).filter(function (v, i, a) { return a.indexOf(v) === i; }).length < 2 && !F.groupId) return fail('NEED_TWO_PEOPLE');
    if (F.currency !== baseCur(F) && !(Number(F.fxRate) > 0)) return fail('INVALID_FX_RATE');
    res.ok = true; res.spec = spec;
    return res;
    function fail(code, details) { res.code = code; res.details = details || {}; return res; }
  }

  function specOf(F, total) {
    var cur = F.currency, p = parts(F), spec = { total: total, type: F.type };
    if (F.type === 'equal') spec.participants = p;
    if (F.type === 'exact') {
      spec.exact = {};
      for (var i = 0; i < p.length; i++) {
        var s = F.exact[p[i]];
        if (s === undefined || s === '') continue;
        var v = money(s, cur); if (isNaN(v)) return { error: 'INVALID_SPLIT_AMOUNT' };
        spec.exact[p[i]] = v;
      }
    }
    if (F.type === 'percent') { spec.percent = {}; p.forEach(function (u) { if (F.percent[u] !== undefined && F.percent[u] !== '') spec.percent[u] = Number(F.percent[u]); }); }
    if (F.type === 'shares') { spec.shares = {}; p.forEach(function (u) { spec.shares[u] = F.shares[u] === undefined || F.shares[u] === '' ? 1 : Number(F.shares[u]); }); }
    if (F.type === 'itemized') {
      spec.items = [];
      for (var k = 0; k < F.items.length; k++) {
        var it = F.items[k];
        if (!it.name && !it.amountStr) continue;
        var a = money(it.amountStr, cur); if (isNaN(a)) return { error: 'INVALID_ITEM_AMOUNT' };
        spec.items.push({ name: it.name || ('\u54C1\u9805 ' + (k + 1)), amount: a, participants: Object.keys(it.participants).filter(function (u) { return it.participants[u]; }) });
      }
      var adj = { tax: F.tax, tip: F.tip, discount: F.discount };
      for (var key in adj) {
        if (adj[key] === '' || adj[key] == null) { spec[key] = 0; continue; }
        var vv = money(adj[key], cur); if (isNaN(vv)) return { error: 'INVALID_ADJUSTMENT' };
        spec[key] = vv;
      }
    }
    return spec;
  }

  function statusText(r, F) {
    var cur = F.currency;
    var d = r.details || {};
    switch (r.code) {
      case 'SPLIT_TOTAL_MISMATCH': return d.diff > 0 ? '\u9084\u5DEE ' + A.fmt(d.diff, cur) + ' \u672A\u5206\u914D' : '\u591A\u5206\u914D\u4E86 ' + A.fmt(-d.diff, cur);
      case 'PAYER_TOTAL_MISMATCH': return '\u4ED8\u6B3E\u91D1\u984D' + (d.diff > 0 ? '\u9084\u5DEE ' + A.fmt(d.diff, cur) : '\u591A\u4E86 ' + A.fmt(-d.diff, cur));
      case 'PERCENT_TOTAL_MISMATCH': return '\u76EE\u524D\u5408\u8A08 ' + d.percent_total + '%\uFF0C\u9700\u8981\u525B\u597D 100%';
      case 'ITEM_TOTAL_MISMATCH': return '\u54C1\u9805\uFF0B\u7A05\u91D1\uFF0B\u5C0F\u8CBB\uFF0D\u6298\u6263 = ' + A.fmt(d.computed_total, cur) + '\uFF0C\u8207\u7E3D\u91D1\u984D\u76F8\u5DEE ' + A.fmt(Math.abs(d.diff), cur);
    }
    return A.MSG[r.code] || r.code;
  }

  function expenseForm(F, opts) {
    var d = A.data, me = d.me.id;
    var isEdit = !!F.id;
    var h = A.topbar(isEdit ? '\u7DE8\u8F2F\u652F\u51FA' : '\u65B0\u589E\u652F\u51FA');
    h += A.offlineBanner();
    h += '<div id="draft-box"></div>';
    h += '<div id="sec-scope"></div>';
    h += '<div class="card">' +
      '<div class="field"><label for="f-desc">\u652F\u51FA\u540D\u7A31</label><input id="f-desc" data-f="description" class="input" maxlength="100" placeholder="\u4F8B\u5982\uFF1A\u665A\u9910\u3001\u8A08\u7A0B\u8ECA\u3001\u623F\u79DF" value="' + esc(F.description) + '"></div>' +
      '<div class="field" style="margin-bottom:0"><label for="f-amt">\u91D1\u984D</label><div class="input-group"><input id="f-amt" data-f="amountStr" class="input amount-input" inputmode="decimal" autocomplete="off" placeholder="0" value="' + esc(F.amountStr) + '">' +
      '<select id="f-cur" class="input" aria-label="\u5E63\u5225">' + A.curs.map(function (c) { return '<option value="' + c + '"' + (c === F.currency ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>' +
      '<div id="sec-fx"></div></div></div>';
    h += '<h2 class="section">\u8AB0\u4ED8\u6B3E\uFF1F</h2><div id="sec-payer"></div>';
    h += '<h2 class="section">\u8AB0\u8981\u5206\u6524\uFF1F<span><button class="link" id="all-on">\u5168\u9078</button><button class="link" id="all-off">\u6E05\u9664</button></span></h2><div class="card"><div class="chips" id="sec-people"></div></div>';
    h += '<h2 class="section">\u5206\u5E33\u65B9\u5F0F</h2><div class="seg" id="seg">' + A.SPLITS.map(function (s) { return '<button data-type="' + s[0] + '" class="' + (F.type === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; }).join('') + '</div>';
    h += '<div class="card mt8" id="sec-split"></div>';
    h += '<h2 class="section">\u5206\u5E33\u7D50\u679C\u9810\u89BD</h2><div class="card" id="sec-preview"></div>';
    h += '<h2 class="section">\u5176\u4ED6\u8CC7\u8A0A</h2><div class="card">' +
      '<div class="field"><label for="f-date">\u65E5\u671F</label><input id="f-date" data-f="date" type="date" class="input" value="' + esc(F.date) + '"></div>' +
      '<div class="field"><span class="label">\u5206\u985E</span><div class="cat-grid" id="cats">' + A.CATS.map(function (c) { return '<button data-cat="' + c[0] + '" class="' + (F.category === c[0] ? 'on' : '') + '"><span aria-hidden="true">' + c[2] + '</span>' + c[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="field" style="margin-bottom:0"><label for="f-notes">\u5099\u8A3B</label><textarea id="f-notes" data-f="notes" class="input" maxlength="500" placeholder="\u9078\u586B">' + esc(F.notes) + '</textarea></div></div>';
    if (!isEdit) {
      h += '<h2 class="section">\u6536\u64DA\u7167\u7247</h2><div class="card"><div class="thumbs" id="sec-files"></div><label class="btn soft sm mt8" style="display:inline-flex">\uFF0B \u52A0\u5165\u7167\u7247\uFF0FPDF<input type="file" id="f-file" accept="image/*,application/pdf" multiple class="hidden"></label><p class="hint">\u7167\u7247\u6703\u58D3\u7E2E\u5F8C\u5B58\u5230 Google \u96F2\u7AEF\u786C\u789F\uFF0C\u53EA\u6709\u6709\u6B0A\u9650\u7684\u6210\u54E1\u770B\u5F97\u5230\u3002</p></div>';
      h += '<h2 class="section">\u5B9A\u671F\u652F\u51FA</h2><div class="list"><div class="switch-row"><span><b>\u8A2D\u70BA\u5B9A\u671F\u652F\u51FA</b><br><span class="small muted">\u4E4B\u5F8C\u81EA\u52D5\u4F9D\u9031\u671F\u65B0\u589E\uFF08\u4F8B\u5982\u6BCF\u6708\u623F\u79DF\uFF09</span></span><label class="switch"><input type="checkbox" id="f-rec"' + (F.recurring ? ' checked' : '') + '><span></span></label></div>' +
        '<div id="rec-box" class="' + (F.recurring ? '' : 'hidden') + '" style="padding:12px 16px"><div class="field"><label for="f-freq">\u9031\u671F</label><select id="f-freq" class="input">' + A.FREQS.map(function (f) { return '<option value="' + f[0] + '"' + (f[0] === F.freq ? ' selected' : '') + '>' + f[1] + '</option>'; }).join('') + '</select></div>' +
        '<div class="field" style="margin-bottom:0"><label for="f-end">\u7D50\u675F\u65E5\u671F\uFF08\u9078\u586B\uFF09</label><input id="f-end" type="date" class="input" value="' + esc(F.endDate) + '"></div></div></div>';
    }
    h += '<div class="sticky-save"><div class="inner"><div id="save-status" class="small center muted" style="margin-bottom:6px"></div><button class="btn block" id="save">' + (isEdit ? '\u5132\u5B58\u8B8A\u66F4' : '\u5132\u5B58\u652F\u51FA') + '</button></div></div>';

    return {
      html: h, form: true,
      mount: function (root) { bindForm(root, F, opts || {}); }
    };
  }

  function bindForm(root, F, opts) {
    var $ = function (s) { return root.querySelector(s); };
    var d = A.data, me = d.me.id;
    function cur() { return F.currency; }
    function saveDraft() { if (!F.id) A.LS.set('draft', F_strip(F)); }

    // ---- scope
    function drawScope() {
      var box = $('#sec-scope');
      if (F.scopeLocked) {
        box.innerHTML = '<div class="banner info">' + (F.groupId ? A.gtype((A.group(F.groupId) || {}).type).icon + ' \u7FA4\u7D44\uFF1A' + esc(A.scopeName(F.groupId)) : '\uD83D\uDE4B \u597D\u53CB\u9593\u652F\u51FA\uFF08\u4E0D\u5C6C\u65BC\u7FA4\u7D44\uFF09') + '</div>';
        return;
      }
      var gs = A.activeGroups().filter(function (g) { return g.status === 'active'; });
      box.innerHTML = '<div class="field"><label for="f-scope">\u9019\u7B46\u652F\u51FA\u5C6C\u65BC</label><select id="f-scope" class="input">' +
        gs.map(function (g) { return '<option value="' + g.id + '"' + (g.id === F.groupId ? ' selected' : '') + '>' + A.gtype(g.type).icon + ' ' + esc(g.name) + '</option>'; }).join('') +
        '<option value=""' + (!F.groupId ? ' selected' : '') + '>\uD83D\uDE4B \u597D\u53CB\u9593\u652F\u51FA\uFF08\u4E0D\u5C6C\u65BC\u7FA4\u7D44\uFF09</option></select></div>';
      $('#f-scope').onchange = function () {
        F.groupId = this.value;
        A.LS.set('last_scope', F.groupId);
        var g = A.group(F.groupId);
        F.participants = {};
        if (g) { A.activeMemberIds(g).forEach(function (u) { F.participants[u] = true; }); F.currency = g.currency; }
        else { F.participants[me] = true; F.currency = d.me.currency; }
        F.payer = me; F.payerMode = 'single'; F.payerAmts = {};
        $('#f-cur').value = F.currency;
        fxAuto();
        drawAll();
      };
    }

    // ---- fx
    function drawFx() {
      var box = $('#sec-fx');
      var bc = baseCur(F);
      if (F.currency === bc) { box.innerHTML = ''; return; }
      var total = money(F.amountStr, F.currency);
      var conv = !isNaN(total) && Number(F.fxRate) > 0 ? S.convert(total, F.currency, bc, Number(F.fxRate)) : null;
      box.innerHTML = '<div class="status-line warn" style="font-weight:500">\u9019\u500B\u7FA4\u7D44\u4EE5 <b>' + bc + '</b> \u7D50\u7B97\uFF0C\u9019\u7B46\u7528 <b>' + F.currency + '</b> \u652F\u4ED8\uFF0C\u9700\u8981\u532F\u7387\u63DB\u7B97\u3002' +
        '<div class="row mt8"><span>1 ' + F.currency + ' =</span><input id="f-fx" class="input" style="width:120px;min-height:40px" inputmode="decimal" value="' + esc(F.fxRate) + '" aria-label="\u532F\u7387"><span>' + bc + '</span>' +
        '<button class="btn sm secondary" id="fx-get">\u66F4\u65B0</button></div>' +
        '<div class="small mt8">' + (conv !== null ? '\u7D04 <b>' + A.fmt(conv, bc) + '</b>\uFF08' + esc(F.fxSource === 'manual' || !F.fxSource ? '\u81EA\u8A02\u532F\u7387' : '\u4F86\u6E90 ' + F.fxSource + (F.fxTime ? '\uFF0C' + A.fdatetime(F.fxTime) : '')) + '\uFF09' : '\u8ACB\u8F38\u5165\u532F\u7387') + '</div>' +
        '<div class="small muted">\u532F\u7387\u6703\u8DDF\u8457\u9019\u7B46\u652F\u51FA\u4FDD\u5B58\uFF0C\u4E4B\u5F8C\u532F\u7387\u8B8A\u52D5\u4E0D\u6703\u5F71\u97FF\u820A\u5E33\u3002</div></div>';
      $('#f-fx').oninput = function () { F.fxRate = this.value.trim(); F.fxSource = 'manual'; F.fxTime = new Date().toISOString(); drawPreview(); saveDraft(); };
      $('#f-fx').onchange = drawFx;
      $('#fx-get').onclick = function () { fxFetch(this); };
    }
    function fxFetch(btn) {
      var bc = baseCur(F);
      if (F.currency === bc) return Promise.resolve();
      return A.busy(btn, function () {
        return A.api('fx.rate', { from: F.currency, to: bc }).then(function (r) {
          F.fxRate = String(Math.round(r.rate * 1e6) / 1e6); F.fxSource = r.source; F.fxTime = r.time;
          drawFx(); drawPreview();
        });
      });
    }
    function fxAuto() { if (F.currency !== baseCur(F) && !F.fxRate) fxFetch(null); }

    // ---- payer
    function drawPayer() {
      var box = $('#sec-payer');
      var total = money(F.amountStr, F.currency);
      var txt;
      if (F.payerMode === 'single') txt = '<b>' + esc(A.uname(F.payer, { full: true })) + '</b> \u4ED8\u4E86\u5168\u90E8' + (!isNaN(total) ? ' ' + A.fmt(total, F.currency) : '');
      else txt = Object.keys(F.payerAmts).filter(function (u) { return F.payerAmts[u]; }).map(function (u) { return esc(A.uname(u)) + ' ' + esc(F.payerAmts[u]); }).join('\u3001') || '\u591A\u4EBA\u4ED8\u6B3E\uFF08\u5C1A\u672A\u586B\u5BEB\uFF09';
      box.innerHTML = '<button class="item card" style="border-radius:var(--radius)" id="payer-btn">' + (F.payerMode === 'single' ? A.avatar(F.payer) : '<span class="cat-ico">\uD83D\uDC65</span>') +
        '<span class="grow" style="white-space:normal">' + txt + '</span><span class="muted">\u66F4\u6539 \u203A</span></button>';
      $('#payer-btn').onclick = openPayer;
    }
    function openPayer() {
      var pool = poolFor(F);
      var tmp = { mode: F.payerMode, payer: F.payer, amts: JSON.parse(JSON.stringify(F.payerAmts)) };
      A.sheet('<h3>\u8AB0\u4ED8\u6B3E\uFF1F</h3><div class="seg" id="pm"><button data-m="single">\u4E00\u500B\u4EBA\u4ED8</button><button data-m="multi">\u591A\u4EBA\u4ED8\u6B3E</button></div><div id="pbody" class="mt12"></div>' +
        '<div class="btn-row mt16"><button class="btn secondary" data-close>\u53D6\u6D88</button><button class="btn" id="pok">\u5B8C\u6210</button></div>', function (el, sh) {
        function draw() {
          el.querySelectorAll('#pm button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === tmp.mode); });
          var body = el.querySelector('#pbody');
          if (tmp.mode === 'single') {
            body.innerHTML = '<div class="list">' + pool.map(function (u) {
              return '<button class="item" data-u="' + u + '">' + A.avatar(u) + '<span class="grow title">' + esc(A.uname(u, { full: true })) + '</span>' + (tmp.payer === u ? '<span class="pos" aria-label="\u5DF2\u9078">\u2714</span>' : '') + '</button>';
            }).join('') + '</div>';
            body.querySelectorAll('[data-u]').forEach(function (b) { b.onclick = function () { tmp.payer = b.getAttribute('data-u'); draw(); }; });
          } else {
            var total = money(F.amountStr, F.currency);
            body.innerHTML = '<table class="share-table">' + pool.map(function (u) {
              return '<tr><td>' + A.avatar(u, 'sm') + '</td><td>' + esc(A.uname(u, { full: true })) + '</td><td class="num"><input class="input" inputmode="decimal" data-pu="' + u + '" value="' + esc(tmp.amts[u] || '') + '" placeholder="0" aria-label="' + esc(A.uname(u)) + ' \u4ED8\u6B3E\u91D1\u984D"></td></tr>';
            }).join('') + '</table><div id="pstat"></div>';
            function stat() {
              var s = 0, bad = false;
              Object.keys(tmp.amts).forEach(function (u) { if (!tmp.amts[u]) return; var v = money(tmp.amts[u], F.currency); if (isNaN(v)) bad = true; else s += v; });
              var st = body.querySelector('#pstat');
              if (bad) st.innerHTML = '<div class="status-line bad">\u91D1\u984D\u683C\u5F0F\u4E0D\u6B63\u78BA</div>';
              else if (isNaN(total)) st.innerHTML = '<div class="status-line warn">\u8ACB\u5148\u8F38\u5165\u652F\u51FA\u7E3D\u91D1\u984D</div>';
              else if (s === total) st.innerHTML = '<div class="status-line ok">\u4ED8\u6B3E\u5408\u8A08 ' + A.fmt(s, F.currency) + '\uFF0C\u8207\u7E3D\u984D\u76F8\u7B26 \u2714</div>';
              else st.innerHTML = '<div class="status-line bad">\u4ED8\u6B3E\u5408\u8A08 ' + A.fmt(s, F.currency) + '\uFF0C' + (s < total ? '\u9084\u5DEE ' + A.fmt(total - s, F.currency) : '\u591A\u4E86 ' + A.fmt(s - total, F.currency)) + '</div>';
            }
            body.querySelectorAll('[data-pu]').forEach(function (inp) { inp.oninput = function () { tmp.amts[inp.getAttribute('data-pu')] = inp.value.trim(); stat(); }; });
            stat();
          }
        }
        el.querySelectorAll('#pm button').forEach(function (b) { b.onclick = function () { tmp.mode = b.getAttribute('data-m'); draw(); }; });
        el.querySelector('#pok').onclick = function () {
          F.payerMode = tmp.mode; F.payer = tmp.payer; F.payerAmts = tmp.amts;
          sh.close(); drawPayer(); drawPreview(); saveDraft();
        };
        draw();
      });
    }

    // ---- people
    function drawPeople() {
      var pool = poolFor(F);
      if (!pool.length || (pool.length === 1 && !F.groupId)) {
        $('#sec-people').innerHTML = '<span class="small muted">' + (F.groupId ? '\u9019\u500B\u7FA4\u7D44\u9084\u6C92\u6709\u5176\u4ED6\u6210\u54E1\u3002' : '\u4F60\u9084\u6C92\u6709\u597D\u53CB\uFF0C\u5148\u5230\u300C\u597D\u53CB\u300D\u9801\u65B0\u589E\uFF0C\u6216\u9078\u64C7\u4E00\u500B\u7FA4\u7D44\u3002') + '</span>';
      }
      if (pool.length) $('#sec-people').innerHTML = pool.map(function (u) {
        var on = !!F.participants[u];
        return '<button class="chip' + (on ? ' on' : '') + '" data-p="' + u + '" aria-pressed="' + on + '">' + A.avatar(u, 'sm') + esc(A.uname(u)) + '<span class="tick" aria-hidden="true"></span></button>';
      }).join('') + (!F.groupId && pool.length === 1 ? '<span class="small muted">\u4F60\u9084\u6C92\u6709\u597D\u53CB\uFF0C\u5148\u5230\u300C\u597D\u53CB\u300D\u9801\u65B0\u589E\uFF0C\u6216\u9078\u64C7\u4E00\u500B\u7FA4\u7D44\u3002</span>' : '');
      root.querySelectorAll('[data-p]').forEach(function (b) {
        b.onclick = function () { var u = b.getAttribute('data-p'); F.participants[u] = !F.participants[u]; drawPeople(); drawSplit(); drawPreview(); saveDraft(); };
      });
    }
    $('#all-on').onclick = function () { poolFor(F).forEach(function (u) { F.participants[u] = true; }); drawPeople(); drawSplit(); drawPreview(); };
    $('#all-off').onclick = function () { F.participants = {}; drawPeople(); drawSplit(); drawPreview(); };

    // ---- split editor
    function drawSplit() {
      var box = $('#sec-split');
      var p = parts(F).sort(function (a, b) { return a === me ? -1 : b === me ? 1 : 0; });
      var unit = F.currency;
      if (F.type === 'equal') {
        box.innerHTML = '<div class="small muted">' + (p.length ? '\u7531 ' + p.length + ' \u4EBA\u5E73\u5747\u5206\u6524\u3002\u7121\u6CD5\u6574\u9664\u6642\uFF0C\u591A\u51FA\u7684\u96F6\u982D\u6703\u56FA\u5B9A\u5206\u7D66\u540C\u4E00\u6279\u4EBA\uFF0C\u7E3D\u548C\u4E00\u5B9A\u7B49\u65BC\u7E3D\u91D1\u984D\u3002' : '\u8ACB\u5148\u9078\u64C7\u5206\u6524\u5C0D\u8C61') + '</div>';
      } else if (F.type === 'exact' || F.type === 'percent' || F.type === 'shares') {
        var key = F.type, suffix = F.type === 'percent' ? '%' : F.type === 'shares' ? '\u4EFD' : unit;
        var ph = F.type === 'shares' ? '1' : '0';
        box.innerHTML = (p.length ? '<table class="share-table">' + p.map(function (u) {
          return '<tr><td style="width:36px">' + A.avatar(u, 'sm') + '</td><td>' + esc(A.uname(u)) + '</td><td class="num"><input class="input" inputmode="decimal" data-s="' + u + '" value="' + esc(F[key][u] || '') + '" placeholder="' + ph + '" aria-label="' + esc(A.uname(u)) + ' ' + suffix + '"></td><td class="small muted" style="width:34px">' + suffix + '</td></tr>';
        }).join('') + '</table>' : '<div class="small muted">\u8ACB\u5148\u9078\u64C7\u5206\u6524\u5C0D\u8C61</div>') +
          '<div id="split-stat"></div>' + (F.type === 'exact' ? '<button class="btn soft sm mt8" id="fill-rest">\u628A\u5269\u9918\u91D1\u984D\u5E73\u5747\u5206\u7D66\u672A\u586B\u7684\u4EBA</button>' : '') +
          (F.type === 'shares' ? '<p class="hint">\u4F8B\u5982\u5927\u4EBA 2 \u4EFD\u3001\u5C0F\u5B69 1 \u4EFD\u3002\u4E0D\u5206\u6524\u7684\u4EBA\u8ACB\u76F4\u63A5\u53D6\u6D88\u9078\u53D6\uFF0C\u800C\u4E0D\u662F\u586B 0\u3002</p>' : '');
        box.querySelectorAll('[data-s]').forEach(function (inp) {
          inp.oninput = function () { F[key][inp.getAttribute('data-s')] = inp.value.trim(); drawSplitStat(); drawPreview(); saveDraft(); };
        });
        var fr = $('#fill-rest');
        if (fr) fr.onclick = function () {
          var total = money(F.amountStr, F.currency);
          if (isNaN(total)) { A.toast('\u8ACB\u5148\u8F38\u5165\u7E3D\u91D1\u984D', true); return; }
          var filled = 0, empty = [];
          p.forEach(function (u) { var v = money(F.exact[u] || '', F.currency); if (isNaN(v) || !F.exact[u]) empty.push(u); else filled += v; });
          var rest = total - filled;
          if (!empty.length || rest <= 0) { A.toast(empty.length ? '\u6C92\u6709\u5269\u9918\u91D1\u984D\u53EF\u4EE5\u5206\u914D' : '\u6BCF\u500B\u4EBA\u90FD\u5DF2\u7D93\u586B\u4E86\u91D1\u984D', true); return; }
          var al = S.equal(rest, empty);
          Object.keys(al).forEach(function (u) { F.exact[u] = S.toInput(al[u], F.currency); });
          drawSplit(); drawPreview();
        };
        drawSplitStat();
      } else if (F.type === 'itemized') {
        var pool = poolFor(F);
        box.innerHTML = '<div id="items">' + F.items.map(function (it, i) {
          return '<div class="card" style="background:var(--bg);box-shadow:none;margin-bottom:8px;padding:10px">' +
            '<div class="row"><input class="input grow" data-in="' + i + '" placeholder="\u54C1\u9805\u540D\u7A31" value="' + esc(it.name) + '" aria-label="\u54C1\u9805\u540D\u7A31">' +
            '<input class="input" style="width:110px" inputmode="decimal" data-ia="' + i + '" placeholder="\u91D1\u984D" value="' + esc(it.amountStr) + '" aria-label="\u54C1\u9805\u91D1\u984D">' +
            '<button class="icon-btn" data-ix="' + i + '" aria-label="\u522A\u9664\u54C1\u9805">\u2715</button></div>' +
            '<div class="chips mt8">' + pool.map(function (u) { var on = !!it.participants[u]; return '<button class="chip plain' + (on ? ' on' : '') + '" data-ip="' + i + '" data-u="' + u + '" aria-pressed="' + on + '">' + esc(A.uname(u)) + '</button>'; }).join('') + '</div></div>';
        }).join('') + '</div><button class="btn soft sm" id="add-item">\uFF0B \u65B0\u589E\u54C1\u9805</button>' +
          '<div class="row mt12 gap6"><div class="grow"><label class="label">\u7A05\u91D1\uFF0F\u670D\u52D9\u8CBB</label><input class="input" inputmode="decimal" data-adj="tax" value="' + esc(F.tax) + '" placeholder="0"></div>' +
          '<div class="grow"><label class="label">\u5C0F\u8CBB</label><input class="input" inputmode="decimal" data-adj="tip" value="' + esc(F.tip) + '" placeholder="0"></div>' +
          '<div class="grow"><label class="label">\u6298\u6263</label><input class="input" inputmode="decimal" data-adj="discount" value="' + esc(F.discount) + '" placeholder="0"></div></div>' +
          '<p class="hint">\u7A05\u91D1\u3001\u5C0F\u8CBB\u3001\u6298\u6263\u4F9D\u6BCF\u4EBA\u54C1\u9805\u5C0F\u8A08\u7684\u6BD4\u4F8B\u5206\u6524\u3002\u6BCF\u500B\u54C1\u9805\u7531\u9078\u53D6\u7684\u4EBA\u5E73\u5747\u5206\u6524\u3002</p><div id="split-stat"></div>';
        box.querySelectorAll('[data-in]').forEach(function (inp) { inp.oninput = function () { F.items[Number(inp.getAttribute('data-in'))].name = inp.value; saveDraft(); }; });
        box.querySelectorAll('[data-ia]').forEach(function (inp) { inp.oninput = function () { F.items[Number(inp.getAttribute('data-ia'))].amountStr = inp.value.trim(); drawSplitStat(); drawPreview(); saveDraft(); }; });
        box.querySelectorAll('[data-adj]').forEach(function (inp) { inp.oninput = function () { F[inp.getAttribute('data-adj')] = inp.value.trim(); drawSplitStat(); drawPreview(); }; });
        box.querySelectorAll('[data-ix]').forEach(function (b) { b.onclick = function () { F.items.splice(Number(b.getAttribute('data-ix')), 1); if (!F.items.length) F.items.push({ name: '', amountStr: '', participants: {} }); drawSplit(); drawPreview(); }; });
        box.querySelectorAll('[data-ip]').forEach(function (b) {
          b.onclick = function () {
            var it = F.items[Number(b.getAttribute('data-ip'))], u = b.getAttribute('data-u');
            it.participants[u] = !it.participants[u];
            b.classList.toggle('on', !!it.participants[u]); b.setAttribute('aria-pressed', String(!!it.participants[u]));
            // participants of the whole expense follow the items
            F.participants = {};
            F.items.forEach(function (x) { Object.keys(x.participants).forEach(function (k) { if (x.participants[k]) F.participants[k] = true; }); });
            drawPeople(); drawSplitStat(); drawPreview();
          };
        });
        $('#add-item').onclick = function () { F.items.push({ name: '', amountStr: '', participants: {} }); drawSplit(); var ins = box.querySelectorAll('[data-in]'); ins[ins.length - 1].focus(); };
        drawSplitStat();
      }
    }
    function drawSplitStat() {
      var el = $('#split-stat');
      if (!el) return;
      var r = compute(F);
      var total = money(F.amountStr, F.currency);
      if (F.type === 'percent') {
        var s = 0; parts(F).forEach(function (u) { s += Number(F.percent[u] || 0); });
        el.innerHTML = '<div class="status-line ' + (Math.round(s * 100) === 10000 ? 'ok' : 'bad') + '">\u767E\u5206\u6BD4\u5408\u8A08 ' + (Math.round(s * 100) / 100) + '%' + (Math.round(s * 100) === 10000 ? ' \u2714' : '\uFF08\u9700\u8981 100%\uFF09') + '</div>';
        return;
      }
      if (isNaN(total)) { el.innerHTML = '<div class="status-line warn">\u8ACB\u5148\u8F38\u5165\u7E3D\u91D1\u984D</div>'; return; }
      if (r.ok || ['SPLIT_TOTAL_MISMATCH', 'ITEM_TOTAL_MISMATCH'].indexOf(r.code) < 0) {
        el.innerHTML = r.ok || F.type === 'shares' ? '<div class="status-line ok">\u5206\u6524\u5408\u8A08\u7B49\u65BC\u7E3D\u91D1\u984D ' + A.fmt(total, F.currency) + ' \u2714</div>' : '';
        if (!r.ok && ['INVALID_SPLIT_AMOUNT', 'INVALID_ITEM_AMOUNT', 'INVALID_ADJUSTMENT', 'INVALID_SHARES', 'ITEM_NO_PARTICIPANTS'].indexOf(r.code) >= 0) el.innerHTML = '<div class="status-line bad">' + esc(statusText(r, F)) + '</div>';
        return;
      }
      el.innerHTML = '<div class="status-line bad">' + esc(statusText(r, F)) + '</div>';
    }

    // ---- preview
    function drawPreview() {
      var box = $('#sec-preview');
      var r = compute(F);
      var st = $('#save-status');
      if (!r.ok) {
        var msg = statusText(r, F);
        st.innerHTML = '<span class="neg">' + esc(msg) + '</span>';
        $('#save').disabled = true;
        if (!r.splits) { box.innerHTML = '<div class="small muted">' + esc(msg) + '</div>'; return; }
      } else {
        st.textContent = '';
        $('#save').disabled = false;
      }
      var ids = Object.keys(r.payers || {}).concat(Object.keys(r.splits || {})).filter(function (v, i, a) { return a.indexOf(v) === i; })
        .sort(function (a, b) { return a === me ? -1 : b === me ? 1 : 0; });
      var c = F.currency;
      box.innerHTML = '<table class="share-table"><tr class="small muted"><td></td><td></td><td class="num">\u4ED8\u6B3E</td><td class="num">\u5206\u6524</td><td class="num">\u6DE8\u984D</td></tr>' + ids.map(function (u) {
        var paid = (r.payers || {})[u] || 0, owe = (r.splits || {})[u] || 0, net = paid - owe;
        return '<tr><td style="width:32px">' + A.avatar(u, 'sm') + '</td><td>' + esc(A.uname(u)) + '</td><td class="num">' + A.fmt(paid, c) + '</td><td class="num">' + A.fmt(owe, c) + '</td>' +
          '<td class="num"><span class="amt ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : 'zero') + '">' + (net > 0 ? '\u61C9\u6536 ' : net < 0 ? '\u61C9\u4ED8 ' : '') + A.fmt(Math.abs(net), c) + '</span></td></tr>';
      }).join('') + '</table>';
    }

    // ---- files
    function drawFiles() {
      var box = $('#sec-files'); if (!box) return;
      box.innerHTML = F.files.map(function (f, i) {
        return '<button class="thumb" data-fx="' + i + '" aria-label="\u79FB\u9664\u9644\u4EF6">' + (f.mime === 'application/pdf' ? 'PDF' : '<img src="' + f.data + '" alt="">') + '<span class="x">\u2715</span></button>';
      }).join('');
      box.querySelectorAll('[data-fx]').forEach(function (b) { b.onclick = function () { F.files.splice(Number(b.getAttribute('data-fx')), 1); drawFiles(); }; });
    }
    var fileIn = $('#f-file');
    if (fileIn) fileIn.onchange = function () {
      var files = Array.from(this.files || []);
      this.value = '';
      files.forEach(function (file) {
        A.prepareFile(file).then(function (f) { F.files.push(f); drawFiles(); }).catch(function (e) { A.toast(e.message, true); });
      });
    };

    // ---- simple fields
    root.querySelectorAll('[data-f]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        F[inp.getAttribute('data-f')] = inp.value;
        if (inp.getAttribute('data-f') === 'amountStr') { drawFx(); drawPayer(); drawSplitStat(); }
        drawPreview(); saveDraft();
      });
    });
    $('#f-cur').onchange = function () { F.currency = this.value; F.fxRate = ''; fxAuto(); drawFx(); drawPayer(); drawSplit(); drawPreview(); };
    root.querySelectorAll('#seg [data-type]').forEach(function (b) {
      b.onclick = function () {
        F.type = b.getAttribute('data-type');
        root.querySelectorAll('#seg [data-type]').forEach(function (x) { x.classList.toggle('on', x === b); });
        if (F.type === 'itemized' && F.items.length === 1 && !F.items[0].amountStr) { F.items[0].participants = JSON.parse(JSON.stringify(F.participants)); }
        drawSplit(); drawPreview();
      };
    });
    root.querySelectorAll('#cats [data-cat]').forEach(function (b) {
      b.onclick = function () { F.category = b.getAttribute('data-cat'); root.querySelectorAll('#cats [data-cat]').forEach(function (x) { x.classList.toggle('on', x === b); }); };
    });
    var rec = $('#f-rec');
    if (rec) {
      rec.onchange = function () { F.recurring = this.checked; $('#rec-box').classList.toggle('hidden', !F.recurring); };
      $('#f-freq').onchange = function () { F.freq = this.value; };
      $('#f-end').onchange = function () { F.endDate = this.value; };
    }

    // ---- draft restore
    var draft = !F.id ? A.LS.get('draft', null) : null;
    if (draft && draft.description && !opts.fromDraft) {
      $('#draft-box').innerHTML = '<div class="banner"><span class="grow">\u6709\u4E00\u7B46\u5C1A\u672A\u9001\u51FA\u7684\u8349\u7A3F\u300C' + esc(draft.description) + '\u300D</span><button class="btn sm" id="dr-load">\u8F09\u5165</button><button class="btn sm secondary" id="dr-drop">\u6368\u68C4</button></div>';
      $('#dr-load').onclick = function () { var nf = draft; nf.files = []; A.view = expenseForm(nf, { fromDraft: true }); document.getElementById('app').firstChild.innerHTML = A.view.html; A.view.mount(document.getElementById('app')); };
      $('#dr-drop').onclick = function () { A.LS.del('draft'); $('#draft-box').innerHTML = ''; };
    }

    // ---- save
    $('#save').onclick = function () {
      var btn = this;
      var r = compute(F);
      if (!r.ok) { A.toast(statusText(r, F), true); return; }
      var spec = r.spec;
      var payload = {
        groupId: F.groupId, description: F.description.trim(), currency: F.currency, total: r.total, date: F.date,
        category: F.category, notes: F.notes, payers: r.payers,
        split: { type: F.type, participants: spec.participants, exact: spec.exact, percent: spec.percent, shares: spec.shares, items: spec.items, tax: spec.tax, tip: spec.tip, discount: spec.discount }
      };
      if (F.currency !== baseCur(F)) { payload.fxRate = Number(F.fxRate); payload.fxSource = F.fxSource || 'manual'; payload.fxTime = F.fxTime || new Date().toISOString(); }
      if (F.id) { payload.id = F.id; payload.version = F.version; }
      else if (F.recurring) payload.recurring = { frequency: F.freq, endDate: F.endDate || '' };
      if (!F.idem) F.idem = A.idem();
      A.busy(btn, function () {
        return A.api(F.id ? 'expense.update' : 'expense.create', payload, { idem: F.idem }).then(function (res) {
          A.LS.del('draft');
          A.dirty = false;
          var id = F.id || res.id;
          var files = F.files.slice();
          var chain = Promise.resolve();
          files.forEach(function (f, i) {
            chain = chain.then(function () {
              btn.textContent = '\u4E0A\u50B3\u9644\u4EF6 ' + (i + 1) + '/' + files.length;
              return A.api('attachment.add', { expenseId: id, data: f.data });
            });
          });
          return chain.catch(function (e) { A.toast('\u652F\u51FA\u5DF2\u5132\u5B58\uFF0C\u4F46\u9644\u4EF6\u4E0A\u50B3\u5931\u6557\uFF1A' + e.message, true); }).then(function () {
            A.toast(F.id ? '\u5DF2\u5132\u5B58\u8B8A\u66F4' : '\u5DF2\u65B0\u589E\u652F\u51FA');
            A.go('#/expense/' + id, true);
          });
        }).catch(function (e) {
          if (e.code === 'NETWORK') { saveDraft(); e.message = '\u7DB2\u8DEF\u4E2D\u65B7\uFF0C\u5C1A\u672A\u540C\u6B65\u3002\u8349\u7A3F\u5DF2\u4FDD\u5B58\u5728\u9019\u652F\u624B\u6A5F\uFF0C\u6062\u5FA9\u9023\u7DDA\u5F8C\u518D\u6309\u5132\u5B58\u3002'; }
          if (e.code === 'VERSION_CONFLICT') {
            e.handled = true;
            A.confirm({ title: '\u8CC7\u6599\u5DF2\u88AB\u4FEE\u6539', body: '\u9019\u7B46\u652F\u51FA\u5728\u4F60\u7DE8\u8F2F\u6642\u5DF2\u88AB\u5176\u4ED6\u4EBA\u66F4\u65B0\u3002\u70BA\u907F\u514D\u8986\u84CB\u5C0D\u65B9\u7684\u4FEE\u6539\uFF0C\u8ACB\u91CD\u65B0\u8F09\u5165\u6700\u65B0\u7248\u672C\u5F8C\u518D\u7DE8\u8F2F\u3002', ok: '\u91CD\u65B0\u8F09\u5165', cancel: '\u7559\u5728\u9019\u88E1' }).then(function (ok) {
              if (ok) A.api('bootstrap').then(function () { A.dirty = false; A.render(); });
            });
          }
          throw e;
        });
      });
    };

    function drawAll() { drawScope(); drawFx(); drawPayer(); drawPeople(); drawSplit(); drawPreview(); drawFiles(); }
    drawAll();
    fxAuto();
    if (!F.id && !F.description) setTimeout(function () { var x = $('#f-desc'); if (x && window.innerWidth > 700) x.focus(); }, 50);
  }

  function F_strip(F) { var c = JSON.parse(JSON.stringify(F)); c.files = []; return c; }

  /** Read a picked file: images are resized to max 1600px JPEG; PDFs are passed through. */
  A.prepareFile = function (file) {
    return new Promise(function (resolve, reject) {
      if (file.type === 'application/pdf') {
        if (file.size > 3 * 1024 * 1024) { reject(new Error(A.MSG.FILE_TOO_LARGE)); return; }
        var fr = new FileReader();
        fr.onload = function () { resolve({ mime: 'application/pdf', data: fr.result, name: file.name }); };
        fr.onerror = function () { reject(new Error('\u7121\u6CD5\u8B80\u53D6\u6A94\u6848')); };
        fr.readAsDataURL(file); return;
      }
      if (!/^image\//.test(file.type)) { reject(new Error(A.MSG.INVALID_FILE_TYPE)); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var data = c.toDataURL('image/jpeg', 0.8);
        if (data.length * 0.75 > 3 * 1024 * 1024) data = c.toDataURL('image/jpeg', 0.6);
        resolve({ mime: 'image/jpeg', data: data, name: file.name });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('\u7121\u6CD5\u8B80\u53D6\u9019\u5F35\u5716\u7247')); };
      img.src = url;
    });
  };

  A.route('/expense/new', function (p, q) {
    var r = A.needAuth(); if (r) return { redirect: r };
    if (q.group) { var g = A.group(q.group); if (!g || g.myStatus !== 'active') return { redirect: '#/groups' }; if (g.status !== 'active') { A.toast(A.MSG.GROUP_ARCHIVED, true); return { redirect: '#/groups/' + g.id }; } }
    if (!A.activeGroups().filter(function (g) { return g.status === 'active'; }).length && !A.friendIds().length) {
      return { html: A.topbar('\u65B0\u589E\u652F\u51FA') + '<div class="card">' + A.empty('\uD83E\uDDFE', '\u5148\u627E\u4EBA\u4E00\u8D77\u5206\u5E33', '\u65B0\u589E\u652F\u51FA\u524D\uFF0C\u9700\u8981\u5148\u5EFA\u7ACB\u7FA4\u7D44\u6216\u65B0\u589E\u597D\u53CB\u3002', '<div class="btn-row"><button class="btn" data-go="#/groups/new">\u5EFA\u7ACB\u7FA4\u7D44</button><button class="btn secondary" data-act="addFriend">\u65B0\u589E\u597D\u53CB</button></div>') + '</div>' };
    }
    return expenseForm(newForm(q));
  });

  A.route('/expense/:id/edit', function (p) {
    var r = A.needAuth(); if (r) return { redirect: r };
    var e = A.expense(p.id);
    if (!e || e.status !== 'active') return { redirect: '#/expense/' + p.id };
    return expenseForm(formFromExpense(e));
  });

  // ================================================================ expense detail
  A.route('/expense/:id', function (p) {
    var r = A.needAuth(); if (r) return { redirect: r };
    var e = A.expense(p.id);
    if (!e) return { html: A.topbar('\u652F\u51FA\u660E\u7D30') + A.empty('\uD83D\uDD0D', '\u627E\u4E0D\u5230\u9019\u7B46\u652F\u51FA', '\u53EF\u80FD\u5DF2\u88AB\u522A\u9664\uFF0C\u6216\u4F60\u6C92\u6709\u6B0A\u9650\u67E5\u770B\u3002') };
    var me = A.me().id, c = A.cat(e.category);
    var h = A.topbar('\u652F\u51FA\u660E\u7D30', { right: '<span id="ed-actions"></span>' });
    if (e.status === 'voided') h += '<div class="banner danger">\u9019\u7B46\u652F\u51FA\u5DF2\u522A\u9664\uFF08\u4F5C\u5EE2\uFF09\uFF0C\u4E0D\u518D\u8A08\u5165\u9918\u984D\u3002' + (e.void_reason ? '\u539F\u56E0\uFF1A' + esc(e.void_reason) : '') + '</div>';
    h += '<div class="hero"><div class="cat-ico" aria-hidden="true">' + c.icon + '</div><div class="t">' + esc(e.description) + '</div>' +
      '<div class="a">' + A.fmt(e.total, e.currency) + '</div>' +
      '<div class="muted small">' + A.fdate(e.date, true) + ' \u00B7 ' + esc(c.name) + ' \u00B7 ' + esc(A.scopeName(e.group_id)) + '</div></div>';
    var delta = A.myDelta(e);
    if (e.status === 'active') h += '<div class="card center" style="margin-bottom:10px">' + (delta ? A.deltaHtml(delta, e.base_currency, { posText: '\u9019\u7B46\u4F60\u53EF\u4EE5\u6536\u56DE', negText: '\u9019\u7B46\u4F60\u8981\u8CA0\u64D4\u7D66\u5225\u4EBA' }) : '<span class="muted">\u9019\u7B46\u5C0D\u4F60\u7684\u9918\u984D\u6C92\u6709\u5F71\u97FF</span>') + '</div>';
    if (e.fx_rate) h += '<div class="card small" style="margin-bottom:10px">\u532F\u7387\u63DB\u7B97\uFF1A1 ' + e.currency + ' = ' + esc(e.fx_rate) + ' ' + e.base_currency + '\uFF0C\u6298\u5408 <b>' + A.fmt(e.base_total, e.base_currency) + '</b>' +
      '<div class="muted">' + esc(e.fx_source === 'manual' ? '\u81EA\u8A02\u532F\u7387' : '\u4F86\u6E90 ' + e.fx_source) + (e.fx_time ? '\uFF0C' + A.fdatetime(e.fx_time) : '') + '\uFF08\u5DF2\u4FDD\u5B58\uFF0C\u4E0D\u6703\u96A8\u532F\u7387\u8B8A\u52D5\uFF09</div></div>';
    h += '<h2 class="section">\u4ED8\u6B3E</h2><div class="card">' + Object.keys(e.payers).map(function (u) {
      return '<div class="kv"><span class="k row gap6">' + A.avatar(u, 'sm') + esc(A.uname(u, { full: true })) + '</span><span class="v">\u4ED8\u4E86 ' + A.fmt(e.payers[u], e.currency) + '</span></div>';
    }).join('') + '</div>';
    var meta = e.split_meta || {};
    h += '<h2 class="section">\u5206\u6524\uFF08' + A.splitName(e.split_type) + '\uFF09</h2><div class="card">' + Object.keys(e.splits).sort(function (a, b) { return a === me ? -1 : b === me ? 1 : 0; }).map(function (u) {
      var extra = meta.percent && meta.percent[u] !== undefined ? '\uFF08' + meta.percent[u] + '%\uFF09' : meta.shares && meta.shares[u] !== undefined ? '\uFF08' + meta.shares[u] + ' \u4EFD\uFF09' : '';
      return '<div class="kv"><span class="k row gap6">' + A.avatar(u, 'sm') + esc(A.uname(u, { full: true })) + '</span><span class="v">' + A.fmt(e.splits[u], e.currency) + esc(extra) + '</span></div>';
    }).join('') + '</div>';
    if (e.split_type === 'itemized' && meta.items) {
      h += '<h2 class="section">\u54C1\u9805</h2><div class="card">' + meta.items.map(function (it) {
        return '<div class="kv"><span class="k">' + esc(it.name) + '<br><span class="small">' + (it.participants || []).map(function (u) { return esc(A.uname(u)); }).join('\u3001') + '</span></span><span class="v">' + A.fmt(it.amount, e.currency) + '</span></div>';
      }).join('') + (meta.tax ? '<div class="kv"><span class="k">\u7A05\u91D1\uFF0F\u670D\u52D9\u8CBB</span><span class="v">' + A.fmt(meta.tax, e.currency) + '</span></div>' : '') +
        (meta.tip ? '<div class="kv"><span class="k">\u5C0F\u8CBB</span><span class="v">' + A.fmt(meta.tip, e.currency) + '</span></div>' : '') +
        (meta.discount ? '<div class="kv"><span class="k">\u6298\u6263</span><span class="v">\u2212' + A.fmt(meta.discount, e.currency) + '</span></div>' : '') + '</div>';
    }
    if (e.notes) h += '<h2 class="section">\u5099\u8A3B</h2><div class="card" style="white-space:pre-wrap">' + esc(e.notes) + '</div>';
    h += '<h2 class="section">\u6536\u64DA\u8207\u9644\u4EF6</h2><div class="card"><div class="thumbs" id="atts"><span class="small muted">\u8F09\u5165\u4E2D\u2026</span></div><div id="att-add"></div></div>';
    h += '<h2 class="section">\u7559\u8A00</h2><div class="card"><div id="comments"><span class="small muted">\u8F09\u5165\u4E2D\u2026</span></div>' +
      '<div class="row mt8"><input id="cm" class="input grow" maxlength="1000" placeholder="\u7559\u8A00\uFF08\u4E0D\u5F71\u97FF\u91D1\u984D\uFF09" aria-label="\u7559\u8A00"><button class="btn sm" id="cm-send">\u9001\u51FA</button></div></div>';
    h += '<h2 class="section">\u4FEE\u6539\u7D00\u9304</h2><div class="card timeline" id="hist"><span class="small muted">\u8F09\u5165\u4E2D\u2026</span></div>';
    h += '<p class="small muted center mt16">\u5EFA\u7ACB\u8005 ' + esc(A.uname(e.created_by)) + ' \u00B7 ' + A.fdatetime(e.created_at) + (e.version > 1 ? ' \u00B7 \u7B2C ' + e.version + ' \u7248' : '') + (e.recurring_id ? ' \u00B7 \u7531\u5B9A\u671F\u652F\u51FA\u5EFA\u7ACB' : '') + '</p>';

    return {
      html: h,
      mount: function (root) {
        var detail = null;
        function drawDetail(dt) {
          detail = dt;
          var acts = root.querySelector('#ed-actions');
          acts.innerHTML = (dt.canEdit ? '<button class="btn sm soft" data-go="#/expense/' + e.id + '/edit">\u7DE8\u8F2F</button> ' : '') +
            (dt.canVoid ? '<button class="icon-btn" id="del" aria-label="\u522A\u9664" style="color:var(--danger)">\uD83D\uDDD1</button>' : '');
          var del = root.querySelector('#del');
          if (del) del.onclick = function () {
            A.confirm({ title: '\u522A\u9664\u9019\u7B46\u652F\u51FA\uFF1F', body: '\u300C' + e.description + '\u300D' + A.fmt(e.total, e.currency) + '\n\u522A\u9664\u5F8C\u6703\u91CD\u65B0\u8A08\u7B97\u6240\u6709\u76F8\u95DC\u6210\u54E1\u7684\u9918\u984D\uFF0C\u7D00\u9304\u6703\u4FDD\u7559\u5728\u6D3B\u52D5\u7D00\u9304\u4E2D\u3002\n\n\u539F\u56E0\uFF08\u9078\u586B\uFF09\uFF1A', input: true,
              html: '<div class="field"><input class="input" maxlength="200" placeholder="\u4F8B\u5982\uFF1A\u91CD\u8907\u8F38\u5165"></div>', ok: '\u522A\u9664', danger: true }).then(function (reason) {
              if (reason === null) return;
              A.api('expense.void', { id: e.id, reason: reason }).then(function () { A.toast('\u5DF2\u522A\u9664'); A.render(); }).catch(function (x) { A.toast(x.message, true); });
            });
          };
          // attachments
          var atts = root.querySelector('#atts');
          atts.innerHTML = dt.attachments.length ? dt.attachments.map(function (a) {
            return '<button class="thumb" data-att="' + a.id + '" data-mime="' + a.mime + '" aria-label="\u67E5\u770B\u9644\u4EF6">' + (a.mime === 'application/pdf' ? 'PDF' : '<span class="small">\u2026</span>') + '</button>';
          }).join('') : '<span class="small muted">\u6C92\u6709\u9644\u4EF6</span>';
          dt.attachments.forEach(function (a) {
            var b = atts.querySelector('[data-att="' + a.id + '"]');
            var cached = A.attCache[a.id];
            var load = cached ? Promise.resolve(cached) : A.api('attachment.get', { id: a.id }).then(function (x) { A.attCache[a.id] = x; return x; });
            if (a.mime !== 'application/pdf') load.then(function (x) { b.innerHTML = '<img src="data:' + x.mime + ';base64,' + x.data + '" alt="\u6536\u64DA">'; }).catch(function () { b.textContent = '\u8F09\u5165\u5931\u6557'; });
            b.onclick = function () {
              load.then(function (x) { A.viewAttachment(x, a, a.created_by === me ? function () {
                return A.api('attachment.delete', { id: a.id }).then(function (rr) { drawDetail(rr.detail); });
              } : null); });
            };
          });
          var add = root.querySelector('#att-add');
          add.innerHTML = e.status === 'active' ? '<label class="btn soft sm mt8" style="display:inline-flex">\uFF0B \u52A0\u5165\u9644\u4EF6<input type="file" id="att-file" accept="image/*,application/pdf" class="hidden"></label>' : '';
          var af = root.querySelector('#att-file');
          if (af) af.onchange = function () {
            var file = this.files[0]; this.value = '';
            if (!file) return;
            var lbl = af.parentNode;
            A.busy(lbl, function () {
              return A.prepareFile(file).then(function (f) { return A.api('attachment.add', { expenseId: e.id, data: f.data }); }).then(function (rr) { A.toast('\u5DF2\u52A0\u5165\u9644\u4EF6'); drawDetail(rr.detail); });
            });
          };
          // comments
          var cm = root.querySelector('#comments');
          cm.innerHTML = dt.comments.length ? dt.comments.map(function (c) {
            return '<div class="comment"><div class="row gap6">' + A.avatar(c.user_id, 'sm') + '<b>' + esc(A.uname(c.user_id)) + '</b><span class="meta">' + A.ftime(c.created_at) + (c.edited_at ? '\uFF08\u5DF2\u7DE8\u8F2F\uFF09' : '') + '</span>' +
              (c.user_id === me ? '<span class="grow"></span><button class="link small" data-ce="' + c.id + '">\u7DE8\u8F2F</button><button class="link danger small" data-cd="' + c.id + '">\u522A\u9664</button>' : '') +
              '</div><div style="white-space:pre-wrap;margin:4px 0 0 36px">' + esc(c.text) + '</div></div>';
          }).join('') : '<span class="small muted">\u9084\u6C92\u6709\u7559\u8A00</span>';
          cm.querySelectorAll('[data-ce]').forEach(function (b) {
            b.onclick = function () {
              var c = dt.comments.filter(function (x) { return x.id === b.getAttribute('data-ce'); })[0];
              A.prompt({ title: '\u7DE8\u8F2F\u7559\u8A00', value: c.text, max: 1000, ok: '\u5132\u5B58' }).then(function (t) {
                if (!t) return;
                A.api('comment.edit', { id: c.id, text: t }).then(function (rr) { drawDetail(rr.detail); }).catch(function (x) { A.toast(x.message, true); });
              });
            };
          });
          cm.querySelectorAll('[data-cd]').forEach(function (b) {
            b.onclick = function () {
              A.confirm({ title: '\u522A\u9664\u7559\u8A00\uFF1F', ok: '\u522A\u9664', danger: true }).then(function (ok) {
                if (ok) A.api('comment.edit', { id: b.getAttribute('data-cd'), delete: true }).then(function (rr) { drawDetail(rr.detail); }).catch(function (x) { A.toast(x.message, true); });
              });
            };
          });
          // history
          var hist = root.querySelector('#hist');
          hist.innerHTML = dt.history.length ? dt.history.slice().reverse().map(function (a) {
            return '<div class="t-item"><span class="dot"></span><span class="grow">' + A.actText(a) + '<div class="small muted">' + A.fdatetime(a.created_at) + '</div></span></div>';
          }).join('') : '<span class="small muted">\u6C92\u6709\u7D00\u9304</span>';
        }
        A.api('expense.detail', { id: e.id }).then(drawDetail).catch(function (x) {
          root.querySelector('#comments').innerHTML = '<span class="small neg">' + esc(x.message) + '</span>';
          root.querySelector('#atts').innerHTML = ''; root.querySelector('#hist').innerHTML = '';
        });
        root.querySelector('#cm-send').onclick = function () {
          var inp = root.querySelector('#cm'), t = inp.value.trim();
          if (!t) return;
          A.busy(this, function () { return A.api('comment.add', { expenseId: e.id, text: t }, { idem: A.idem() }).then(function (rr) { inp.value = ''; drawDetail(rr.detail); }); });
        };
      }
    };
  });

  A.attCache = {};
  A.viewAttachment = function (x, a, onDelete) {
    if (x.mime === 'application/pdf') {
      var bin = atob(x.data), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
      window.open(url, '_blank');
      return;
    }
    var v = document.createElement('div');
    v.className = 'viewer';
    v.innerHTML = '<img src="data:' + x.mime + ';base64,' + x.data + '" alt="\u6536\u64DA">' +
      '<div style="position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);right:10px;display:flex;gap:8px">' +
      (onDelete ? '<button class="btn sm danger" id="vdel">\u522A\u9664</button>' : '') + '<button class="btn sm secondary" id="vclose">\u95DC\u9589</button></div>';
    document.body.appendChild(v);
    v.querySelector('#vclose').onclick = function () { v.remove(); };
    v.querySelector('img').onclick = function () { v.remove(); };
    var dl = v.querySelector('#vdel');
    if (dl) dl.onclick = function () {
      A.confirm({ title: '\u522A\u9664\u9019\u500B\u9644\u4EF6\uFF1F', ok: '\u522A\u9664', danger: true }).then(function (ok) {
        if (!ok) return;
        v.remove();
        onDelete().then(function () { A.toast('\u5DF2\u522A\u9664\u9644\u4EF6'); }).catch(function (e) { A.toast(e.message, true); });
      });
    };
  };

  // ================================================================ settle up
  A.route('/settle', function (p, q) {
    var r = A.needAuth(); if (r) return { redirect: r };
    var d = A.data, me = d.me.id;
    var gid = q.group || '';
    var g = gid ? A.group(gid) : null;
    if (gid && (!g || g.myStatus !== 'active')) return { redirect: '#/groups' };
    var people = g ? A.memberIds(g) : [me].concat(Object.keys(d.balances.friends).concat(A.friendIds()).filter(function (v, i, a) { return a.indexOf(v) === i; }));
    var from = q.from || me, to = q.to || people.filter(function (u) { return u !== from; })[0] || '';
    var cur = g ? g.currency : (q.cur || d.me.currency);
    var F = { from: from, to: to, amountStr: q.amount ? S.toInput(Number(q.amount), cur) : '', cur: cur, method: 'cash', date: A.today(), note: '', ok: false };

    function outstanding() {
      if (g) {
        var b = d.balances.groups[g.id] || { nets: {}, pairs: {}, relations: [] };
        var rel = (b.relations || []).filter(function (x) { return x.from === F.from && x.to === F.to; })[0];
        if (rel) return rel.amount;
        return Math.max(0, Math.min(-(b.nets[F.from] || 0), b.nets[F.to] || 0));
      }
      var other = F.from === me ? F.to : F.from;
      var fb = (d.balances.friends[other] || {})[F.cur];
      if (!fb) return 0;
      var direct = fb.scopes.filter(function (s) { return !s.group_id; }).reduce(function (s, x) { return s + x.amount; }, 0);
      return F.from === me ? Math.max(0, -direct) : Math.max(0, direct);
    }

    var opt = function (sel) { return people.map(function (u) { return '<option value="' + u + '"' + (u === sel ? ' selected' : '') + '>' + esc(A.uname(u, { full: true })) + '</option>'; }).join(''); };
    var h = A.topbar('\u8A18\u9304\u9084\u6B3E');
    h += A.offlineBanner();
    h += '<div class="banner info">' + (g ? '\u7FA4\u7D44\uFF1A' + esc(g.name) : '\u597D\u53CB\u9593\u76F4\u63A5\u9084\u6B3E') + '</div>';
    h += '<div class="card"><div class="field"><label for="s-from">\u4ED8\u6B3E\u7684\u4EBA</label><select id="s-from" class="input">' + opt(F.from) + '</select></div>' +
      '<div class="center muted" aria-hidden="true">\u2193 \u4ED8\u7D66 \u2193</div>' +
      '<div class="field"><label for="s-to">\u6536\u6B3E\u7684\u4EBA</label><select id="s-to" class="input">' + opt(F.to) + '</select></div>' +
      '<div class="field"><label for="s-amt">\u5BE6\u969B\u4ED8\u6B3E\u91D1\u984D</label><div class="input-group"><input id="s-amt" class="input amount-input" inputmode="decimal" value="' + esc(F.amountStr) + '" placeholder="0">' +
      (g ? '<select class="input" disabled aria-label="\u5E63\u5225"><option>' + cur + '</option></select>' : '<select id="s-cur" class="input" aria-label="\u5E63\u5225">' + A.curs.map(function (c) { return '<option' + (c === cur ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select>') +
      '</div><div id="s-out"></div></div>' +
      '<div class="field"><span class="label">\u4ED8\u6B3E\u65B9\u5F0F</span><div class="chips" id="s-m">' + A.METHODS.map(function (m) { return '<button class="chip plain' + (m[0] === F.method ? ' on' : '') + '" data-m="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label for="s-date">\u4ED8\u6B3E\u65E5\u671F</label><input id="s-date" type="date" class="input" value="' + F.date + '"></div>' +
      '<div class="field"><label for="s-note">\u5099\u8A3B</label><input id="s-note" class="input" maxlength="200" placeholder="\u9078\u586B\uFF0C\u4F8B\u5982\uFF1A\u8F49\u5E33\u672B\u4E94\u78BC"></div>' +
      '<label class="check"><input type="checkbox" id="s-ok"><span>\u6211\u78BA\u8A8D\u9019\u7B46\u9322\u5DF2\u7D93\u5728 App \u4EE5\u5916\u4ED8\u6E05\uFF08\u73FE\u91D1\u3001\u9280\u884C\u8F49\u5E33\u6216\u652F\u4ED8 App\uFF09\u3002<span class="muted small">\u9019\u500B App \u53EA\u505A\u7D00\u9304\uFF0C\u4E0D\u6703\u5E6B\u4F60\u8F49\u5E33\u3002</span></span></label>' +
      (g && g.settings.confirmSettlements ? '<p class="hint">\u9019\u500B\u7FA4\u7D44\u9700\u8981\u6536\u6B3E\u4EBA\u78BA\u8A8D\uFF0C\u78BA\u8A8D\u524D\u4E0D\u6703\u6539\u8B8A\u9918\u984D\u3002</p>' : '') + '</div>';
    h += '<div class="sticky-save"><div class="inner"><button class="btn block" id="s-save">\u8A18\u9304\u9084\u6B3E</button></div></div>';

    return {
      html: h, form: true,
      mount: function (root) {
        var $ = function (s) { return root.querySelector(s); };
        function drawOut() {
          var o = outstanding();
          var amt = S.parse(F.amountStr, F.cur);
          var t = '';
          if (o > 0) {
            t = A.uname(F.from) + ' \u76EE\u524D' + (g ? '\u5728\u9019\u500B\u7FA4\u7D44' : '') + '\u61C9\u4ED8 ' + A.uname(F.to) + ' <b>' + A.fmt(o, F.cur) + '</b>';
            if (!isNaN(amt) && amt > 0 && amt < o) t += '<br>\u9019\u662F\u90E8\u5206\u9084\u6B3E\uFF0C\u8A18\u9304\u5F8C\u9084\u5269 ' + A.fmt(o - amt, F.cur);
            if (!isNaN(amt) && amt > o) t += '<br><span class="neg">\u8D85\u904E\u672A\u7D50\u6E05\u91D1\u984D ' + A.fmt(amt - o, F.cur) + '</span>';
            t += ' <button class="link small" id="s-full">\u586B\u5165\u5168\u984D</button>';
          } else t = '<span class="muted">' + esc(A.uname(F.from)) + ' \u76EE\u524D\u6C92\u6709\u6B20 ' + esc(A.uname(F.to)) + (g ? '\uFF08\u5728\u9019\u500B\u7FA4\u7D44\uFF09' : '') + '</span>';
          $('#s-out').innerHTML = '<p class="hint">' + t + '</p>';
          var full = $('#s-full');
          if (full) full.onclick = function () { F.amountStr = S.toInput(o, F.cur); $('#s-amt').value = F.amountStr; drawOut(); };
        }
        $('#s-from').onchange = function () { F.from = this.value; drawOut(); };
        $('#s-to').onchange = function () { F.to = this.value; drawOut(); };
        $('#s-amt').oninput = function () { F.amountStr = this.value.trim(); drawOut(); };
        var sc = $('#s-cur'); if (sc) sc.onchange = function () { F.cur = this.value; drawOut(); };
        root.querySelectorAll('#s-m [data-m]').forEach(function (b) { b.onclick = function () { F.method = b.getAttribute('data-m'); root.querySelectorAll('#s-m [data-m]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
        drawOut();
        var idem = A.idem();
        $('#s-save').onclick = function () {
          var btn = this;
          var amt = S.parse(F.amountStr, F.cur);
          if (F.from === F.to) { A.toast(A.MSG.INVALID_SETTLEMENT, true); return; }
          if (isNaN(amt) || amt <= 0) { A.toast(A.MSG.INVALID_AMOUNT, true); return; }
          if (!$('#s-ok').checked) { A.toast(A.MSG.CONFIRM_OUTSIDE_PAYMENT, true); return; }
          var payload = { groupId: gid, payerId: F.from, payeeId: F.to, amount: amt, currency: F.cur, method: F.method, date: $('#s-date').value, note: $('#s-note').value, confirmedOutside: true };
          function send(over) {
            payload.allowOver = !!over;
            return A.api('settle.create', payload, { idem: idem + (over ? 'o' : '') }).then(function (res) {
              A.dirty = false;
              A.toast('\u5DF2\u8A18\u9304\u9084\u6B3E');
              A.go(g ? '#/groups/' + g.id + '?tab=balances' : '#/friends/' + (F.from === me ? F.to : F.from), true);
            });
          }
          A.busy(btn, function () {
            return send(false).catch(function (e) {
              if (e.code !== 'OVERPAYMENT') throw e;
              e.handled = true;
              return A.confirm({ title: '\u8D85\u904E\u672A\u7D50\u6E05\u91D1\u984D', body: '\u76EE\u524D\u672A\u7D50\u6E05\u53EA\u6709 ' + A.fmt(e.details.outstanding, e.details.currency) + '\u3002\n\u4ECD\u8981\u8A18\u9304 ' + A.fmt(amt, F.cur) + ' \u55CE\uFF1F\u591A\u51FA\u4F86\u7684\u90E8\u5206\u6703\u8B8A\u6210 ' + A.uname(F.to) + ' \u6B20 ' + A.uname(F.from) + '\u3002', ok: '\u4ECD\u8981\u8A18\u9304' })
                .then(function (ok) { if (ok) return A.busy(btn, function () { return send(true); }); });
            });
          });
        };
      }
    };
  });

  // ================================================================ settlement detail
  A.route('/settlement/:id', function (p) {
    var r = A.needAuth(); if (r) return { redirect: r };
    var s = A.settlement(p.id);
    if (!s) return { html: A.topbar('\u9084\u6B3E\u660E\u7D30') + A.empty('\uD83D\uDD0D', '\u627E\u4E0D\u5230\u9019\u7B46\u9084\u6B3E', '') };
    var me = A.me().id;
    var g = s.group_id ? A.group(s.group_id) : null;
    var stName = { recorded: '\u5DF2\u8A18\u9304', pending: '\u7B49\u5F85\u6536\u6B3E\u4EBA\u78BA\u8A8D', voided: '\u5DF2\u64A4\u92B7', rejected: '\u6536\u6B3E\u4EBA\u8868\u793A\u672A\u6536\u5230' }[s.status];
    var h = A.topbar('\u9084\u6B3E\u660E\u7D30');
    if (s.status === 'voided') h += '<div class="banner danger">\u9019\u7B46\u9084\u6B3E\u5DF2\u64A4\u92B7\uFF0C\u4E0D\u8A08\u5165\u9918\u984D\u3002\u539F\u56E0\uFF1A' + esc(s.void_reason) + '</div>';
    if (s.status === 'rejected') h += '<div class="banner danger">\u6536\u6B3E\u4EBA\u8868\u793A\u6C92\u6709\u6536\u5230\u9019\u7B46\u6B3E\u9805\uFF0C\u4E0D\u8A08\u5165\u9918\u984D\u3002' + (s.void_reason ? '\u8AAA\u660E\uFF1A' + esc(s.void_reason) : '') + '</div>';
    if (s.status === 'pending') h += '<div class="banner">\u7B49\u5F85 ' + esc(A.uname(s.payee_id)) + ' \u78BA\u8A8D\u6536\u5230\uFF0C\u78BA\u8A8D\u524D\u4E0D\u6703\u6539\u8B8A\u9918\u984D\u3002</div>';
    h += '<div class="hero"><div class="cat-ico settle" aria-hidden="true">\uD83D\uDCB8</div><div class="t">' + esc(A.uname(s.payer_id)) + ' \u4ED8\u7D66 ' + esc(A.uname(s.payee_id)) + '</div>' +
      '<div class="a">' + A.fmt(s.amount, s.currency) + '</div><div class="muted small">' + A.fdate(s.date, true) + '</div></div>';
    h += '<div class="card"><div class="kv"><span class="k">\u72C0\u614B</span><span class="v">' + stName + '</span></div>' +
      '<div class="kv"><span class="k">\u4ED8\u6B3E\u65B9\u5F0F</span><span class="v">' + A.method(s.method) + '\uFF08App \u5916\u4ED8\u6B3E\uFF09</span></div>' +
      '<div class="kv"><span class="k">\u7BC4\u570D</span><span class="v">' + esc(A.scopeName(s.group_id)) + '</span></div>' +
      (s.note ? '<div class="kv"><span class="k">\u5099\u8A3B</span><span class="v">' + esc(s.note) + '</span></div>' : '') +
      '<div class="kv"><span class="k">\u8A18\u9304\u8005</span><span class="v">' + esc(A.uname(s.created_by)) + ' \u00B7 ' + A.fdatetime(s.created_at) + '</span></div>' +
      (s.confirmed_at ? '<div class="kv"><span class="k">\u78BA\u8A8D\u6642\u9593</span><span class="v">' + A.fdatetime(s.confirmed_at) + '</span></div>' : '') +
      (s.voided_at ? '<div class="kv"><span class="k">\u64A4\u92B7</span><span class="v">' + esc(A.uname(s.voided_by)) + ' \u00B7 ' + A.fdatetime(s.voided_at) + '</span></div>' : '') + '</div>';
    var canVoid = (s.status === 'recorded' || s.status === 'pending') && (s.payer_id === me || s.payee_id === me || s.created_by === me || (g && g.myRole === 'admin' && g.myStatus === 'active'));
    if (s.status === 'pending' && s.payee_id === me) h += '<div class="btn-row mt16"><button class="btn secondary" id="rej">\u6C92\u6709\u6536\u5230</button><button class="btn" id="acc">\u78BA\u8A8D\u6536\u5230</button></div>';
    if (canVoid) h += '<button class="btn danger-soft block mt12" id="void">\u64A4\u92B7\u9019\u7B46\u9084\u6B3E</button><p class="hint center">\u64A4\u92B7\u6703\u4FDD\u7559\u539F\u59CB\u7D00\u9304\u4E26\u52A0\u4E0A\u64A4\u92B7\u7D00\u9304\uFF0C\u9918\u984D\u6703\u6062\u5FA9\u3002</p>';
    return {
      html: h,
      mount: function (root) {
        var acc = root.querySelector('#acc'), rej = root.querySelector('#rej'), vd = root.querySelector('#void');
        if (acc) acc.onclick = function () { A.busy(acc, function () { return A.api('settle.respond', { id: s.id, accept: true }).then(function () { A.toast('\u5DF2\u78BA\u8A8D'); A.render(); }); }); };
        if (rej) rej.onclick = function () {
          A.prompt({ title: '\u6C92\u6709\u6536\u5230\u9019\u7B46\u6B3E\u9805', body: '\u53EF\u4EE5\u7559\u4E00\u53E5\u8AAA\u660E\u7D66\u5C0D\u65B9\uFF08\u9078\u586B\uFF09', ok: '\u9001\u51FA' }).then(function (t) {
            if (t === null) return;
            A.api('settle.respond', { id: s.id, accept: false, reason: t }).then(function () { A.render(); }).catch(function (e) { A.toast(e.message, true); });
          });
        };
        if (vd) vd.onclick = function () {
          A.prompt({ title: '\u64A4\u92B7\u9084\u6B3E', body: '\u8ACB\u8F38\u5165\u64A4\u92B7\u539F\u56E0\uFF08\u5FC5\u586B\uFF09', placeholder: '\u4F8B\u5982\uFF1A\u91D1\u984D\u8A18\u932F', ok: '\u64A4\u92B7', danger: true }).then(function (t) {
            if (t === null) return;
            if (!t.trim()) { A.toast(A.MSG.REASON_REQUIRED, true); return; }
            A.api('settle.void', { id: s.id, reason: t.trim() }).then(function () { A.toast('\u5DF2\u64A4\u92B7'); A.render(); }).catch(function (e) { A.toast(e.message, true); });
          });
        };
      }
    };
  });
})();
