#!/usr/bin/env python3
"""Fundamentals Explorer - local data server.

Serves the web app in ./static and a small JSON API built on free data:
  * SEC EDGAR (company facts / XBRL financial statements, filings, profile)
  * Yahoo Finance chart endpoint (prices, dividend history)
  * Wikipedia (company description)

Run:  python3 server.py        then open http://localhost:8790
Optional env vars:
  PORT             (default 8765)
  SEC_USER_AGENT   SEC asks for "Name contact@email" in the User-Agent.
"""
import gzip
import hashlib
import http.client
import json
import os
import re
import socket
import sys
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(ROOT, "static")
# serverless hosts (Vercel) only allow writing to /tmp
CACHE_DIR = os.path.join("/tmp" if os.environ.get("VERCEL") else ROOT, ".cache")
PORT = int(os.environ.get("PORT", "8790"))
SEC_UA = os.environ.get("SEC_USER_AGENT", "FundamentalsExplorer/1.0 personal-research admin@example.org")
WEB_UA = "Mozilla/5.0"

os.makedirs(CACHE_DIR, exist_ok=True)
_mem = {}
_lock = threading.Lock()
_backoff = {}  # host -> time until which we don't call it again (after HTTP 429)


# --------------------------------------------------------------------------- fetching
def _read_cache(path):
    """Read a cached JSON file; a broken or half-written file is deleted and treated as missing."""
    try:
        with gzip.open(path, "rt") as fh:
            return json.load(fh)
    except Exception:
        try:
            os.remove(path)
        except OSError:
            pass
        return None


def _write_cache(path, data):
    """Write to a temp file, then rename, so readers never see a half-written file."""
    tmp = "%s.%d.%d.tmp" % (path, os.getpid(), threading.get_ident())
    try:
        with gzip.open(tmp, "wt") as fh:
            json.dump(data, fh)
        os.replace(tmp, path)
    except Exception:
        try:
            os.remove(tmp)
        except OSError:
            pass


def _download(url, ua):
    req = urllib.request.Request(url, headers={
        "User-Agent": ua or (SEC_UA if "sec.gov" in url else WEB_UA),
        "Accept-Encoding": "gzip",
        "Accept": "application/json",
    })
    with urllib.request.urlopen(req, timeout=25) as resp:
        raw = resp.read()
        if resp.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
    return json.loads(raw.decode("utf-8"))


def fetch_json(url, ttl, ua=None):
    """GET a JSON url with memory + disk cache."""
    key = hashlib.sha1(url.encode()).hexdigest()
    now = time.time()
    with _lock:
        hit = _mem.get(key)
    if hit and now - hit[0] < ttl:
        return hit[1]
    path = os.path.join(CACHE_DIR, key + ".json.gz")
    stale = None
    if os.path.exists(path):
        mtime = os.path.getmtime(path)
        stale = _read_cache(path)
        if stale is not None and now - mtime < ttl:
            with _lock:
                _mem[key] = (mtime, stale)
            return stale
    host = urllib.parse.urlparse(url).netloc
    if _backoff.get(host, 0) > now:
        if stale is not None:
            return stale
        raise RuntimeError("%s is rate-limiting requests; retrying in a few minutes" % host)
    try:
        try:
            data = _download(url, ua)
        except (EOFError, ValueError, http.client.IncompleteRead, ConnectionError, socket.timeout):
            # a cut-off or garbled response: try once more
            data = _download(url, ua)
    except Exception as exc:
        if getattr(exc, "code", None) == 429:
            _backoff[host] = now + 300
        if stale is not None:  # fall back to a stale cache if we have one
            return stale
        raise
    _write_cache(path, data)
    with _lock:
        _mem[key] = (now, data)
        if len(_mem) > 200:
            _mem.pop(next(iter(_mem)))
    return data


def safe(fn, default=None):
    try:
        return fn()
    except Exception as exc:  # noqa
        sys.stderr.write("warn: %s\n" % exc)
        return default


# --------------------------------------------------------------------------- tickers
def ticker_map():
    data = fetch_json("https://www.sec.gov/files/company_tickers.json", 86400)
    out = {}
    for row in data.values():
        t = row["ticker"].upper()
        if t not in out:
            out[t] = {"ticker": t, "cik": int(row["cik_str"]), "name": row["title"]}
    return out


def search(q):
    q = q.strip().upper()
    if not q:
        return []
    tm = ticker_map()
    exact, starts, name_hits = [], [], []
    for t, row in tm.items():
        if t == q:
            exact.append(row)
        elif t.startswith(q):
            starts.append(row)
        elif q in row["name"].upper():
            name_hits.append(row)
    starts.sort(key=lambda r: len(r["ticker"]))
    return (exact + starts[:8] + name_hits[:8])[:12]


