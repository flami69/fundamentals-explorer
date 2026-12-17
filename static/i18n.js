/* Translations: English is the source language; RO maps English text -> Romanian.
   t("text", a, b) also fills {0}, {1} placeholders. */
(function () {
  const RO = {
    // shell
    "Fundamentals Explorer": "Explorator Fundamentale",
    "Search ticker or company…": "Caută simbol sau companie…",
    "Loading…": "Se încarcă…",
    "FOOTER": "Date: SEC EDGAR (situații financiare, rapoarte, profil), Yahoo Finance (prețuri, dividende), Wikipedia (descrieri). Indicatorii sunt calculați din rapoartele publicate. Doar pentru cercetare. Nu reprezintă consultanță de investiții.",
    "No matches": "Niciun rezultat",
    "No data": "Nu există date",
    "Open": "Deschide",
    "Loading {0} fundamentals from SEC EDGAR…": "Se încarcă datele fundamentale pentru {0} din SEC EDGAR…",
    "Latest filing period: {0}": "Ultima perioadă raportată: {0}",
    "Request failed": "Cererea a eșuat",
    "Bad response": "Răspuns invalid",

    // tabs
    "Overview": "Prezentare generală", "Company Profile": "Profilul companiei", "Key Ratios": "Indicatori cheie",
    "Financials": "Situații financiare", "Dividends": "Dividende", "Ownership": "Acționariat",
    "Industry Comparison": "Comparație cu industria", "Historical Trends": "Tendințe istorice",
    "News & Reports": "Știri și rapoarte", "Calendar": "Calendar",

    // quote bar
    "price feed unavailable right now": "prețurile nu sunt disponibile momentan",
    "Market Cap": "Capitalizare", "P/E (TTM)": "P/E (12 luni)", "EPS (TTM)": "EPS (12 luni)",
    "Div. Yield": "Randament div.", "52W Range": "Interval 52 săpt.", "Volume": "Volum",

    // ratio groups & metrics
    "Valuation": "Evaluare", "Profitability": "Profitabilitate", "Growth (YoY)": "Creștere (an/an)",
    "Financial Health": "Sănătate financiară", "Efficiency": "Eficiență", "Per Share": "Pe acțiune",
    "Price / Sales": "Preț / Vânzări", "Price / Book": "Preț / Valoare contabilă",
    "Price / Free Cash Flow": "Preț / Flux de numerar liber", "EV / Sales": "EV / Vânzări",
    "Free Cash Flow Yield": "Randamentul fluxului de numerar liber", "Dividend Yield (TTM)": "Randament dividend (12 luni)",
    "Gross Margin": "Marja brută", "Operating Margin": "Marja operațională", "Net Margin": "Marja netă",
    "Free Cash Flow Margin": "Marja fluxului de numerar liber",
    "Return on Equity": "Rentabilitatea capitalurilor proprii", "Return on Assets": "Rentabilitatea activelor",
    "Return on Invested Capital": "Rentabilitatea capitalului investit",
    "Revenue Growth": "Creșterea veniturilor", "EPS Growth": "Creșterea EPS", "Net Income Growth": "Creșterea profitului net",
    "Current Ratio": "Lichiditate curentă", "Quick Ratio": "Lichiditate imediată", "Debt / Equity": "Datorii / Capitaluri proprii",
    "Interest Coverage": "Acoperirea dobânzilor", "Asset Turnover": "Rotația activelor",
    "Effective Tax Rate": "Cota efectivă de impozitare", "Payout Ratio": "Rata de distribuire",
    "EPS (TTM, diluted)": "EPS (12 luni, diluat)", "Book Value / Share": "Valoare contabilă / acțiune",
    "Operating Cash Flow / Share": "Flux de numerar operațional / acțiune", "Revenue / Share": "Venituri / acțiune",

    // statements
    "Total Revenue": "Venituri totale", "Cost of Revenue": "Costul vânzărilor", "Gross Profit": "Profit brut",
    "Research & Development": "Cercetare și dezvoltare", "Selling, General & Administrative": "Cheltuieli de vânzare, generale și administrative",
    "Operating Income": "Profit operațional", "Interest Expense": "Cheltuieli cu dobânzile", "Income Before Tax": "Profit înainte de impozitare",
    "Income Tax Expense": "Impozit pe profit", "Net Income": "Profit net", "Depreciation & Amortization": "Depreciere și amortizare",
    "EPS — Basic": "EPS — de bază", "EPS — Diluted": "EPS — diluat", "Diluted Weighted Avg. Shares": "Nr. mediu ponderat de acțiuni diluate",
    "Assets": "Active", "Cash & Equivalents": "Numerar și echivalente", "Short-Term Investments": "Investiții pe termen scurt",
    "Accounts Receivable": "Creanțe comerciale", "Inventory": "Stocuri", "Total Current Assets": "Total active curente",
    "Property, Plant & Equipment (net)": "Imobilizări corporale (net)", "Goodwill": "Fond comercial", "Total Assets": "Total active",
    "Liabilities": "Datorii", "Accounts Payable": "Datorii comerciale", "Short-Term Debt": "Datorii financiare pe termen scurt",
    "Total Current Liabilities": "Total datorii curente", "Long-Term Debt": "Datorii financiare pe termen lung",
    "Total Debt": "Datorii financiare totale", "Total Liabilities": "Total datorii", "Equity": "Capitaluri proprii",
    "Shareholders' Equity": "Capitaluri proprii", "Shares Outstanding": "Acțiuni în circulație",
    "Cash from Operations": "Numerar din activități operaționale", "Stock-Based Compensation": "Remunerare în acțiuni",
    "Capital Expenditures": "Investiții de capital (capex)", "Free Cash Flow": "Flux de numerar liber",
    "Cash from Investing": "Numerar din activități de investiții", "Dividends Paid": "Dividende plătite",
    "Share Repurchases": "Răscumpărări de acțiuni", "Cash from Financing": "Numerar din activități de finanțare",

    // overview
    "Industry": "Industrie", "Exchange": "Bursă", "Fiscal Year End": "Sfârșitul anului fiscal",
    "{0} is classified under SIC {1} ({2}).": "{0} este clasificată la codul SIC {1} ({2}).",
    "Price": "Preț", "Peer med.": "Mediană conc.", "Revenue & Net Income": "Venituri și profit net", "Revenue": "Venituri",
    "Enterprise Value": "Valoarea întreprinderii", "P/Book": "P/Val. contabilă", "FCF Yield": "Randament FCF",
    "Valuation needs a live price; the price feed is unavailable right now.": "Evaluarea necesită prețul curent; prețurile nu sunt disponibile momentan.",
    "Last declared (quarter end)": "Ultimul declarat (sfârșit de trimestru)", "Last ex-date": "Ultima dată ex-dividend",
    "Last amount": "Ultima sumă", "Yield (TTM)": "Randament (12 luni)", "Dividend TTM": "Dividend 12 luni",
    "No dividend paid in the last 12 months.": "Niciun dividend plătit în ultimele 12 luni.",
    "No dividend history found.": "Nu s-a găsit istoric de dividende.",
    "Profitability (TTM)": "Profitabilitate (12 luni)", "Gross margin": "Marja brută", "Operating": "Operațională",
    "Net margin": "Marja netă", "Revenue (TTM)": "Venituri (12 luni)", "Net income (TTM)": "Profit net (12 luni)",
    "Free cash flow (TTM)": "Flux de numerar liber (12 luni)", "Calendar Events": "Evenimente din calendar",
    "No events": "Niciun eveniment", "Competitors": "Concurenți", "loading…": "se încarcă…", "unavailable": "indisponibil",
    "Ticker": "Simbol", "Mkt Cap": "Capitaliz.", "No peers set. Add some in {0}.": "Niciun concurent setat. Adaugă în {0}.",
    "Bar: {0} · marker: peer median": "Bară: {0} · marcaj: mediana concurenților",
    "No peers configured — add some under Industry Comparison.": "Niciun concurent configurat — adaugă în Comparație cu industria.",
    "Peers": "Concurenți", "loading {0}…": "se încarcă {0}…", "upcoming": "urmează", "Items {0}": "Puncte {0}",
    "Price history unavailable (the price feed refused the request). Fundamentals below are unaffected.":
      "Istoricul prețurilor nu este disponibil (sursa de prețuri a refuzat cererea). Datele fundamentale nu sunt afectate.",
    "{0} over period": "{0} în perioada selectată",
    "1M": "1L", "6M": "6L", "YTD": "An curent", "1Y": "1A", "5Y": "5A", "10Y": "10A",

    // profile
    "About": "Despre", "No description available.": "Nicio descriere disponibilă.", "Source": "Sursă",
    "Description available in English only.": "Descriere disponibilă doar în engleză.",
    "Company Information": "Informații despre companie", "Legal name": "Denumire legală", "Tickers": "Simboluri",
    "Exchanges": "Burse", "Industry (SIC)": "Industrie (SIC)", "Incorporated in": "Înregistrată în",
    "Fiscal year end": "Sfârșitul anului fiscal", "Filer category": "Categorie emitent", "Employer ID (EIN)": "Cod fiscal (EIN)",
    "Address": "Adresă", "Phone": "Telefon", "Website": "Site web", "SEC filings": "Rapoarte SEC",
    "EDGAR company page": "Pagina companiei pe EDGAR", "Former names": "Denumiri anterioare",
    "At a Glance (TTM)": "Pe scurt (12 luni)", "Shares Out.": "Acțiuni în circ.", "EPS (diluted)": "EPS (diluat)",
    "Large accelerated filer": "Emitent mare (large accelerated filer)", "Accelerated filer": "Emitent accelerat",
    "Non-accelerated filer": "Emitent neaccelerat",

    // ratios tab
    "Current = TTM / live price · colour = better or worse than peer median":
      "Curent = ultimele 12 luni / preț curent · culoare = mai bun sau mai slab decât mediana concurenților",
    "Metric": "Indicator", "{0} (Current)": "{0} (curent)", "Peer Median": "Mediana concurenților",
    "Trend ({0}–{1})": "Tendință ({0}–{1})", "Last FY": "Ultimul an fiscal", "5Y ago": "Acum 5 ani",

    // financials
    "USD millions": "Milioane USD", "YoY": "An/an", "Income Statement": "Contul de profit și pierdere",
    "Balance Sheet": "Bilanț", "Cash Flow": "Fluxuri de numerar", "Annual": "Anual", "Quarterly": "Trimestrial",
    "Click a row to chart it · source: SEC XBRL filings": "Apasă pe un rând pentru grafic · sursa: rapoarte SEC XBRL",
    " · Q4 and some quarters derived from year-to-date totals": " · T4 și unele trimestre sunt calculate din totalurile cumulate",

    // dividends
    "{0} has no dividend history in the available data": "{0} nu are istoric de dividende în datele disponibile",
    " (the price & dividend feed is unavailable right now)": " (sursa de prețuri și dividende nu este disponibilă momentan)",
    "Semi-annual": "Semestrial", "Monthly": "Lunar", "{0}× / year": "{0}× / an", "Summary": "Rezumat",
    "Forward Yield": "Randament estimat", "Annual Dividend (fwd)": "Dividend anual (estimat)", "Dividends TTM": "Dividende 12 luni",
    "5Y Growth (CAGR)": "Creștere 5 ani (CAGR)", "Frequency": "Frecvență", "Last Declared": "Ultimul declarat",
    "quarter ending {0}": "trimestrul încheiat la {0}", "Last Ex-Date": "Ultima dată ex-dividend", "{0} / share": "{0} / acțiune",
    "Price feed unavailable: showing dividends declared per share from SEC filings. Yields and ex-dates need the price feed.":
      "Prețurile nu sunt disponibile: se afișează dividendele declarate pe acțiune din rapoartele SEC. Randamentele și datele ex-dividend necesită sursa de prețuri.",
    "Dividends per Share by Year": "Dividende pe acțiune, pe ani", "Dividends / share": "Dividende / acțiune",
    "By fiscal year, as declared in annual reports.": "Pe an fiscal, conform rapoartelor anuale.",
    "Current year is partial.": "Anul curent este incomplet.", "Payment History": "Istoricul plăților",
    "Quarter ending": "Trimestrul încheiat la", "Ex-date": "Data ex-dividend", "Amount": "Sumă", "Change": "Variație",
    "Dividend Coverage": "Acoperirea dividendelor", "Free cash flow": "Flux de numerar liber", "Net income": "Profit net",
    "Dividends paid": "Dividende plătite",

    // ownership
    "Share Structure": "Structura acțiunilor", "as of {0}": "la {0}", "Buybacks (TTM)": "Răscumpărări (12 luni)",
    "Stock Comp. (TTM)": "Remunerare în acțiuni (12 luni)", "Dividends Paid (TTM)": "Dividende plătite (12 luni)",
    "Diluted Share Change": "Variația acțiunilor diluate", "Diluted Shares Outstanding": "Acțiuni diluate în circulație",
    "Diluted shares": "Acțiuni diluate", "Shareholder Returns vs Dilution": "Randamentul pentru acționari vs. diluare",
    "Buybacks": "Răscumpărări", "Stock-based comp.": "Remunerare în acțiuni",
    "Insider & Major Holder Filings": "Rapoarte ale persoanelor din interior și ale acționarilor majori",
    "{0} insider transaction reports (Form 4) and {1} proposed sales (Form 144) in the last 90 days.":
      "{0} rapoarte de tranzacții ale persoanelor din interior (Form 4) și {1} vânzări propuse (Form 144) în ultimele 90 de zile.",
    "No recent insider or 5%-holder filings.": "Niciun raport recent al persoanelor din interior sau al acționarilor de peste 5%.",
    "Institutional (13F) holder tables aren't in the free SEC company feed, so they're not shown here.":
      "Deținerile instituționale (13F) nu sunt incluse în datele gratuite SEC, așa că nu apar aici.",

    // compare
    "Median": "Mediană", "Company": "Companie", "Remove": "Elimină", "none": "niciunul", "Add ticker…": "Adaugă simbol…",
    "Add": "Adaugă", "Restore default peer list": "Revino la lista implicită de concurenți", "Reset": "Resetează",
    "Best value in each row is green · click a row to chart it": "Cea mai bună valoare din fiecare rând este verde · apasă pe un rând pentru grafic",
    "No USD financials": "Fără situații financiare în USD",

    // trends
    "Operating Cash Flow": "Flux de numerar operațional", "Cash": "Numerar", "Diluted Shares": "Acțiuni diluate",
    "Pick one or more metrics above.": "Alege unul sau mai mulți indicatori de mai sus.",
    "Mixed units: dashed series use a different unit but share the same axis; chart them separately for an accurate scale.":
      "Unități diferite: seriile punctate au altă unitate, dar folosesc aceeași axă; afișează-le separat pentru o scară corectă.",
    "Price History": "Istoricul prețului", "Line": "Linie", "Candles": "Lumânări",
    "Opening": "Deschidere", "High": "Maxim", "Low": "Minim", "Closing": "Închidere", "Week of {0}": "Săptămâna din {0}",
    "Daily candles": "lumânări zilnice", "Weekly candles": "lumânări săptămânale", "Monthly candles": "lumânări lunare", "Fundamental Trends": "Tendințe fundamentale",

    // reports
    "All": "Toate", "Annual & Quarterly": "Anuale și trimestriale", "Current Reports (8-K)": "Rapoarte curente (8-K)",
    "Proxy": "Adunări (proxy)", "Insider": "Persoane din interior", "5% Holders": "Acționari peste 5%", "Filter…": "Filtrează…",
    "All filings on SEC EDGAR ↗": "Toate rapoartele pe SEC EDGAR ↗", "SEC Filings": "Rapoarte SEC", "{0} shown": "{0} afișate",
    "No filings match.": "Niciun raport găsit.", "Earnings Releases": "Comunicate de rezultate",
    "Results of operations (8-K 2.02)": "Rezultatele activității (8-K 2.02)", "None found.": "Niciunul găsit.", "Background": "Context",

    // calendar
    "Upcoming": "Urmează", "No upcoming events found.": "Niciun eveniment viitor găsit.",
    "Upcoming dates are estimates based on the company's past filing and dividend schedule, not confirmed by the company.":
      "Datele viitoare sunt estimări pe baza calendarului anterior de raportare și dividende, neconfirmate de companie.",
    "Past Events": "Evenimente trecute",

    // texts that come from the server (filing labels, events)
    "Annual report": "Raport anual", "Quarterly report": "Raport trimestrial",
    "Current report (material event)": "Raport curent (eveniment important)", "Proxy statement": "Convocare adunare (proxy)",
    "Insider transaction (Form 4)": "Tranzacție persoană din interior (Form 4)",
    "Initial insider holdings (Form 3)": "Dețineri inițiale persoană din interior (Form 3)",
    "Beneficial ownership >5% (passive)": "Deținere peste 5% (pasivă)", "Beneficial ownership amendment": "Modificare deținere peste 5%",
    "Beneficial ownership >5% (active)": "Deținere peste 5% (activă)",
    "Employee stock plan registration": "Înregistrare plan de acțiuni pentru angajați",
    "Annual report (foreign issuer)": "Raport anual (emitent străin)", "Foreign issuer report": "Raport emitent străin",
    "Proposed sale of restricted stock": "Vânzare propusă de acțiuni restricționate",
    "Annual report amendment": "Modificare raport anual", "Quarterly report amendment": "Modificare raport trimestrial",
    "Shelf registration": "Înregistrare de emisiune (shelf)", "Prospectus": "Prospect",
    "Employee plan annual report": "Raport anual al planului pentru angajați", "Specialized disclosure": "Raportare specială",
    "Earnings report (estimated)": "Raport de rezultate (estimat)",
    "Estimated from last year's filing schedule": "Estimat după calendarul de raportare de anul trecut",
    "Earnings release (8-K 2.02)": "Comunicat de rezultate (8-K 2.02)", "Results of operations": "Rezultatele activității",
    "Shareholder meeting results": "Rezultatele adunării acționarilor", "8-K item 5.07": "8-K punctul 5.07",
    "Ex-dividend (estimated)": "Ex-dividend (estimat)",
  };

  // server texts with values in them
  const RO_PATTERNS = [
    [/^(\S+) filed$/, "$1 depus"],
    [/^Period ending (.+)$/, "Perioada încheiată la $1"],
    [/^~(.+) per share, based on prior cadence$/, "~$1 pe acțiune, pe baza frecvenței anterioare"],
    [/^(.+) per share$/, "$1 pe acțiune"],
    [/^Unknown US-listed ticker: (.+)$/, "Simbol necunoscut pe bursele din SUA: $1"],
    [/^Data source error: (.+)$/, "Eroare la sursa de date: $1"],
    [/^No US-GAAP, USD-denominated financial statements found in SEC filings for (\S+) .*$/,
      "Nu s-au găsit situații financiare US-GAAP în USD în rapoartele SEC pentru $1 (emitenții străini care raportează în alte monede sau după IFRS nu sunt acoperiți)."],
  ];

  const saved = localStorage.getItem("lang");
  let lang = saved || ((navigator.language || "").toLowerCase().startsWith("ro") ? "ro" : "en");

  function t(s, ...args) {
    let out = s;
    if (lang === "ro" && s != null) {
      if (Object.prototype.hasOwnProperty.call(RO, s)) out = RO[s];
      else for (const [re, rep] of RO_PATTERNS) if (re.test(s)) { out = s.replace(re, rep); break; }
    }
    return args.length ? String(out).replace(/\{(\d+)\}/g, (_, i) => args[+i]) : out;
  }
  const EN_FOOTER = document.querySelector("[data-i18n=FOOTER]")?.textContent.trim();

  window.I18N = {
    t,
    get lang() { return lang; },
    get locale() { return lang === "ro" ? "ro-RO" : "en-US"; },
    set(l) { lang = l; localStorage.setItem("lang", l); },
    applyStatic() {
      document.documentElement.lang = lang;
      document.querySelectorAll("[data-i18n]").forEach(el => {
        const k = el.dataset.i18n;
        el.textContent = k === "FOOTER" ? (lang === "ro" ? RO.FOOTER : EN_FOOTER) : t(k);
      });
      document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
      document.querySelectorAll("#lang button").forEach(b => b.classList.toggle("on", b.dataset.lang === lang));
      window.FE_LOCALE = this.locale;
      window.FE_T = t;
    },
  };
})();
