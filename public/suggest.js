// Suggestions under the search box while you type.
// Cities and known companies show at once; for company names Tavily searches the web and Claude lists the real matches.
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = (d) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    company: svg('<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="m2 7 4.4-4.4A2 2 0 0 1 7.8 2h8.4a2 2 0 0 1 1.4.6L22 7v3a2 2 0 0 1-4 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0 2 2 0 0 1-4 0Z"/>'),
    market: svg('<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>'),
    city: svg('<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>'),
    plus: svg('<path d="M5 12h14"/><path d="M12 5v14"/>')
  };
  const COMPANIES = [
    { name: "Farm Habit", where: "Los Angeles and Orange County", kind: "company" },
    { name: "Raw Inspiration", where: "Calabasas · Southern California", kind: "company" },
    { name: "Orange County Certified Farmers Markets", where: "Orange County", kind: "company" }
  ];
  const CITIES = ["Irvine", "Anaheim", "Santa Ana", "Newport Beach", "Costa Mesa", "Huntington Beach", "Tustin", "Orange", "Fullerton", "Laguna Beach", "Long Beach", "Los Angeles", "Santa Monica", "West Hollywood", "Inglewood", "Pasadena", "Torrance", "Downey", "Calabasas", "San Diego", "Carlsbad", "Oceanside", "Riverside", "San Bernardino", "Ventura", "Santa Barbara", "San Jose", "San Francisco", "Oakland", "Sacramento", "Fresno", "Bakersfield", "Orange County", "Los Angeles County", "San Diego County"]
    .map((name) => ({ name, where: /County$/.test(name) ? "Whole county" : "California", kind: "city" }));

  const COUNTIES = ["Orange County", "Los Angeles County", "San Diego County", "Riverside County", "San Bernardino County", "Ventura County", "Santa Barbara County", "Kern County", "Santa Clara County", "Alameda County", "San Francisco County", "Sacramento County", "Fresno County"].map((name) => ({ name, where: "California", kind: "city" }));
  const AREAS = ["Southern California", "Orange County", "Los Angeles County", "San Diego County", "Inland Empire", "Ventura County", "Bay Area", "Sacramento area", "Central Valley"].map((name) => ({ name, where: "California", kind: "city" }));
  const input = $("#city"), box = $("#suggest"), form = $("#doorForm");
  let live = [], timer = 0, seq = 0, loading = false;
  const view = () => document.body.dataset.view;
  const seenMarkets = () => { const st = window.dashState || { data: {} }; return Object.values(st.data).flatMap((d) => (d && d.markets) || []).map((m) => ({ name: m.name, where: m.city || "", kind: "market" })); };
  const mark = (name, q) => { const i = name.toLowerCase().indexOf(q.toLowerCase()); return i < 0 || !q ? esc(name) : esc(name.slice(0, i)) + "<u>" + esc(name.slice(i, i + q.length)) + "</u>" + esc(name.slice(i + q.length)); };

  function options(q) {
    const v = view(), has = (x) => !q || x.name.toLowerCase().includes(q.toLowerCase());
    const local = v === "county" ? COUNTIES.filter(has).slice(0, 6) : (v === "directory" || v === "vendors") ? AREAS.filter(has) : v === "company" ? COMPANIES.filter(has) : v === "sell" ? [...CITIES.filter(has).slice(0, 4), ...seenMarkets().filter(has).slice(0, 3)] : CITIES.filter(has).slice(0, 6);
    const seen = new Set(local.map((x) => x.name.toLowerCase()));
    return [...local, ...(v === "company" ? live.filter((x) => has(x) && !seen.has(x.name.toLowerCase()) && seen.add(x.name.toLowerCase())) : [])].slice(0, 6);
  }
  function draw() {
    const q = input.value.trim(), list = options(q);
    box.innerHTML = list.map((x) => `<button type="button" class="sg" role="option" data-pick="${esc(x.name)}"><span class="sg-ic">${ICON[x.kind] || ICON.city}</span><span class="sg-text"><span class="sg-name">${mark(x.name, q)}</span><span class="sg-where">${esc(x.where || (x.kind === "market" ? "Farmers market" : "Market company"))}</span></span></button>`).join("")
      + (loading ? `<p class="sg-note">Tavily is searching for “${esc(q)}”</p>` : "")
      + (q ? `<button type="button" class="sg keep" data-pick="${esc(q)}"><span class="sg-ic round">${ICON.plus}</span><span class="sg-text"><span class="sg-name">Keep “${esc(q)}” and continue</span></span></button>` : "");
    box.hidden = !box.innerHTML; input.setAttribute("aria-expanded", String(!box.hidden));
  }
  function close() { box.hidden = true; input.setAttribute("aria-expanded", "false"); }
  async function fetchLive(q) {
    const mine = ++seq; loading = true; draw();
    try { const r = await fetch("/api/suggest?q=" + encodeURIComponent(q)); const d = await r.json(); if (mine === seq) live = d.suggestions || []; } catch { }
    if (mine === seq) { loading = false; if (document.activeElement === input) draw(); }
  }
  input.addEventListener("input", () => {
    clearTimeout(timer); draw();
    const q = input.value.trim();
    if (view() === "company" && q.length >= 3 && !COMPANIES.some((c) => c.name.toLowerCase() === q.toLowerCase())) timer = setTimeout(() => fetchLive(q), 350);
  });
  input.addEventListener("focus", draw);
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  box.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus so the click lands
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-pick]"); if (!b) return; input.value = b.dataset.pick; close(); form.requestSubmit(); });
  form.addEventListener("submit", close);
  document.addEventListener("click", (e) => { if (!e.target.closest(".combo")) close(); });
})();