# --------------------------------------------------------------------------- XBRL processing
CONCEPTS = {
    # income statement (duration)
    "revenue": ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "SalesRevenueNet",
                "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueGoodsNet",
                "RevenuesNetOfInterestExpense", "TotalRevenuesAndOtherIncome"],
    "costOfRevenue": ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold", "CostOfServices"],
    "grossProfit": ["GrossProfit"],
    "rnd": ["ResearchAndDevelopmentExpense", "ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost"],
    "sga": ["SellingGeneralAndAdministrativeExpense", "GeneralAndAdministrativeExpense"],
    "operatingIncome": ["OperatingIncomeLoss"],
    "interestExpense": ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt"],
    "pretaxIncome": ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
                     "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
                     "IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic"],
    "incomeTax": ["IncomeTaxExpenseBenefit"],
    "netIncome": ["NetIncomeLoss", "ProfitLoss", "NetIncomeLossAvailableToCommonStockholdersBasic"],
    "epsBasic": ["EarningsPerShareBasic", "EarningsPerShareBasicAndDiluted"],
    "epsDiluted": ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted"],
    "sharesDiluted": ["WeightedAverageNumberOfDilutedSharesOutstanding",
                      "WeightedAverageNumberOfShareOutstandingBasicAndDiluted"],
    "dna": ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization",
            "DepreciationAmortizationAndAccretionNet", "Depreciation"],
    # balance sheet (instant)
    "cash": ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
             "Cash"],
    "shortInvestments": ["ShortTermInvestments", "MarketableSecuritiesCurrent",
                         "AvailableForSaleSecuritiesDebtSecuritiesCurrent"],
    "receivables": ["AccountsReceivableNetCurrent", "ReceivablesNetCurrent"],
    "inventory": ["InventoryNet"],
    "currentAssets": ["AssetsCurrent"],
    "ppe": ["PropertyPlantAndEquipmentNet"],
    "goodwill": ["Goodwill"],
    "totalAssets": ["Assets"],
    "accountsPayable": ["AccountsPayableCurrent"],
    "currentLiabilities": ["LiabilitiesCurrent"],
    "shortDebt": ["LongTermDebtCurrent", "DebtCurrent", "LongTermDebtAndCapitalLeaseObligationsCurrent",
                  "ShortTermBorrowings", "CommercialPaper", "LoansPayableCurrent"],
    "longDebt": ["LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations",
                 "LongTermDebtNoncurrentAndFinanceLeaseLiabilityNoncurrent", "LongTermDebt"],
    "totalLiabilities": ["Liabilities"],
    "equity": ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
    "equityTotal": ["StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "StockholdersEquity"],
    "sharesOutstanding": ["CommonStockSharesOutstanding"],
    # cash flow (duration)
    "cfo": ["NetCashProvidedByUsedInOperatingActivities",
            "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"],
    "capex": ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"],
    "cfi": ["NetCashProvidedByUsedInInvestingActivities",
            "NetCashProvidedByUsedInInvestingActivitiesContinuingOperations"],
    "cff": ["NetCashProvidedByUsedInFinancingActivities",
            "NetCashProvidedByUsedInFinancingActivitiesContinuingOperations"],
    "dividendsPaid": ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"],
    "buybacks": ["PaymentsForRepurchaseOfCommonStock"],
    "sbc": ["ShareBasedCompensation", "AllocatedShareBasedCompensationExpense"],
    "dps": ["CommonStockDividendsPerShareDeclared", "CommonStockDividendsPerShareCashPaid"],
}
INSTANT = {"cash", "shortInvestments", "receivables", "inventory", "currentAssets", "ppe", "goodwill",
           "totalAssets", "accountsPayable", "currentLiabilities", "shortDebt", "longDebt",
           "totalLiabilities", "equity", "equityTotal", "sharesOutstanding"}
# per-share / count items: not additive for Q4 derivation except where sensible
NON_ADDITIVE = {"sharesDiluted"}


def _d(s):
    return datetime.strptime(s, "%Y-%m-%d").date()


def _facts_for(gaap, concept):
    node = gaap.get(concept)
    if not node:
        return []
    units = node.get("units", {})
    # only USD-reported values (and share counts); other currencies would be mislabeled
    for u in ("USD", "USD/shares", "shares"):
        if u in units:
            return units[u]
    return []


def _series(gaap, key):
    """Return (annual, quarterly) dicts keyed by period end -> value.

    Tries each fallback concept and merges, earlier concepts winning."""
    annual, quarterly, ann_ranges, q_ranges = {}, {}, {}, {}
    is_instant = key in INSTANT
    for concept in CONCEPTS[key]:
        facts = _facts_for(gaap, concept)
        if not facts:
            continue
        a_local, q_local, ar_local, qr_local = {}, {}, {}, {}
        best = {}
        for f in facts:
            form = f.get("form", "")
            if not (form.startswith("10-K") or form.startswith("10-Q") or form.startswith("20-F")
                    or form.startswith("40-F")):
                continue
            end = f.get("end")
            if not end:
                continue
            if is_instant:
                k = ("i", end)
            else:
                st = f.get("start")
                if not st:
                    continue
                k = (st, end)
            prev = best.get(k)
            if prev is None or f.get("filed", "") > prev.get("filed", ""):
                best[k] = f
        for k, f in best.items():
            end = f["end"]
            if is_instant:
                a_local[end] = f["val"]  # instant facts serve both views
                q_local[end] = f["val"]
                continue
            days = (_d(end) - _d(k[0])).days
            if 340 <= days <= 380:
                a_local[end] = f["val"]
                ar_local[end] = k[0]
            elif 80 <= days <= 100:
                q_local[end] = f["val"]
                qr_local[end] = k[0]
        # many filers report cash flow only year-to-date (3, 6, 9, 12 months):
        # derive the missing quarters from consecutive YTD differences
        if not is_instant and key not in NON_ADDITIVE:
            groups = {}
            for k, f in best.items():
                days = (_d(f["end"]) - _d(k[0])).days
                if 80 <= days <= 380:
                    groups.setdefault(k[0], []).append((f["end"], f["val"]))
            for st, lst in groups.items():
                lst.sort()
                for (pe, pv), (e, v) in zip(lst, lst[1:]):
                    if e not in q_local and 80 <= (_d(e) - _d(pe)).days <= 100:
                        q_local[e] = v - pv
                        qr_local[e] = pe
        for e, v in a_local.items():
            if e not in annual:
                annual[e] = v
                if e in ar_local:
                    ann_ranges[e] = ar_local[e]
        for e, v in q_local.items():
            if e not in quarterly:
                quarterly[e] = v
                if e in qr_local:
                    q_ranges[e] = qr_local[e]
    # derive missing fiscal Q4 = FY - (Q1+Q2+Q3)
    if not is_instant and key not in NON_ADDITIVE:
        for end, val in annual.items():
            if end in quarterly:
                continue
            start = _d(ann_ranges.get(end, end))
            qs = [qe for qe, qs_ in q_ranges.items() if _d(qs_) >= start - timedelta(days=5) and _d(qe) < _d(end)]
            if len(qs) == 3:
                quarterly[end] = val - sum(quarterly[q] for q in qs)
    return annual, quarterly


