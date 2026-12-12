// Dashboard shell: the side menu, the page title, the stat tiles and the market finder.
// The answer card itself is drawn by app.js; this file only decides which view is showing.
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = (d) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    phone: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.900.7 2.800a2 2 0 0 1-.5 2.100L8 9.900a16 16 0 0 0 6 6l1.300-1.300a2 2 0 0 1 2.100-.400c.900.300 1.800.600 2.800.700A2 2 0 0 1 22 16.900z"/></svg>',
    mail: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>',
    tent: svg('<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>'),
    users: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
    cal: svg('<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>'),
    shield: svg('<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>'),
    file: svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>'),
    clock: svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
    list: svg('<path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/>'),
    pin: svg('<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>'),
    phone: svg('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>'),
    arrow: svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>')
  };
  // One calm loading line: a spinner, a sentence that fades to the next, and a thin moving bar
  window.loaderHtml = (text) => `<div class="loader" role="status"><span class="spin" aria-hidden="true"></span><span class="loader-text">${esc(text)}</span><span class="loader-bar" aria-hidden="true"><i></i></span></div>`;
  window.loaderSay = (root, text) => { const t = root.querySelector(".loader-text"); if (!t) return; t.classList.add("out"); setTimeout(() => { t.textContent = text; t.classList.remove("out"); }, 220); };
  const VIEWS = {
    vendors: { title: "Vendor Directory", sub: "Browse farms, bakers and food makers that sell at farmers markets in an area, so you can invite them to yours.", btn: "Search vendors", label: "Area", start: "Orange County" },
    saved: { title: "My Checklists", sub: "Saved on this computer. Tick each step off as you get it done." },
    directory: { title: "Operator Directory", sub: "Browse operators, or search their markets by city or by operator. Open any operator to see all its markets.", btn: "Search operators", label: "Area", start: "Southern California" },
    company: { title: "Operator Directory", sub: "Browse operators, or search their markets by city or by operator. See each market, its day and hours, and how to apply.", btn: "Search markets", label: "Market operator", list: "companyList", start: "Farm Habit" },
    find: { title: "Operator Directory", sub: "Browse operators, or search their markets by city or by operator. See each market, its day and hours, and how to apply.", btn: "Search markets", label: "City or county", list: "cityList", start: "Irvine" },
    sell: { title: "Apply For A Market", sub: "Pick a city or a market. See the permits and paperwork a vendor needs, and who to apply to.", btn: "Show requirements", label: "City or market", list: "cityList", start: "Irvine" },
    open: { title: "Open A New Market", sub: "Type the city where you want to open. We find what the city, the county and the state each require, in one checklist.", btn: "Build my checklist", label: "Where do you want to open?", start: "Irvine" },
    county: { title: "County requirements", sub: "Pick a county. See the health permit, certification and fees it requires from a market operator.", btn: "Show requirements", label: "County", start: "Orange County" },
    askop: { title: "Ask a question", sub: "Ask anything about opening or running a market. You get a checklist with its sources, or the right office to call." },
    ask: { title: "Ask a question", sub: "Ask anything about selling at a market. You get a checklist with its sources, or the right office to call." }
  };
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const state = { view: "company", data: {}, answer: {}, day: "All", value: {}, shown: {}, starOnly: {} };
  const dirView = (v) => v === "directory" || v === "vendors";
  const listView = () => state.view === "find" || state.view === "company" || dirView(state.view) || state.view === "saved";

  function tiles(list) {
    $("#stats").innerHTML = list.map((t) => `<article class="stat"><div><p class="stat-label">${esc(t.label)}</p><p class="stat-num">${esc(t.value)}</p><p class="stat-sub">${esc(t.sub)}</p></div><span class="stat-ic">${t.icon}</span></article>`).join("");
  }
  function stats() {
    if (state.view === "saved") {
      const l = loadLists(), all = l.flatMap((c) => c.items), done = all.filter((x) => x.done).length;
      return tiles([
        { label: "Checklists", value: l.length, sub: "Saved on this computer", icon: IC.list },
        { label: "Steps", value: all.length, sub: "Across all checklists", icon: IC.file },
        { label: "Done", value: done, sub: "Ticked off", icon: IC.shield },
        { label: "Left to do", value: all.length - done, sub: all.length && done === all.length ? "All done" : "Still open", icon: IC.clock || IC.list }
      ]);
    }
    if (dirView(state.view)) {
      const d = state.data[state.view], o = d ? d.operators : [], noun = state.view === "vendors" ? "Vendors" : "Operators";
      return tiles([
        { label: noun + " found", value: d ? o.length : "–", sub: d ? `in ${d.place}` : "Pick an area to start", icon: IC.users },
        { label: "With a website", value: d ? o.filter((x) => x.website).length : "–", sub: "Where vendors apply", icon: IC.file },
        { label: "Pages checked", value: d ? d.work.read : "–", sub: "Found by Tavily", icon: IC.list },
        { label: "Search", value: d ? (d.streaming ? "Running" : "Done") : "–", sub: d && !d.streaming && d.tookMs ? `Finished in ${(d.tookMs / 1000).toFixed(0)}s` : "Results appear as found", icon: IC.shield }
      ]);
    }
    if (listView()) {
      const d = state.data[state.view], m = d ? d.markets : [];
      const days = new Set(m.map((x) => dayKey(x.day)).filter(Boolean));
      const cities = new Set(m.map((x) => x.city).filter(Boolean));
      const co = state.view === "company";
      return tiles([
        { label: "Markets found", value: d ? m.length : "–", sub: d ? (co ? `run by ${d.place}` : `in ${d.place}`) : "Pick one to start", icon: IC.tent },
        co ? { label: "Cities", value: d ? cities.size : "–", sub: d && cities.size ? [...cities].slice(0, 3).join(" · ") : "Where the markets are", icon: IC.pin }
           : { label: "Contacts named", value: d ? m.filter((x) => x.manager).length : "–", sub: d ? `${m.filter((x) => x.phone).length} with a phone number` : "From the public lists", icon: IC.users },
        { label: "Market days", value: d ? days.size : "–", sub: d && days.size ? DAYS.filter((x) => days.has(x)).map((x) => x.slice(0, 3)).join(" · ") : "Days of the week", icon: IC.cal },
        co ? { label: "Vendor requirements", value: d ? d.requirements.length : "–", sub: d ? `${d.work.verified} of ${d.work.listed} markets proven` : "What the company asks for", icon: IC.list }
           : { label: "Listings proven", value: d ? `${d.work.verified}/${d.work.listed}` : "–", sub: d ? `${d.work.read} pages read by Tavily` : "Matched to the source text", icon: IC.shield }
      ]);
    }
    const a = state.answer[state.view], w = a && a.work || {};
    const steps = a && a.answer ? (a.answer.match(/^\s*[-•]\s+/gm) || []).length : 0;
    tiles([
      { label: "Checklist", value: a ? (a.status === "answered" ? "Ready" : "To ask") : "–", sub: a ? (a.status === "answered" ? "From official pages" : "Not published online") : "Nothing asked yet", icon: IC.shield },
      { label: "Steps", value: a ? (steps + ((a.ask || []).length)) || "–" : "–", sub: a && (a.ask || []).length ? `${(a.ask || []).length} to ask in person` : "Each one with its source", icon: IC.list },
      { label: "Pages read", value: a ? w.read || (a.sources || []).length : "–", sub: a && w.searched ? `${w.searched} results found by Tavily` : "Search, then full text", icon: IC.file },
      { label: "Quotes matched", value: a && w.quotesChecked ? `${w.quotesVerified}/${w.quotesChecked}` : "–", sub: a && a.tookMs ? `Checked in ${(a.tookMs / 1000).toFixed(0)}s` : "Word for word", icon: IC.clock }
    ]);
  }

  // ---- Your area: the browser's location, matched to the nearest city in a built-in table. Nothing is sent anywhere. ----
  const GEO = [["Irvine","Orange County",33.68,-117.83],["Anaheim","Orange County",33.84,-117.91],["Santa Ana","Orange County",33.75,-117.87],["Huntington Beach","Orange County",33.66,-118.0],["Garden Grove","Orange County",33.77,-117.94],["Fullerton","Orange County",33.87,-117.92],["Costa Mesa","Orange County",33.64,-117.92],["Newport Beach","Orange County",33.62,-117.93],["Mission Viejo","Orange County",33.6,-117.67],["San Clemente","Orange County",33.43,-117.61],["Laguna Beach","Orange County",33.54,-117.78],["Los Angeles","Los Angeles County",34.05,-118.24],["Long Beach","Los Angeles County",33.77,-118.19],["Santa Monica","Los Angeles County",34.02,-118.49],["Pasadena","Los Angeles County",34.15,-118.14],["Torrance","Los Angeles County",33.84,-118.34],["Glendale","Los Angeles County",34.14,-118.25],["Burbank","Los Angeles County",34.18,-118.31],["Pomona","Los Angeles County",34.06,-117.75],["Santa Clarita","Los Angeles County",34.39,-118.54],["Lancaster","Los Angeles County",34.7,-118.14],["San Diego","San Diego County",32.72,-117.16],["Oceanside","San Diego County",33.2,-117.38],["Escondido","San Diego County",33.12,-117.09],["Chula Vista","San Diego County",32.64,-117.08],["Carlsbad","San Diego County",33.16,-117.35],["Riverside","Riverside County",33.95,-117.4],["Temecula","Riverside County",33.49,-117.15],["Corona","Riverside County",33.88,-117.57],["Palm Springs","Riverside County",33.83,-116.55],["San Bernardino","San Bernardino County",34.11,-117.29],["Ontario","San Bernardino County",34.06,-117.65],["Rancho Cucamonga","San Bernardino County",34.11,-117.59],["Ventura","Ventura County",34.28,-119.29],["Oxnard","Ventura County",34.2,-119.18],["Thousand Oaks","Ventura County",34.17,-118.84],["Santa Barbara","Santa Barbara County",34.42,-119.7],["Bakersfield","Kern County",35.37,-119.02],["Fresno","Fresno County",36.74,-119.79],["San Jose","Santa Clara County",37.34,-121.89],["San Francisco","San Francisco County",37.77,-122.42],["Oakland","Alameda County",37.8,-122.27],["Sacramento","Sacramento County",38.58,-121.49]];
  let locating = false;
  function usePlace(p) {
    if (!p) return;
    VIEWS.directory.start = VIEWS.vendors.start = p.county;
    VIEWS.find.start = VIEWS.sell.start = VIEWS.open.start = p.city;
    $("#brandPlace").textContent = `Near ${p.city} · ${p.county}`;
  }
  function locate(done) {
    if (!navigator.geolocation) return done(null);
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude: la, longitude: lo } = pos.coords; let best = null, bd = 1e9;
      for (const [city, county, y, x] of GEO) { const dist = Math.hypot((la - y) * 111, (lo - x) * 111 * Math.cos(la * Math.PI / 180)); if (dist < bd) { bd = dist; best = { city, county }; } }
      done(bd < 120 ? best : null);
    }, () => done(null), { timeout: 8000, maximumAge: 600000 });
  }
  // ---- The search box types out examples of what you can search for, then deletes them, on a loop ----
  const TRY = {
    directory: ["Orange County", "Los Angeles", "Irvine", "San Diego County", "Southern California"],
    vendors: ["Orange County", "Garden Grove", "Los Angeles", "Long Beach", "San Diego County"],
    find: ["Irvine", "Anaheim", "Santa Monica", "Garden Grove", "Long Beach"],
    company: ["Farm Habit", "Raw Inspiration", "Orange Home Grown", "Arnett Farms"],
    sell: ["Irvine", "Anaheim", "Orange Home Grown Farmers Market", "Garden Grove"],
    open: ["Anaheim", "Irvine", "Garden Grove", "Long Beach", "Santa Ana"]
  };
  let typeTimer = 0;
  function typer(view) {
    clearTimeout(typeTimer);
    const f = $("#city"), list = TRY[view]; if (!f || !list) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { f.placeholder = "For example, " + list[0]; return; }
    let w = 0, n = 0, dir = 1;
    const tick = () => {
      const word = list[w]; n += dir;
      f.placeholder = word.slice(0, n) + (n < word.length || dir < 0 ? "|" : "");
      let wait = dir > 0 ? 70 : 35;
      if (dir > 0 && n >= word.length) { dir = -1; wait = 1600; }
      else if (dir < 0 && n <= 0) { dir = 1; w = (w + 1) % list.length; wait = 350; }
      typeTimer = setTimeout(tick, wait);
    };
    tick();
  }
  window.viewStart = () => (dirView(state.view) && state.data[state.view] && state.data[state.view].place) || VIEWS[state.view].start || "";
  // The main button searches an area the first time, and shows more for that same area after that
  const sameArea = (view) => { const dd = state.data[view], typed = ($("#city").value || "").trim().toLowerCase(); return dirView(view) && dd && dd.operators.length && (!typed || typed === String(dd.place).toLowerCase()); };
  function btnLabel() { const v = VIEWS[state.view]; if (!v.btn) return; $("#doorBtn").textContent = sameArea(state.view) ? `Show more ${state.view === "vendors" ? "vendors" : "operators"}` : v.btn; }
  document.addEventListener("input", (e) => { if (e.target.id === "city") btnLabel(); });
  function go(view) {
    if (VIEWS[state.view].btn) state.value[state.view] = $("#city").value;
    state.view = view;
    document.body.dataset.view = view;
    const v = VIEWS[view];
    $("#tagline").textContent = v.title;
    $("#sub").textContent = v.sub;
    if (v.btn) {
      $("#doorBtn").textContent = v.btn; $("#cityLabel").textContent = v.label;
      const f = $("#city"); f.value = state.value[view] ?? ""; typer(view); btnLabel();
    }
    if (ASKV.includes(view) && !$("#result .loader")) $("#result").innerHTML = deskMap[view] || EMPTY_DESK;
    state.day = "All"; if (listView()) draw();
    if (dirView(view) && !state.data[view] && window.findMarkets && !locating) window.findMarkets(view, $("#city").value.trim() || v.start);
    document.querySelectorAll("#seg [data-seg]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.seg === view)));
    document.querySelectorAll(".menu [data-go]").forEach((b) => b.setAttribute("aria-current", b.dataset.go === (view === "find" || view === "company" ? "directory" : view) ? "page" : "false"));
    persist();
    document.querySelectorAll(".menu .group").forEach((g) => {
      const has = !!g.querySelector('[data-go][aria-current="page"]');
      g.classList.toggle("active", has);
      const t = g.querySelector(".group-btn:not(.solo)"); if (t && has) t.setAttribute("aria-expanded", "true");
    });
    stats();
  }
  document.querySelectorAll(".menu [data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
  // Group rows open and close their submenu, like the console's side menu
  document.querySelectorAll(".menu .group-btn:not(.solo)").forEach((b) => b.addEventListener("click", () => b.setAttribute("aria-expanded", b.getAttribute("aria-expanded") === "true" ? "false" : "true")));
  window.onAnswer = (data) => { state.answer[state.view] = data; stats(); setTimeout(() => window.keepDesk(), 0); };
  // ---- Saved on this computer (browser storage), so a refresh keeps everything ----
  const LS = "marketpass.checklists", LS_STATE = "marketpass.state", LS_DESK = "marketpass.desk";
  const loadLists = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };
  // ---- Database sync: every change to checklists or stars is also written to Supabase through the server ----
  let device = ""; try { device = localStorage.getItem("marketpass.device") || ""; if (!device) { device = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12)); localStorage.setItem("marketpass.device", device); } } catch {}
  const syncT = {};
  window.dbSync = (kind, data) => { if (!device) return; clearTimeout(syncT[kind]); syncT[kind] = setTimeout(() => { fetch("/api/store", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ device, kind, data }) }).then((r) => r.json()).then((j) => { window.dbOn = !!(j.on && j.saved); const n = $("#dbNote"); if (n) n.hidden = !window.dbOn; }).catch(() => {}); }, 600); };
  const storeLists = (l) => { try { localStorage.setItem(LS, JSON.stringify(l)); } catch {} window.dbSync("checklists", l); const c = $("#savedCount"); if (c) c.textContent = l.length || ""; };
  window.saveChecklist = (c) => { const l = loadLists(); l.unshift({ id: Date.now().toString(36), when: new Date().toISOString(), title: c.title, contact: c.contact || "", forms: c.forms || [], items: c.items.map((t) => ({ text: t, done: false })) }); storeLists(l); };
  const ASKV = ["sell", "open", "ask", "askop"], deskMap = {};
  const EMPTY_DESK = `<div class="mk-empty"><h3>Your checklist appears here</h3><p>Pick a place above. Each step links to the official page it came from, and you can save it as a checklist.</p></div>`;
  // Past answers are not restored after a refresh
  window.keepDesk = () => { if (!ASKV.includes(state.view) || $("#result .loader")) return; deskMap[state.view] = $("#result").innerHTML; try { localStorage.setItem(LS_DESK, JSON.stringify(deskMap)); } catch {} };
  function persist() {
    try {
      const data = {}; for (const k of Object.keys(state.data)) { const x = state.data[k]; if (x && !x.streaming) data[k] = x; }
      localStorage.setItem(LS_STATE, JSON.stringify({ view: state.view, value: state.value, data, answer: state.answer }));
    } catch {}
  }

  // ---- Market finder ----
  const box = $("#markets"), chips = $("#chips");
  const dayKey = (d) => DAYS.find((x) => String(d || "").toLowerCase().startsWith(x.toLowerCase().slice(0, 3))) || "";
  function card(m) {
    const day = dayKey(m.day);
    const tel = (m.phone || "").replace(/[^\d+]/g, "");
    return `<article class="mk" data-day="${esc(day)}">
      <p class="mk-day"><span class="daydot d-${day.slice(0, 3).toLowerCase() || "none"}"></span>${esc(day || "Day not listed")}${m.hours ? ` · ${esc(m.hours)}` : ""}</p>
      <h3 class="mk-name">${esc(m.name)}</h3>
      <ul class="mk-facts">
        ${m.address || m.city ? `<li>${IC.pin}<span>${esc([m.address, m.address && m.address.includes(m.city) ? "" : m.city].filter(Boolean).join(", "))}</span></li>` : ""}
        <li>${IC.users}<span>${m.manager ? esc(m.manager) : '<em class="none">Contact not listed</em>'}</span></li>
        ${m.phone ? `<li>${IC.phone}<a href="tel:${esc(tel)}">${esc(m.phone)}</a></li>` : ""}
      </ul>
      ${m.apply ? `<p class="mk-apply">${esc(m.apply)}</p>` : ""}
      <p class="mk-proof"><mark>${esc(String(m.quote || "").replace(/\[([^\]]*)\]\([^)]*\)?/g, "$1").replace(/[#*_`|>]+/g, " ").replace(/\s+/g, " ").trim())}</mark></p>
      <footer class="mk-foot">
        <a class="mk-src" href="${esc(/^https?:/.test(m.sourceUrl) ? m.sourceUrl : "#")}" target="_blank" rel="noopener">${m.official ? IC.shield : ""}${esc(m.sourceDomain)}</a>
        <button type="button" class="btn small" data-apply="${esc(m.name)}" data-city="${esc(m.city)}">How to apply ${IC.arrow}</button>
      </footer>
    </article>`;
  }
  const START = `<div class="mk-empty"><h3>Pick one to start</h3><p>Choose from the list above or type your own. Every market shows the line from the public page that proves it.</p></div>`;
  function profile(d) {
    const site = /^https?:\/\//.test(d.website) ? d.website : d.website ? "https://" + d.website.replace(/^\/+/, "") : "";
    return `<article class="co">
      <div class="co-head">
        <div class="op-head big">${logo(d.website, d.company)}<div><p class="stat-label">Market operator</p><h2 class="co-name">${esc(d.company)}</h2></div></div>
        <p class="co-links">${site ? `<a href="${esc(site)}" target="_blank" rel="noopener">${esc(site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : ""}${d.phone ? `<a href="tel:${esc(d.phone.replace(/[^\d+]/g, ""))}">${esc(d.phone)}</a>` : ""}${d.email ? `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : ""}</p>
      </div>
      ${d.apply ? `<p class="mk-apply"><strong>How to apply.</strong> ${esc(d.apply)}</p>` : ""}
      <p class="stat-label">What vendors need</p>
      ${d.requirements.length ? `<ul class="co-reqs">${d.requirements.map((r) => `<li><span>${esc(r.text)}</span><a href="${esc(/^https?:/.test(r.sourceUrl) ? r.sourceUrl : "#")}" target="_blank" rel="noopener" title="${esc(r.quote)}">${esc(r.sourceDomain)}</a></li>`).join("")}</ul>` : `<p class="co-none">The company's public pages don't list vendor requirements. Ask the company directly.</p>`}
    </article>`;
  }
  // Logo from the operator's own website icon, with its initials underneath as the fallback
  const logo = (site, name, kind) => {
    const host = site ? String(site).replace(/^https?:\/\//, "").replace(/\/.*$/, "") : "";
    const icon = kind === "vendors"
      ? '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m15 11-1 9"/><path d="m19 11-4-7"/><path d="M2 11h20"/><path d="m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4"/><path d="M4.5 15.5h15"/><path d="m5 11 4-7"/><path d="m9 11 1 9"/></svg>'
      : '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/></svg>';
    return `<span class="logo" aria-hidden="true">${icon}${host ? `<img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`;
  };
  const opSite = (w) => /^https?:\/\//.test(w) ? w : "https://" + w.replace(/^\/+/, "");
  // ---- Stars: favourites kept on this computer, so a vendor or operator can be found again after a refresh ----
  const LS_STARS = "marketpass.stars";
  let stars = { vendors: {}, directory: {} };
  try { stars = Object.assign(stars, JSON.parse(localStorage.getItem(LS_STARS)) || {}); } catch {}
  const starKey = (n) => String(n).toLowerCase().trim();
  const isStar = (view, name) => !!(stars[view] && stars[view][starKey(name)]);
  const STAR = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.800 4.600 1.200 6.500L12 17.400 6.100 20.500l1.200-6.500L2.500 9.400l6.600-.900z"/></svg>';
  const opCard = (o, place, view) => `<article class="mk op">
      <button type="button" class="star" data-star="${esc(o.name)}" aria-pressed="${isStar(view, o.name)}" aria-label="Star ${esc(o.name)}" title="Star to find it again">${STAR}</button>
      <p class="mk-day">${IC.pin}${esc(o.area || place)}</p>
      <div class="op-head">${logo(o.website, o.name, view)}<h3 class="mk-name">${esc(o.name)}</h3></div>
      ${o.about ? `<p class="op-about">${esc(o.about)}</p>` : ""}
      ${o.phone || o.email ? `<p class="op-contact">${o.phone ? `<a href="tel:${esc(o.phone.replace(/[^0-9+]/g, ""))}">${IC.phone || ""}${esc(o.phone)}</a>` : ""}${o.email ? `<a href="mailto:${esc(o.email)}">${IC.mail || ""}${esc(o.email)}</a>` : ""}</p>` : ""}
      <footer class="mk-foot">
        ${o.website ? `<a class="mk-src" href="${esc(opSite(o.website))}" target="_blank" rel="noopener">${esc(o.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : `<a class="mk-src" href="${esc(o.sourceUrl)}" target="_blank" rel="noopener">${esc(o.sourceDomain)}</a>`}
        ${view === "vendors" ? (o.website ? `<a class="btn small" href="${esc(opSite(o.website))}" target="_blank" rel="noopener">Visit ${IC.arrow}</a>` : "") : `<button type="button" class="btn small" data-open="${esc(o.name)}">See markets ${IC.arrow}</button>`}
      </footer></article>`;
  function draw() {
    if (state.view === "saved") {
      chips.hidden = true;
      const l = loadLists();
      box.innerHTML = l.length ? `<div class="saved-grid">${l.map((c) => { const n = c.items.filter((x) => x.done).length; return `<article class="saved" data-id="${esc(c.id)}">
          <header class="saved-head"><div><p class="stat-label">${esc(new Date(c.when).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</p><h3 class="mk-name">${esc(c.title)}</h3></div><button type="button" class="btn-quiet" data-del="${esc(c.id)}">Remove</button></header>
          <div class="prog"><i style="width:${c.items.length ? Math.round(100 * n / c.items.length) : 0}%"></i></div><p class="prog-text">${n} of ${c.items.length} done</p>
          <ul class="reqs">${c.items.map((x, i) => `<li class="${x.done ? "ticked" : ""}" role="checkbox" tabindex="0" aria-checked="${x.done}" data-tick="${i}">${esc(x.text)}</li>`).join("")}</ul>
          ${(c.forms || []).length ? `<p class="stat-label">Attachments</p>${window.formsHtml(c.forms)}` : ""}
          ${c.contact ? `<p class="saved-contact"><strong>Who to ask.</strong> ${esc(c.contact)}</p>` : ""}
        </article>`; }).join("")}</div>`
        : `<div class="mk-empty"><h3>No checklists yet</h3><p>Run a search under Vendors or Market operators, then press Create checklist on the result. It is saved here, on this computer.</p></div>`;
      return;
    }
    const d = state.data[state.view];
    if (!d) { chips.hidden = true; box.innerHTML = START; return; }
    if (dirView(state.view)) {
      const noun = state.view === "vendors" ? "vendors" : "operators";
      chips.hidden = true;
      if (d.streaming) return; // the stream is filling the grid itself
      box.innerHTML = d.operators.length
        ? `<div class="dir-filter"><input type="search" id="dirFilter" placeholder="Filter ${d.operators.length} ${noun} by city or name, or type a business name to look it up" autocomplete="off"><span id="dirCount"></span><button type="button" class="star-filter" data-starred aria-pressed="${!!state.starOnly[state.view]}">${STAR}<span>Starred (${Object.keys(stars[state.view] || {}).length})</span></button></div>
           <div class="mk-grid still">${(state.starOnly[state.view] ? Object.values(stars[state.view] || {}) : d.operators.slice(0, state.shown[state.view] || 50)).map((o) => opCard(o, d.place, state.view)).join("") || `<p class="mk-note">Nothing starred yet. Click the star on a card to keep it here.</p>`}</div>
           <p class="mk-work">Tavily Search · ${d.work.read} pages checked · ${d.operators.length} ${noun} matched to the source text${d.saved ? " · saved result" : d.tookMs ? ` · ${(d.tookMs / 1000).toFixed(1)}s` : ""}</p>`
        : `<div class="mk-empty"><h3>No ${noun} found for ${esc(d.place)}</h3><p>The pages Tavily found don't name any there. Try a bigger area.</p></div>`;
      return;
    }
    if (d.streaming) return; // the stream is filling the grid itself
    const co = state.view === "company";
    const list = d.markets.filter((m) => state.day === "All" || dayKey(m.day) === state.day);
    const days = DAYS.filter((x) => d.markets.some((m) => dayKey(m.day) === x));
    chips.hidden = d.markets.length < 2;
    chips.innerHTML = ["All", ...days].map((x) => `<button type="button" class="chip" aria-pressed="${x === state.day}" data-day="${x}">${x === "All" ? "" : `<span class="daydot d-${x.slice(0, 3).toLowerCase()}"></span>`}${x === "All" ? "All days" : x.slice(0, 3)} · ${x === "All" ? d.markets.length : d.markets.filter((m) => dayKey(m.day) === x).length}</button>`).join("");
    box.innerHTML = d.markets.length
      ? `${d.note ? `<p class="mk-note"><strong>Not on the public pages</strong>${esc(d.note)}</p>` : ""}
         ${co ? profile(d) : ""}
         <div class="mk-grid still">${list.map(card).join("")}</div>
         <p class="mk-work">Tavily ${esc(d.work.skills.join(" + "))} · ${d.work.searched} results found, ${d.work.read} pages read · ${d.work.verified} of ${d.work.listed} markets matched to the source text${d.saved ? " · saved result" : ` · ${(d.tookMs / 1000).toFixed(1)}s`}</p>`
      : `<div class="mk-empty"><h3>Nothing found for ${esc(d.place)}</h3><p>The public pages Tavily read don't show a farmers market for it, so nothing is listed. ${esc(d.note)}</p><p>${co ? "Check the spelling of the company name." : "Try the county name."}</p></div>`;
  }
  let lookTimer = 0;
  box.addEventListener("input", (e) => {
    if (e.target.id !== "dirFilter") return;
    clearTimeout(lookTimer);
    lookTimer = setTimeout(() => { const b = box.querySelector("[data-lookup]"); if (b && e.target.value.trim().length >= 5) b.click(); }, 1500);
    const q = e.target.value.trim().toLowerCase(); let n = 0;
    box.querySelectorAll(".mk.op").forEach((c) => { const on = !q || c.textContent.toLowerCase().includes(q); c.hidden = !on; if (on) n += 1; });
    $("#dirCount").innerHTML = !q ? "" : n ? `${n} shown` : `<button type="button" class="btn small" data-lookup="${esc(e.target.value.trim())}">Search the web for “${esc(e.target.value.trim())}”</button>`;
  });
  box.addEventListener("click", (e) => {
    const s = e.target.closest("[data-star]"), view = state.view;
    if (s && dirView(view)) {
      const k = starKey(s.dataset.star); stars[view] = stars[view] || {};
      if (stars[view][k]) delete stars[view][k];
      else { const o = ((state.data[view] || {}).operators || []).find((x) => starKey(x.name) === k); if (o) stars[view][k] = o; }
      try { localStorage.setItem(LS_STARS, JSON.stringify(stars)); } catch {}
      window.dbSync("stars", stars);
      s.setAttribute("aria-pressed", String(!!stars[view][k]));
      const f = box.querySelector("[data-starred] span"); if (f) f.textContent = `Starred (${Object.keys(stars[view]).length})`;
      if (state.starOnly[view]) draw();
      return;
    }
    if (e.target.closest("[data-starred]") && dirView(view)) { state.starOnly[view] = !state.starOnly[view]; draw(); }
  });
  box.addEventListener("click", async (e) => {
    if (e.target.closest("[data-more]")) {
      const view = state.view, dd = state.data[view]; if (!dd) return;
      const shown = state.shown[view] || 50;
      if (dd.operators.length > shown) { state.shown[view] = shown + 50; draw(); return; }
      state.shown[view] = shown + 50;
      window.searchMore = (dd.page || 0) + 1;
      try { await window.findMarkets(view, dd.place); } finally { window.searchMore = 0; }
      return;
    }
    const b = e.target.closest("[data-lookup]"); if (!b) return;
    const name = b.dataset.lookup, view = state.view;
    window.lookupName = name;
    try { await window.findMarkets(view, state.data[view].place); } finally { window.lookupName = ""; }
    const f = $("#dirFilter"); if (f) { f.value = name.split(" ")[0]; f.dispatchEvent(new Event("input", { bubbles: true })); }
  });
  chips.addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (!b) return; state.day = b.dataset.day; draw(); });
  box.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tick]"), del = e.target.closest("[data-del]");
    if (t || del) {
      const l = loadLists(), id = (t || del).closest(".saved").dataset.id, c = l.find((x) => x.id === id); if (!c) return;
      if (del) l.splice(l.indexOf(c), 1); else c.items[+t.dataset.tick].done = !c.items[+t.dataset.tick].done;
      storeLists(l); draw(); stats(); return;
    }
    const o = e.target.closest("[data-open]");
    if (o) { go("company"); $("#city").value = o.dataset.open; window.findMarkets("company", o.dataset.open); return; }
    const b = e.target.closest("[data-apply]"); if (!b) return;
    const name = b.dataset.apply, city = b.dataset.city;
    const by = state.view === "company" && state.data.company ? ` (run by ${state.data.company.company})` : "";
    go("sell"); $("#city").value = name;
    window.askDesk(`How does a vendor apply to sell at ${name}${by}${city ? " in " + city : ""}, California, who runs it, and what paperwork is required?`, "vendor", `Apply to sell at ${name}`);
  });

  let finding = false;
  window.findMarkets = async (kind, value) => {
    if (finding) return; finding = true;
    const co = kind === "company";
    const btn = $("#doorBtn"); btn.disabled = true; btn.textContent = "Searching";
    if (dirView(kind)) {
      const noun = kind === "vendors" ? "vendors" : "operators";
      // Operators arrive in batches while the search is still running, and each one is added to the grid as it lands
      const prev = state.data[kind];
      if (!window.lookupName && !window.searchMore && prev && prev.operators.length && String(prev.place).toLowerCase() === String(value).toLowerCase()) {
        const shown = state.shown[kind] || 50; state.shown[kind] = shown + 50;
        if (prev.operators.length > shown) { finding = false; btn.disabled = false; draw(); btnLabel(); return; }
        window.searchMore = (prev.page || 0) + 1; setTimeout(() => { window.searchMore = 0; }, 0);
      }
      const adding = window.lookupName || window.searchMore, old = state.data[kind];
      const keep = adding && old && old.place === value ? old.operators : [];
      const d = { place: value, operators: keep.slice(), markets: [], requirements: [], work: { read: 0, listed: 0, verified: keep.length, skills: ["Search"] }, streaming: true, page: adding && old ? old.page || 0 : 0 };
      if (window.searchMore) d.page = window.searchMore;
      if (!adding) state.shown[kind] = 50;
      state.data[kind] = d; chips.hidden = true;
      box.innerHTML = `<div class="mk-loading">${window.loaderHtml(kind === "vendors" ? "Searching for market vendors" : "Searching for market operators")}</div><div class="mk-grid" id="opGrid"></div>`;
      const grid = $("#opGrid");
      if (keep.length) grid.innerHTML = keep.slice(0, state.shown[kind] || 50).map((o) => opCard(o, value, kind)).join("");
      try {
        const res = await fetch("/api/operators", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ area: value, kind: noun, name: window.lookupName || "", more: window.searchMore || 0 }) });
        if (!res.ok || !res.body) throw new Error("failed");
        const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "";
        for (;;) {
          const { done, value: chunk } = await reader.read(); if (done) break;
          buf += dec.decode(chunk, { stream: true });
          let nl;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1); if (!line) continue;
            const msg = JSON.parse(line);
            if (msg.operators) {
              if (msg.saved) d.saved = true;
              for (const o of msg.operators) { o.name = o.name.replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "\u2019"); if (d.operators.some((x) => x.name.toLowerCase() === o.name.toLowerCase())) continue; d.operators.push(o); if (state.view === kind && grid.isConnected) grid.insertAdjacentHTML("beforeend", opCard(o, d.place, kind)); }
              d.work.verified = d.operators.length;
              if (state.view === kind) { window.loaderSay(box, `${d.operators.length} ${noun} found so far, still searching`); stats(); }
            }
            if (msg.step && state.view === kind) window.loaderSay(box, `${d.operators.length} found, finishing up`);
            if (msg.contact) { const t = d.operators.find((o) => o.name === msg.contact.name); if (t) { t.phone = msg.contact.phone; t.email = msg.contact.email; } }
            if (msg.site) { const t = d.operators.find((o) => o.name === msg.site.name); if (t) t.website = msg.site.website; }
            if (msg.replace && msg.replace.operators) { d.operators = msg.replace.operators.map((o) => ({ ...o, name: o.name.replace(/&amp;/g, "&") })); if (state.view === kind) window.loaderSay(box, "Merging duplicates"); }
            if (msg.done) { d.work = msg.work; d.tookMs = msg.tookMs; }
          }
        }
        d.streaming = false;
        if (state.view === kind) draw();
      } catch {
        d.streaming = false;
        if (state.view === kind && !d.operators.length) { state.data[kind] = null; box.innerHTML = `<div class="mk-empty"><h3>Couldn't reach the search</h3><p>Nothing was looked up, so there is nothing to show. Check the connection and try again.</p></div>`; }
        else if (state.view === kind) draw();
      } finally { finding = false; btn.disabled = false; btn.textContent = VIEWS[state.view].btn || "Search"; btnLabel(); stats(); persist(); }
      return;
    }
    state.day = "All"; chips.hidden = true;
    // Markets and company details arrive page by page and are added to the screen as they land
    const d = { place: value, company: value, website: "", phone: "", email: "", apply: "", markets: [], requirements: [], note: "", work: { searched: 0, read: 0, listed: 0, verified: 0, skills: ["Search", "Extract"] }, streaming: true };
    state.data[kind] = d; state.day = "All"; chips.hidden = true;
    box.innerHTML = `<div class="mk-loading">${window.loaderHtml(co ? "Finding the company's pages" : "Searching the state and city market lists")}</div><div id="coBox"></div><div class="mk-grid" id="mkGrid"></div>`;
    const grid = $("#mkGrid"), coBox = $("#coBox");
    const live = () => state.view === kind && grid.isConnected;
    try {
      const res = await fetch(co ? "/api/company" : "/api/markets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(co ? { company: value } : { place: value }) });
      if (!res.ok || !res.body) throw new Error("failed");
      const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "", failed = false;
      for (;;) {
        const { done, value: chunk } = await reader.read(); if (done) break;
        buf += dec.decode(chunk, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1); if (!line) continue;
          const msg = JSON.parse(line);
          if (msg.error) failed = true;
          if (msg.step && live()) window.loaderSay(box, msg.step);
          if (msg.profile) { Object.assign(d, msg.profile); if (msg.profile.company) d.place = msg.profile.company; if (co && live()) coBox.innerHTML = profile(d); }
          if (msg.requirements) { d.requirements.push(...msg.requirements); if (co && live()) coBox.innerHTML = profile(d); }
          if (msg.markets) {
            for (const m of msg.markets) { d.markets.push(m); if (live()) grid.insertAdjacentHTML("beforeend", card(m)); }
            if (co && live() && !coBox.innerHTML) coBox.innerHTML = profile(d);
            if (live()) { window.loaderSay(box, `${d.markets.length} markets found so far, still reading`); stats(); }
          }
          if (msg.replace && msg.replace.markets) d.markets = msg.replace.markets;
          if (msg.done) { d.work = msg.work; d.tookMs = msg.tookMs; if (msg.saved) d.saved = true; if (msg.place) d.place = msg.place; }
        }
      }
      d.streaming = false;
      if (failed && !d.markets.length) throw new Error("failed");
      if (state.view === kind) draw();
    } catch {
      d.streaming = false;
      if (!d.markets.length) { state.data[kind] = null; if (state.view === kind) box.innerHTML = `<div class="mk-empty"><h3>Couldn't reach the search</h3><p>Nothing was looked up, so there is nothing to show. Check the connection and try again.</p></div>`; }
      else if (state.view === kind) draw();
    } finally { finding = false; btn.disabled = false; btn.textContent = VIEWS[state.view].btn || "Search"; stats(); persist(); }
  };

  // Like the console: today's date under the product name
  $("#brandPlace").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  window.dashState = state; window.goView = go;
  // ---- Application forms: a list of attachments, and a viewer that shows a PDF form without leaving the app ----
  const FILE_IC = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h8"/><path d="M8 17h5"/></svg>';
  window.formsHtml = (forms) => `<ul class="forms">${forms.map((f) => `<li>
      <span class="form-ic">${FILE_IC}</span>
      <div class="form-meta"><strong>${esc(f.title)}</strong><span>${f.pdf ? "PDF form" : "Application page"} · ${esc(f.domain)}${f.official ? " · official" : ""}</span></div>
      ${f.pdf ? `<button type="button" class="btn small" data-form="${esc(f.url)}" data-title="${esc(f.title)}">View</button>` : `<a class="btn small" href="${esc(f.url)}" target="_blank" rel="noopener">Open</a>`}
    </li>`).join("")}</ul>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-form]");
    if (b) {
      let m = $("#viewer");
      if (!m) { document.body.insertAdjacentHTML("beforeend", `<div id="viewer" class="viewer" role="dialog" aria-modal="true" aria-label="Application form"><div class="viewer-box"><header><strong id="viewerTitle"></strong><span><a id="viewerOpen" class="btn-quiet" target="_blank" rel="noopener">Open original</a><button type="button" class="chat-x" data-close-viewer aria-label="Close"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></span></header><iframe id="viewerFrame" title="Application form"></iframe></div></div>`); m = $("#viewer"); }
      $("#viewerTitle").textContent = b.dataset.title || "Application form";
      $("#viewerOpen").href = b.dataset.form;
      $("#viewerFrame").src = "/api/file?u=" + encodeURIComponent(b.dataset.form);
      m.hidden = false; return;
    }
    if (e.target.closest("[data-close-viewer]") || e.target.id === "viewer") { $("#viewer").hidden = true; $("#viewerFrame").src = "about:blank"; }
  });
  document.addEventListener("keydown", (e) => { const m = $("#viewer"); if (e.key === "Escape" && m && !m.hidden) { m.hidden = true; $("#viewerFrame").src = "about:blank"; } });
  document.querySelectorAll("#seg [data-seg]").forEach((b) => b.addEventListener("click", () => go(b.dataset.seg)));
  storeLists(loadLists());
  let start = "directory";
  // A refresh starts clean: past searches are not shown again. Only saved checklists are kept.
  try { localStorage.removeItem(LS_STATE); localStorage.removeItem(LS_DESK); } catch {}
  // First visit: ask the browser for the location, then search that area. If it is refused, start with Southern California.
  let place = null; try { place = JSON.parse(localStorage.getItem("marketpass.place")); } catch {}
  usePlace(place);
  if (!place && !state.data.directory) {
    locating = true; go(start);
    box.innerHTML = `<div class="mk-loading">${window.loaderHtml("Finding your area. Allow location to search near you")}</div>`;
    locate((p) => {
      locating = false;
      if (p) { try { localStorage.setItem("marketpass.place", JSON.stringify(p)); } catch {} usePlace(p); for (const k of ["directory", "vendors", "find", "sell", "open"]) delete state.value[k]; }
      go(state.view);
    });
  } else go(start);

})();
