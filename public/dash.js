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
  const VIEWS = {
    find: { title: "Find markets", sub: "Every certified farmers market the public lists show for a place, with who runs it and how to reach them.", btn: "Find markets", label: "California city or county" },
    sell: { title: "Sell at a market", sub: "Who to apply to, and what the market and the county ask of a vendor. From their own pages.", btn: "Show steps", label: "California city or market" },
    open: { title: "Open a market", sub: "The permits a manager needs from the city and the county before opening day.", btn: "Show steps", label: "California city" },
    ask: { title: "Ask the desk", sub: "Any permit question. Answered from official pages with the exact sentence, or handed to a person." }
  };
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const state = { view: "find", markets: null, answer: {}, day: "All" };

  function tiles(list) {
    $("#stats").innerHTML = list.map((t) => `<article class="stat"><div><p class="stat-label">${esc(t.label)}</p><p class="stat-num">${esc(t.value)}</p><p class="stat-sub">${esc(t.sub)}</p></div><span class="stat-ic">${t.icon}</span></article>`).join("");
  }
  function stats() {
    if (state.view === "find") {
      const d = state.markets, m = d ? d.markets : [];
      const days = new Set(m.map((x) => x.day).filter(Boolean));
      return tiles([
        { label: "Markets found", value: d ? m.length : "–", sub: d ? `in ${d.place}` : "Search a city to start", icon: IC.tent },
        { label: "Managers named", value: d ? m.filter((x) => x.manager).length : "–", sub: d ? `${m.filter((x) => x.phone).length} with a phone number` : "From the public lists", icon: IC.users },
        { label: "Market days", value: d ? days.size : "–", sub: d && days.size ? DAYS.filter((x) => days.has(x)).map((x) => x.slice(0, 3)).join(" · ") : "Days of the week covered", icon: IC.cal },
        { label: "Listings proven", value: d ? `${d.work.verified}/${d.work.listed}` : "–", sub: d ? `${d.work.read} pages read by Tavily` : "Matched to the source text", icon: IC.shield }
      ]);
    }
    const a = state.answer[state.view], w = a && a.work || {};
    const steps = a && a.answer ? (a.answer.match(/^\s*[-•]\s+/gm) || []).length : 0;
    tiles([
      { label: "Verdict", value: a ? (a.status === "answered" ? "On record" : "Not on record") : "–", sub: a ? (a.status === "answered" ? "Proven by official pages" : "Handed to a person") : "No question yet", icon: IC.shield },
      { label: "Requirements", value: a ? steps || "–" : "–", sub: a && steps ? "Each one with its source" : "Listed with their sources", icon: IC.list },
      { label: "Pages read", value: a ? w.read || (a.sources || []).length : "–", sub: a && w.searched ? `${w.searched} results found by Tavily` : "Search, then full text", icon: IC.file },
      { label: "Quotes matched", value: a && w.quotesChecked ? `${w.quotesVerified}/${w.quotesChecked}` : "–", sub: a && a.tookMs ? `Checked in ${(a.tookMs / 1000).toFixed(0)}s` : "Word for word", icon: IC.clock }
    ]);
  }

  function go(view) {
    state.view = view;
    document.body.dataset.view = view;
    const v = VIEWS[view];
    $("#tagline").textContent = v.title;
    $("#sub").textContent = v.sub;
    if (v.btn) { $("#doorBtn").textContent = v.btn; $("#cityLabel").textContent = v.label; }
    document.querySelectorAll(".menu button").forEach((b) => b.setAttribute("aria-current", b.dataset.go === view ? "page" : "false"));
    stats();
  }
  document.querySelectorAll(".menu button").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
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
        <li>${IC.users}<span>${m.manager ? esc(m.manager) : '<em class="none">Manager not listed</em>'}</span></li>
        ${m.phone ? `<li>${IC.phone}<a href="tel:${esc(tel)}">${esc(m.phone)}</a></li>` : ""}
      </ul>
      ${m.apply ? `<p class="mk-apply">${esc(m.apply)}</p>` : ""}
      <p class="mk-proof"><mark>${esc(m.quote)}</mark></p>
      <footer class="mk-foot">
        <a class="mk-src" href="${esc(/^https?:/.test(m.sourceUrl) ? m.sourceUrl : "#")}" target="_blank" rel="noopener">${m.official ? IC.shield : ""}${esc(m.sourceDomain)}</a>
        <button type="button" class="btn small" data-apply="${esc(m.name)}" data-city="${esc(m.city)}">How to apply ${IC.arrow}</button>
      </footer>
    </article>`;
  }
  function draw() {
    const d = state.markets; if (!d) return;
    const list = d.markets.filter((m) => state.day === "All" || dayKey(m.day) === state.day);
    const days = DAYS.filter((x) => d.markets.some((m) => dayKey(m.day) === x));
    chips.hidden = d.markets.length < 2;
    chips.innerHTML = ["All", ...days].map((x) => `<button type="button" class="chip" aria-pressed="${x === state.day}" data-day="${x}">${x === "All" ? "" : `<span class="daydot d-${x.slice(0, 3).toLowerCase()}"></span>`}${x === "All" ? "All" : x.slice(0, 3)} · ${x === "All" ? d.markets.length : d.markets.filter((m) => dayKey(m.day) === x).length}</button>`).join("");
    box.innerHTML = d.markets.length
      ? `${d.note ? `<p class="mk-note"><strong>Needs a person</strong>${esc(d.note)}</p>` : ""}
         <div class="mk-grid">${list.map(card).join("")}</div>
         <p class="mk-work">Tavily ${esc(d.work.skills.join(" + "))} · ${d.work.searched} results found, ${d.work.read} pages read · ${d.work.verified} of ${d.work.listed} listings matched to the source text${d.saved ? " · saved result" : ` · ${(d.tookMs / 1000).toFixed(1)}s`}</p>`
      : `<div class="mk-empty"><h3>No market on record for ${esc(d.place)}</h3><p>The public lists Tavily read don't show a certified farmers market there. ${esc(d.note)}</p><p>Try the county name, or ask the County Agricultural Commissioner's office.</p></div>`;
  }
  chips.addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (!b) return; state.day = b.dataset.day; draw(); });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-apply]"); if (!b) return;
    const name = b.dataset.apply, city = b.dataset.city;
    go("sell"); $("#city").value = name;
    window.askDesk(`How does a vendor apply to sell at ${name}${city ? " in " + city : ""}, California, who manages it, and what paperwork is required?`, "vendor");
  });

  let finding = false;
  window.findMarkets = async (place) => {
    if (finding) return; finding = true;
    const btn = $("#doorBtn"); btn.disabled = true; btn.textContent = "Searching";
    state.day = "All"; chips.hidden = true;
    const steps = ["Tavily searches the state and city market lists", "Tavily extracts the pages in full", "Claude builds the list from that text only", "Every listing is matched to its source line"];
    let i = 0;
    const tick = () => { box.innerHTML = `<div class="mk-loading"><p class="rail-label">Checking the public lists for ${esc(place)}</p><ol>${steps.map((s, n) => `<li class="${n < i ? "done" : n === i ? "now" : ""}">${esc(s)}</li>`).join("")}</ol></div>`; };
    tick(); const timer = setInterval(() => { if (i < steps.length - 1) { i += 1; tick(); } }, 3500);
    try {
      const res = await fetch("/api/markets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ place }) });
      if (!res.ok) throw new Error("failed");
      state.markets = await res.json();
      draw();
    } catch {
      box.innerHTML = `<div class="mk-empty"><h3>Couldn't reach the search</h3><p>Nothing was looked up, so there is nothing to show. Check the connection and try again.</p></div>`;
    } finally {
      clearInterval(timer); finding = false; btn.disabled = false; btn.textContent = VIEWS[state.view].btn || "Find markets"; stats();
    }
  };

  box.innerHTML = `<div class="mk-empty"><h3>Start with a place</h3><p>Type a California city or county above. You get each market's day, hours, manager and phone, with the line from the public list that proves it.</p></div>`;
  // Like the console: today's date under the product name
  $("#brandPlace").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  go("find");
})();