def _shares_dei(facts):
    dei = facts.get("dei", {})
    node = dei.get("EntityCommonStockSharesOutstanding")
    if not node:
        return None, None
    vals = node.get("units", {}).get("shares", [])
    if not vals:
        return None, None
    # sum classes reported for the latest date (multi-class companies e.g. GOOGL)
    latest = max(v["end"] for v in vals)
    by_filing = {}
    for v in vals:
        if v["end"] == latest:
            by_filing.setdefault(v.get("accn"), []).append(v["val"])
    total = max(sum(x) for x in by_filing.values())
    return total, latest


def _adjust_splits(rows):
    """Older filings are not restated for later stock splits: detect jumps in the
    diluted share count that look like a split and adjust earlier per-share data."""
    for i in range(len(rows) - 1, 0, -1):
        a, b = rows[i - 1].get("sharesDiluted"), rows[i].get("sharesDiluted")
        if not a or not b:
            continue
        r = b / a
        factor = None
        if r > 1.8 and abs(r - round(r)) / round(r) < 0.08:
            factor = float(round(r))
        elif r < 0.55 and abs(1 / r - round(1 / r)) / round(1 / r) < 0.08:
            factor = 1.0 / round(1 / r)
        if not factor:
            continue
        for row in rows[:i]:
            if row.get("sharesDiluted"):
                row["sharesDiluted"] *= factor
            if row.get("sharesOutstanding"):
                row["sharesOutstanding"] *= factor
            for k in ("epsBasic", "epsDiluted", "dps"):
                if row.get(k) is not None:
                    row[k] /= factor


def build_statements(facts):
    gaap = facts.get("facts", {}).get("us-gaap", {}) or facts.get("facts", {}).get("ifrs-full", {})
    series = {k: _series(gaap, k) for k in CONCEPTS}

    def periods(idx, n, min_items):
        ends = set()
        # periods are defined by flow (duration) items only; balance-sheet dates
        # exist for every quarter and would otherwise leak into the annual view
        for k in ("revenue", "netIncome", "cfo"):
            ends.update(series[k][idx].keys())
        ends = sorted(ends)
        flow_keys = [k for k in series if k not in INSTANT]
        ends = [e for e in ends if sum(1 for k in flow_keys if e in series[k][idx]) >= min_items]
        # for annual, collapse ends that are within 20 days (52/53 week years)
        dedup = []
        for e in ends:
            if dedup and (_d(e) - _d(dedup[-1])).days < 20:
                dedup[-1] = e
            else:
                dedup.append(e)
        return dedup[-n:]

    out = {}
    for idx, name, n in ((0, "annual", 10), (1, "quarterly", 16)):
        ends = periods(idx, n, 3)
        rows = []
        for e in ends:
            r = {"end": e}
            for k in CONCEPTS:
                v = series[k][idx].get(e)
                if v is None:  # tolerate a few days mismatch (52/53 week)
                    for e2, v2 in series[k][idx].items():
                        if abs((_d(e2) - _d(e)).days) <= 7:
                            v = v2
                            break
                r[k] = v
            # derived fields
            if r["grossProfit"] is None and r["revenue"] is not None and r["costOfRevenue"] is not None:
                r["grossProfit"] = r["revenue"] - r["costOfRevenue"]
            if r["totalLiabilities"] is None and r["totalAssets"] is not None and r["equityTotal"] is not None:
                r["totalLiabilities"] = r["totalAssets"] - r["equityTotal"]
            if r["cfo"] is not None and r["capex"] is not None:
                r["fcf"] = r["cfo"] - r["capex"]
            else:
                r["fcf"] = None
            r["totalDebt"] = None
            if r["longDebt"] is not None or r["shortDebt"] is not None:
                r["totalDebt"] = (r["longDebt"] or 0) + (r["shortDebt"] or 0)
            r["ebitda"] = None
            if r["operatingIncome"] is not None and r["dna"] is not None:
                r["ebitda"] = r["operatingIncome"] + r["dna"]
            r.pop("equityTotal", None)
            rows.append(r)
        out[name] = rows
    for name in ("annual", "quarterly"):
        _adjust_splits(out[name])
    shares, shares_date = _shares_dei(facts.get("facts", {}))
    out["sharesOutstanding"] = shares
    out["sharesOutstandingDate"] = shares_date
    return out


# --------------------------------------------------------------------------- ratios
def _div(a, b):
    if a is None or b in (None, 0):
        return None
    return a / b


def _avg(a, b):
    if a is None:
        return b
    if b is None:
        return a
    return (a + b) / 2


