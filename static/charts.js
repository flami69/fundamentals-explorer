/* Minimal SVG charts: line (time or category), grouped bars, sparklines. */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const tip = () => document.getElementById("tooltip");

  function niceTicks(min, max, count) {
    if (min === max) { const d = Math.abs(min) || 1; min -= d; max += d; }
    const span = max - min;
    const step0 = Math.pow(10, Math.floor(Math.log10(span / count)));
    const err = (count * step0) / span;
    let step = step0;
    if (err <= 0.15) step = step0 * 10; else if (err <= 0.35) step = step0 * 5; else if (err <= 0.75) step = step0 * 2;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(10));
    return ticks;
  }

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function showTip(evt, html) {
    const t = tip();
    t.innerHTML = html;
    t.classList.remove("hidden");
    const w = t.offsetWidth, h = t.offsetHeight;
    let x = evt.clientX + 14, y = evt.clientY - h - 10;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - 14;
    if (y < 8) y = evt.clientY + 16;
    t.style.left = x + "px"; t.style.top = y + "px";
  }
  function hideTip() { tip().classList.add("hidden"); }

  function fmtDate(ts, span) {
    const d = new Date(ts * 1000);
    const loc = window.FE_LOCALE || [];
    if (span < 3 * 86400) return d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
    if (span < 400 * 86400) return d.toLocaleDateString(loc, { month: "short", day: "numeric" });
    return d.toLocaleDateString(loc, { month: "short", year: "2-digit" });
  }

  /* Line chart.
     opts: { series:[{name,color,points:[[x,y],...]}], xType:'time'|'cat', categories, yFmt, height, area, zero } */
  function line(container, opts) {
    container.innerHTML = "";
    container.classList.add("chart");
    const W = Math.max(container.clientWidth, 260), H = opts.height || 220;
    const m = { t: 10, r: 12, b: 24, l: opts.yWidth || 56 };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, height: H }, container);
    const series = opts.series.filter(s => s.points.some(p => p[1] != null));
    if (!series.length) { container.innerHTML = `<div class="muted small" style="padding:30px;text-align:center">${window.FE_T ? window.FE_T("No data") : "No data"}</div>`; return; }
    const xs = series.flatMap(s => s.points.map(p => p[0]));
    const ys = series.flatMap(s => s.points.filter(p => p[1] != null).map(p => p[1]));
    let xmin = Math.min(...xs), xmax = Math.max(...xs);
    if (xmin === xmax) { xmin -= 1; xmax += 1; }
    let ymin = Math.min(...ys), ymax = Math.max(...ys);
    if (opts.zero) { ymin = Math.min(0, ymin); ymax = Math.max(0, ymax); }
    const pad = (ymax - ymin) * 0.06 || 1;
    const ticks = niceTicks(opts.zero ? ymin : ymin - pad, ymax + pad, 4);
    ymin = ticks[0]; ymax = ticks[ticks.length - 1];
    const X = v => m.l + ((v - xmin) / (xmax - xmin)) * (W - m.l - m.r);
    const Y = v => m.t + (1 - (v - ymin) / (ymax - ymin)) * (H - m.t - m.b);
    const yFmt = opts.yFmt || (v => v);

    const g = el("g", { class: "grid" }, svg);
    const ax = el("g", { class: "axis" }, svg);
    ticks.forEach(t => {
      el("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }, g);
      el("text", { x: m.l - 6, y: Y(t) + 3.5, "text-anchor": "end" }, ax).textContent = yFmt(t);
    });
    // x labels
    const nx = Math.max(2, Math.floor((W - m.l - m.r) / 90));
    if (opts.xType === "cat") {
      const cats = opts.categories;
      const every = Math.ceil(cats.length / nx);
      cats.forEach((c, i) => {
        if (i % every) return;
        el("text", { x: X(i), y: H - 6, "text-anchor": "middle" }, ax).textContent = c;
      });
    } else {
      for (let i = 0; i <= nx; i++) {
        const v = xmin + (i / nx) * (xmax - xmin);
        el("text", { x: X(v), y: H - 6, "text-anchor": i === 0 ? "start" : i === nx ? "end" : "middle" }, ax)
          .textContent = fmtDate(v, xmax - xmin);
      }
    }
    series.forEach((s, si) => {
      let d = "", started = false;
      s.points.forEach(p => {
        if (p[1] == null) { started = false; return; }
        d += (started ? "L" : "M") + X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1);
        started = true;
      });
      if (opts.area && si === 0 && series.length === 1) {
        const pts = s.points.filter(p => p[1] != null);
        const gid = "g" + Math.random().toString(36).slice(2);
        const defs = el("defs", {}, svg);
        const lg = el("linearGradient", { id: gid, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
        el("stop", { offset: "0%", "stop-color": s.color, "stop-opacity": 0.28 }, lg);
        el("stop", { offset: "100%", "stop-color": s.color, "stop-opacity": 0 }, lg);
        el("path", { d: d + `L${X(pts[pts.length - 1][0])},${Y(ymin)}L${X(pts[0][0])},${Y(ymin)}Z`, fill: `url(#${gid})` }, svg);
      }
      el("path", { d, fill: "none", stroke: s.color, "stroke-width": s.width || 1.8, "stroke-linejoin": "round",
        "stroke-dasharray": s.dash || "" }, svg);
      if (opts.xType === "cat" && s.points.length <= 24)
        s.points.forEach(p => p[1] != null && el("circle", { cx: X(p[0]), cy: Y(p[1]), r: 2.6, fill: s.color }, svg));
    });
    // hover
    const cross = el("line", { y1: m.t, y2: H - m.b, stroke: "#3a4760", "stroke-dasharray": "3,3", visibility: "hidden" }, svg);
    const dots = series.map(s => el("circle", { r: 3.5, fill: s.color, stroke: "#0a0e15", "stroke-width": 1.5, visibility: "hidden" }, svg));
    const hit = el("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "transparent" }, svg);
    hit.addEventListener("mousemove", evt => {
      const r = svg.getBoundingClientRect();
      const px = ((evt.clientX - r.left) / r.width) * W;
      const xv = xmin + ((px - m.l) / (W - m.l - m.r)) * (xmax - xmin);
      let rows = "", title = "";
      series.forEach((s, i) => {
        let best = null;
        for (const p of s.points) if (p[1] != null && (best == null || Math.abs(p[0] - xv) < Math.abs(best[0] - xv))) best = p;
        if (!best) return;
        dots[i].setAttribute("cx", X(best[0])); dots[i].setAttribute("cy", Y(best[1])); dots[i].setAttribute("visibility", "visible");
        cross.setAttribute("x1", X(best[0])); cross.setAttribute("x2", X(best[0])); cross.setAttribute("visibility", "visible");
        title = opts.xType === "cat" ? opts.categories[best[0]] : new Date(best[0] * 1000).toLocaleDateString(window.FE_LOCALE || [], { year: "numeric", month: "short", day: "numeric" });
        rows += `<div class="r"><span><i style="background:${s.color}"></i>${s.name}</span><b>${(s.fmt || opts.tipFmt || yFmt)(best[1])}</b></div>`;
      });
      showTip(evt, `<div class="t">${title}</div>${rows}`);
    });
    hit.addEventListener("mouseleave", () => { hideTip(); cross.setAttribute("visibility", "hidden"); dots.forEach(d => d.setAttribute("visibility", "hidden")); });
  }

  /* Grouped bar chart. opts: { categories, series:[{name,color,values}], yFmt, height } */
  function bars(container, opts) {
    container.innerHTML = "";
    container.classList.add("chart");
    const W = Math.max(container.clientWidth, 260), H = opts.height || 220;
    const m = { t: 10, r: 8, b: 24, l: opts.yWidth || 56 };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, height: H }, container);
    const vals = opts.series.flatMap(s => s.values.filter(v => v != null));
    if (!vals.length) { container.innerHTML = `<div class="muted small" style="padding:30px;text-align:center">${window.FE_T ? window.FE_T("No data") : "No data"}</div>`; return; }
    const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals), 4);
    const ymin = ticks[0], ymax = ticks[ticks.length - 1];
    const Y = v => m.t + (1 - (v - ymin) / (ymax - ymin)) * (H - m.t - m.b);
    const yFmt = opts.yFmt || (v => v);
    const g = el("g", { class: "grid" }, svg), ax = el("g", { class: "axis" }, svg);
    ticks.forEach(t => {
      el("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }, g);
      el("text", { x: m.l - 6, y: Y(t) + 3.5, "text-anchor": "end" }, ax).textContent = yFmt(t);
    });
    const n = opts.categories.length, bw = (W - m.l - m.r) / n;
    const inner = bw * 0.72, each = inner / opts.series.length;
    const every = Math.ceil(n / Math.max(2, Math.floor((W - m.l - m.r) / 54)));
    opts.categories.forEach((c, i) => {
      const x0 = m.l + i * bw + (bw - inner) / 2;
      if (!(i % every))
        el("text", { x: m.l + i * bw + bw / 2, y: H - 6, "text-anchor": "middle" }, ax).textContent = c;
      opts.series.forEach((s, si) => {
        const v = s.values[i];
        if (v == null) return;
        const y1 = Y(Math.max(0, v)), y2 = Y(Math.min(0, v));
        const r = el("rect", { x: x0 + si * each + 1, y: y1, width: Math.max(each - 2, 1), height: Math.max(y2 - y1, 1),
          rx: 2, fill: (s.negColor && v < 0) ? s.negColor : s.color }, svg);
        r.addEventListener("mousemove", evt => {
          const rows = opts.series.map(ss => `<div class="r"><span><i style="background:${ss.color}"></i>${ss.name}</span><b>${ss.values[i] == null ? "—" : (opts.tipFmt || yFmt)(ss.values[i])}</b></div>`).join("");
          showTip(evt, `<div class="t">${c}</div>${rows}`);
          r.setAttribute("opacity", 0.8);
        });
        r.addEventListener("mouseleave", () => { hideTip(); r.setAttribute("opacity", 1); });
      });
    });
    if (ymin < 0) el("line", { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), stroke: "#3a4760" }, svg);
  }

  function spark(values, color, w = 90, h = 22) {
    const v = values.filter(x => x != null);
    if (v.length < 2) return '<span class="faint">—</span>';
    const min = Math.min(...v), max = Math.max(...v), span = max - min || 1;
    let d = "", i = 0, started = false;
    const step = w / (values.length - 1);
    values.forEach((x, k) => {
      if (x == null) { started = false; return; }
      d += (started ? "L" : "M") + (k * step).toFixed(1) + "," + (h - 2 - ((x - min) / span) * (h - 4)).toFixed(1);
      started = true; i++;
    });
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="vertical-align:middle"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.5"/></svg>`;
  }

  function ring(value, max, color, label, size = 64) {
    const r = size / 2 - 5, c = 2 * Math.PI * r, frac = Math.max(0, Math.min(1, (value || 0) / max));
    return `<div><svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="#1f2838" stroke-width="5" fill="none"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="5" fill="none" stroke-linecap="round"
      stroke-dasharray="${c * frac} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" fill="#dbe2ec" font-size="14" font-weight="650">${value == null ? "—" : label}</text></svg></div>`;
  }

  /* Candlestick chart. opts: { candles:[[ts,o,h,l,c],...], yFmt, height, yWidth, up, down, labels:{o,h,l,c} } */
  function candles(container, opts) {
    container.innerHTML = "";
    container.classList.add("chart");
    const cs = opts.candles || [];
    const W = Math.max(container.clientWidth, 260), H = opts.height || 220;
    const m = { t: 10, r: 12, b: 24, l: opts.yWidth || 56 };
    if (!cs.length) { container.innerHTML = `<div class="muted small" style="padding:30px;text-align:center">${window.FE_T ? window.FE_T("No data") : "No data"}</div>`; return; }
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, height: H }, container);
    let ymin = Math.min(...cs.map(c => c[3])), ymax = Math.max(...cs.map(c => c[2]));
    const pad = (ymax - ymin) * 0.06 || 1;
    const ticks = niceTicks(ymin - pad, ymax + pad, 4);
    ymin = ticks[0]; ymax = ticks[ticks.length - 1];
    const n = cs.length, slot = (W - m.l - m.r) / n;
    const X = i => m.l + slot * (i + 0.5);
    const Y = v => m.t + (1 - (v - ymin) / (ymax - ymin)) * (H - m.t - m.b);
    const yFmt = opts.yFmt || (v => v);
    const g = el("g", { class: "grid" }, svg), ax = el("g", { class: "axis" }, svg);
    ticks.forEach(t => {
      el("line", { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }, g);
      el("text", { x: m.l - 6, y: Y(t) + 3.5, "text-anchor": "end" }, ax).textContent = yFmt(t);
    });
    const span = cs[n - 1][0] - cs[0][0];
    const nx = Math.max(2, Math.floor((W - m.l - m.r) / 90));
    for (let k = 0; k <= nx; k++) {
      const i = Math.round((k / nx) * (n - 1));
      el("text", { x: X(i), y: H - 6, "text-anchor": k === 0 ? "start" : k === nx ? "end" : "middle" }, ax).textContent = fmtDate(cs[i][0], span);
    }
    const up = opts.up || "#22c55e", down = opts.down || "#f05252";
    const bw = Math.max(1, Math.min(14, slot * 0.7));
    // one path per colour keeps the DOM small even with hundreds of candles
    let wickUp = "", wickDn = "", bodyUp = "", bodyDn = "";
    cs.forEach((c, i) => {
      const [, o, h, l, cl] = c, x = X(i), rising = cl >= o;
      const wick = `M${x.toFixed(1)},${Y(h).toFixed(1)}V${Y(l).toFixed(1)}`;
      const top = Y(Math.max(o, cl)), bh = Math.max(1, Y(Math.min(o, cl)) - top);
      const body = `M${(x - bw / 2).toFixed(1)},${top.toFixed(1)}h${bw.toFixed(1)}v${bh.toFixed(1)}h${(-bw).toFixed(1)}Z`;
      if (rising) { wickUp += wick; bodyUp += body; } else { wickDn += wick; bodyDn += body; }
    });
    el("path", { d: wickUp, stroke: up, "stroke-width": 1, fill: "none" }, svg);
    el("path", { d: wickDn, stroke: down, "stroke-width": 1, fill: "none" }, svg);
    el("path", { d: bodyUp, fill: up }, svg);
    el("path", { d: bodyDn, fill: down }, svg);
    // hover
    const L = opts.labels || { o: "Open", h: "High", l: "Low", c: "Close" };
    const cross = el("line", { y1: m.t, y2: H - m.b, stroke: "#3a4760", "stroke-dasharray": "3,3", visibility: "hidden" }, svg);
    const hit = el("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "transparent" }, svg);
    hit.addEventListener("mousemove", evt => {
      const r = svg.getBoundingClientRect();
      const px = ((evt.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.floor((px - m.l) / slot)));
      const [ts, o, h, l, cl] = cs[i], col = cl >= o ? up : down;
      cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
      const title = new Date(ts * 1000).toLocaleDateString(window.FE_LOCALE || [], { year: "numeric", month: "short", day: "numeric" });
      const row = (k, v) => `<div class="r"><span>${k}</span><b>${yFmt(v)}</b></div>`;
      const chg = o ? ((cl / o - 1) * 100) : 0;
      showTip(evt, `<div class="t">${opts.titleFmt ? opts.titleFmt(ts) : title}</div>${row(L.o, o)}${row(L.h, h)}${row(L.l, l)}${row(L.c, cl)}
        <div class="r"><span></span><b style="color:${col}">${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%</b></div>`);
    });
    hit.addEventListener("mouseleave", () => { hideTip(); cross.setAttribute("visibility", "hidden"); });
  }

  window.Charts = { line, bars, spark, ring, candles, showTip, hideTip };
})();
