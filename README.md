# Fundamentals Explorer

A local, browser-based fundamentals research tool modeled on the module layout of a brokerage
"fundamentals explorer": overview dashboard, company profile, key ratios vs peers, financial
statements, dividends, ownership, industry comparison, historical trends, filings and calendar.

## Run

```bash
cd fundamentals-explorer
python3 server.py
```

Then open http://localhost:8790 (or `http://localhost:8790/#/MSFT/overview` for a specific ticker).
No dependencies: Python 3.9+ standard library only. Press `/` to jump to the search box.

## Tabs

| Tab | What it shows | Source |
|---|---|---|
| Overview | Description, price, key ratios vs peer median, revenue/net income, valuation, dividends, profitability, events, filings, competitors | all |
| Company Profile | Description, legal/registration info, address, at-a-glance TTM figures | SEC, Wikipedia |
| Key Ratios | ~30 ratios (valuation, profitability, growth, health, efficiency, per-share) with 10-year trend sparklines and peer median | computed |
| Financials | Income statement, balance sheet, cash flow, annual (10y) and quarterly (16q), click a row to chart it | SEC XBRL |
| Dividends | Yield, payout, growth, per-year chart, payment history, coverage vs FCF/net income | Yahoo, SEC fallback |
| Ownership | Shares outstanding, buybacks vs dividends vs stock comp., insider (Form 3/4/144) and 5%-holder filings | SEC |
| Industry Comparison | Side-by-side ratios for the company and editable peers (saved in your browser) | computed |
| Historical Trends | Price history and any mix of fundamental metrics, annual or quarterly | SEC, Yahoo |
| News & Reports | Filterable list of SEC filings, earnings releases (8-K item 2.02) | SEC |
| Calendar | Estimated next earnings / ex-dividend dates, past filings and events | SEC, Yahoo |

## Data and limits

- **Financial statements** come from SEC EDGAR XBRL "company facts" (US-listed companies that file
  US-GAAP in USD). Quarterly values that companies only report year-to-date (common for cash flow, and
  fiscal Q4) are derived by subtraction. Older per-share data is adjusted for stock splits.
- **Prices and dividends** come from Yahoo Finance's public chart endpoint. If it rate-limits the
  server (HTTP 429), the app keeps working: price-based fields show "—" and dividends fall back to the
  per-share amounts declared in SEC filings. The server waits 5 minutes before retrying Yahoo.
- **Not included**: analyst ratings and forecasts, ESG scores, securities-lending data, institutional
  (13F) holder tables and investment themes. These come from licensed providers and have no free source.
- Foreign filers reporting in other currencies or under IFRS (e.g. SONY, TM) show no statements.
- SEC asks API users to identify themselves. Set `SEC_USER_AGENT="Your Name your@email"` before
  starting the server to do so. Responses are cached in `.cache/`.

For research only. Not investment advice.

## Deploy online (Render, free)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/flami69/fundamentals-explorer)

The repo includes `render.yaml`. On https://render.com: **New → Blueprint**, pick this GitHub repo and
confirm. Render installs nothing extra (standard library only) and starts `python3 server.py`.
Optionally set `SEC_USER_AGENT` to `"Your Name your@email"` in the service's Environment settings.
Free instances sleep after ~15 minutes idle, so the first visit after a pause takes ~30–60 seconds.