def period_ratios(rows):
    res = []
    for i, r in enumerate(rows):
        p = rows[i - 1] if i > 0 else {}
        rr = {"end": r["end"]}
        rr["grossMargin"] = _div(r["grossProfit"], r["revenue"])
        rr["operatingMargin"] = _div(r["operatingIncome"], r["revenue"])
        rr["netMargin"] = _div(r["netIncome"], r["revenue"])
        rr["fcfMargin"] = _div(r["fcf"], r["revenue"])
        rr["roe"] = _div(r["netIncome"], _avg(r["equity"], p.get("equity")))
        rr["roa"] = _div(r["netIncome"], _avg(r["totalAssets"], p.get("totalAssets")))
        invested = None
        if r["equity"] is not None:
            invested = r["equity"] + (r["totalDebt"] or 0) - (r["cash"] or 0)
        tax_rate = _div(r["incomeTax"], r["pretaxIncome"])
        if tax_rate is None or not (0 <= tax_rate <= 0.5):
            tax_rate = 0.21
        rr["roic"] = _div(r["operatingIncome"] * (1 - tax_rate) if r["operatingIncome"] is not None else None,
                          invested if invested and invested > 0 else None)
        rr["currentRatio"] = _div(r["currentAssets"], r["currentLiabilities"])
        quick = None
        if r["currentAssets"] is not None:
            quick = r["currentAssets"] - (r["inventory"] or 0)
        rr["quickRatio"] = _div(quick, r["currentLiabilities"])
        rr["debtToEquity"] = _div(r["totalDebt"], r["equity"]) if (r["equity"] or 0) > 0 else None
        rr["interestCoverage"] = _div(r["operatingIncome"], r["interestExpense"])
        rr["assetTurnover"] = _div(r["revenue"], _avg(r["totalAssets"], p.get("totalAssets")))
        rr["effectiveTaxRate"] = _div(r["incomeTax"], r["pretaxIncome"])
        rr["payoutRatio"] = _div(r["dividendsPaid"], r["netIncome"]) if (r["netIncome"] or 0) > 0 else None
        rr["revenueGrowth"] = _div((r["revenue"] or 0) - (p.get("revenue") or 0), p.get("revenue")) \
            if r["revenue"] is not None and p.get("revenue") else None
        rr["epsGrowth"] = _div((r["epsDiluted"] or 0) - (p.get("epsDiluted") or 0), abs(p.get("epsDiluted") or 0)) \
            if r["epsDiluted"] is not None and p.get("epsDiluted") else None
        rr["netIncomeGrowth"] = _div((r["netIncome"] or 0) - (p.get("netIncome") or 0), abs(p.get("netIncome") or 0)) \
            if r["netIncome"] is not None and p.get("netIncome") else None
        res.append(rr)
    return res


def ttm(quarterly):
    """Trailing twelve months from the last 4 quarters."""
    if len(quarterly) < 4:
        return None
    last4 = quarterly[-4:]
    span = (_d(last4[-1]["end"]) - _d(last4[0]["end"])).days
    if span > 300:  # gap in quarters
        return None
    flows = ["revenue", "costOfRevenue", "grossProfit", "rnd", "sga", "operatingIncome", "interestExpense",
             "pretaxIncome", "incomeTax", "netIncome", "epsBasic", "epsDiluted", "dna", "cfo", "capex", "cfi",
             "cff", "dividendsPaid", "buybacks", "sbc", "fcf", "ebitda", "dps"]
    out = {"end": last4[-1]["end"]}
    for k in flows:
        vals = [q.get(k) for q in last4]
        out[k] = sum(vals) if all(v is not None for v in vals) else None
    latest = quarterly[-1]
    for k in INSTANT | {"totalDebt"}:
        out[k] = latest.get(k)
    out["sharesDiluted"] = latest.get("sharesDiluted")
    return out


def valuation(t, price, shares):
    if not t or not price:
        return {}
    mcap = price * shares if shares else None
    ev = None
    if mcap is not None:
        ev = mcap + (t.get("totalDebt") or 0) - (t.get("cash") or 0) - (t.get("shortInvestments") or 0)
    eps = t.get("epsDiluted")
    if eps is None and t.get("netIncome") is not None and shares:
        eps = t["netIncome"] / shares
    bvps = _div(t.get("equity"), shares)
    return {
        "marketCap": mcap,
        "enterpriseValue": ev,
        "peTTM": _div(price, eps) if eps and eps > 0 else None,
        "epsTTM": eps,
        "psTTM": _div(mcap, t.get("revenue")),
        "pb": _div(price, bvps) if bvps and bvps > 0 else None,
        "bookValuePerShare": bvps,
        "pFcf": _div(mcap, t.get("fcf")) if (t.get("fcf") or 0) > 0 else None,
        "fcfYield": _div(t.get("fcf"), mcap),
        "evEbitda": _div(ev, t.get("ebitda")) if (t.get("ebitda") or 0) > 0 else None,
        "evSales": _div(ev, t.get("revenue")),
        "cashFlowPerShare": _div(t.get("cfo"), shares),
        "revenuePerShare": _div(t.get("revenue"), shares),
    }


