// Dashboard shell: the side menu, the page title, the stat tiles and the market finder.
// The answer card itself is drawn by app.js; this file only decides which view is showing.
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = (d) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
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
    company: { title: "Markets by company", sub: "Pick a market company. See every market it runs, the days and hours, and what it asks of vendors.", btn: "Show markets", label: "Market company", list: "companyList", start: "Farm Habit" },
    find: { title: "Markets by city", sub: "Pick a city. See each farmers market there, with its day, hours and who to contact.", btn: "Show markets", label: "City or county", list: "cityList", start: "Irvine" },
    sell: { title: "Apply requirements", sub: "Pick a city or a market. See the permits and paperwork a vendor needs, and who to apply to.", btn: "Show requirements", label: "City or market", list: "cityList", start: "Irvine" },
    open: { title: "City requirements", sub: "Pick the city where you want to open a farmers market. See what the city and county require, and who issues each permit.", btn: "Show requirements", label: "City", list: "cityList", start: "Irvine" },
    ask: { title: "Ask a question", sub: "Ask anything about permits. You get an answer with its source, or the right office to call." }
  };
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const state = { view: "company", data: {}, answer: {}, day: "All", value: {} };
  const listView = () => state.view === "find" || state.view === "company";

  function tiles(list) {
    $("#stats").innerHTML = list.map((t) => `<article class="stat"><div><p class="stat-label">${esc(t.label)}</p><p class="stat-num">${esc(t.value)}</p><p class="stat-sub">${esc(t.sub)}</p></div><span class="stat-ic">${t.icon}</span></article>`).join("");
  }
  function stats() {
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
      { label: "Answer", value: a ? (a.status === "answered" ? "Found" : "Not found") : "–", sub: a ? (a.status === "answered" ? "Proven by official pages" : "Sent to a person, no guess") : "Nothing asked yet", icon: IC.shield },
      { label: "Requirements", value: a ? steps || "–" : "–", sub: a && steps ? "Each one with its source" : "Listed with their sources", icon: IC.list },
      { label: "Pages read", value: a ? w.read || (a.sources || []).length : "–", sub: a && w.searched ? `${w.searched} results found by Tavily` : "Search, then full text", icon: IC.file },
      { label: "Quotes matched", value: a && w.quotesChecked ? `${w.quotesVerified}/${w.quotesChecked}` : "–", sub: a && a.tookMs ? `Checked in ${(a.tookMs / 1000).toFixed(0)}s` : "Word for word", icon: IC.clock }
    ]);
  }

  function go(view) {
    if (VIEWS[state.view].btn) state.value[state.view] = $("#city").value;
    state.view = view;
    document.body.dataset.view = view;
    const v = VIEWS[view];
    $("#tagline").textContent = v.title;
    $("#sub").textContent = v.sub;
    if (v.btn) {
      $("#doorBtn").textContent = v.btn; $("#cityLabel").textContent = v.label;
      const f = $("#city"); f.value = state.value[view] ?? v.start;
    }
    state.day = "All"; if (listView()) draw();
    document.querySelectorAll(".menu [data-go]").forEach((b) => b.setAttribute("aria-current", b.dataset.go === view ? "page" : "false"));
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
  window.onAnswer = (data) => { state.answer[state.view] = data; stats(); };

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
      <p class="mk-proof"><mark>${esc(String(m.quote).replace(/\[([^\]]*)\]\([^)]*\)?/g, "$1").replace(/[#*_`|>]+/g, " ").replace(/\s+/g, " ").trim())}</mark></p>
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
        <div><p class="stat-label">Market company</p><h2 class="co-name">${esc(d.company)}</h2></div>
        <p class="co-links">${site ? `<a href="${esc(site)}" target="_blank" rel="noopener">${esc(site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : ""}${d.phone ? `<a href="tel:${esc(d.phone.replace(/[^\d+]/g, ""))}">${esc(d.phone)}</a>` : ""}${d.email ? `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : ""}</p>
      </div>
      ${d.apply ? `<p class="mk-apply"><strong>How to apply.</strong> ${esc(d.apply)}</p>` : ""}
      <p class="stat-label">What vendors need</p>
      ${d.requirements.length ? `<ul class="co-reqs">${d.requirements.map((r) => `<li><span>${esc(r.text)}</span><a href="${esc(/^https?:/.test(r.sourceUrl) ? r.sourceUrl : "#")}" target="_blank" rel="noopener" title="${esc(r.quote)}">${esc(r.sourceDomain)}</a></li>`).join("")}</ul>` : `<p class="co-none">The company's public pages don't list vendor requirements. Ask the company directly.</p>`}
    </article>`;
  }
  function draw() {
    const d = state.data[state.view];
    if (!d) { chips.hidden = true; box.innerHTML = START; return; }
    const co = state.view === "company";
    const list = d.markets.filter((m) => state.day === "All" || dayKey(m.day) === state.day);
    const days = DAYS.filter((x) => d.markets.some((m) => dayKey(m.day) === x));
    chips.hidden = d.markets.length < 2;
    chips.innerHTML = ["All", ...days].map((x) => `<button type="button" class="chip" aria-pressed="${x === state.day}" data-day="${x}">${x === "All" ? "" : `<span class="daydot d-${x.slice(0, 3).toLowerCase()}"></span>`}${x === "All" ? "All days" : x.slice(0, 3)} · ${x === "All" ? d.markets.length : d.markets.filter((m) => dayKey(m.day) === x).length}</button>`).join("");
    box.innerHTML = d.markets.length
      ? `${d.note ? `<p class="mk-note"><strong>Not on the public pages</strong>${esc(d.note)}</p>` : ""}
         ${co ? profile(d) : ""}
         <div class="mk-grid">${list.map(card).join("")}</div>
         <p class="mk-work">Tavily ${esc(d.work.skills.join(" + "))} · ${d.work.searched} results found, ${d.work.read} pages read · ${d.work.verified} of ${d.work.listed} markets matched to the source text${d.saved ? " · saved result" : ` · ${(d.tookMs / 1000).toFixed(1)}s`}</p>`
      : `<div class="mk-empty"><h3>Nothing found for ${esc(d.place)}</h3><p>The public pages Tavily read don't show a farmers market for it, so nothing is listed. ${esc(d.note)}</p><p>${co ? "Check the spelling of the company name." : "Try the county name."}</p></div>`;
  }
  chips.addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (!b) return; state.day = b.dataset.day; draw(); });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-apply]"); if (!b) return;
    const name = b.dataset.apply, city = b.dataset.city;
    const by = state.view === "company" && state.data.company ? ` (run by ${state.data.company.company})` : "";
    go("sell"); $("#city").value = name;
    window.askDesk(`How does a vendor apply to sell at ${name}${by}${city ? " in " + city : ""}, California, who runs it, and what paperwork is required?`, "vendor");
  });

  let finding = false;
  window.findMarkets = async (kind, value) => {
    if (finding) return; finding = true;
    const co = kind === "company";
    const btn = $("#doorBtn"); btn.disabled = true; btn.textContent = "Searching";
    state.day = "All"; chips.hidden = true;
    const steps = co
      ? ["Finding the company's pages", "Reading the pages", "Listing its markets and vendor rules", "Checking every market against its source"]
      : ["Searching the state and city market lists", "Reading the pages", "Building the list", "Checking every market against its source"];
    let i = 0;
    box.innerHTML = `<div class="mk-loading">${window.loaderHtml(steps[0])}</div><div class="mk-grid skel">${"<div class='mk sk'><i></i><i></i><i></i><i></i></div>".repeat(3)}</div>`;
    const timer = setInterval(() => { if (i < steps.length - 1) { i += 1; window.loaderSay(box, steps[i]); } }, 5000);
    try {
      const res = await fetch(co ? "/api/company" : "/api/markets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(co ? { company: value } : { place: value }) });
      if (!res.ok) throw new Error("failed");
      const d = await res.json(); d.requirements = d.requirements || [];
      state.data[kind] = d;
      if (state.view === kind) draw();
    } catch {
      if (state.view === kind) box.innerHTML = `<div class="mk-empty"><h3>Couldn't reach the search</h3><p>Nothing was looked up, so there is nothing to show. Check the connection and try again.</p></div>`;
    } finally {
      clearInterval(timer); finding = false; btn.disabled = false; btn.textContent = VIEWS[state.view].btn || "Search"; stats();
    }
  };

  // Like the console: today's date under the product name
  $("#brandPlace").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  window.dashState = state;
  go("company");
})();
