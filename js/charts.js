/* charts.js - tiny dependency-free SVG charts */
(function () {
  'use strict';
  var A = window.A, esc = A.esc;
  var PALETTE = ['#218B50', '#2F6FB2', '#E5A33A', '#B4523A', '#7A4FB0', '#2E8C8C', '#B0457A', '#5B6B2E', '#8A8F8C', '#C08A1E', '#4C6EF5'];
  A.PALETTE = PALETTE;

  /** Line chart. points: [{label, value}] ; fmt: value -> string */
  A.lineChart = function (points, fmt, opts) {
    opts = opts || {};
    var W = 340, H = 180, pl = 8, pr = 8, pt = 18, pb = 26;
    if (!points.length) return '';
    var max = Math.max.apply(null, points.map(function (p) { return p.value; }).concat([1]));
    var n = points.length;
    var x = function (i) { return pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)); };
    var y = function (v) { return pt + (H - pt - pb) * (1 - v / max); };
    var path = points.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.value).toFixed(1); }).join(' ');
    var area = path + ' L' + x(n - 1).toFixed(1) + ' ' + (H - pb) + ' L' + x(0).toFixed(1) + ' ' + (H - pb) + ' Z';
    var grid = [0.25, 0.5, 0.75, 1].map(function (f) { var yy = y(max * f); return '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '" stroke="currentColor" stroke-opacity=".08"/>'; }).join('');
    var dots = points.map(function (p, i) {
      return '<circle cx="' + x(i) + '" cy="' + y(p.value) + '" r="3.5" fill="#218B50"><title>' + esc(p.label + ' ' + fmt(p.value)) + '</title></circle>';
    }).join('');
    var step = Math.ceil(n / 6);
    var labels = points.map(function (p, i) {
      if (i % step && i !== n - 1) return '';
      return '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(p.short || p.label) + '</text>';
    }).join('');
    var top = '<text x="' + pl + '" y="11">\u6700\u9AD8 ' + esc(fmt(max)) + '</text>';
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.label || '\u8DA8\u52E2\u5716') + '">' + grid +
      '<path d="' + area + '" fill="#218B50" fill-opacity=".12"/><path d="' + path + '" fill="none" stroke="#218B50" stroke-width="2.5" stroke-linejoin="round"/>' +
      dots + labels + top + '</svg>';
  };

  /** Donut chart. segs: [{label, value}] */
  A.donut = function (segs, fmt, centerText) {
    var total = segs.reduce(function (s, x) { return s + x.value; }, 0);
    if (!total) return '';
    var R = 62, r = 40, cx = 80, cy = 80, a0 = -Math.PI / 2;
    var parts = segs.map(function (s, i) {
      var frac = s.value / total;
      var a1 = a0 + frac * Math.PI * 2;
      var col = PALETTE[i % PALETTE.length];
      var path;
      if (frac >= 0.9999) {
        path = '<circle cx="' + cx + '" cy="' + cy + '" r="' + ((R + r) / 2) + '" fill="none" stroke="' + col + '" stroke-width="' + (R - r) + '"/>';
      } else {
        var large = frac > 0.5 ? 1 : 0;
        var p = function (rad, a) { return (cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2); };
        path = '<path d="M' + p(R, a0) + ' A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + p(R, a1) + ' L' + p(r, a1) + ' A' + r + ' ' + r + ' 0 ' + large + ' 0 ' + p(r, a0) + ' Z" fill="' + col + '"/>';
      }
      a0 = a1;
      return path;
    }).join('');
    var legend = segs.map(function (s, i) {
      return '<span><i style="background:' + PALETTE[i % PALETTE.length] + '"></i>' + esc(s.label) + ' ' + esc(fmt(s.value)) + '\uFF08' + Math.round(s.value / total * 100) + '%\uFF09</span>';
    }).join('');
    return '<div class="row" style="align-items:center"><svg class="chart" viewBox="0 0 160 160" style="max-width:160px" role="img" aria-label="\u985E\u5225\u5360\u6BD4">' + parts +
      '<text x="80" y="78" text-anchor="middle" style="font-size:11px">\u5408\u8A08</text><text x="80" y="95" text-anchor="middle" style="font-size:13px;font-weight:700;fill:currentColor">' + esc(centerText || fmt(total)) + '</text></svg>' +
      '<div class="legend grow" style="flex-direction:column;margin:0">' + legend + '</div></div>';
  };

  /** Horizontal bars. rows: [{label, value}] */
  A.bars = function (rows, fmt) {
    var max = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.value); }).concat([1]));
    return rows.map(function (r, i) {
      return '<div class="bar-row"><span class="name">' + esc(r.label) + '</span><span class="bar"><i style="width:' + (Math.abs(r.value) / max * 100).toFixed(1) + '%;background:' + (r.color || PALETTE[i % PALETTE.length]) + '"></i></span><span class="val">' + esc(fmt(r.value)) + '</span></div>';
    }).join('');
  };
})();