# --------------------------------------------------------------------------- prices
def prices(ticker, rng="5y", interval="1d"):
    sym = ticker.replace(".", "-")
    url = ("https://query1.finance.yahoo.com/v8/finance/chart/%s?range=%s&interval=%s&events=div%%2Csplit"
           % (urllib.parse.quote(sym), rng, interval))
    data = fetch_json(url, 600)
    res = data["chart"]["result"][0]
    meta = res["meta"]
    ts = res.get("timestamp", []) or []
    closes = res["indicators"]["quote"][0].get("close", []) or []
    adj = (res["indicators"].get("adjclose") or [{}])[0].get("adjclose") or closes
    pts = [[t, round(c, 4)] for t, c in zip(ts, closes) if c is not None]
    q = res["indicators"]["quote"][0]
    ohlc = [[t, round(o, 4), round(h, 4), round(lo, 4), round(c, 4)]
            for t, o, h, lo, c in zip(ts, q.get("open") or [], q.get("high") or [], q.get("low") or [], closes)
            if None not in (o, h, lo, c)]
    divs = sorted(([int(d["date"]), d["amount"]] for d in (res.get("events", {}).get("dividends") or {}).values()),
                  key=lambda x: x[0])
    splits = sorted(([int(s["date"]), s.get("splitRatio", "")]
                     for s in (res.get("events", {}).get("splits") or {}).values()), key=lambda x: x[0])
    price = meta.get("regularMarketPrice")
    prev = meta.get("chartPreviousClose") or meta.get("previousClose")
    if len(pts) > 1 and rng != "1d":
        prev = pts[-2][1] if abs(pts[-1][1] - (price or 0)) < 1e-6 else pts[-1][1]
    return {
        "price": price,
        "previousClose": prev,
        "currency": meta.get("currency"),
        "exchange": meta.get("fullExchangeName") or meta.get("exchangeName"),
        "longName": meta.get("longName"),
        "fiftyTwoWeekHigh": meta.get("fiftyTwoWeekHigh"),
        "fiftyTwoWeekLow": meta.get("fiftyTwoWeekLow"),
        "volume": meta.get("regularMarketVolume"),
        "dayHigh": meta.get("regularMarketDayHigh"),
        "dayLow": meta.get("regularMarketDayLow"),
        "time": meta.get("regularMarketTime"),
        "points": pts,
        "ohlc": ohlc,
        "dividends": divs,
        "splits": splits,
        "adjFirst": adj[0] if adj else None,
    }


# --------------------------------------------------------------------------- profile / filings
WIKI_UA = "FundamentalsExplorer/1.0 (local research tool)"


def _wiki_title_by_ticker(ticker):
    q = ('SELECT ?article WHERE { ?item p:P414 ?st . ?st pq:P249 "%s" . '
         'VALUES ?ex { wd:Q13677 wd:Q82059 wd:Q1068324 } ?st ps:P414 ?ex . '
         '?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> } LIMIT 1') % ticker
    data = fetch_json("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q),
                      86400 * 7, ua=WIKI_UA)
    rows = data.get("results", {}).get("bindings", [])
    if not rows:
        return None
    return urllib.parse.unquote(rows[0]["article"]["value"].rsplit("/", 1)[-1])


def _wiki_title_by_search(name):
    clean = re.sub(r"\s*/[A-Z]{2}/?\s*$", "", name).strip()
    words = [w for w in re.findall(r"[A-Za-z0-9]+", clean.lower())
             if w not in ("inc", "corp", "co", "corporation", "company", "the", "ltd", "plc", "holdings", "group")]
    s = fetch_json("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=5&srsearch="
                   + urllib.parse.quote(clean), 86400 * 7, ua=WIKI_UA)
    for hit in s.get("query", {}).get("search", []):
        title = re.sub(r"[^a-z0-9 ]", " ", hit["title"].lower())
        if words and all(w in title for w in words[:2]):
            return hit["title"]
    return None


def wiki_summary(ticker, name):
    title = safe(lambda: _wiki_title_by_ticker(ticker)) or _wiki_title_by_search(name)
    if not title:
        return None
    summ = fetch_json("https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_")),
                      86400 * 7, ua=WIKI_UA)
    if summ.get("type") == "disambiguation":
        return None
    return {"title": summ.get("title"), "extract": summ.get("extract"),
            "url": summ.get("content_urls", {}).get("desktop", {}).get("page"),
            "thumbnail": (summ.get("thumbnail") or {}).get("source"),
            "ro": safe(lambda: _wiki_ro(summ.get("title") or title))}


def _wiki_ro(en_title):
    """Romanian Wikipedia summary for the same article, if one exists."""
    ll = fetch_json("https://en.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang=ro&format=json&titles="
                    + urllib.parse.quote(en_title), 86400 * 7, ua=WIKI_UA)
    for page in ll.get("query", {}).get("pages", {}).values():
        for link in page.get("langlinks", []):
            ro_title = link.get("*")
            if not ro_title:
                continue
            summ = fetch_json("https://ro.wikipedia.org/api/rest_v1/page/summary/"
                              + urllib.parse.quote(ro_title.replace(" ", "_")), 86400 * 7, ua=WIKI_UA)
            if summ.get("extract") and summ.get("type") != "disambiguation":
                # drop Romanian Wikipedia's "(en)[traduceți]" untranslated-link markers
                text = re.sub(r"\s*\([a-z]{2,3}\)\s*\[traduceți\]", "", summ["extract"])
                return {"title": summ.get("title"), "extract": text,
                        "url": summ.get("content_urls", {}).get("desktop", {}).get("page")}
    return None


FORM_LABELS = {
    "10-K": "Annual report", "10-Q": "Quarterly report", "8-K": "Current report (material event)",
    "DEF 14A": "Proxy statement", "4": "Insider transaction (Form 4)", "3": "Initial insider holdings (Form 3)",
    "SC 13G": "Beneficial ownership >5% (passive)", "SC 13G/A": "Beneficial ownership amendment",
    "SC 13D": "Beneficial ownership >5% (active)", "S-8": "Employee stock plan registration",
    "20-F": "Annual report (foreign issuer)", "6-K": "Foreign issuer report", "144": "Proposed sale of restricted stock",
    "10-K/A": "Annual report amendment", "10-Q/A": "Quarterly report amendment", "S-3": "Shelf registration",
    "424B2": "Prospectus", "11-K": "Employee plan annual report", "SD": "Specialized disclosure",
}


