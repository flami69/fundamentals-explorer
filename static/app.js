/* Fundamentals Explorer front end */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const view = $("#view");
  const C = { blue: "#3b82f6", green: "#22c55e", amber: "#f5a524", violet: "#a78bfa", teal: "#2dd4bf", red: "#f05252", pink: "#f472b6", gray: "#94a3b8" };
  const PALETTE = [C.blue, C.amber, C.teal, C.violet, C.pink, C.green, C.gray, C.red];

  const TABS = [
    ["overview", "Overview"], ["profile", "Company Profile"], ["ratios", "Key Ratios"], ["financials", "Financials"],
    ["dividends", "Dividends"], ["ownership", "Ownership"], ["compare", "Industry Comparison"],
    ["trends", "Historical Trends"], ["reports", "News & Reports"], ["calendar", "Calendar"],
  ];

  const S = {
    ticker: null, tab: "overview", data: null, peers: {}, peerList: [],
    finPeriod: "annual", finStmt: "income", finRow: "revenue",
    trendPeriod: "annual", trendMetrics: ["revenue", "netIncome"], priceRange: "1y", priceCache: {},
    priceStyle: localStorage.getItem("priceStyle") === "candles" ? "candles" : "line",
    compareMetric: "netMargin", reportFilter: "all", reportQuery: "",
  };

  // ------------------------------------------------------------------ language & formatting
  const t = (...a) => I18N.t(...a);
  const LOC = () => I18N.locale;
  const isNum = v => typeof v === "number" && isFinite(v);
  const nf = (v, d) => v.toLocaleString(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d });
  function money(v, dec) {
    if (!isNum(v)) return "—";
    const a = Math.abs(v), s = v < 0 ? "-" : "";
    const U = I18N.lang === "ro" ? [" tril.", " mld.", " mil.", " mii"] : ["T", "B", "M", "K"];
    if (a >= 1e12) return s + nf(a / 1e12, dec ?? 2) + U[0];
    if (a >= 1e9) return s + nf(a / 1e9, dec ?? 2) + U[1];
    if (a >= 1e6) return s + nf(a / 1e6, dec ?? 1) + U[2];
    if (a >= 1e3) return s + nf(a / 1e3, dec ?? 1) + U[3];
    return s + nf(a, dec ?? 2);
  }
  const millions = v => isNum(v) ? (v / 1e6).toLocaleString(LOC(), { maximumFractionDigits: 0 }) : "—";
  const pct = (v, d = 1) => isNum(v) ? nf(v * 100, d) + "%" : "—";
  const mult = v => isNum(v) ? nf(v, 2) + "x" : "—";
  const num = (v, d = 2) => isNum(v) ? nf(v, d) : "—";
  const price = v => isNum(v) ? nf(v, 2) : "—";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const FMT = { pct, x: mult, money, num, price, millions };
  const fmt = (kind, v) => (FMT[kind] || num)(v);

  function fyLabel(end) {
    const d = new Date(end + "T00:00:00");
    const y = d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
    return (I18N.lang === "ro" ? "AF" : "FY") + y;
  }
  const qLabel = end => new Date(end + "T00:00:00").toLocaleDateString(LOC(), { month: "short", year: "numeric" });
  const periodLabel = (end, p) => p === "annual" ? fyLabel(end) : qLabel(end);
  const fmtDate = d => d ? new Date(d + "T00:00:00").toLocaleDateString(LOC(), { month: "short", day: "numeric", year: "numeric" }) : "—";
  const title = s => String(s || "").toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase());

  // ------------------------------------------------------------------ api
  async function api(path) {
    const r = await fetch(path);
    const j = await r.json().catch(() => ({ error: "Bad response" }));
    if (!r.ok || j.error) throw new Error(j.error || "Request failed");  // translated when shown
    return j;
  }

  // ------------------------------------------------------------------ metrics catalogue
  // [key, label, format, source, higherIsBetter]
  const RATIO_GROUPS = [
    ["Valuation", [
      ["peTTM", "P/E (TTM)", "x", "val", false], ["psTTM", "Price / Sales", "x", "val", false],
      ["pb", "Price / Book", "x", "val", false], ["pFcf", "Price / Free Cash Flow", "x", "val", false],
      ["evEbitda", "EV / EBITDA", "x", "val", false], ["evSales", "EV / Sales", "x", "val", false],
      ["fcfYield", "Free Cash Flow Yield", "pct", "val", true], ["divYield", "Dividend Yield (TTM)", "pct", "div", true]]],
    ["Profitability", [
      ["grossMargin", "Gross Margin", "pct", "ratio", true], ["operatingMargin", "Operating Margin", "pct", "ratio", true],
      ["netMargin", "Net Margin", "pct", "ratio", true], ["fcfMargin", "Free Cash Flow Margin", "pct", "ratio", true],
      ["roe", "Return on Equity", "pct", "ratio", true], ["roa", "Return on Assets", "pct", "ratio", true],
      ["roic", "Return on Invested Capital", "pct", "ratio", true]]],
    ["Growth (YoY)", [
      ["revenueGrowth", "Revenue Growth", "pct", "ratio", true], ["epsGrowth", "EPS Growth", "pct", "ratio", true],
      ["netIncomeGrowth", "Net Income Growth", "pct", "ratio", true]]],
    ["Financial Health", [
      ["currentRatio", "Current Ratio", "num", "ratio", true], ["quickRatio", "Quick Ratio", "num", "ratio", true],
      ["debtToEquity", "Debt / Equity", "num", "ratio", false], ["interestCoverage", "Interest Coverage", "x", "ratio", true]]],
    ["Efficiency", [
      ["assetTurnover", "Asset Turnover", "num", "ratio", true], ["effectiveTaxRate", "Effective Tax Rate", "pct", "ratio", false],
      ["payoutRatio", "Payout Ratio", "pct", "ratio", null]]],
    ["Per Share", [
      ["epsTTM", "EPS (TTM, diluted)", "price", "val", true], ["bookValuePerShare", "Book Value / Share", "price", "val", true],
      ["cashFlowPerShare", "Operating Cash Flow / Share", "price", "val", true], ["revenuePerShare", "Revenue / Share", "price", "val", true]]],
  ];
  const METRIC = {};
  RATIO_GROUPS.forEach(([, items]) => items.forEach(i => METRIC[i[0]] = i));

  function metricOf(d, key) {
    const m = METRIC[key];
    if (!m) return null;
    if (m[3] === "val") return d.valuation ? d.valuation[key] : null;
    if (m[3] === "div") return d.dividendYield !== undefined ? d.dividendYield : d.dividends?.yieldTTM;
    return d.ratios?.ttm ? d.ratios.ttm[key] : d.ratios?.[key];
  }
  function peerMedian(key) {
    const vals = S.peerList.map(t => S.peers[t]).filter(p => p && !p.error && !p.loading).map(p => metricOf(p, key)).filter(isNum).sort((a, b) => a - b);
    if (!vals.length) return null;
    const mid = Math.floor(vals.length / 2);
    return vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
  }

  // price on or before a date, from the daily series
  function priceAt(dateStr) {
    const pts = S.data?.quote?.points;
    if (!pts?.length) return null;
    const ts = new Date(dateStr + "T23:59:59Z").getTime() / 1000;
    let lo = 0, hi = pts.length - 1, ans = null;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (pts[mid][0] <= ts) { ans = pts[mid][1]; lo = mid + 1; } else hi = mid - 1; }
    if (ans != null && ts - pts[0][0] < 0) return null;
    return ans;
  }
  // historical valuation per annual period
  function valuationHistory(key) {
    const d = S.data;
    return d.statements.annual.map(r => {
      const p = priceAt(r.end);
      if (!p) return null;
      const sh = r.sharesDiluted;
      if (key === "peTTM") return r.epsDiluted > 0 ? p / r.epsDiluted : null;
      if (key === "psTTM") return sh && r.revenue ? p * sh / r.revenue : null;
      if (key === "pb") return sh && r.equity > 0 ? p / (r.equity / sh) : null;
      if (key === "pFcf") return sh && r.fcf > 0 ? p * sh / r.fcf : null;
      if (key === "fcfYield") return sh && r.fcf ? r.fcf / (p * sh) : null;
      if (key === "evEbitda") return sh && r.ebitda > 0 ? (p * sh + (r.totalDebt || 0) - (r.cash || 0) - (r.shortInvestments || 0)) / r.ebitda : null;
      if (key === "evSales") return sh && r.revenue ? (p * sh + (r.totalDebt || 0) - (r.cash || 0) - (r.shortInvestments || 0)) / r.revenue : null;
      if (key === "epsTTM") return r.epsDiluted;
      if (key === "bookValuePerShare") return sh ? r.equity / sh : null;
      if (key === "cashFlowPerShare") return sh ? r.cfo / sh : null;
      if (key === "revenuePerShare") return sh ? r.revenue / sh : null;
      return null;
    });
  }
  function history(key) {
    const m = METRIC[key];
    if (m[3] === "ratio") return S.data.ratios.annual.map(r => r[key]);
    if (m[3] === "val") return valuationHistory(key);
    if (key === "divYield") return S.data.statements.annual.map(r => { const p = priceAt(r.end); return p && r.dps ? r.dps / p : null; });
    return [];
  }

  // ------------------------------------------------------------------ statements catalogue
  const STMTS = {
    income: [
      ["revenue", "Total Revenue", "total"], ["costOfRevenue", "Cost of Revenue", "sub"], ["grossProfit", "Gross Profit", "total"],
      ["rnd", "Research & Development", "sub"], ["sga", "Selling, General & Administrative", "sub"],
      ["operatingIncome", "Operating Income", "total"], ["interestExpense", "Interest Expense", "sub"],
      ["pretaxIncome", "Income Before Tax", ""], ["incomeTax", "Income Tax Expense", "sub"], ["netIncome", "Net Income", "total"],
      ["dna", "Depreciation & Amortization", "sub"], ["ebitda", "EBITDA", ""],
      ["epsBasic", "EPS — Basic", "", "price"], ["epsDiluted", "EPS — Diluted", "", "price"],
      ["sharesDiluted", "Diluted Weighted Avg. Shares", "", "millions"]],
    balance: [
      ["#", "Assets"], ["cash", "Cash & Equivalents", "sub"], ["shortInvestments", "Short-Term Investments", "sub"],
      ["receivables", "Accounts Receivable", "sub"], ["inventory", "Inventory", "sub"], ["currentAssets", "Total Current Assets", "total"],
      ["ppe", "Property, Plant & Equipment (net)", "sub"], ["goodwill", "Goodwill", "sub"], ["totalAssets", "Total Assets", "total"],
      ["#", "Liabilities"], ["accountsPayable", "Accounts Payable", "sub"], ["shortDebt", "Short-Term Debt", "sub"],
      ["currentLiabilities", "Total Current Liabilities", "total"], ["longDebt", "Long-Term Debt", "sub"],
      ["totalDebt", "Total Debt", ""], ["totalLiabilities", "Total Liabilities", "total"],
      ["#", "Equity"], ["equity", "Shareholders' Equity", "total"], ["sharesOutstanding", "Shares Outstanding", "", "millions"]],
    cashflow: [
      ["cfo", "Cash from Operations", "total"], ["dna", "Depreciation & Amortization", "sub"], ["sbc", "Stock-Based Compensation", "sub"],
      ["capex", "Capital Expenditures", "sub", null, -1], ["fcf", "Free Cash Flow", "total"], ["cfi", "Cash from Investing", "total"],
      ["dividendsPaid", "Dividends Paid", "sub", null, -1], ["buybacks", "Share Repurchases", "sub", null, -1],
      ["cff", "Cash from Financing", "total"]],
  };
  const STMT_LABEL = {};
  Object.values(STMTS).forEach(rows => rows.forEach(r => { if (r[0] !== "#") STMT_LABEL[r[0]] = r[1]; }));

  // ------------------------------------------------------------------ routing
  function parseHash() {
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    return { ticker: (parts[0] || "AAPL").toUpperCase(), tab: TABS.some(t => t[0] === parts[1]) ? parts[1] : "overview" };
  }
  function go(ticker, tab) { location.hash = `#/${ticker}/${tab || S.tab}`; }
  window.addEventListener("hashchange", route);

  async function route() {
    const { ticker, tab } = parseHash();
    S.tab = tab;
    renderTabs();
    if (ticker !== S.ticker) {
      S.ticker = ticker; S.data = null; S.peers = {}; S.priceCache = {};
      view.innerHTML = `<div class="loading">${esc(t("Loading {0} fundamentals from SEC EDGAR…", ticker))}</div>`;
      clearQuote(ticker);
      try {
        const d = await api(`/api/company/${encodeURIComponent(ticker)}`);
        if (S.ticker !== ticker) return;
        S.data = d;
        document.title = `${ticker} · ${t("Fundamentals Explorer")}`;
        renderQuote();
        loadPeers();
      } catch (e) {
        view.innerHTML = `<div class="error">${esc(t(e.message))}</div>`;
        return;
      }
    }
    render();
    window.scrollTo({ top: 0 });
  }

  function renderTabs() {
    $("#tabs").innerHTML = TABS.map(([k, l]) => `<a href="#/${S.ticker || parseHash().ticker}/${k}" class="${k === S.tab ? "active" : ""}">${t(l)}</a>`).join("");
    const a = $("#tabs a.active"); if (a) a.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  // ------------------------------------------------------------------ peers
  function customPeers(t) { try { return JSON.parse(localStorage.getItem("peers:" + t)) || null; } catch { return null; } }
  function saveCustomPeers(t, list) { localStorage.setItem("peers:" + t, JSON.stringify(list)); }
  function loadPeers() {
    const t = S.ticker;
    S.peerList = (customPeers(t) || S.data.peers || []).filter(p => p !== t);
    S.peerList.forEach(p => { if (!S.peers[p]) S.peers[p] = { loading: true }; });
    const queue = S.peerList.slice();
    const worker = async () => {
      while (queue.length) {
        const p = queue.shift();
        try { S.peers[p] = await api(`/api/peer/${p}`); } catch (e) { S.peers[p] = { error: e.message }; }
        if (S.ticker !== t) return;
        if (["overview", "ratios", "compare"].includes(S.tab)) render();
      }
    };
    worker(); worker();
  }
  function addPeer(p) {
    p = p.toUpperCase().trim();
    if (!p || p === S.ticker || S.peerList.includes(p)) return;
    S.peerList.push(p); saveCustomPeers(S.ticker, S.peerList);
    S.peers[p] = { loading: true }; render();
    api(`/api/peer/${p}`).then(d => S.peers[p] = d).catch(e => S.peers[p] = { error: e.message }).then(render);
  }
  function removePeer(p) {
    S.peerList = S.peerList.filter(x => x !== p); saveCustomPeers(S.ticker, S.peerList); render();
  }

  // ------------------------------------------------------------------ quote header
  function clearQuote(t) {
    $("#q-ticker").textContent = t; $("#q-name").textContent = ""; $("#q-exch").textContent = "";
    $("#q-price").textContent = "—"; $("#q-cur").textContent = ""; $("#q-chg").textContent = ""; $("#q-stats").innerHTML = "";
  }
  function renderQuote() {
    const d = S.data, q = d.quote || {}, v = d.valuation || {};
    $("#q-ticker").textContent = d.ticker;
    $("#q-name").textContent = d.profile.name;
    $("#q-exch").textContent = q.exchange || (d.profile.exchanges || [])[0] || "";
    $("#q-price").textContent = price(q.price);
    $("#q-cur").textContent = q.currency || "";
    if (isNum(q.price) && isNum(q.previousClose)) {
      const ch = q.price - q.previousClose, p = ch / q.previousClose;
      $("#q-chg").innerHTML = `<span class="${ch >= 0 ? "up" : "down"}">${ch >= 0 ? "+" : ""}${nf(ch, 2)} (${nf(p * 100, 2)}%)</span>`;
    } else if (!isNum(q.price)) {
      $("#q-chg").innerHTML = `<span class="faint small">${t("price feed unavailable right now")}</span>`;
    }
    const stat = (l, val) => `<div><span>${t(l)}</span><span class="num">${val}</span></div>`;
    $("#q-stats").innerHTML = [
      stat("Market Cap", money(v.marketCap)), stat("P/E (TTM)", mult(v.peTTM)), stat("EPS (TTM)", price(v.epsTTM)),
      stat("Div. Yield", pct(d.dividends?.yieldTTM, 2)),
      stat("52W Range", isNum(q.fiftyTwoWeekLow) ? `${price(q.fiftyTwoWeekLow)} – ${price(q.fiftyTwoWeekHigh)}` : "—"),
      stat("Volume", money(q.volume, 1).replace(/[.,]0(?=\D)/, "")),
    ].join("");
    $("#asof").textContent = d.ttm ? t("Latest filing period: {0}", fmtDate(d.ttm.end)) : "";
  }

  // ------------------------------------------------------------------ render
  let charts = [];  // deferred chart draws (need layout)
  function render() {
    if (!S.data) return;
    charts = [];
    const fn = { overview, profile, ratios, financials, dividends, ownership, compare, trends, reports, calendar }[S.tab];
    view.innerHTML = (S.data.dataNote ? `<div class="card" style="margin-bottom:14px;border-color:#5a4512;color:var(--amber)">${esc(t(S.data.dataNote))}</div>` : "") + fn();
    charts.forEach(f => f());
    bind();
  }
  const card = (title, body, cls = "", link = "") =>
    `<section class="card ${cls}"><h3><span>${t(title)}</span>${link ? `<a class="go" href="#/${S.ticker}/${link}" title="${t("Open")}">↗</a>` : ""}</h3>${body}</section>`;
  function chart(id, fn) { charts.push(() => { const el = document.getElementById(id); if (el) fn(el); }); return `<div id="${id}"></div>`; }

  // ---------- overview
  function overview() {
    const d = S.data, v = d.valuation || {}, tt = d.ttm || {}, r = d.ratios.ttm || {}, dv = d.dividends || {};
    const desc = describe(d)?.extract || t("{0} is classified under SIC {1} ({2}).", d.profile.name, d.profile.sic, title(d.profile.industry));
    const company = card(esc(title(d.profile.name)), `<div class="desc">${esc(desc)}</div>
      <div class="kv" style="margin-top:12px"><span>${t("Industry")}</span><span>${esc(title(d.profile.industry))}</span>
      <span>${t("Exchange")}</span><span>${esc((d.profile.exchanges || []).join(", ") || "—")}</span>
      <span>${t("Fiscal Year End")}</span><span>${esc(d.profile.fiscalYearEnd || "—")}</span></div>`, "", "profile");

    const priceCard = card("Price", `<div class="toolbar" style="margin-bottom:6px">${rangeSeg(["1mo", "6mo", "1y", "5y"])}</div>` +
      chart("ov-price", el => drawPrice(el, 180)), "", "trends");

    const keyRows = ["peTTM", "psTTM", "grossMargin", "operatingMargin", "roe", "revenueGrowth", "debtToEquity", "currentRatio"].map(k => {
      const m = METRIC[k], a = metricOf(d, k), b = peerMedian(k);
      return `<tr><td class="lbl">${t(m[1])}</td><td class="num">${fmt(m[2], a)}</td><td class="num muted">${fmt(m[2], b)}</td><td>${cmpBar(a, b)}</td></tr>`;
    }).join("");
    const ratiosCard = card("Key Ratios", `<table><thead><tr><th></th><th>${d.ticker}</th><th>${t("Peer med.")}</th><th></th></tr></thead><tbody>${keyRows}</tbody></table>
      ${peerStatus()}`, "", "ratios");

    const ann = d.statements.annual.slice(-6);
    const finCard = card("Revenue & Net Income", chart("ov-fin", el => Charts.bars(el, {
      categories: ann.map(x => fyLabel(x.end)), height: 190, yFmt: v => money(v, 0),
      tipFmt: v => money(v), series: [{ name: t("Revenue"), color: C.blue, values: ann.map(x => x.revenue) },
        { name: t("Net Income"), color: C.teal, negColor: C.red, values: ann.map(x => x.netIncome) }] })) +
      `<div class="legend"><span><i style="background:${C.blue}"></i>${t("Revenue")}</span><span><i style="background:${C.teal}"></i>${t("Net Income")}</span></div>`, "", "financials");

    const valCard = card("Valuation", `<div class="tiles">
      ${tile("Market Cap", money(v.marketCap))}${tile("Enterprise Value", money(v.enterpriseValue))}
      ${tile("P/E (TTM)", mult(v.peTTM))}${tile("P/Book", mult(v.pb))}${tile("EV/EBITDA", mult(v.evEbitda))}${tile("FCF Yield", pct(v.fcfYield))}</div>
      ${isNum(v.marketCap) ? "" : `<div class="note">${t("Valuation needs a live price; the price feed is unavailable right now.")}</div>`}`, "", "ratios");

    const divCard = card("Dividends", dv.paysDividend ? `<div class="kv" style="margin-bottom:12px"><span>${t(dv.fromFilings ? "Last declared (quarter end)" : "Last ex-date")}</span><span>${fmtDate(dv.fromFilings ? dv.lastPeriodEnd : dv.lastExDate)}</span>
      <span>${t("Last amount")}</span><span>${price(dv.lastAmount)}</span></div><div class="tiles">
      ${tile("Yield (TTM)", pct(dv.yieldTTM, 2))}${tile("Dividend TTM", price(dv.ttmAmount))}${tile("Payout Ratio", pct(dv.payoutRatio))}</div>`
      : `<div class="muted">${t(d.dividends?.history ? "No dividend paid in the last 12 months." : "No dividend history found.")}</div>`, "", "dividends");

    const prof = card("Profitability (TTM)", `<div class="ring">
      ${ringCell(r.grossMargin, "Gross margin", C.blue)}${ringCell(r.operatingMargin, "Operating", C.teal)}
      ${ringCell(r.netMargin, "Net margin", C.violet)}${ringCell(r.roe, "ROE", C.amber)}</div>
      <div class="kv" style="margin-top:12px"><span>${t("Revenue (TTM)")}</span><span>${money(tt.revenue)}</span>
      <span>${t("Net income (TTM)")}</span><span>${money(tt.netIncome)}</span><span>${t("Free cash flow (TTM)")}</span><span>${money(tt.fcf)}</span></div>`, "", "ratios");

    const ev = d.events.filter(e => e.future).concat(d.events.filter(e => !e.future)).slice(0, 5);
    const evCard = card("Calendar Events", `<div class="list">${ev.map(eventRow).join("") || `<div class="muted">${t("No events")}</div>`}</div>`, "", "calendar");

    const fl = d.filings.filter(f => ["10-K", "10-Q", "8-K", "DEF 14A", "20-F", "6-K"].includes(f.form)).slice(0, 6);
    const repCard = card("News & Reports", `<div class="list">${fl.map(filingRow).join("")}</div>`, "", "reports");

    const peerRows = [S.ticker, ...S.peerList].map(p => {
      const x = p === S.ticker ? { ticker: p, price: d.quote.price, valuation: v, name: d.profile.name } : S.peers[p];
      if (!x || x.loading) return `<tr><td>${p}</td><td colspan="3" class="faint">${t("loading…")}</td></tr>`;
      if (x.error) return `<tr><td>${p}</td><td colspan="3" class="faint">${t("unavailable")}</td></tr>`;
      return `<tr><td><a href="#/${p}/overview">${p}</a></td><td class="num">${price(x.price)}</td><td class="num">${money(x.valuation?.marketCap)}</td><td class="num">${mult(x.valuation?.peTTM)}</td></tr>`;
    }).join("");
    const peersCard = card("Competitors", S.peerList.length ? `<table><thead><tr><th>${t("Ticker")}</th><th>${t("Price")}</th><th>${t("Mkt Cap")}</th><th>P/E</th></tr></thead><tbody>${peerRows}</tbody></table>`
      : `<div class="muted">${t("No peers set. Add some in {0}.", `<a href="#/${S.ticker}/compare">${t("Industry Comparison")}</a>`)}</div>`, "", "compare");

    return `<div class="grid">${company}${priceCard}${ratiosCard}${finCard}${valCard}${divCard}${prof}${evCard}${repCard}${peersCard}</div>`;
  }
  const tile = (l, v, s) => `<div class="tile"><div class="l">${t(l)}</div><div class="v num">${v}</div>${s ? `<div class="s">${s}</div>` : ""}</div>`;
  const ringCell = (v, l, color) => `<div>${Charts.ring(isNum(v) ? Math.max(v, 0) * 100 : null, 100, color, isNum(v) ? nf(v * 100, 0) + "%" : "—")}${t(l)}</div>`;
  function cmpBar(a, b) {
    if (!isNum(a) || !isNum(b)) return "";
    const max = Math.max(Math.abs(a), Math.abs(b)) * 1.15 || 1;
    return `<span class="cmp-bar" title="${t("Bar: {0} · marker: peer median", S.ticker)}"><i style="width:${Math.max(0, a) / max * 100}%"></i><b style="left:${Math.max(0, b) / max * 100}%"></b></span>`;
  }
  function peerStatus() {
    const loading = S.peerList.filter(p => S.peers[p]?.loading).length;
    if (!S.peerList.length) return `<div class="note">${t("No peers configured — add some under Industry Comparison.")}</div>`;
    return `<div class="note">${t("Peers")}: ${S.peerList.join(", ")}${loading ? ` · ${t("loading {0}…", loading)}` : ""}</div>`;
  }
  const eventRow = e => `<div class="row"><span class="date">${fmtDate(e.date)}</span><span style="flex:1">${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(t(e.type))}</a>` : esc(t(e.type))}
     <div class="faint small">${esc(t(e.detail || ""))}</div></span>${e.future ? `<span class="badge future">${t("upcoming")}</span>` : ""}</div>`;
  const filingRow = f => `<div class="row"><span class="date">${fmtDate(f.filed)}</span><span class="form">${esc(f.form)}</span>
     <span style="flex:1;min-width:0"><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(t(f.label))}</a>${f.items ? `<div class="faint small">${t("Items {0}", esc(f.items))}</div>` : ""}</span></div>`;

  // Wikipedia description in the current language (falls back to English)
  function describe(d) {
    const w = d.description;
    if (!w) return null;
    if (I18N.lang === "ro") return w.ro ? { ...w.ro, thumbnail: w.thumbnail } : { ...w, enOnly: true };
    return w;
  }

  // ---------- price chart
  function rangeSeg(ranges) {
    const L = { "1mo": "1M", "6mo": "6M", ytd: "YTD", "1y": "1Y", "5y": "5Y", "10y": "10Y", max: "Max" };
    return `<div class="seg" data-act="range">${ranges.map(r => `<button data-v="${r}" class="${S.priceRange === r ? "on" : ""}">${t(L[r])}</button>`).join("")}</div>`;
  }
  function seriesFor(range) {
    const pts = S.data.quote?.points || [];
    if (!pts.length) return [];
    const now = pts[pts.length - 1][0], day = 86400;
    let from;
    if (range === "ytd") from = new Date(new Date().getFullYear(), 0, 1).getTime() / 1000;
    else from = now - ({ "1mo": 31, "6mo": 183, "1y": 366, "5y": 1827, "10y": 3653, max: 1e6 }[range] || 366) * day;
    return pts.filter(p => p[0] >= from);
  }
  // daily candles for short ranges, weekly for 5 years, monthly for 10 years (keeps each candle readable)
  function candlesFor(range) {
    const all = S.data.quote?.ohlc || [], pts = seriesFor(range);
    if (!all.length || !pts.length) return { candles: [], unit: "day" };
    const from = pts[0][0], rows = all.filter(c => c[0] >= from);
    const unit = range === "10y" ? "month" : range === "5y" ? "week" : "day";
    if (unit === "day") return { candles: rows, unit };
    const key = ts => {
      const d = new Date(ts * 1000);
      if (unit === "month") return d.getUTCFullYear() * 12 + d.getUTCMonth();
      return Math.floor((ts / 86400 + 3) / 7);  // weeks starting Monday
    };
    const out = [];
    let cur = null, k0 = null;
    rows.forEach(([ts, o, h, l, c]) => {
      const k = key(ts);
      if (k !== k0) { cur = [ts, o, h, l, c]; out.push(cur); k0 = k; }
      else { cur[2] = Math.max(cur[2], h); cur[3] = Math.min(cur[3], l); cur[4] = c; }
    });
    return { candles: out, unit };
  }
  function drawPrice(el, h, style) {
    const pts = seriesFor(S.priceRange);
    if (!pts.length) { el.innerHTML = `<div class="muted small" style="padding:40px 10px;text-align:center">${t("Price history unavailable (the price feed refused the request). Fundamentals below are unaffected.")}</div>`; return; }
    const up = pts[pts.length - 1][1] >= pts[0][1];
    const chg = (pts[pts.length - 1][1] / pts[0][1] - 1);
    let note = "";
    if (style === "candles" && (S.data.quote?.ohlc || []).length) {
      const { candles, unit } = candlesFor(S.priceRange);
      const loc = window.FE_LOCALE || [];
      const titleFmt = ts => {
        const d = new Date(ts * 1000);
        if (unit === "month") return d.toLocaleDateString(loc, { year: "numeric", month: "long" });
        const s = d.toLocaleDateString(loc, { year: "numeric", month: "short", day: "numeric" });
        return unit === "week" ? t("Week of {0}", s) : s;
      };
      Charts.candles(el, { candles, height: h, yFmt: v => price(v), yWidth: 50, up: C.green, down: C.red, titleFmt,
        labels: { o: t("Opening"), h: t("High"), l: t("Low"), c: t("Closing") } });
      note = " · " + t({ day: "Daily candles", week: "Weekly candles", month: "Monthly candles" }[unit]);
    } else {
      Charts.line(el, { series: [{ name: S.ticker, color: up ? C.green : C.red, points: pts }], height: h, area: true, yFmt: v => price(v), yWidth: 50 });
    }
    el.insertAdjacentHTML("beforeend", `<div class="small ${up ? "up" : "down"}" style="margin-top:4px">${t("{0} over period", (up ? "+" : "") + nf(chg * 100, 2) + "%")}<span class="muted">${note}</span></div>`);
  }

  // ---------- profile
  function profile() {
    const d = S.data, p = d.profile, w = describe(d);
    const about = card("About", `${w?.thumbnail ? `<img src="${esc(w.thumbnail)}" alt="" style="float:right;max-width:120px;max-height:80px;margin:0 0 8px 12px;border-radius:4px;background:#fff;padding:4px">` : ""}
      <div class="desc full">${esc(w?.extract || t("No description available."))}</div>
      ${w?.url ? `<div class="note">${t("Source")}: <a href="${esc(w.url)}" target="_blank" rel="noopener">Wikipedia — ${esc(w.title)}</a>${w.enOnly ? " · " + t("Description available in English only.") : ""}</div>` : ""}`, "span2");
    const info = card("Company Information", `<div class="kv">
      <span>${t("Legal name")}</span><span>${esc(p.name)}</span><span>${t("Tickers")}</span><span>${esc((p.tickers || []).join(", "))}</span>
      <span>${t("Exchanges")}</span><span>${esc((p.exchanges || []).join(", "))}</span><span>${t("Industry (SIC)")}</span><span>${esc(title(p.industry))} (${esc(p.sic)})</span>
      <span>${t("Incorporated in")}</span><span>${esc(p.stateOfIncorporation || "—")}</span><span>${t("Fiscal year end")}</span><span>${esc(p.fiscalYearEnd || "—")}</span>
      <span>${t("Filer category")}</span><span>${esc(t(p.category || "—"))}</span><span>SEC CIK</span><span>${p.cik}</span>
      <span>${t("Employer ID (EIN)")}</span><span>${esc(p.ein || "—")}</span></div>`);
    const contact = card("Contact", `<div class="kv"><span>${t("Address")}</span><span>${esc(title(p.address))}</span>
      <span>${t("Phone")}</span><span>${esc(p.phone || "—")}</span>${p.website ? `<span>${t("Website")}</span><span><a href="${esc(p.website)}" target="_blank" rel="noopener">${esc(p.website)}</a></span>` : ""}
      <span>${t("SEC filings")}</span><span><a href="${esc(p.secUrl)}" target="_blank" rel="noopener">${t("EDGAR company page")}</a></span></div>
      ${p.formerNames?.length ? `<h4>${t("Former names")}</h4><div class="muted">${p.formerNames.map(esc).join("<br>")}</div>` : ""}`);
    const tt = d.ttm || {}, v = d.valuation || {};
    const glance = card("At a Glance (TTM)", `<div class="tiles">${tile("Revenue", money(tt.revenue))}${tile("Net Income", money(tt.netIncome))}
      ${tile("Free Cash Flow", money(tt.fcf))}${tile("Total Assets", money(tt.totalAssets))}${tile("Total Debt", money(tt.totalDebt))}
      ${tile("Shares Out.", money(d.sharesOutstanding))}${tile("Market Cap", money(v.marketCap))}${tile("EPS (diluted)", price(tt.epsDiluted))}</div>`, "span2");
    return `<div class="grid">${about}${info}${glance}${contact}</div>`;
  }

  // ---------- key ratios
  function ratios() {
    const d = S.data;
    const years = d.statements.annual.map(r => fyLabel(r.end));
    const groups = RATIO_GROUPS.map(([g, items]) => {
      const rows = items.map(m => {
        const a = metricOf(d, m[0]), b = peerMedian(m[0]), h = history(m[0]);
        let cls = "";
        if (isNum(a) && isNum(b) && m[4] != null) cls = (m[4] ? a >= b : a <= b) ? "up" : "down";
        return `<tr><td class="lbl">${t(m[1])}</td><td class="num ${cls}">${fmt(m[2], a)}</td><td class="num muted">${fmt(m[2], b)}</td>
          <td>${Charts.spark(h, C.blue, 110, 22)}</td><td class="num faint">${h.length ? fmt(m[2], h[h.length - 1]) : "—"}</td>
          <td class="num faint">${h.length > 5 ? fmt(m[2], h[h.length - 6]) : "—"}</td></tr>`;
      }).join("");
      return `<tr class="section"><td colspan="6">${t(g)}</td></tr>${rows}`;
    }).join("");
    return `<div class="grid"><section class="card span3"><h3><span>${t("Key Ratios")}</span><span class="muted small">${t("Current = TTM / live price · colour = better or worse than peer median")}</span></h3>
      <div class="table-wrap"><table><thead><tr><th>${t("Metric")}</th><th>${t("{0} (Current)", d.ticker)}</th><th>${t("Peer Median")}</th><th>${t("Trend ({0}–{1})", years[0] || "", years[years.length - 1] || "")}</th>
      <th>${years[years.length - 1] || t("Last FY")}</th><th>${years.length > 5 ? years[years.length - 6] : t("5Y ago")}</th></tr></thead><tbody>${groups}</tbody></table></div>
      ${peerStatus()}</section></div>`;
  }

  // ---------- financials
  function financials() {
    const d = S.data, P = S.finPeriod, rows = d.statements[P];
    const defs = STMTS[S.finStmt];
    if (!defs.some(r => r[0] === S.finRow)) S.finRow = defs.find(r => r[0] !== "#")[0];
    const cols = rows.slice(P === "annual" ? -10 : -12);
    const head = `<tr><th>${t("USD millions")}</th>${cols.map(r => `<th>${periodLabel(r.end, P)}</th>`).join("")}<th>${t("YoY")}</th></tr>`;
    const body = defs.map(def => {
      if (def[0] === "#") return `<tr class="section"><td colspan="${cols.length + 2}">${t(def[1])}</td></tr>`;
      const [k, label, cls, f, sign] = def;
      const fm = f ? FMT[f] : millions;
      const vals = cols.map(r => r[k] == null ? null : r[k] * (sign || 1));
      if (vals.every(v => v == null)) return "";
      const back = P === "annual" ? 1 : 4;
      const last = vals[vals.length - 1], prev = vals[vals.length - 1 - back];
      const yoy = isNum(last) && isNum(prev) && prev !== 0 ? (last - prev) / Math.abs(prev) : null;
      return `<tr class="clickable ${cls} ${k === S.finRow ? "sel" : ""}" data-row="${k}"><td class="lbl">${t(label)}</td>${vals.map(v => `<td class="num">${fm(v)}</td>`).join("")}
        <td class="num ${yoy == null ? "" : yoy >= 0 ? "up" : "down"}">${pct(yoy)}</td></tr>`;
    }).join("");
    const sel = defs.find(r => r[0] === S.finRow);
    const series = cols.map(r => r[S.finRow] == null ? null : r[S.finRow] * (sel[4] || 1));
    const chartHtml = chart("fin-chart", el => Charts.bars(el, { categories: cols.map(r => periodLabel(r.end, P)), height: 200,
      yFmt: v => sel[3] === "price" ? price(v) : money(v, 0), tipFmt: v => sel[3] === "price" ? price(v) : money(v),
      series: [{ name: t(sel[1]), color: C.blue, negColor: C.red, values: series }] }));
    return `<div class="toolbar">
      <div class="seg" data-act="stmt">${[["income", "Income Statement"], ["balance", "Balance Sheet"], ["cashflow", "Cash Flow"]].map(([k, l]) => `<button data-v="${k}" class="${S.finStmt === k ? "on" : ""}">${t(l)}</button>`).join("")}</div>
      <div class="seg" data-act="finperiod">${[["annual", "Annual"], ["quarterly", "Quarterly"]].map(([k, l]) => `<button data-v="${k}" class="${P === k ? "on" : ""}">${t(l)}</button>`).join("")}</div>
      <span class="spacer"></span><span class="muted small">${t("Click a row to chart it · source: SEC XBRL filings")}${P === "quarterly" ? t(" · Q4 and some quarters derived from year-to-date totals") : ""}</span></div>
      <div class="grid"><section class="card span3"><h3><span>${esc(t(sel[1]))}</span></h3>${chartHtml}</section>
      <section class="card span3"><div class="table-wrap"><table><thead>${head}</thead><tbody>${body}</tbody></table></div></section></div>`;
  }

  // ---------- dividends
  function dividends() {
    const d = S.data, dv = d.dividends || {};
    if (!dv.history?.length) return `<div class="grid"><section class="card span3"><h3>${t("Dividends")}</h3><div class="muted">${t("{0} has no dividend history in the available data", esc(d.ticker))}${isNum(d.quote?.price) ? "" : t(" (the price & dividend feed is unavailable right now)")}.</div></section></div>`;
    const fq = { 1: "Annual", 2: "Semi-annual", 4: "Quarterly", 12: "Monthly" }[dv.frequency];
    const freq = fq ? t(fq) : (dv.frequency ? t("{0}× / year", dv.frequency) : "—");
    const tiles = card("Summary", `<div class="tiles">${tile("Yield (TTM)", pct(dv.yieldTTM, 2))}${tile("Forward Yield", pct(dv.forwardYield, 2))}
      ${tile("Annual Dividend (fwd)", price(dv.forwardAnnual))}${tile("Dividends TTM", price(dv.ttmAmount))}${tile("Payout Ratio", pct(dv.payoutRatio))}
      ${tile("5Y Growth (CAGR)", pct(dv.growth5y))}${tile("Frequency", freq)}${dv.fromFilings ? tile("Last Declared", price(dv.lastAmount), t("quarter ending {0}", fmtDate(dv.lastPeriodEnd))) : tile("Last Ex-Date", fmtDate(dv.lastExDate), t("{0} / share", price(dv.lastAmount)))}</div>
      ${dv.fromFilings ? `<div class="note">${t("Price feed unavailable: showing dividends declared per share from SEC filings. Yields and ex-dates need the price feed.")}</div>` : ""}`, "span3");
    const yrs = dv.byYear.slice(-15);
    const byYear = card("Dividends per Share by Year", chart("dv-year", el => Charts.bars(el, { categories: yrs.map(y => String(y[0])), height: 220,
      yFmt: v => price(v), series: [{ name: t("Dividends / share"), color: C.teal, values: yrs.map(y => y[1]) }] })) +
      `<div class="note">${t(dv.fromFilings ? "By fiscal year, as declared in annual reports." : "Current year is partial.")}</div>`, "span2");
    const hist = card("Payment History", `<div class="table-wrap" style="max-height:290px;overflow:auto"><table><thead><tr><th>${t(dv.fromFilings ? "Quarter ending" : "Ex-date")}</th><th>${t("Amount")}</th><th>${t("Change")}</th></tr></thead><tbody>
      ${dv.history.slice().reverse().map((h, i, a) => { const prev = a[i + 1]; const ch = prev ? h[1] / prev[1] - 1 : null;
        return `<tr><td>${fmtDate(h[0])}</td><td class="num">${num(h[1], 4)}</td><td class="num ${ch > 0.0001 ? "up" : ch < -0.0001 ? "down" : "faint"}">${ch == null ? "" : pct(ch)}</td></tr>`; }).join("")}</tbody></table></div>`);
    const ann = d.statements.annual.slice(-8);
    const cover = card("Dividend Coverage", chart("dv-cover", el => Charts.bars(el, { categories: ann.map(r => fyLabel(r.end)), height: 220,
      yFmt: v => money(v, 0), tipFmt: v => money(v), series: [{ name: t("Free cash flow"), color: C.blue, values: ann.map(r => r.fcf) },
        { name: t("Net income"), color: C.violet, values: ann.map(r => r.netIncome) }, { name: t("Dividends paid"), color: C.amber, values: ann.map(r => r.dividendsPaid) }] })) +
      `<div class="legend"><span><i style="background:${C.blue}"></i>${t("Free cash flow")}</span><span><i style="background:${C.violet}"></i>${t("Net income")}</span><span><i style="background:${C.amber}"></i>${t("Dividends paid")}</span></div>`, "span3");
    return `<div class="grid">${tiles}${byYear}${hist}${cover}</div>`;
  }

  // ---------- ownership
  function ownership() {
    const d = S.data, ann = d.statements.annual, tt = d.ttm || {};
    const first = ann.find(r => r.sharesDiluted), last = ann.slice().reverse().find(r => r.sharesDiluted);
    const shChange = first && last && first !== last ? last.sharesDiluted / first.sharesDiluted - 1 : null;
    const tiles = card("Share Structure", `<div class="tiles">${tile("Shares Outstanding", money(d.sharesOutstanding), d.sharesOutstandingDate ? t("as of {0}", fmtDate(d.sharesOutstandingDate)) : "")}
      ${tile("Market Cap", money(d.valuation?.marketCap))}${tile("Buybacks (TTM)", money(tt.buybacks))}${tile("Stock Comp. (TTM)", money(tt.sbc))}
      ${tile("Dividends Paid (TTM)", money(tt.dividendsPaid))}${tile("Diluted Share Change", pct(shChange), first && last ? `${fyLabel(first.end)} → ${fyLabel(last.end)}` : "")}</div>`, "span3");
    const sh = card("Diluted Shares Outstanding", chart("own-sh", el => Charts.bars(el, { categories: ann.map(r => fyLabel(r.end)), height: 220,
      yFmt: v => money(v, 1), tipFmt: v => money(v, 3), series: [{ name: t("Diluted shares"), color: C.violet, values: ann.map(r => r.sharesDiluted) }] })));
    const ret = card("Shareholder Returns vs Dilution", chart("own-ret", el => Charts.bars(el, { categories: ann.map(r => fyLabel(r.end)), height: 220,
      yFmt: v => money(v, 0), tipFmt: v => money(v), series: [{ name: t("Buybacks"), color: C.blue, values: ann.map(r => r.buybacks) },
        { name: t("Dividends"), color: C.teal, values: ann.map(r => r.dividendsPaid) }, { name: t("Stock-based comp."), color: C.amber, values: ann.map(r => r.sbc) }] })) +
      `<div class="legend"><span><i style="background:${C.blue}"></i>${t("Buybacks")}</span><span><i style="background:${C.teal}"></i>${t("Dividends")}</span><span><i style="background:${C.amber}"></i>${t("Stock-based comp.")}</span></div>`);
    const forms = ["3", "4", "5", "144", "SC 13D", "SC 13D/A", "SC 13G", "SC 13G/A", "13F-HR"];
    const ins = d.filings.filter(f => forms.includes(f.form));
    const recent = ins.filter(f => (Date.now() - new Date(f.filed)) < 90 * 864e5);
    const insCard = card("Insider & Major Holder Filings", `<div class="muted small" style="margin-bottom:8px">${t("{0} insider transaction reports (Form 4) and {1} proposed sales (Form 144) in the last 90 days.",
      recent.filter(f => f.form === "4").length, recent.filter(f => f.form === "144").length)}</div>
      <div class="list" style="max-height:360px;overflow:auto">${ins.slice(0, 40).map(filingRow).join("") || `<div class="muted">${t("No recent insider or 5%-holder filings.")}</div>`}</div>
      <div class="note">${t("Institutional (13F) holder tables aren't in the free SEC company feed, so they're not shown here.")}</div>`, "span3");
    return `<div class="grid two">${tiles}${sh}${ret}${insCard}</div>`;
  }

  // ---------- industry comparison
  function compare() {
    const d = S.data;
    const cos = [{ t: S.ticker, x: { ...d, dividendYield: d.dividends?.yieldTTM, price: d.quote?.price, name: d.profile.name } },
      ...S.peerList.map(p => ({ t: p, x: S.peers[p] }))];
    const ready = cos.filter(c => c.x && !c.x.loading && !c.x.error);
    const head = `<tr><th>${t("Metric")}</th>${cos.map((c, i) => `<th>${i ? `<a href="#/${c.t}/compare">${c.t}</a>` : `<b>${c.t}</b>`}</th>`).join("")}<th>${t("Median")}</th></tr>`;
    const nameRow = `<tr><td class="lbl muted">${t("Company")}</td>${cos.map(c => `<td class="faint small" style="white-space:normal;max-width:140px">${c.x?.loading ? t("loading…") : c.x?.error ? esc(t(c.x.error)) : esc(title(c.x.name || c.x.profile?.name || ""))}</td>`).join("")}<td></td></tr>`;
    const priceRow = `<tr><td class="lbl">${t("Price")}</td>${cos.map(c => `<td class="num">${price(c.x?.price ?? c.x?.quote?.price)}</td>`).join("")}<td></td></tr>`;
    const capRow = `<tr><td class="lbl">${t("Market Cap")}</td>${cos.map(c => `<td class="num">${money(c.x?.valuation?.marketCap)}</td>`).join("")}<td></td></tr>`;
    const revRow = `<tr><td class="lbl">${t("Revenue (TTM)")}</td>${cos.map(c => `<td class="num">${money(c.x?.ttm?.revenue)}</td>`).join("")}<td></td></tr>`;
    const body = RATIO_GROUPS.filter(g => g[0] !== "Per Share").map(([g, items]) => `<tr class="section"><td colspan="${cos.length + 2}">${t(g)}</td></tr>` + items.map(m => {
      const vals = cos.map(c => c.x && !c.x.loading && !c.x.error ? metricOf(c.x, m[0]) : null);
      const fin = vals.filter(isNum);
      let best = null;
      if (fin.length > 1 && m[4] != null) best = m[4] ? Math.max(...fin) : Math.min(...fin.filter(v => m[2] !== "x" || v > 0));
      const sorted = fin.slice().sort((a, b) => a - b), mid = Math.floor(sorted.length / 2);
      const med = sorted.length ? (sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2) : null;
      return `<tr class="clickable ${S.compareMetric === m[0] ? "sel" : ""}" data-metric="${m[0]}"><td class="lbl">${t(m[1])}</td>${vals.map(v => `<td class="num ${v === best ? "best" : ""}">${fmt(m[2], v)}</td>`).join("")}<td class="num muted">${fmt(m[2], med)}</td></tr>`;
    }).join("")).join("");
    const m = METRIC[S.compareMetric];
    const chartHtml = chart("cmp-chart", el => Charts.bars(el, { categories: ready.map(c => c.t), height: 200, yFmt: v => fmt(m[2], v),
      series: [{ name: t(m[1]), color: C.blue, negColor: C.red, values: ready.map(c => metricOf(c.x, m[0])) }] }));
    const chips = S.peerList.map(p => `<span class="chip on">${p}<span class="x" data-remove="${p}" title="${t("Remove")}">✕</span></span>`).join(" ");
    return `<div class="toolbar"><span class="muted">${t("Peers")}:</span>${chips || `<span class="faint">${t("none")}</span>`}
      <input class="input" id="peer-input" placeholder="${t("Add ticker…")}" style="width:120px"><button class="btn" id="peer-add">${t("Add")}</button>
      <button class="btn ghost" id="peer-reset" title="${t("Restore default peer list")}">${t("Reset")}</button>
      <span class="spacer"></span><span class="muted small">${t("Best value in each row is green · click a row to chart it")}</span></div>
      <div class="grid"><section class="card span3"><h3><span>${t(m[1])}</span></h3>${chartHtml}</section>
      <section class="card span3"><div class="table-wrap"><table><thead>${head}</thead><tbody>${nameRow}${priceRow}${capRow}${revRow}${body}</tbody></table></div></section></div>`;
  }

  // ---------- historical trends
  const TREND_METRICS = [
    ["revenue", "Revenue", "money"], ["grossProfit", "Gross Profit", "money"], ["operatingIncome", "Operating Income", "money"],
    ["netIncome", "Net Income", "money"], ["ebitda", "EBITDA", "money"], ["epsDiluted", "EPS (diluted)", "price"], ["cfo", "Operating Cash Flow", "money"],
    ["fcf", "Free Cash Flow", "money"], ["capex", "Capex", "money"], ["cash", "Cash", "money"], ["totalDebt", "Total Debt", "money"],
    ["equity", "Shareholders' Equity", "money"], ["sharesDiluted", "Diluted Shares", "money"],
    ["grossMargin", "Gross Margin", "pct", 1], ["operatingMargin", "Operating Margin", "pct", 1], ["netMargin", "Net Margin", "pct", 1],
    ["roe", "ROE", "pct", 1], ["roic", "ROIC", "pct", 1], ["revenueGrowth", "Revenue Growth", "pct", 1], ["debtToEquity", "Debt / Equity", "num", 1],
    ["currentRatio", "Current Ratio", "num", 1]];
  function trends() {
    const d = S.data, P = S.trendPeriod;
    const rows = d.statements[P].slice(P === "annual" ? -10 : -16), rat = d.ratios[P].slice(-rows.length);
    const sel = TREND_METRICS.filter(m => S.trendMetrics.includes(m[0]));
    const kinds = [...new Set(sel.map(m => m[2]))];
    const chips = TREND_METRICS.map(m => {
      const i = S.trendMetrics.indexOf(m[0]);
      return `<span class="chip ${i >= 0 ? "on" : ""}" data-trend="${m[0]}">${i >= 0 ? `<span class="dot" style="background:${PALETTE[i % PALETTE.length]}"></span>` : ""}${t(m[1])}</span>`;
    }).join(" ");
    const cats = rows.map(r => periodLabel(r.end, P));
    const fundChart = chart("tr-chart", el => {
      if (!sel.length) { el.innerHTML = `<div class="muted" style="padding:40px;text-align:center">${t("Pick one or more metrics above.")}</div>`; return; }
      const k0 = kinds[0];
      Charts.line(el, { xType: "cat", categories: cats, height: 300, zero: k0 !== "pct",
        yFmt: v => k0 === "money" ? money(v, 0) : k0 === "pct" ? pct(v, 0) : num(v, k0 === "price" ? 2 : 1),
        series: sel.map(m => ({ name: t(m[1]), color: PALETTE[S.trendMetrics.indexOf(m[0]) % PALETTE.length], fmt: v => fmt(m[2], v),
          dash: m[2] !== k0 ? "5,4" : "",
          points: (m[3] ? rat : rows).map((r, i) => [i, r[m[0]] == null ? null : r[m[0]]]) })) });
    });
    const mixed = kinds.length > 1 ? `<div class="note">${t("Mixed units: dashed series use a different unit but share the same axis; chart them separately for an accurate scale.")}</div>` : "";
    const styleSeg = `<div class="seg" data-act="pricestyle">${[["line", "Line"], ["candles", "Candles"]].map(([k, l]) => `<button data-v="${k}" class="${S.priceStyle === k ? "on" : ""}">${t(l)}</button>`).join("")}</div>`;
    const priceCard = card("Price History", `<div class="toolbar">${rangeSeg(["1mo", "6mo", "ytd", "1y", "5y", "10y"])}<span class="spacer"></span>${styleSeg}</div>` + chart("tr-price", el => drawPrice(el, 260, S.priceStyle)), "span3");
    return `<div class="grid">${priceCard}<section class="card span3"><h3><span>${t("Fundamental Trends")}</span>
      <div class="seg" data-act="trendperiod">${[["annual", "Annual"], ["quarterly", "Quarterly"]].map(([k, l]) => `<button data-v="${k}" class="${P === k ? "on" : ""}">${t(l)}</button>`).join("")}</div></h3>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">${chips}</div>${fundChart}${mixed}</section></div>`;
  }

  // ---------- reports
  const REPORT_GROUPS = { all: null, periodic: ["10-K", "10-Q", "10-K/A", "10-Q/A", "20-F", "6-K", "40-F"], current: ["8-K", "8-K/A"],
    proxy: ["DEF 14A", "DEFA14A", "PRE 14A"], insider: ["3", "4", "5", "144"], holders: ["SC 13D", "SC 13D/A", "SC 13G", "SC 13G/A"] };
  function reports() {
    const d = S.data, g = REPORT_GROUPS[S.reportFilter], q = S.reportQuery.toLowerCase();
    const list = d.filings.filter(f => (!g || g.includes(f.form)) && (!q || (f.form + " " + f.label + " " + t(f.label) + " " + f.items).toLowerCase().includes(q)));
    const L = { all: "All", periodic: "Annual & Quarterly", current: "Current Reports (8-K)", proxy: "Proxy", insider: "Insider", holders: "5% Holders" };
    const earn = d.filings.filter(f => f.form === "8-K" && f.items.includes("2.02")).slice(0, 8);
    return `<div class="toolbar"><div class="seg" data-act="rfilter">${Object.keys(L).map(k => `<button data-v="${k}" class="${S.reportFilter === k ? "on" : ""}">${t(L[k])}</button>`).join("")}</div>
      <input class="input" id="rq" placeholder="${t("Filter…")}" value="${esc(S.reportQuery)}" style="width:180px"><span class="spacer"></span>
      <a href="${esc(d.profile.secUrl)}" target="_blank" rel="noopener">${t("All filings on SEC EDGAR ↗")}</a></div>
      <div class="grid"><section class="card span2"><h3><span>${t("SEC Filings")}</span><span class="muted small">${t("{0} shown", list.length)}</span></h3>
      <div class="list">${list.slice(0, 120).map(filingRow).join("") || `<div class="muted">${t("No filings match.")}</div>`}</div></section>
      <section class="card"><h3>${t("Earnings Releases")}</h3><div class="list">${earn.map(f => `<div class="row"><span class="date">${fmtDate(f.filed)}</span><span><a href="${esc(f.url)}" target="_blank" rel="noopener">${t("Results of operations (8-K 2.02)")}</a></span></div>`).join("") || `<div class="muted">${t("None found.")}</div>`}</div>
      ${d.description?.url ? `<h4>${t("Background")}</h4><a href="${esc(d.description.url)}" target="_blank" rel="noopener">Wikipedia: ${esc(d.description.title)}</a>` : ""}</section></div>`;
  }

  // ---------- calendar
  function calendar() {
    const d = S.data;
    const fut = d.events.filter(e => e.future).sort((a, b) => a.date.localeCompare(b.date));
    const past = d.events.filter(e => !e.future);
    return `<div class="grid two"><section class="card"><h3>${t("Upcoming")}</h3><div class="list">${fut.map(eventRow).join("") || `<div class="muted">${t("No upcoming events found.")}</div>`}</div>
      <div class="note">${t("Upcoming dates are estimates based on the company's past filing and dividend schedule, not confirmed by the company.")}</div></section>
      <section class="card"><h3>${t("Past Events")}</h3><div class="list" style="max-height:600px;overflow:auto">${past.map(eventRow).join("")}</div></section></div>`;
  }

  // ------------------------------------------------------------------ interactions
  function bind() {
    view.querySelectorAll(".seg").forEach(seg => seg.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      const v = b.dataset.v, act = seg.dataset.act;
      if (act === "range") S.priceRange = v;
      if (act === "pricestyle") { S.priceStyle = v; try { localStorage.setItem("priceStyle", v); } catch (e) { /* private mode */ } }
      if (act === "stmt") S.finStmt = v;
      if (act === "finperiod") S.finPeriod = v;
      if (act === "trendperiod") S.trendPeriod = v;
      if (act === "rfilter") S.reportFilter = v;
      render();
    }));
    view.querySelectorAll("tr[data-row]").forEach(tr => tr.addEventListener("click", () => { S.finRow = tr.dataset.row; render(); }));
    view.querySelectorAll("tr[data-metric]").forEach(tr => tr.addEventListener("click", () => { S.compareMetric = tr.dataset.metric; render(); }));
    view.querySelectorAll("[data-trend]").forEach(c => c.addEventListener("click", () => {
      const k = c.dataset.trend, i = S.trendMetrics.indexOf(k);
      if (i >= 0) S.trendMetrics.splice(i, 1); else S.trendMetrics.push(k);
      render();
    }));
    view.querySelectorAll("[data-remove]").forEach(x => x.addEventListener("click", () => removePeer(x.dataset.remove)));
    const pi = $("#peer-input");
    if (pi) {
      const add = () => { addPeer(pi.value); };
      $("#peer-add").addEventListener("click", add);
      pi.addEventListener("keydown", e => { if (e.key === "Enter") add(); });
      $("#peer-reset").addEventListener("click", () => { localStorage.removeItem("peers:" + S.ticker); loadPeers(); render(); });
    }
    const rq = $("#rq");
    if (rq) rq.addEventListener("input", () => { S.reportQuery = rq.value; const pos = rq.selectionStart; render(); const n = $("#rq"); n.focus(); n.setSelectionRange(pos, pos); });
  }
  // ------------------------------------------------------------------ search
  const input = $("#search"), box = $("#suggest");
  let sugg = [], active = -1, timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q) { box.classList.add("hidden"); return; }
    timer = setTimeout(async () => {
      try { sugg = await api(`/api/search?q=${encodeURIComponent(q)}`); } catch { sugg = []; }
      active = sugg.length ? 0 : -1;
      drawSuggest();
    }, 140);
  });
  function drawSuggest() {
    if (!sugg.length) { box.innerHTML = `<div class="faint">${t("No matches")}</div>`; box.classList.remove("hidden"); return; }
    box.innerHTML = sugg.map((s, i) => `<div data-t="${s.ticker}" class="${i === active ? "active" : ""}"><b>${s.ticker}</b><span>${esc(title(s.name))}</span></div>`).join("");
    box.classList.remove("hidden");
  }
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { active = Math.min(active + 1, sugg.length - 1); drawSuggest(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); drawSuggest(); e.preventDefault(); }
    else if (e.key === "Enter") {
      const t = (sugg[active] && sugg[active].ticker) || input.value.trim().toUpperCase();
      if (t) pick(t);
    } else if (e.key === "Escape") box.classList.add("hidden");
  });
  box.addEventListener("mousedown", e => { const d = e.target.closest("[data-t]"); if (d) pick(d.dataset.t); });
  input.addEventListener("blur", () => setTimeout(() => box.classList.add("hidden"), 120));
  function pick(t) { input.value = ""; box.classList.add("hidden"); input.blur(); go(t, S.tab); }
  document.addEventListener("keydown", e => { if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); input.focus(); } });

  let rz;
  window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(render, 150); });

  // ------------------------------------------------------------------ language switch
  function applyLanguage() {
    I18N.applyStatic();
    renderTabs();
    if (S.data) { renderQuote(); render(); document.title = `${S.ticker} · ${t("Fundamentals Explorer")}`; }
    if (!box.classList.contains("hidden")) drawSuggest();
  }
  $("#lang").addEventListener("click", e => {
    const b = e.target.closest("button[data-lang]");
    if (!b || b.dataset.lang === I18N.lang) return;
    I18N.set(b.dataset.lang);
    applyLanguage();
  });

  I18N.applyStatic();
  if (!location.hash) location.replace("#/AAPL/overview");
  route();
})();
