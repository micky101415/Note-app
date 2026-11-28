/**
 * SplitEngine - shared money / split / balance logic.
 *
 * The SAME file is used by the backend (Apps Script, SplitEngine.gs)
 * and by the web frontend (split-engine.js) for live preview.
 * The backend result is always the source of truth.
 *
 * All amounts are integers in the currency's minor unit
 * (TWD/JPY/KRW: 1 = 1 dollar; USD/EUR/...: 1 = 1 cent).
 * Never store floats as final money values.
 */
var SplitEngine = (function () {
  'use strict';

  // Minor-unit exponent per currency used by this app.
  // TWD is handled as whole dollars (exponent 0) as the PRD requires.
  var CURRENCIES = {
    TWD: { exp: 0, symbol: 'NT$' },
    JPY: { exp: 0, symbol: 'JP\u00A5' },
    KRW: { exp: 0, symbol: '\u20A9' },
    USD: { exp: 2, symbol: 'US$' },
    EUR: { exp: 2, symbol: '\u20AC' },
    HKD: { exp: 2, symbol: 'HK$' },
    CNY: { exp: 2, symbol: 'CN\u00A5' },
    SGD: { exp: 2, symbol: 'S$' },
    THB: { exp: 2, symbol: '\u0E3F' }
  };

  function exp(cur) {
    var c = CURRENCIES[cur];
    if (!c) throw err('INVALID_CURRENCY', { currency: cur });
    return c.exp;
  }

  function err(code, details) {
    var e = new Error(code);
    e.code = code;
    e.details = details || {};
    return e;
  }

  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }

  function sum(arr) { var s = 0; for (var i = 0; i < arr.length; i++) s += arr[i]; return s; }

  function cmpStr(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  /** Stable participant order: sorted by user id. Remainders always go to the same people. */
  function stableOrder(ids) { return ids.slice().sort(cmpStr); }

  /**
   * Largest-remainder allocation of an integer total by non-negative integer weights.
   * keys: array of ids (stable order), weights: same length.
   * Returns { id: amount } with sum exactly == total.
   * Ties are broken by key order, so the result never "jumps" between runs.
   */
  function allocate(total, keys, weights) {
    var W = sum(weights);
    var out = {};
    if (keys.length === 0) return out;
    if (W <= 0) throw err('INVALID_WEIGHTS');
    var sign = total < 0 ? -1 : 1;
    var T = Math.abs(total);
    var base = [], rem = [], used = 0;
    for (var i = 0; i < keys.length; i++) {
      // Use integer math where possible: T*w can exceed 2^53 only for absurd values.
      var num = T * weights[i];
      var q = Math.floor(num / W);
      base.push(q);
      rem.push({ i: i, r: num - q * W });
      used += q;
    }
    var left = T - used;
    rem.sort(function (a, b) { return b.r - a.r || a.i - b.i; });
    for (var k = 0; k < left; k++) base[rem[k].i] += 1;
    for (var j = 0; j < keys.length; j++) out[keys[j]] = sign * base[j];
    return out;
  }

  /** Equal split with stable remainder distribution (TWD 100 / 3 -> 34, 33, 33). */
  function equal(total, ids) {
    var keys = stableOrder(ids);
    var w = keys.map(function () { return 1; });
    return allocate(total, keys, w);
  }

  /**
   * Compute splits from a split spec.
   * spec = {
   *   total: int,
   *   type: 'equal' | 'exact' | 'percent' | 'shares' | 'itemized',
   *   participants: [uid],                 // equal / percent / shares
   *   exact:   { uid: int },               // exact
   *   percent: { uid: number },            // percent, up to 2 decimals, sum 100
   *   shares:  { uid: number },            // shares > 0, up to 3 decimals
   *   items:   [{ name, amount: int, participants: [uid] }],   // itemized
   *   tax: int, tip: int, discount: int    // itemized adjustments (minor units)
   * }
   * Returns { splits: { uid: int }, meta: {...} } or throws err(code).
   */
  function computeSplits(spec) {
    var T = spec.total;
    if (!isInt(T) || T <= 0) throw err('INVALID_AMOUNT');
    var type = spec.type;
    var out, ids, keys;

    if (type === 'equal') {
      ids = uniq(spec.participants || []);
      if (!ids.length) throw err('NO_PARTICIPANTS');
      return { splits: equal(T, ids), meta: {} };
    }

    if (type === 'exact') {
      var ex = spec.exact || {};
      ids = Object.keys(ex).filter(function (k) { return ex[k] !== 0 && ex[k] !== null && ex[k] !== ''; });
      if (!ids.length) throw err('NO_PARTICIPANTS');
      out = {};
      var s = 0;
      ids.forEach(function (k) {
        var v = Number(ex[k]);
        if (!isInt(v) || v < 0) throw err('INVALID_SPLIT_AMOUNT', { user_id: k });
        out[k] = v; s += v;
      });
      if (s !== T) throw err('SPLIT_TOTAL_MISMATCH', { expense_total: T, split_total: s, diff: T - s });
      return { splits: out, meta: {} };
    }

    if (type === 'percent') {
      var pc = spec.percent || {};
      keys = stableOrder(Object.keys(pc).filter(function (k) { return Number(pc[k]) > 0; }));
      if (!keys.length) throw err('NO_PARTICIPANTS');
      // basis points (1% = 100) as integers
      var bps = keys.map(function (k) {
        var v = Number(pc[k]);
        if (!isFinite(v) || v < 0) throw err('INVALID_PERCENT', { user_id: k });
        return Math.round(v * 100);
      });
      var totalBp = sum(bps);
      if (totalBp !== 10000) throw err('PERCENT_TOTAL_MISMATCH', { percent_total: totalBp / 100 });
      var meta = {};
      keys.forEach(function (k, i) { meta[k] = bps[i] / 100; });
      return { splits: allocate(T, keys, bps), meta: { percent: meta } };
    }

    if (type === 'shares') {
      var sh = spec.shares || {};
      keys = stableOrder(Object.keys(sh).filter(function (k) { return sh[k] !== '' && sh[k] !== null && sh[k] !== undefined && Number(sh[k]) !== 0; }));
      if (!keys.length) throw err('NO_PARTICIPANTS');
      var ws = keys.map(function (k) {
        var v = Number(sh[k]);
        if (!isFinite(v) || v <= 0) throw err('INVALID_SHARES', { user_id: k });
        return Math.round(v * 1000);
      });
      var m2 = {};
      keys.forEach(function (k, i) { m2[k] = ws[i] / 1000; });
      return { splits: allocate(T, keys, ws), meta: { shares: m2 } };
    }

    if (type === 'itemized') {
      var items = spec.items || [];
      if (!items.length) throw err('NO_ITEMS');
      var tax = int0(spec.tax), tip = int0(spec.tip), disc = int0(spec.discount);
      if (tax < 0 || tip < 0 || disc < 0) throw err('INVALID_ADJUSTMENT');
      var sub = {};
      var itemsTotal = 0;
      items.forEach(function (it, idx) {
        var a = Number(it.amount);
        if (!isInt(a) || a <= 0) throw err('INVALID_ITEM_AMOUNT', { index: idx });
        var ps = uniq(it.participants || []);
        if (!ps.length) throw err('ITEM_NO_PARTICIPANTS', { index: idx });
        var part = equal(a, ps);
        Object.keys(part).forEach(function (k) { sub[k] = (sub[k] || 0) + part[k]; });
        itemsTotal += a;
      });
      var check = itemsTotal + tax + tip - disc;
      if (check !== T) throw err('ITEM_TOTAL_MISMATCH', { expense_total: T, items_total: itemsTotal, computed_total: check, diff: T - check });
      // Adjustments (tax + tip - discount) are allocated by item subtotal ratio.
      keys = stableOrder(Object.keys(sub));
      var adj = tax + tip - disc;
      var adjAlloc = adj === 0 ? {} : allocate(adj, keys, keys.map(function (k) { return sub[k]; }));
      out = {};
      keys.forEach(function (k) {
        out[k] = sub[k] + (adjAlloc[k] || 0);
        if (out[k] < 0) throw err('INVALID_ADJUSTMENT');
      });
      return { splits: out, meta: { subtotals: sub } };
    }

    throw err('INVALID_SPLIT_TYPE');
  }

  function int0(v) { var n = Number(v || 0); if (!isInt(n)) throw err('INVALID_ADJUSTMENT'); return n; }

  function uniq(a) {
    var seen = {}, out = [];
    a.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; out.push(x); } });
    return out;
  }

  /** Validate payers { uid: int } sum == total. */
  function validatePayers(total, payers) {
    var ids = Object.keys(payers || {}).filter(function (k) { return Number(payers[k]) !== 0; });
    if (!ids.length) throw err('NO_PAYER');
    var s = 0, out = {};
    ids.forEach(function (k) {
      var v = Number(payers[k]);
      if (!isInt(v) || v < 0) throw err('INVALID_PAYER_AMOUNT', { user_id: k });
      out[k] = v; s += v;
    });
    if (s !== total) throw err('PAYER_TOTAL_MISMATCH', { expense_total: total, payer_total: s, diff: total - s });
    return out;
  }

  /**
   * Convert an amount from one currency to another with a rate
   * (1 unit of `from` = rate units of `to`). Rounds half away from zero.
   */
  function convert(minor, from, to, rate) {
    if (from === to) return minor;
    var major = minor / Math.pow(10, exp(from));
    var v = major * Number(rate) * Math.pow(10, exp(to));
    return Math.round(v + (v >= 0 ? 1e-9 : -1e-9));
  }

  /** Re-scale a { uid: amount } map to a new total keeping proportions (exact sum). */
  function rescale(map, newTotal) {
    var keys = stableOrder(Object.keys(map));
    if (!keys.length) return {};
    return allocate(newTotal, keys, keys.map(function (k) { return map[k]; }));
  }

  /** Net per user for one expense: paid - owed. */
  function expenseNets(payers, splits) {
    var n = {};
    Object.keys(payers).forEach(function (k) { n[k] = (n[k] || 0) + payers[k]; });
    Object.keys(splits).forEach(function (k) { n[k] = (n[k] || 0) - splits[k]; });
    return n;
  }

  /**
   * Greedy debt simplification (PRD section 13).
   * nets: { uid: int } summing to 0. Returns [{ from, to, amount }].
   * Deterministic: biggest balances first, ties by id.
   */
  function simplify(nets) {
    var cred = [], debt = [];
    Object.keys(nets).forEach(function (k) {
      var v = nets[k];
      if (v > 0) cred.push({ id: k, v: v });
      else if (v < 0) debt.push({ id: k, v: -v });
    });
    var order = function (a, b) { return b.v - a.v || cmpStr(a.id, b.id); };
    cred.sort(order); debt.sort(order);
    var res = [], i = 0, j = 0;
    while (i < cred.length && j < debt.length) {
      var amt = Math.min(cred[i].v, debt[j].v);
      if (amt > 0) res.push({ from: debt[j].id, to: cred[i].id, amount: amt });
      cred[i].v -= amt; debt[j].v -= amt;
      if (cred[i].v === 0) i++;
      if (debt[j].v === 0) j++;
    }
    return res;
  }

  /**
   * Build a ledger for one scope (a group, or direct friend expenses in one currency).
   * expenses: [{ payers: {uid:int}, splits: {uid:int} }]   (already in scope currency)
   * settlements: [{ from: payerId, to: payeeId, amount: int }]
   * Returns {
   *   nets:  { uid: int }        // sum == 0
   *   pairs: { "a|b": int }      // a owes b (positive), netted, only positive kept
   *   simplified: [{from,to,amount}]
   * }
   * Pairwise debts per expense come from simplifying that expense's own nets,
   * so with a single payer each participant simply owes the payer their share,
   * and with multiple payers the pairs still add up exactly to the nets.
   */
  function ledger(expenses, settlements) {
    var nets = {}, raw = {};
    function addPair(a, b, amt) {
      if (a === b || !amt) return;
      if (a < b) raw[a + '|' + b] = (raw[a + '|' + b] || 0) + amt;
      else raw[b + '|' + a] = (raw[b + '|' + a] || 0) - amt;
    }
    expenses.forEach(function (e) {
      var en = expenseNets(e.payers, e.splits);
      Object.keys(en).forEach(function (k) { nets[k] = (nets[k] || 0) + en[k]; });
      simplify(en).forEach(function (p) { addPair(p.from, p.to, p.amount); });
    });
    settlements.forEach(function (s) {
      // payer paid payee -> payer's debt to payee goes down
      nets[s.from] = (nets[s.from] || 0) + s.amount;
      nets[s.to] = (nets[s.to] || 0) - s.amount;
      addPair(s.from, s.to, -s.amount);
    });
    var pairs = {};
    Object.keys(raw).forEach(function (key) {
      var v = raw[key];
      if (!v) return;
      var ab = key.split('|');
      if (v > 0) pairs[ab[0] + '|' + ab[1]] = v; else pairs[ab[1] + '|' + ab[0]] = -v;
    });
    Object.keys(nets).forEach(function (k) { if (nets[k] === 0) delete nets[k]; });
    return { nets: nets, pairs: pairs, simplified: simplify(nets) };
  }

  /** Format minor units for display, e.g. 1200 TWD -> "NT$1,200". */
  function format(minor, cur, opts) {
    opts = opts || {};
    var c = CURRENCIES[cur] || { exp: 2, symbol: cur + ' ' };
    var neg = minor < 0;
    var a = Math.abs(minor);
    var d = Math.pow(10, c.exp);
    var whole = Math.floor(a / d);
    var frac = a - whole * d;
    var s = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (c.exp > 0) s += '.' + String(frac + d).slice(1);
    s = (opts.noSymbol ? '' : c.symbol) + s;
    if (neg) s = '-' + s;
    if (opts.signed && minor > 0) s = '+' + s;
    return s;
  }

  /** Parse a user-typed amount ("1,200.5") into minor units, or NaN. */
  function parse(str, cur) {
    var e = exp(cur);
    var t = String(str == null ? '' : str).replace(/[,\s]/g, '');
    if (t === '') return NaN;
    var re = e === 0 ? /^\d+$/ : new RegExp('^\\d+(\\.\\d{1,' + e + '})?$');
    if (!re.test(t)) return NaN;
    var parts = t.split('.');
    var frac = (parts[1] || '');
    while (frac.length < e) frac += '0';
    return Number(parts[0]) * Math.pow(10, e) + (e ? Number(frac) : 0);
  }

  /** Minor units to a plain editable string (no symbol, no commas). */
  function toInput(minor, cur) {
    var e = exp(cur);
    if (e === 0) return String(minor);
    var d = Math.pow(10, e);
    var w = Math.floor(Math.abs(minor) / d), f = Math.abs(minor) - w * d;
    return (minor < 0 ? '-' : '') + w + '.' + String(f + d).slice(1);
  }

  return {
    CURRENCIES: CURRENCIES,
    exp: exp,
    allocate: allocate,
    equal: equal,
    computeSplits: computeSplits,
    validatePayers: validatePayers,
    convert: convert,
    rescale: rescale,
    expenseNets: expenseNets,
    simplify: simplify,
    ledger: ledger,
    format: format,
    parse: parse,
    toInput: toInput,
    err: err
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SplitEngine;