def profile_and_filings(cik):
    sub = fetch_json("https://data.sec.gov/submissions/CIK%010d.json" % cik, 3600 * 6)
    rec = sub.get("filings", {}).get("recent", {})
    filings = []
    n = len(rec.get("form", []))
    for i in range(min(n, 400)):
        acc = rec["accessionNumber"][i]
        doc = rec["primaryDocument"][i]
        url = "https://www.sec.gov/Archives/edgar/data/%d/%s/%s" % (cik, acc.replace("-", ""), doc)
        form = rec["form"][i]
        filings.append({
            "form": form, "label": FORM_LABELS.get(form, rec.get("primaryDocDescription", [""] * n)[i] or form),
            "filed": rec["filingDate"][i], "period": rec["reportDate"][i] or None, "url": url,
            "items": rec.get("items", [""] * n)[i] or "",
        })
    biz = sub.get("addresses", {}).get("business", {}) or {}
    addr = ", ".join(x for x in [biz.get("street1"), biz.get("street2"), biz.get("city"),
                                 biz.get("stateOrCountryDescription"), biz.get("zipCode")] if x)
    fy = sub.get("fiscalYearEnd") or ""
    prof = {
        "name": sub.get("name"), "cik": cik, "sic": sub.get("sic"), "industry": sub.get("sicDescription"),
        "tickers": sub.get("tickers"), "exchanges": sub.get("exchanges"),
        "fiscalYearEnd": ("%s/%s" % (fy[:2], fy[2:])) if len(fy) == 4 else fy,
        "stateOfIncorporation": sub.get("stateOfIncorporationDescription") or sub.get("stateOfIncorporation"),
        "address": addr, "phone": sub.get("phone"), "category": sub.get("category"),
        "ein": sub.get("ein"), "website": sub.get("website") or None,
        "formerNames": [f.get("name") for f in sub.get("formerNames", [])][:5],
        "secUrl": "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=%010d" % cik,
    }
    return prof, filings


def events(filings, statements, divs):
    ev = []
    periodic = [f for f in filings if f["form"] == "8-K" and "2.02" in f["items"]] or \
        [f for f in filings if f["form"] in ("10-Q", "10-K", "20-F")]
    if periodic:
        last = periodic[0]
        # estimate the next report: same quarter last year + 1 year, else last + ~91 days
        nxt = None
        try:
            ld = _d(last["filed"])
            for f in periodic[1:]:
                fd = _d(f["filed"])
                cand = fd + timedelta(days=365)
                if cand > date.today():
                    nxt = cand if nxt is None or cand < nxt else nxt
            if nxt is None:
                nxt = ld + timedelta(days=91)
        except Exception:
            nxt = None
        if nxt:
            ev.append({"date": nxt.isoformat(), "type": "Earnings report (estimated)",
                       "detail": "Estimated from last year's filing schedule", "future": nxt >= date.today()})
    for f in filings[:200]:
        if f["form"] in ("10-Q", "10-K", "20-F"):
            ev.append({"date": f["filed"], "type": "%s filed" % f["form"],
                       "detail": "Period ending %s" % (f["period"] or "?"), "url": f["url"], "future": False})
        elif f["form"] == "8-K" and "2.02" in f["items"]:
            ev.append({"date": f["filed"], "type": "Earnings release (8-K 2.02)",
                       "detail": "Results of operations", "url": f["url"], "future": False})
        elif f["form"] == "8-K" and "5.07" in f["items"]:
            ev.append({"date": f["filed"], "type": "Shareholder meeting results",
                       "detail": "8-K item 5.07", "url": f["url"], "future": False})
    for ts, amt in divs[-12:]:
        ev.append({"date": datetime.utcfromtimestamp(ts).date().isoformat(), "type": "Ex-dividend",
                   "detail": "%.4g per share" % amt, "future": False})
    if len(divs) >= 2:
        gap = divs[-1][0] - divs[-2][0]
        nxt = datetime.utcfromtimestamp(divs[-1][0] + gap).date()
        if nxt >= date.today() - timedelta(days=10):
            ev.append({"date": nxt.isoformat(), "type": "Ex-dividend (estimated)",
                       "detail": "~%.4g per share, based on prior cadence" % divs[-1][1], "future": True})
    ev.sort(key=lambda e: e["date"], reverse=True)
    return ev[:60]


def dividend_from_filings(st, ttm_row):
    """Fallback when the price feed is down: per-share dividends declared, from XBRL."""
    q = [r for r in st["quarterly"] if r.get("dps")]
    a = [r for r in st["annual"] if r.get("dps")]
    if not q and not a:
        return {"paysDividend": False}
    last = q[-1] if q else a[-1]
    ttm_dps = (ttm_row or {}).get("dps") or (a[-1]["dps"] if a else None)
    eps = (ttm_row or {}).get("epsDiluted")
    growth = None
    if len(a) >= 6 and a[-6]["dps"]:
        growth = (a[-1]["dps"] / a[-6]["dps"]) ** (1 / 5) - 1
    recent = [r for r in q if (_d(q[-1]["end"]) - _d(r["end"])).days < 360] if q else []
    return {
        "paysDividend": bool(recent) or bool(a and (date.today() - _d(a[-1]["end"])).days < 500),
        "fromFilings": True,
        "lastAmount": last["dps"], "lastExDate": None, "lastPeriodEnd": last["end"],
        "ttmAmount": ttm_dps, "frequency": len(recent) or None,
        "forwardAnnual": last["dps"] * len(recent) if recent else None,
        "yieldTTM": None, "forwardYield": None,
        "payoutRatio": _div(ttm_dps, eps) if eps and eps > 0 else None,
        "growth5y": growth,
        "byYear": [[int(fy_year(r["end"])), r["dps"]] for r in a],
        "history": [[r["end"], r["dps"]] for r in q],
    }


def fy_year(end):
    d = _d(end)
    return d.year - 1 if d.month == 1 else d.year


