/* Command Center — client script for ukrainewarlosses.com
 * All page text and initial numbers are server-rendered by Jekyll;
 * this script adds theming, locale date formatting, count-up flourish,
 * sparklines and the interactive chart. No dependencies. */
(function () {
  "use strict";

  var LOCALE = (window.UWL && window.UWL.locale) || document.documentElement.lang || "en";
  var I18N = (window.UWL && window.UWL.i18n) || {};
  var REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fmtNum(n) { return new Intl.NumberFormat(LOCALE).format(n); }
  function fmtCompact(n) {
    return new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 }).format(n);
  }
  function fmtDate(iso, style, opt) {
    return new Intl.DateTimeFormat(LOCALE, Object.assign({ timeZone: "UTC" }, opt || { dateStyle: style || "long" }))
      .format(new Date(typeof iso == "number" ? iso : iso + "T00:00:00Z"));
  }

  /* ---------- theme ---------- */
  var themeBtn = document.getElementById("theme-toggle");
  themeBtn.addEventListener("click", function () {
    var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("uwl-theme", next); } catch (e) { /* ignore */ }
    if (typeof gtag === "function") gtag("event", "theme", { theme: next });
    renderAll();
  });

  /* ---------- language switch ---------- */
  document.getElementById("lang-select").addEventListener("change", function (e) {
    window.location.href = e.target.value;
  });

  /* ---------- localized dates ---------- */
  document.querySelectorAll("time[data-datefmt]").forEach(function (el) {
    el.textContent = fmtDate(el.getAttribute("datetime"), el.dataset.datefmt);
  });

  /* ---------- native share ---------- */
  var shareBtn = document.getElementById("share-btn");
  if (shareBtn) {
    shareBtn.addEventListener("click", function () {
      var data = { title: I18N.title, text: I18N.description, url: window.location.href };
      if (navigator.share) {
        navigator.share(data).catch(function () { /* dismissed */ });
      } else {
        navigator.clipboard && navigator.clipboard.writeText(window.location.href);
      }
      if (typeof gtag === "function") gtag("event", "share", { method: "native" });
    });
  }

  /* ---------- count-up flourish on hero numbers ---------- */
  function countUp(el) {
    var target = parseInt(el.dataset.value, 10);
    if (!target || REDUCED) return;
    var start = performance.now(), ms = 1100;
    function tick(now) {
      var p = Math.min(1, (now - start) / ms);
      el.textContent = fmtNum(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  countUp(document.getElementById("hero-number"));
  countUp(document.getElementById("equipment-number"));

  /* ================= charts ================= */
  var SVG_NS = "http://www.w3.org/2000/svg";
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }
  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    for (var k in attrs)
      if (typeof attrs[k] == "object") Object.assign(el[k], attrs[k]);
      else el.setAttribute(k, attrs[k]);
    Array.prototype.slice.call(arguments, 2)
      .forEach(a => el.insertBefore(typeof a == "string" ? document.createTextNode(a) : a, null));
    return el;
  }
  function niceTicks(max, count) {
    count = count || 4;
    if (max <= 0) return [0];
    var step = Math.pow(10, Math.floor(Math.log10(max / count)));
    var err = max / count / step;
    var mult = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
    var s = step * mult, ticks = [];
    for (var v = 0; v <= max; v += s) ticks.push(v);
    return ticks;
  }

  function addAxis(svg, maxV, countV, W, H, padL, padR, padT, padB, data, preDays) {
    var iw = W - padL - padR, ih = H - padT - padB;
    var grid = cssVar("--chart-grid"), text = cssVar("--chart-text");

    niceTicks(maxV, countV).forEach(function (tv) {
      var gy = padT + ih - (tv / (maxV || 1)) * ih;
      svg.appendChild(svgEl("line", { x1: padL, x2: W - padR, y1: gy, y2: gy, stroke: grid }));
      svg.appendChild(svgEl("text", { x: padL - 8, y: gy + 4, "text-anchor": "end", fill: text, "font-size": 12 }, fmtCompact(tv)));
    });

    var days = dayDiff(data[0].date, data.slice(-1)[0].date) + (data.slice(-1)[0].len || 1) + preDays;
    var scale = [[1, [1]], [7, [1]], [30, [1, 2, 3, 6]], [365, [1, 2, 5]]]
      .map(function (a) { return [a[0], a[1].filter(function (b) { return days / (a[0] * b) <= 5; })[0]] })
      .filter(function (a) { return a[1] })[0];
    var first = new Date(Date.parse(data[0].date + "T00:00:00Z") - preDays * DAY_MS);
    var fy = first.getUTCFullYear(), fm = first.getUTCMonth(), fd = first.getUTCDate();
    for (var i = 0;; i++) {
      var t = scale[0] == 1 ? Date.UTC(fy, fm, fd + i * scale[1]) :
        scale[0] == 7 ? Date.UTC(fy, fm, fd + (7 - first.getUTCDay()) % 7 + 7 * i * scale[1]) :
        scale[0] == 30 ? Date.UTC(fy, fm - fm % scale[1] + i * scale[1], 1) :
        scale[0] == 365 ? Date.UTC(fy - fy % scale[1] + i * scale[1], 0, 1) : 10;
      var dIdx = Math.round((t - first.getTime()) / DAY_MS);
      if (dIdx < 0) continue;
      if (dIdx >= days * .9) break;
      var gx = padL + iw * dIdx / days;
      svg.appendChild(svgEl("line", { x1: gx, x2: gx, y1: H - padB, y2: H - padB + 4, stroke: grid }));
      svg.appendChild(svgEl("text", { x: gx, y: H - 8, "text-anchor": "start", fill: text, "font-size": 12 },
        fmtDate(t, "medium", scale[0] == 365 ? { year: "numeric" } : scale[0] == 30 ? { year: "numeric", month: "short" } : null)));
    }
  }

  function areaChart(container, series) {
    container.innerHTML = "";
    if (!series.length) return;
    var W = 900, H = 320, padL = 54, padR = 14, padT = 14, padB = 30;
    var iw = W - padL - padR, ih = H - padT - padB;
    var accent = cssVar("--chart-accent"), grid = cssVar("--chart-grid"), text = cssVar("--chart-text");
    var maxV = Math.max.apply(null, series.map(function (d) { return d.v; }));
    function x(i) { return padL + (i / Math.max(1, series.length - 1)) * iw; }
    function y(v) { return padT + ih - (v / (maxV || 1)) * ih; }

    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "class": "chart",
      style: { width: "100%", height: "auto", display: "block" } });

    var gid = "g" + Math.random().toString(36).slice(2, 8);
    svg.appendChild(svgEl("defs", {},
      svgEl("linearGradient", { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 },
        svgEl("stop", { offset: "0%", "stop-color": accent, "stop-opacity": 0.32 }),
        svgEl("stop", { offset: "100%", "stop-color": accent, "stop-opacity": 0.02 }))));

    addAxis(svg, maxV, 4, W, H, padL, padR, padT, padB, series, 0);

    var dLine = series.map(function (pt, i) { return (i === 0 ? "M" : "L") + x(i).toFixed(1) + "," + y(pt.v).toFixed(1); }).join("");
    var dArea = dLine + "L" + x(series.length - 1).toFixed(1) + "," + y(0) + "L" + x(0).toFixed(1) + "," + y(0) + "Z";
    svg.appendChild(svgEl("path", { d: dArea, fill: "url(#" + gid + ")" }));
    svg.appendChild(svgEl("path", { d: dLine, fill: "none", stroke: accent, "stroke-width": 2.5, "stroke-linejoin": "round" }));

    var hoverLine = svgEl("line", { y1: padT, y2: padT + ih, stroke: text, "stroke-width": 1, "stroke-dasharray": "3,3", visibility: "hidden" });
    var hoverDot = svgEl("circle", { r: 4.5, fill: accent, stroke: cssVar("--surface") || "#fff", "stroke-width": 2, visibility: "hidden" });
    svg.appendChild(hoverLine);
    svg.appendChild(hoverDot);

    var tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.style.display = "none";
    container.style.position = "relative";
    container.appendChild(svg);
    container.appendChild(tip);

    svg.addEventListener("pointermove", function (e) {
      var rect = svg.getBoundingClientRect();
      var px = ((e.clientX - rect.left) / rect.width) * W;
      var i = Math.max(0, Math.min(series.length - 1, Math.round(((px - padL) / iw) * (series.length - 1))));
      var cx = x(i), cy = y(series[i].v);
      hoverLine.setAttribute("x1", cx); hoverLine.setAttribute("x2", cx);
      hoverLine.setAttribute("visibility", "visible");
      hoverDot.setAttribute("cx", cx); hoverDot.setAttribute("cy", cy);
      hoverDot.setAttribute("visibility", "visible");
      tip.style.display = "block";
      tip.innerHTML = "<strong>" + (series[i].est ? "≈" : "") + fmtNum(series[i].v) + "</strong> <span>" + fmtDate(series[i].date, "medium") + "</span>";
      var tipX = (cx / W) * rect.width;
      tip.style.left = Math.min(rect.width - 130, Math.max(0, tipX + 10)) + "px";
      tip.style.top = ((cy / H) * rect.height - 14) + "px";
    });
    svg.addEventListener("pointerleave", function () {
      hoverLine.setAttribute("visibility", "hidden");
      hoverDot.setAttribute("visibility", "hidden");
      tip.style.display = "none";
    });
  }

  function barChart(container, series, mode, range) {
    container.innerHTML = "";
    if (!series.length) return;

    var tail = series.slice(-14), tailAvg = tail.reduce(function(p, c) { return p + c.v }, 0) / tail.length, lastEst = 0;
    var data = sliceRange(series, range), preDays = 0;
    if (mode == "weekly" || mode == "monthly" || mode == "yearly") {
      var sliceOffset = series.length - data.length, first = new Date(Date.parse(data[0].date + "T00:00:00Z"));
      data = [];
      var chunkOffset = mode == "weekly" ? first.getUTCDay() :
        mode == "monthly" ? first.getUTCDate() - 1 :
        mode == "yearly" ? dayDiff(first.getUTCFullYear() + '-01-01', series[0].date) : 0;
      preDays = Math.max(chunkOffset - sliceOffset, 0);
      for (var i = sliceOffset - chunkOffset, j = 0, len = 0; i < series.length; i += len, j++, chunkOffset = 0) {
        len = mode == "weekly" ? 7 :
          mode == "monthly" ? new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + j + 1, 0)).getUTCDate() :
          mode == "yearly" ? dayDiff(first.getUTCFullYear() + j + '-01-01', first.getUTCFullYear() + j + 1 + '-01-01') : 0;
        var chunk = series.slice(Math.max(i, 0), i + len);
        var val = chunk.reduce(function (a, b) { return a + b.v; }, 0);
        data.push({
          date: chunk[0].date,
          len: len,
          v: val,
          est: chunk.some(function (p) { return p.est; })
        });
        lastEst = val + tailAvg * (len - (chunkOffset + chunk.length));
      }
    }

    var W = 900, H = 300, padL = 54, padR = 14, padT = 10, padB = 28;
    var iw = W - padL - padR, ih = H - padT - padB;
    var accent = cssVar("--chart-accent2"), grid = cssVar("--chart-grid"), text = cssVar("--chart-text");
    var maxV = Math.max(lastEst, Math.max.apply(null, data.map(function (d) { return d.v; })));

    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "class": "chart",
      style: { width: "100%", height: "auto", display: "block" } });

    addAxis(svg, maxV, 3, W, H, padL, padR, padT, padB, data, preDays);

    var bw = Math.max(1.2, (iw / data.length) * 0.72);
    data.forEach(function (pt, i) {
      var bx = padL + (i / data.length) * iw + ((iw / data.length) - bw) / 2;
      for (var j = i == data.length - 1 && lastEst > pt.v ? 0 : 1; j < 2; j++) {
        var val = (j == 0 ? lastEst : pt.v), bh = val / (maxV || 1) * ih;
        svg.appendChild(svgEl("rect", {
          x: bx, y: padT + ih - bh, width: bw, height: Math.max(0, bh),
          rx: Math.min(2, bw / 2), fill: accent, opacity: pt.est || j == 0 ? 0.35 : 0.85
        }, svgEl("title", {}, fmtDate(pt.date, "medium") + ": " + (pt.est ? "≈" : "") + fmtNum(val) + (j == 0 ? " - " + I18N.estimate : ""))));
      }
    });
    container.appendChild(svg);
  }

  function sparkline(container, series) {
    container.innerHTML = "";
    if (series.length < 2) return;
    var W = 120, H = 34;
    var accent = cssVar("--chart-accent");
    var vals = series.map(function (d) { return d.v; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    function x(i) { return (i / (series.length - 1)) * W; }
    function y(v) { return H - 3 - ((v - min) / (max - min || 1)) * (H - 6); }

    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, "class": "spark", "aria-hidden": "true",
      style: { width: "100%", height: "auto", display: "block" } });
    var d = series.map(function (pt, i) { return (i === 0 ? "M" : "L") + x(i).toFixed(1) + "," + y(pt.v).toFixed(1); }).join("");
    svg.appendChild(svgEl("path", { d: d, fill: "none", stroke: accent, "stroke-width": 2, "stroke-linejoin": "round", opacity: 0.9 }));
    svg.appendChild(svgEl("circle", { cx: x(series.length - 1), cy: y(series[series.length - 1].v), r: 2.6, fill: accent }));
    container.appendChild(svg);
  }

  /* ================= data + wiring ================= */
  var ROWS = null;
  var selKey = "personnel", selLabel = null, seg = { mode: "cum", range: "all" };

  var DAY_MS = 86400000;
  function dayDiff(a, b) {
    return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY_MS);
  }
  function addDays(iso, n) {
    return new Date(Date.parse(iso + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
  }

  /* Missing dataset dates would otherwise dump the whole interval's increase
     into a single "daily" bar and a vertical step in the
     cumulative line. Fill missing dates with linearly interpolated cumulative
     values, flagged `est` so they can be rendered as estimates. */
  function fillGaps(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      if (i > 0) {
        var gap = dayDiff(s[i - 1].date, s[i].date);
        for (var d = 1; d < gap; d++) {
          out.push({
            date: addDays(s[i - 1].date, d),
            v: Math.round(s[i - 1].v + ((s[i].v - s[i - 1].v) * d) / gap),
            est: true
          });
        }
      }
      out.push(s[i]);
    }
    return out;
  }

  function series(key) {
    return fillGaps(ROWS.filter(function (r) { return r[key] != null; })
      .map(function (r) { return { date: r.date, v: r[key] }; }));
  }
  function dailySeries(key) {
    var s = series(key), out = [];
    for (var i = 1; i < s.length; i++) {
      out.push({
        date: s[i - 1].date,
        v: Math.max(0, s[i].v - s[i - 1].v),
        est: !!(s[i].est || s[i - 1].est)
      });
    }
    return out;
  }
  function sliceRange(s, range) {
    if (range === "all") return s;
    var days = range === "1y" ? 365 : parseInt(range, 10);
    return s.slice(-days);
  }

  function renderChart() {
    if (!ROWS) return;
    document.getElementById("chart-title").textContent = selLabel + " — " + (I18N.mode[seg.mode] || "");
    var box = document.getElementById("main-chart");
    if (ROWS.length < 2) box.textContent = I18N.noData;
    else if (seg.mode === "cum") areaChart(box, sliceRange(series(selKey), seg.range));
    else barChart(box, dailySeries(selKey), seg.mode, seg.range);
  }

  function renderSparklines() {
    if (!ROWS) return;
    document.querySelectorAll(".stat").forEach(function (btn) {
      sparkline(btn.querySelector(".spark-box"), series(btn.dataset.key).slice(-120));
    });
  }

  function renderAll() { renderChart(); renderSparklines(); }

  /* segmented controls (SSR'd buttons) */
  function setSegValue(attr, value) {
    document.getElementById(attr + "-seg").querySelectorAll('button')
      .forEach(function (e) { e.setAttribute("aria-pressed", e.dataset[attr] == value ? "true" : "false"); });
    seg[attr] = value;
  }
  document.querySelector("#trends .panel-head").addEventListener("click", function (ev) {
    var id = (ev.target.parentNode.id || "").split("-"), attr = id[0], value = ev.target.dataset[attr];
    if (id[1] != "seg") return;
    setSegValue(attr, value);
    var modeMap = {'daily':1, 'weekly':7, 'monthly':30, 'yearly':365}, modes = Object.keys(modeMap), modeIdx = modes.indexOf(seg.mode);
    var rangeMap = {'30':30, '90':90, '1y':365, 'all':1500}, ranges = Object.keys(rangeMap), rangeIdx = ranges.indexOf(seg.range);
    if (modeIdx != -1 && rangeIdx != -1) {
      while (attr == "range" && modeIdx > 0 && rangeMap[ranges[rangeIdx]] / modeMap[modes[modeIdx]] < 4) --modeIdx;
      while (attr == "range" && modeIdx < modes.length-1 && rangeMap[ranges[rangeIdx]] / modeMap[modes[modeIdx]] > 200) ++modeIdx;
      while (attr == "mode" && rangeIdx > 0 && rangeMap[ranges[rangeIdx]] / modeMap[modes[modeIdx]] > 200) --rangeIdx;
      while (attr == "mode" && rangeIdx < ranges.length-1 && rangeMap[ranges[rangeIdx]] / modeMap[modes[modeIdx]] < 4) ++rangeIdx;
      setSegValue("mode", modes[modeIdx]);
      setSegValue("range", ranges[rangeIdx]);
    }
    renderChart();
  });

  /* stat cards select the chart category */
  document.querySelectorAll(".stat").forEach(function (btn) {
    if (btn.getAttribute("aria-pressed") === "true") selLabel = btn.dataset.label;
    btn.addEventListener("click", function () {
      document.querySelectorAll(".stat").forEach(function (o) { o.setAttribute("aria-pressed", "false"); });
      btn.setAttribute("aria-pressed", "true");
      selKey = btn.dataset.key;
      selLabel = btn.dataset.label;
      renderChart();
      document.getElementById("trends").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "nearest" });
      if (typeof gtag === "function") gtag("event", "category", { category: selKey });
    });
  });

  fetch("/assets/russian-losses.json")
    .then(function (res) { return res.json(); })
    .then(function (json) {
      json.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      ROWS = json;
      renderAll();
    });
})();