def dividend_summary(divs, price, ttm_row):
    if not divs:
        return {"paysDividend": False}
    now = time.time()
    last12 = [a for t, a in divs if t > now - 365 * 86400]
    by_year = {}
    for t, a in divs:
        y = datetime.utcfromtimestamp(t).year
        by_year[y] = by_year.get(y, 0) + a
    years = sorted(by_year)
    complete = [y for y in years if y < date.today().year]
    growth = None
    if len(complete) >= 6 and by_year[complete[-6]] > 0:
        growth = (by_year[complete[-1]] / by_year[complete[-6]]) ** (1 / 5) - 1
    freq = len(last12)
    annual_rate = divs[-1][1] * freq if freq else None
    eps = (ttm_row or {}).get("epsDiluted")
    return {
        "paysDividend": bool(last12),
        "lastAmount": divs[-1][1],
        "lastExDate": datetime.utcfromtimestamp(divs[-1][0]).date().isoformat(),
        "ttmAmount": sum(last12),
        "frequency": freq,
        "forwardAnnual": annual_rate,
        "yieldTTM": _div(sum(last12), price),
        "forwardYield": _div(annual_rate, price),
        "payoutRatio": _div(sum(last12), eps) if eps and eps > 0 else None,
        "growth5y": growth,
        "byYear": [[y, by_year[y]] for y in years],
        "history": [[datetime.utcfromtimestamp(t).date().isoformat(), a] for t, a in divs[-40:]],
    }


# --------------------------------------------------------------------------- company payload
PEERS = {
    "AAPL": ["MSFT", "GOOGL", "DELL", "HPQ", "SMCI"], "MSFT": ["AAPL", "GOOGL", "ORCL", "CRM", "ADBE"],
    "GOOGL": ["META", "MSFT", "AMZN", "AAPL", "SNAP"], "GOOG": ["META", "MSFT", "AMZN", "AAPL"],
    "META": ["GOOGL", "SNAP", "PINS", "RDDT", "MSFT"], "AMZN": ["WMT", "COST", "EBAY", "GOOGL", "MSFT"],
    "NVDA": ["AMD", "INTC", "AVGO", "QCOM", "MU"], "AMD": ["NVDA", "INTC", "QCOM", "AVGO", "MU"],
    "INTC": ["AMD", "NVDA", "TXN", "QCOM", "MU"], "TSLA": ["F", "GM", "RIVN", "LCID"],
    "IBM": ["ACN", "ORCL", "MSFT", "HPE", "DXC"], "ORCL": ["MSFT", "NOW", "IBM", "CRM", "ADBE"],
    "JPM": ["BAC", "WFC", "C", "GS", "MS"], "BAC": ["JPM", "WFC", "C", "USB", "PNC"],
    "WFC": ["JPM", "BAC", "C", "USB", "PNC"], "GS": ["MS", "JPM", "C", "SCHW", "BAC"],
    "KO": ["PEP", "KDP", "MNST", "CELH", "STZ"], "PEP": ["KO", "KDP", "MDLZ", "MNST", "GIS"],
    "WMT": ["COST", "TGT", "AMZN", "KR", "DG"], "COST": ["WMT", "TGT", "BJ", "KR", "AMZN"],
    "XOM": ["CVX", "COP", "OXY", "EOG", "PSX"], "CVX": ["XOM", "COP", "OXY", "EOG", "MPC"],
    "JNJ": ["PFE", "MRK", "ABBV", "LLY", "BMY"], "PFE": ["MRK", "JNJ", "BMY", "ABBV", "LLY"],
    "LLY": ["MRK", "PFE", "ABBV", "JNJ", "AMGN"], "MRK": ["PFE", "JNJ", "BMY", "ABBV", "LLY"],
    "V": ["MA", "AXP", "PYPL", "COF", "FI"], "MA": ["V", "AXP", "PYPL", "COF", "FI"],
    "DIS": ["NFLX", "CMCSA", "WBD", "PARA", "FOXA"], "NFLX": ["DIS", "WBD", "ROKU", "CMCSA"],
    "MCD": ["YUM", "SBUX", "CMG", "QSR", "DPZ"], "SBUX": ["MCD", "CMG", "YUM", "DPZ", "QSR"],
    "NKE": ["LULU", "DECK", "UAA", "SKX", "VFC"], "HD": ["LOW", "FND", "TSCO", "WMT", "TGT"],
    "LOW": ["HD", "FND", "TSCO", "WMT", "TGT"], "BA": ["LMT", "RTX", "GD", "NOC", "GE"],
    "CRM": ["MSFT", "ORCL", "NOW", "ADBE", "WDAY"], "ADBE": ["MSFT", "CRM", "INTU", "ORCL", "NOW"],
    "AVGO": ["NVDA", "QCOM", "TXN", "MRVL", "AMD"], "QCOM": ["AVGO", "NVDA", "TXN", "AMD", "INTC"],
    "T": ["VZ", "TMUS", "CMCSA", "CHTR"], "VZ": ["T", "TMUS", "CMCSA", "CHTR"],
    "PG": ["CL", "KMB", "CHD", "CLX", "KVUE"], "UNH": ["ELV", "CI", "CVS", "HUM", "CNC"],
}


def company(ticker):
    ticker = ticker.upper().strip()
    tm = ticker_map()
    row = tm.get(ticker) or tm.get(ticker.replace(".", "-")) or tm.get(ticker.replace("-", "."))
    if not row:
        raise KeyError("Unknown US-listed ticker: %s" % ticker)
    cik = row["cik"]
    with ThreadPoolExecutor(max_workers=4) as ex:
        f_facts = ex.submit(fetch_json, "https://data.sec.gov/api/xbrl/companyfacts/CIK%010d.json" % cik, 3600 * 12)
        f_prof = ex.submit(profile_and_filings, cik)
        f_px = ex.submit(safe, lambda: prices(ticker, "10y", "1d"), None)
        f_wiki = ex.submit(safe, lambda: wiki_summary(ticker, row["name"]), None)
        facts = safe(f_facts.result, {"facts": {}})
        prof, filings = f_prof.result()
        px = f_px.result()
        wiki = f_wiki.result()
    st = build_statements(facts)
    data_note = None
    if not st["annual"] and not st["quarterly"]:
        data_note = ("No US-GAAP, USD-denominated financial statements found in SEC filings for %s "
                     "(foreign filers reporting in other currencies or under IFRS aren't covered)." % ticker)
    t = ttm(st["quarterly"])
    if t is None and st["annual"]:
        t = dict(st["annual"][-1])
        t["_fromAnnual"] = True
    shares = st.get("sharesOutstanding") or (t or {}).get("sharesOutstanding") or (t or {}).get("sharesDiluted")
    price = px["price"] if px else None
    val = valuation(t, price, shares)
    divs = px["dividends"] if px else []
    if px:
        # keep ~5y of daily points + weekly older to bound payload
        pts = px["points"]
        cutoff = time.time() - 5 * 365 * 86400
        older = [p for p in pts if p[0] < cutoff][::5]
        px["points"] = older + [p for p in pts if p[0] >= cutoff]
    ttm_ratios = {}
    if t:
        prev = [r for r in st["annual"] if (_d(t["end"]) - _d(r["end"])).days >= 300]
        ttm_ratios = period_ratios([prev[-1] if prev else t, t])[-1]
    return {
        "ticker": ticker,
        "profile": prof,
        "description": wiki,
        "quote": {k: v for k, v in (px or {}).items() if k not in ("dividends",)},
        "statements": {"annual": st["annual"], "quarterly": st["quarterly"]},
        "ratios": {"annual": period_ratios(st["annual"]), "quarterly": period_ratios(st["quarterly"]),
                   "ttm": ttm_ratios},
        "ttm": t,
        "sharesOutstanding": shares,
        "sharesOutstandingDate": st.get("sharesOutstandingDate"),
        "valuation": val,
        "dividends": dividend_summary(divs, price, t) if divs else dividend_from_filings(st, t),
        "filings": filings[:150],
        "events": events(filings, st, divs),
        "peers": PEERS.get(ticker, []),
        "dataNote": data_note,
        "asOf": datetime.utcnow().isoformat() + "Z",
    }


def peer_summary(ticker):
    """Smaller payload for comparisons."""
    c = company(ticker)
    if c.get("dataNote"):
        raise KeyError("No USD financials")
    a = c["ratios"]["annual"]
    last = a[-1] if a else {}
    t = c["ttm"] or {}
    return {
        "ticker": c["ticker"], "name": c["profile"]["name"], "industry": c["profile"]["industry"],
        "price": c["quote"].get("price"), "currency": c["quote"].get("currency"),
        "valuation": c["valuation"],
        "ttm": {k: t.get(k) for k in ("revenue", "netIncome", "fcf", "ebitda", "epsDiluted")},
        "ratios": c["ratios"]["ttm"] or last,
        "lastAnnual": last,
        "dividendYield": c["dividends"].get("yieldTTM"),
        "history": [{"end": r["end"], "revenue": r["revenue"], "netIncome": r["netIncome"],
                     "epsDiluted": r["epsDiluted"], "fcf": r["fcf"]} for r in c["statements"]["annual"]],
        "ratioHistory": c["ratios"]["annual"],
    }


# --------------------------------------------------------------------------- HTTP
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=STATIC, **kw)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.log_date_time_string(), fmt % args))

    def _json(self, obj, code=200):
        body = json.dumps(obj, allow_nan=False, default=str).encode()
        gz = "gzip" in (self.headers.get("Accept-Encoding") or "")
        if gz:
            body = gzip.compress(body)
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        # let a CDN (Vercel) cache good answers for 10 min; that also spares the data sources
        self.send_header("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600" if code == 200 else "no-store")
        if gz:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(u.query)
        try:
            if u.path == "/api/search":
                return self._json(search(qs.get("q", [""])[0]))
            m = re.match(r"^/api/company/([A-Za-z0-9.\-]{1,12})$", u.path)
            if m:
                return self._json(clean_nan(company(m.group(1))))
            m = re.match(r"^/api/peer/([A-Za-z0-9.\-]{1,12})$", u.path)
            if m:
                return self._json(clean_nan(peer_summary(m.group(1))))
            m = re.match(r"^/api/prices/([A-Za-z0-9.\-]{1,12})$", u.path)
            if m:
                rng = qs.get("range", ["1y"])[0]
                interval = {"1d": "5m", "5d": "30m", "1mo": "1d", "6mo": "1d", "ytd": "1d", "1y": "1d",
                            "5y": "1wk", "10y": "1wk", "max": "1mo"}.get(rng, "1d")
                return self._json(clean_nan(prices(m.group(1).upper(), rng, interval)))
        except KeyError as exc:
            return self._json({"error": str(exc).strip("'\"")}, 404)
        except Exception as exc:  # noqa
            sys.stderr.write("error: %r\n" % exc)
            return self._json({"error": "Data source error: %s" % exc}, 502)
        if u.path.startswith("/api/"):
            return self._json({"error": "not found"}, 404)
        return super().do_GET()


def clean_nan(o):
    if isinstance(o, float):
        return None if o != o or o in (float("inf"), float("-inf")) else o
    if isinstance(o, dict):
        return {k: clean_nan(v) for k, v in o.items()}
    if isinstance(o, list):
        return [clean_nan(v) for v in o]
    return o


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")  # hosting platforms set HOST=0.0.0.0
    srv = ThreadingHTTPServer((host, PORT), Handler)
    print("Fundamentals Explorer running at http://localhost:%d" % PORT, flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
