// Local server for the demo. Run: node server.js   then open http://localhost:3000
//
// answer() calls Tavily (search, then extract) and Claude, with keys read from .env here on the server.
//
// What POST /api/ask must return (the page depends on this shape):
// {
//   status: "answered" | "handoff",
//   sample: true | false,                      // true shows the "Sample data" badge
//   tookMs: number,
//   sources: [{ n, title, url, domain, snippet }],
//   answer: "Text with [1] markers",           // when answered
//   reason: "missing" | "conflict",            // when handoff
//   headline, handoffReason,                   // when handoff
//   conflicts: [{ claim, source }],            // when reason is "conflict"
//   contact: { label, value, href }            // optional, taken from a source
// }

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };

// LIVE: Tavily finds and reads the official pages, Claude answers only from that text.
// Keys come from .env on this machine and never leave the server.
try { process.loadEnvFile(path.join(__dirname, ".env")); } catch { /* fall through to the check below */ }
const Anthropic = require("@anthropic-ai/sdk");
const { tavily } = require("@tavily/core");
const claude = new Anthropic();
const tv = tavily({ apiKey: process.env.TAVILY_API_KEY });

const MODEL = process.env.CLAUDE_MODEL || "claude-fable-5-2";
const BACKUP_MODEL = "claude-opus-5-5";
const SAVED = path.join(__dirname, "saved-results.json");
const PLACE = "California";
// Official sources for this county: the county health agency, the county, the state, and the cities.
const OFFICIAL = ["ochealthinfo.com", "ocgov.com", "ocagcomm.com", "cdfa.ca.gov", "cdph.ca.gov", "cdtfa.ca.gov", "ca.gov", "cityofirvine.org", "anaheim.net", "santa-ana.org", "newportbeachca.gov", "huntingtonbeachca.gov", "costamesaca.gov", "cityoforange.org", "tustinca.org", "fullertonca.gov", "lagunabeachcity.net"];

const SYSTEM = `You are "MarketPass", one front door for farmers market permits in California. Every city and county runs this differently, and you show each one's process in the same plain format.

How it works on the ground, for organizing your answer only (still state nothing the excerpts do not say): a market MANAGER or operating company applies to the city, and usually the county, to open a market. VENDORS then apply to that manager, and carry their own paperwork such as a county health permit, a certified producer's certificate, a seller's permit and insurance. A question from a manager is about what the manager must obtain. A question from a vendor is about what the vendor must hold and where to apply.

You are given a question and numbered excerpts from public web pages. Follow these rules exactly.

1. Use ONLY the excerpts. Never use your own knowledge of permits, fees, laws or phone numbers.
2. Prefer official sources: city, county, state or other government pages. Treat blogs, law-firm marketing and directories as weak. If only weak sources cover the point, hand off.
3. status "answered" only when the excerpts directly state the answer for the place asked about. Every sentence of the answer ends with one or more markers like [2] naming the source number that states it.
4. status "handoff" with reason "missing" when the excerpts do not state the answer, cover a different city or county, or are too vague to act on. Say plainly what the pages do cover and what they leave out.
5. status "handoff" with reason "conflict" when two sources state different things on the point asked. Fill "conflicts" with each differing claim and its source number.
6. "quotes": for every source you rely on, copy one short passage (under 240 characters) EXACTLY as written in that excerpt, character for character. It will be checked by a program; a quote that is not found verbatim is rejected.
7. "contact": if an excerpt gives a phone number, email or office for the agency that decides this, put it here so a person can follow up. Otherwise leave both fields empty. Never invent one.
8. Write for a busy person: plain words, short sentences, no preamble. Start with one sentence. For a "what do I need" question, follow it with one line per requirement starting with "- ": the permit or document, who issues it, and the cost only if an excerpt states it. At most 6 lines and 130 words in all. If the excerpts prove the county's rules but not the city's (or the reverse), answer what is proven and end with one plain sentence, without a marker, naming what the pages do not cover.
9. Today is ${new Date().toDateString()}. If a fee or rule in an excerpt is tied to a period that has already ended, say that it may be out of date.
11. The result is shown as a checklist. If the excerpts prove a useful part of what was asked, use status "answered": give the proven part as checklist lines and put what is missing into "ask". Use "handoff" only when the excerpts prove nothing useful for this place. Do not add a closing sentence about what the pages do not cover; that belongs in "ask".
12. "ask": up to 4 short questions (each under 14 words) the person should ask the office or the market operator to get what the pages do not say, such as "What is the current permit fee?". Empty list if nothing is missing.
13. For a handoff, "handoffReason" is at most two short sentences, about 30 words, in plain words. No list of everything the pages do cover.
10. "headline" is six words or fewer. For a handoff it names the problem, such as "The pages don't say". For an answer leave it empty.`;

const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["status", "reason", "headline", "answer", "handoffReason", "ask", "quotes", "conflicts", "contact"],
  properties: {
    status: { type: "string", enum: ["answered", "handoff"] },
    reason: { type: "string", enum: ["none", "missing", "conflict"] },
    headline: { type: "string" },
    answer: { type: "string" },
    handoffReason: { type: "string" },
    ask: { type: "array", items: { type: "string" } },
    quotes: { type: "array", items: { type: "object", additionalProperties: false, required: ["source", "quote"], properties: { source: { type: "integer" }, quote: { type: "string" } } } },
    conflicts: { type: "array", items: { type: "object", additionalProperties: false, required: ["claim", "source"], properties: { claim: { type: "string" }, source: { type: "integer" } } } },
    contact: { type: "object", additionalProperties: false, required: ["label", "value"], properties: { label: { type: "string" }, value: { type: "string" } } }
  }
};

const squash = (t) => String(t || "").toLowerCase().replace(/[\s ]+/g, " ").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim();
const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

async function gather(question, cap = 6000, openOnly = false) {
  // Tavily search: find the pages. Then Tavily extract: read the best ones in full, ranked against the question.
  // Two searches at once: the open web, and the same question limited to official government sites.
  const [open, official] = await Promise.all([
    tv.search(`${question} ${PLACE}`, { searchDepth: "advanced", maxResults: openOnly ? 8 : 6 }),
    openOnly ? Promise.resolve({ results: [] }) : tv.search(question, { searchDepth: "advanced", maxResults: 6, includeDomains: OFFICIAL }).catch(() => ({ results: [] }))
  ]);
  const isOfficial = (u) => OFFICIAL.some((d) => domainOf(u) === d || domainOf(u).endsWith("." + d)) || /\.gov$/.test(domainOf(u));
  const seen = new Set();
  const all = [...(official.results || []), ...(open.results || [])].filter((r) => r.url && !seen.has(r.url) && seen.add(r.url));
  const found = { results: all };
  const results = all.sort((a, b) => (openOnly ? 0 : isOfficial(b.url) - isOfficial(a.url)) || ((b.score || 0) - (a.score || 0))).slice(0, 6);
  let extracted = {};
  try {
    const ex = await tv.extract(results.map((r) => r.url), { query: question, chunksPerSource: 5, format: "markdown" });
    for (const r of ex.results || []) extracted[r.url] = r.rawContent || r.raw_content || "";
  } catch (err) { console.error("extract failed, using search text:", err.message); }
  const pages = results.map((r, i) => ({
    n: i + 1, title: r.title || domainOf(r.url), url: r.url, domain: domainOf(r.url), official: isOfficial(r.url),
    text: [r.content, extracted[r.url]].filter(Boolean).join("\n\n").slice(0, cap)
  }));
  return { pages, searched: (found.results || []).length, read: Object.values(extracted).filter(Boolean).length };
}

async function ask(model, question, pages) {
  const excerpts = pages.map((p) => `<source n="${p.n}" official="${p.official ? "yes" : "no"}" url="${p.url}" title="${p.title.replace(/"/g, "'")}">\n${p.text}\n</source>`).join("\n\n");
  const res = await claude.messages.create({
    model, max_tokens: 8000,
    system: SYSTEM,
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: `Question: ${question}\n\nExcerpts from public pages:\n\n${excerpts}` }]
  });
  if (res.stop_reason !== "end_turn") throw new Error(`model stopped: ${res.stop_reason}`);
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

// ---- Application forms: the actual forms and application pages for the question, found with Tavily ----
const allowedFiles = new Set();
async function findForms(question) {
  try {
    const q = String(question).replace(/\((Asked by|Keep it brief)[^)]*\)/g, "").replace(/List everything in one checklist:[^?]*\?*/i, "").trim().slice(0, 240);
    const isOfficial = (u) => OFFICIAL.some((d) => domainOf(u) === d || domainOf(u).endsWith("." + d)) || /\.gov$/.test(domainOf(u));
    const found = await Promise.all([
      tv.search(`${q} application form PDF`, { searchDepth: "basic", maxResults: 8 }).catch(() => ({ results: [] })),
      tv.search(`${q} permit application form`, { searchDepth: "basic", maxResults: 6, includeDomains: OFFICIAL }).catch(() => ({ results: [] }))
    ]);
    const seen = new Set();
    const list = found.flatMap((f) => f.results || []).filter((r) => r.url && /^https:/.test(r.url) && !seen.has(r.url) && seen.add(r.url))
      .filter((r) => /applic|\bforms?\b|permit|packet|checklist|registration/i.test((r.title || "") + " " + r.url) && !/certificates as of|registered distributors|\blist of\b|directory|agenda|minutes/i.test(r.title || "") && !GENERIC_SITE.test(domainOf(r.url).replace(/\.gov$/, "")))
      .map((r) => { const pdf = /\.pdf(\?|$)/i.test(r.url), official = isOfficial(r.url);
        return { title: String(/^https?:|^www\./i.test(r.title || "") || !r.title ? (pdf ? "Application form" : "Application page") : r.title).replace(/<[^>]+>/g, "").replace(/\s*[|–-]\s*[^|–-]{0,40}$/, "").slice(0, 90), url: r.url, domain: domainOf(r.url), pdf, official,
          score: (pdf ? 2 : 0) + (official ? 3 : 0) + (/applic/i.test((r.title || "") + r.url) ? 2 : 0) + (r.score || 0) }; })
      .filter((f) => f.official || f.pdf || (/applic/i.test(f.title) && !/^(what|how|why|tips|\d+)\b|guide|want/i.test(f.title)))
      .sort((a, b) => b.score - a.score).slice(0, 4).map(({ score, ...f }) => f);
    list.forEach((f) => allowedFiles.add(f.url));
    return list;
  } catch (err) { console.error("forms failed:", err.message); return []; }
}
async function answer(question, role) {
  const [out, forms] = await Promise.all([answerCore(question, role), findForms(question)]);
  return { ...out, forms };
}
async function answerCore(question, role) {
  const { pages, searched, read } = await gather(question);
  const work = { searched, read, skills: ["Search", "Extract"], official: pages.filter((p) => p.official).length };
  if (!pages.length) {
    return { status: "handoff", reason: "missing", headline: "No pages found", handoffReason: "The search found no public pages on this, so there is nothing to answer from.", sources: [], work };
  }
  let out, model = MODEL;
  const asked = role ? `(Asked by a market ${role}.) ${question}` : question;
  try { out = await ask(MODEL, asked, pages); }
  catch (err) { console.error(`${MODEL} failed (${err.message}); using ${BACKUP_MODEL}`); model = BACKUP_MODEL; out = await ask(BACKUP_MODEL, asked, pages); }
  work.model = model;

  // The program checks every quote against the page text. A quote that is not there word for word is thrown away.
  const proof = new Map();
  for (const q of out.quotes || []) {
    const page = pages.find((p) => p.n === q.source);
    if (page && q.quote && squash(page.text).includes(squash(q.quote)) && !proof.has(page.n)) proof.set(page.n, q.quote.trim());
  }
  const cited = [...new Set([...String(out.answer || "").matchAll(/\[(\d+)\]/g)].map((m) => +m[1]))];
  const unproven = cited.filter((n) => !proof.has(n));
  work.quotesChecked = (out.quotes || []).length; work.quotesVerified = proof.size;

  if (out.status === "answered" && (cited.length === 0 || unproven.length > 0)) {
    out = { ...out, status: "handoff", reason: "missing", headline: "Couldn't prove it",
      handoffReason: "I drafted an answer, but I couldn't match every part of it to the exact words on a public page. An unproven answer is a guess, so this goes to a person." };
  }

  // Renumber so the slip shows 1, 2, 3 in the order sources are used.
  const order = out.status === "answered" ? cited : [...new Set([...(out.conflicts || []).map((c) => c.source), ...proof.keys()])].filter((n) => pages.some((p) => p.n === n));
  const keep = (order.length ? order : pages.slice(0, 2).map((p) => p.n)).slice(0, 6);
  const renum = new Map(keep.map((n, i) => [n, i + 1]));
  const sources = keep.map((n) => { const p = pages.find((x) => x.n === n); return { n: renum.get(n), title: p.title, url: p.url, domain: p.domain, snippet: proof.get(n) || "" }; });
  const c = out.contact && out.contact.value ? out.contact : null;
  const contact = c ? { label: c.label || "Contact", value: c.value, href: /^https?:\/\//.test(c.value) ? c.value : /@/.test(c.value) ? `mailto:${c.value}` : /\d{3}.*\d{4}/.test(c.value) ? `tel:${c.value.replace(/[^\d+]/g, "")}` : "" } : undefined;

  if (out.status === "answered") {
    return { status: "answered", answer: out.answer.replace(/\s*\[(\d+)\]/g, (m, n) => renum.has(+n) ? ` [${renum.get(+n)}]` : "").replace(/ +([.,])/g, "$1"), sources, contact, work, ask: (out.ask || []).slice(0, 4) };
  }
  const reason = out.reason === "conflict" && (out.conflicts || []).length >= 2 ? "conflict" : "missing";
  return {
    status: "handoff", reason,
    headline: out.headline || (reason === "conflict" ? "Two pages disagree" : "The pages don't say"),
    handoffReason: (out.handoffReason || "The public pages I read don't answer this, so it goes to a person.").replace(/\s*\[\d+\]/g, ""),
    conflicts: reason === "conflict" ? out.conflicts.filter((x) => renum.has(x.source)).map((x) => ({ claim: x.claim, source: renum.get(x.source) })) : undefined,
    sources, contact, work, ask: (out.ask || []).slice(0, 4)
  };
}

// Offline backup: every live result is saved. If the network fails, the saved copy is served and labeled as saved.
// ---- Market finder: every certified farmers market the public lists show for a place ----
const MARKETS_SYSTEM = `You build a directory of farmers markets for vendors in California, from numbered excerpts of public web pages (the state's certified farmers' market list, city pages, market operators' pages).

Rules:
1. List only markets located in the place the user names (a city, or every city in a county if they name a county). Skip markets elsewhere.
2. One entry per market. If two sources describe the same market, merge them and prefer the official source.
3. Fill a field only with what an excerpt states. Leave it as an empty string if no excerpt states it. Never guess a day, a manager, a phone or an address.
4. "quote" must be copied character for character from one excerpt (under 200 characters) and must contain the market's name or its address. A program checks it, and drops the market if it does not match.
5. "day" is the weekday name in full (Saturday). "hours" as written. "apply" is how a vendor asks for a stall, only if an excerpt says so.
6. "note" is one plain sentence on what the pages do not cover (for example that no page lists vendor requirements). Empty if nothing is missing.
7. At most 15 markets.`;
const MARKETS_SCHEMA = {
  type: "object", additionalProperties: false, required: ["markets", "note"],
  properties: {
    note: { type: "string" },
    markets: { type: "array", items: { type: "object", additionalProperties: false,
      required: ["name", "address", "city", "day", "hours", "season", "manager", "phone", "email", "apply", "source", "quote"],
      properties: { name: { type: "string" }, address: { type: "string" }, city: { type: "string" }, day: { type: "string" }, hours: { type: "string" }, season: { type: "string" },
        manager: { type: "string" }, phone: { type: "string" }, email: { type: "string" }, apply: { type: "string" }, source: { type: "integer" }, quote: { type: "string" } } } }
  }
};
// One Claude call per page, all at once, so results can be sent to the screen as each page finishes.
async function perPage(pages, system, schema, head, maxTokens, onOut) {
  await Promise.all(pages.map(async (p) => {
    try {
      const excerpt = `<source n="${p.n}" official="${p.official ? "yes" : "no"}" url="${p.url}" title="${p.title.replace(/"/g, "'")}">\n${p.text}\n</source>`;
      const call = (model) => claude.messages.create({
        model, max_tokens: maxTokens, system,
        output_config: { effort: "low", format: { type: "json_schema", schema } },
        messages: [{ role: "user", content: `${head}\n\nExcerpt from a public page:\n\n${excerpt}` }]
      });
      let res;
      try { res = await call(MODEL); if (res.stop_reason !== "end_turn") throw new Error(res.stop_reason); }
      catch (err) { console.error("page: backup model:", err.message); res = await call(BACKUP_MODEL); }
      onOut(JSON.parse(res.content.filter((x) => x.type === "text").map((x) => x.text).join("")), p);
    } catch (err) { console.error("page failed:", err.message); }
  }));
}
const mkKey = (m) => squash(m.name).replace(/certified|farmers'?|market|cfm|[^a-z0-9]/g, "") + "|" + squash(m.day).slice(0, 3);
const withSrc = (x, p) => ({ ...x, sourceTitle: p.title, sourceUrl: p.url, sourceDomain: p.domain, official: p.official });
const provenOn = (x, p) => x.quote && squash(p.text).includes(squash(x.quote));

// After the pages are read, one more Claude call spots entries that are the same real thing written differently,
// and they are merged so each market or operator shows once, with the most complete details.
const GROUPS_SCHEMA = { type: "object", additionalProperties: false, required: ["groups"], properties: { groups: { type: "array", items: { type: "array", items: { type: "integer" } } } } };
async function mergeDupes(items, noun, fields) {
  if (items.length < 2) return items;
  try {
    const list = items.map((x, i) => `${i}: ${fields.map((f) => x[f] || "-").join(" | ")}`).join("\n");
    const res = await claude.messages.create({
      model: MODEL, max_tokens: 4000,
      system: `You get a numbered list of ${noun} (columns: ${fields.join(" | ")}). Some lines are the same real one written differently: another spelling, an abbreviation (CFM means Certified Farmers Market), a longer or shorter name, or the same address written another way. Return "groups": each group lists the line numbers that are the same one. Every line number appears in exactly one group; a line with no duplicate is a group of one. Lines with two different weekdays are different markets. When unsure, keep lines separate.`,
      output_config: { effort: "low", format: { type: "json_schema", schema: GROUPS_SCHEMA } },
      messages: [{ role: "user", content: list }]
    });
    const groups = JSON.parse(res.content.filter((x) => x.type === "text").map((x) => x.text).join("")).groups || [];
    const used = new Set(), out = [];
    const filled = (x) => Object.values(x).filter((v) => typeof v === "string" && v).length;
    for (const g of groups) {
      const idx = g.filter((i) => Number.isInteger(i) && i >= 0 && i < items.length && !used.has(i)); if (!idx.length) continue;
      idx.forEach((i) => used.add(i));
      const sorted = idx.map((i) => items[i]).sort((a, b) => filled(b) - filled(a));
      const base = { ...sorted[0] };
      for (const o of sorted.slice(1)) for (const k of Object.keys(o)) if (!base[k] && o[k] && !/^source|quote|official/.test(k)) base[k] = o[k];
      out.push(base);
    }
    items.forEach((x, i) => { if (!used.has(i)) out.push(x); });
    return out;
  } catch (err) { console.error("merge failed:", err.message); return items; }
}
const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const byDay = (a, b) => { const x = DAY_ORDER.indexOf(squash(a.day).slice(0, 3)), y = DAY_ORDER.indexOf(squash(b.day).slice(0, 3)); return (x < 0 ? 9 : x) - (y < 0 ? 9 : y) || String(a.name).localeCompare(String(b.name)); };

async function markets(place, onEvent = () => {}) {
  const started = Date.now();
  const { pages, searched, read } = await gather(`certified farmers markets in ${place} list with market manager, day, hours and phone`, 9000);
  onEvent({ step: `Reading ${pages.length} pages` });
  const seen = new Set(), kept = []; let listed = 0;
  await perPage(pages, MARKETS_SYSTEM, MARKETS_SCHEMA, `Place: ${place}, California`, 6000, (out, p) => {
    listed += (out.markets || []).length;
    const fresh = (out.markets || []).filter((m) => m.name && provenOn(m, p)).filter((m) => { const k = mkKey(m); return !seen.has(k) && seen.add(k); }).map((m) => withSrc(m, p));
    if (fresh.length) { kept.push(...fresh); onEvent({ markets: fresh }); }
  });
  onEvent({ step: "Merging duplicate listings" });
  const merged = (await mergeDupes(kept, "farmers markets", ["name", "address", "city", "day", "hours"])).sort(byDay);
  onEvent({ replace: { markets: merged } });
  return { place, markets: merged, note: "", tookMs: Date.now() - started,
    work: { searched, read, skills: ["Search", "Extract"], model: MODEL, listed, verified: merged.length } };
}

// ---- Company finder: the markets one operating company runs, and what it asks of vendors ----
const COMPANY_SYSTEM = `You build a profile of one farmers market operating company in California for vendors who want to sell at its markets, from numbered excerpts of public web pages (mostly the company's own website and application forms).

Rules:
1. List only markets the excerpts show this company runs. One entry per market. Skip other companies' markets.
2. Fill a field only with what an excerpt states. Leave it as an empty string otherwise. Never guess a day, hours, a manager, a phone or an address.
3. Each market's "quote" must be copied character for character from one excerpt (under 200 characters) and must contain the market's name or its address. A program checks it and drops the market if it does not match.
4. "requirements" are what the company asks of vendors before they can sell (permits, insurance, certificates, fees, forms). One short plain sentence each, at most 8. Each needs a "quote" copied exactly from an excerpt; unmatched ones are dropped.
5. "apply" is one sentence on how a vendor applies (form, email, phone, portal), only if an excerpt says so. "website", "phone" and "email" are the company's own, only if stated.
6. "note" is one plain sentence on what the pages do not cover. Empty if nothing is missing.
7. At most 20 markets. "day" is the full weekday name; if a market runs on two days, give the first and put the other in "season".`;
const COMPANY_SCHEMA = {
  type: "object", additionalProperties: false, required: ["company", "website", "phone", "email", "apply", "requirements", "markets", "note"],
  properties: {
    company: { type: "string" }, website: { type: "string" }, phone: { type: "string" }, email: { type: "string" }, apply: { type: "string" }, note: { type: "string" },
    requirements: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "source", "quote"],
      properties: { text: { type: "string" }, source: { type: "integer" }, quote: { type: "string" } } } },
    markets: MARKETS_SCHEMA.properties.markets
  }
};
async function company(name, onEvent = () => {}) {
  const started = Date.now();
  const { pages, searched, read } = await gather(`${name} farmers markets locations days hours and vendor application requirements`, 9000, true);
  onEvent({ step: `Reading ${pages.length} pages` });
  const seen = new Set(), seenReq = new Set(), kept = [], keptReqs = [];
  const prof = { company: name, website: "", phone: "", email: "", apply: "" };
  let listed = 0, reqListed = 0;
  await perPage(pages, COMPANY_SYSTEM, COMPANY_SCHEMA, `Company: ${name}`, 8000, (out, p) => {
    let changed = false;
    for (const f of ["website", "phone", "email", "apply"]) if (!prof[f] && out[f]) { prof[f] = out[f]; changed = true; }
    if (out.company && prof.company === name && squash(out.company).includes(squash(name).split(" ")[0])) prof.company = out.company;
    if (changed) onEvent({ profile: { ...prof } });
    reqListed += (out.requirements || []).length;
    const reqs = (out.requirements || []).filter((r) => r.text && provenOn(r, p) && keptReqs.length < 10)
      .filter((r) => { const k = squash(r.text).replace(/[^a-z]/g, "").slice(0, 28); return !seenReq.has(k) && seenReq.add(k); }).map((r) => withSrc(r, p)).slice(0, 10 - keptReqs.length);
    if (reqs.length) { keptReqs.push(...reqs); onEvent({ requirements: reqs }); }
    listed += (out.markets || []).length;
    const fresh = (out.markets || []).filter((m) => m.name && provenOn(m, p)).filter((m) => { const k = mkKey(m); return !seen.has(k) && seen.add(k); }).map((m) => withSrc(m, p));
    if (fresh.length) { kept.push(...fresh); onEvent({ markets: fresh }); }
  });
  onEvent({ step: "Merging duplicate listings" });
  const merged = (await mergeDupes(kept, "farmers markets", ["name", "address", "city", "day", "hours"])).sort(byDay);
  onEvent({ replace: { markets: merged } });
  return { place: prof.company, ...prof, requirements: keptReqs, markets: merged, note: "", tookMs: Date.now() - started,
    work: { searched, read, skills: ["Search", "Extract"], model: MODEL, listed, verified: merged.length, reqListed, reqVerified: keptReqs.length } };
}

// ---- Operator directory: the companies and associations that run farmers markets in an area ----
const OPS_SYSTEM = `You build a directory of farmers market operators in an area of California: the companies, nonprofits and associations that run one or more farmers markets. You are given numbered excerpts from public web pages.

Rules:
1. List only organizations the excerpts show operate or manage farmers markets inside the area named. Skip any whose markets are all outside it. Skip single vendors, farms, grocery chains, government agencies that only regulate, and directories or news sites.
2. One entry per operator. "name" as the excerpts write it.
3. "area" is where it runs markets, in a few words. "about" is one short plain sentence on what it runs (for example how many markets, or which ones), only from the excerpts. "website" only if an excerpt shows it. Leave a field as an empty string if no excerpt states it.
4. "quote" must be copied character for character from one excerpt (under 200 characters) and must contain the operator's name. A program checks it and drops the operator if it does not match.
5. At most 10 operators.`;
const OPS_SCHEMA = { type: "object", additionalProperties: false, required: ["operators"], properties: { operators: { type: "array", items: {
  type: "object", additionalProperties: false, required: ["name", "area", "about", "website", "source", "quote"],
  properties: { name: { type: "string" }, area: { type: "string" }, about: { type: "string" }, website: { type: "string" }, source: { type: "integer" }, quote: { type: "string" } } } } } };
// Runs many searches at once and hands each batch of proven operators to onBatch as soon as it is ready,
// so the page can show operators one after another while the search is still going.
const VENDORS_SYSTEM = `You build a directory of vendors who sell at farmers markets in an area of California: farms, growers, bakers, food makers, florists and craft sellers. You are given numbered excerpts from public web pages.

Rules:
1. List only businesses the excerpts show sell at farmers markets in or near the area named. Skip market operators, associations, government agencies, grocery chains, directories and news sites.
2. One entry per vendor. "name" as the excerpts write it.
3. "area" is the city or market where it sells or is based, in a few words. "about" is one short plain sentence on what it sells, only from the excerpts. "website" only if an excerpt shows it. Leave a field as an empty string if no excerpt states it.
4. "quote" must be copied character for character from one excerpt (under 200 characters) and must contain the vendor's name. A program checks it and drops the vendor if it does not match.
5. At most 12 vendors.`;
function vendorQueries(area) {
  const subs = /southern california/i.test(area) ? ["Los Angeles", "Orange County", "San Diego", "Ventura County", "Inland Empire", "Long Beach"] : [area];
  const qs = [];
  for (const p of subs) { qs.push(`farmers market vendor list ${p} California farms bakers food vendors`); qs.push(`meet our vendors farmers market ${p} California`); }
  if (subs.length === 1) { qs.push(`${area} certified farmers market vendors farms and food booths`); qs.push(`${area} farmers market "our vendors"`); qs.push(`vendors selling at farmers markets near ${area} California`); }
  return qs.slice(0, 12);
}
// "Show more" runs a different set of searches each time, so each click finds businesses the first pass missed.
function moreQueries(area, kind, page) {
  const V = [["hummus dips Mediterranean food", "bakery bread pastries", "honey jam preserves", "organic produce farm stand", "flowers and plants", "tamales prepared hot food", "coffee tea juice", "cheese eggs meat"],
    ["salsa sauces pickles", "cookies desserts sweets", "vegan gluten-free food", "olive oil nuts dried fruit", "seafood fish", "kettle corn snacks", "soap candles handmade crafts", "mushrooms microgreens"],
    ["empanadas pupusas", "kombucha fermented", "pet treats", "spices rubs", "citrus avocado grower", "berries strawberry farm", "pasta dumplings", "chocolate ice cream"]];
  const O = [["farmers market manager contact", "nonprofit that runs the farmers market", "chamber of commerce farmers market", "downtown association weekly farmers market", "certified farmers market \"operated by\"", "farmers market vendor application operator"],
    ["night market street fair organizer", "farmers market \"managed by\"", "community farmers market organizer", "shopping center farmers market operator", "hospital campus farmers market operator", "college university farmers market organizer"]];
  const set = kind === "vendors" ? V : O;
  const row = set[(page - 1) % set.length];
  return row.map((c) => kind === "vendors" ? `${c} vendor sells at farmers markets in ${area} California` : `${c} ${area} California`);
}
function operatorQueries(area) {
  const subs = /southern california/i.test(area) ? ["Los Angeles County", "Orange County", "San Diego County", "Ventura County", "Riverside County", "San Bernardino County", "Santa Barbara County", "San Fernando Valley", "Long Beach South Bay", "Pasadena San Gabriel Valley", "Santa Monica Westside", "Irvine Anaheim Santa Ana", "North County San Diego", "Coachella Valley Palm Springs"]
    : /bay area/i.test(area) ? ["San Francisco", "Oakland East Bay", "San Jose South Bay", "Marin Sonoma", "Peninsula San Mateo"] : [area];
  const qs = [];
  for (const p of subs) { qs.push(`companies and nonprofits that operate certified farmers markets in ${p} California`); qs.push(`farmers market association ${p} California our markets become a vendor`); }
  qs.push(`farmers market management company ${area} California vendor application markets we run`);
  qs.push(`list of farmers market operators ${area} California`);
  return qs.slice(0, 30);
}
// Finds an operator's or vendor's own website with one quick Tavily search, so its logo can be shown.
// Only a site whose address matches the business name is accepted; review sites and social networks are skipped.
const GENERIC_SITE = /(yelp|facebook|instagram|linkedin|tiktok|twitter|^x\.com|youtube|tripadvisor|mapquest|google|wikipedia|\.gov$|patch\.com|eventbrite|reddit|nextdoor|pinterest|yellowpages|bbb\.org|chamber|localharvest|voiceofoc|latimes|ocregister|edible|visit|farmersmarketonline|ams\.usda)/;
async function findSite(o) {
  try {
    const first = await tv.search(`${o.name} ${o.area || ""} California official website`, { searchDepth: "basic", maxResults: 5 });
    const second = await tv.search(`"${o.name}" website`, { searchDepth: "basic", maxResults: 5 }).catch(() => ({ results: [] }));
    const r = { results: [...(first.results || []), ...(second.results || [])] };
    const nm = squash(o.name).replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
    const words = squash(o.name).split(/[^a-z0-9']+/).map((w) => w.replace(/'/g, "")).filter((w) => w.length >= 3 && !/^(the|and|inc|llc|co)$/.test(w));
    for (const x of r.results || []) {
      const dom = domainOf(x.url).replace(/^www\./, ""); if (!dom || GENERIC_SITE.test(dom)) continue;
      const core = dom.split(".").slice(0, -1).join("").replace(/[^a-z0-9]/g, ""); if (core.length < 4) continue;
      if ((nm.includes(core) && core.length >= nm.length * 0.5) || core.includes(nm.slice(0, 8)) || (words.length >= 2 && words.slice(0, 2).every((w) => core.includes(w)) && /market|farm|food|bak|bread|kitchen/.test(core))) return "https://" + dom;
    }
  } catch {}
  return "";
}
// Reads each business's own website (home and contact pages) with Tavily Extract and picks out the phone and email printed there.
async function findContacts(list, onFound) {
  const targets = list.filter((o) => o.website && !(o.phone && o.email)).slice(0, 40);
  const urls = targets.flatMap((o) => { const base = o.website.replace(/\/$/, ""); return [base, base + "/contact"]; });
  const byHost = new Map(targets.map((o) => [domainOf(o.website).replace(/^www\./, ""), o]));
  const chunks = []; for (let i = 0; i < urls.length; i += 20) chunks.push(urls.slice(i, i + 20));
  await Promise.all(chunks.map(async (c) => {
    try {
      const r = await tv.extract(c, { extractDepth: "basic" });
      for (const x of r.results || []) {
        const o = byHost.get(domainOf(x.url).replace(/^www\./, "")); if (!o) continue;
        const text = String(x.rawContent || x.raw_content || "");
        const email = (text.match(/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/gi) || []).find((e) => !/\.(png|jpe?g|gif|webp|svg)$/i.test(e) && !/sentry|wixpress|example|domain\.com|email\.com|yourname|godaddy|squarespace|shopify/i.test(e) && e.length < 60);
        const phone = (text.match(/(?:\+1[\s.-]?)?\(?\b[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}\b/) || [])[0];
        let hit = false;
        if (email && !o.email) { o.email = email.toLowerCase(); hit = true; }
        if (phone && !o.phone) { o.phone = phone.trim(); hit = true; }
        if (hit) onFound(o);
      }
    } catch (err) { console.error("contacts failed:", err.message); }
  }));
}
const opKey = (n) => squash(n).replace(/\b(inc|llc|co|company|the|corp|corporation)\b/g, "").replace(/[^a-z0-9]/g, "");
async function operators(area, onBatch = () => {}, kind = "operators", name = "", page = 0) {
  const started = Date.now();
  const seenOps = new Set(), seenUrls = new Set(), all = [];
  let pagesRead = 0, listed = 0;
  const queries = name
    ? [`"${name}" ${area} California`, `${name} farmers market ${area}`, `${name} ${area} ${kind === "vendors" ? "products where to buy" : "market operator"}`]
    : page > 0 ? moreQueries(area, kind, page) : (kind === "vendors" ? vendorQueries(area) : operatorQueries(area));
  const extra = name ? `\n\nThe user is looking for one business by name: "${name}". List it if a source shows it is a real ${kind === "vendors" ? "food, farm or goods business" : "market operator"} in or near the area, even when the source names no farmers market. Do not list unrelated businesses.` : "";
  await Promise.all(queries.map(async (q) => {
    try {
      const found = await tv.search(q, { searchDepth: "advanced", maxResults: 8 });
      const results = (found.results || []).filter((r) => r.url && !seenUrls.has(r.url) && seenUrls.add(r.url));
      if (!results.length) return;
      pagesRead += results.length;
      const pages = results.map((r, i) => ({ n: i + 1, title: r.title || domainOf(r.url), url: r.url, domain: domainOf(r.url), text: String(r.content || "").slice(0, 2500) }));
      const excerpts = pages.map((p) => `<source n="${p.n}" url="${p.url}" title="${p.title.replace(/"/g, "'")}">\n${p.text}\n</source>`).join("\n\n");
      const res = await claude.messages.create({
        model: SUGGEST_MODEL, max_tokens: 4000, system: (kind === "vendors" ? VENDORS_SYSTEM : OPS_SYSTEM) + extra,
        output_config: { effort: "low", format: { type: "json_schema", schema: OPS_SCHEMA } },
        messages: [{ role: "user", content: `Area: ${area}, California\n\nExcerpts from public pages:\n\n${excerpts}` }]
      });
      const out = JSON.parse(res.content.filter((x) => x.type === "text").map((x) => x.text).join(""));
      const byN = new Map(pages.map((p) => [p.n, p]));
      listed += (out.operators || []).length;
      const fresh = (out.operators || []).filter((o) => { const p = byN.get(o.source); return p && o.name && o.quote && squash(p.title + " " + p.text).includes(squash(o.quote)); })
        .filter((o) => { const k = opKey(o.name); return k && !seenOps.has(k) && seenOps.add(k); })
        .map((o) => { const p = byN.get(o.source); return { ...o, sourceUrl: p.url, sourceDomain: p.domain }; });
      if (fresh.length) { all.push(...fresh); onBatch(fresh); }
    } catch (err) { console.error("operators batch failed:", err.message); }
  }));
  const merged = (await mergeDupes(all, kind === "vendors" ? "farmers market vendors" : "farmers market operators", ["name", "area", "website"])).sort((a, b) => (b.website ? 1 : 0) - (a.website ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
  all.length = 0; all.push(...merged);
  return { place: area, operators: all, markets: [], requirements: [], note: "", tookMs: Date.now() - started,
    work: { searched: pagesRead, read: pagesRead, skills: ["Search"], model: SUGGEST_MODEL, listed, verified: all.length } };
}

// ---- Suggestions while typing: Tavily finds real businesses, a fast Claude model turns the results into a clean list ----
const SUGGEST_MODEL = "claude-haiku-5-5";
const suggestCache = new Map();
const SUGGEST_SCHEMA = { type: "object", additionalProperties: false, required: ["suggestions"], properties: { suggestions: { type: "array", items: {
  type: "object", additionalProperties: false, required: ["name", "where", "kind"],
  properties: { name: { type: "string" }, where: { type: "string" }, kind: { type: "string", enum: ["company", "market"] } } } } } };
async function suggest(q) {
  const k = squash(q);
  if (suggestCache.has(k)) return suggestCache.get(k);
  const found = await tv.search(`${q} farmers markets company California`, { searchDepth: "basic", maxResults: 8 });
  const lines = (found.results || []).map((r, i) => `${i + 1}. ${r.title} | ${domainOf(r.url)} | ${String(r.content || "").replace(/\s+/g, " ").slice(0, 300)}`).join("\n");
  const res = await claude.messages.create({
    model: SUGGEST_MODEL, max_tokens: 2000,
    system: `The user is typing the start of the name of a farmers market operating company or a farmers market in California. They may have typed only the first few letters. From the search results, list up to 5 real farmers market companies or farmers markets whose name has a word that starts with what they typed (ignore case and spaces). "name" is the business name as the results write it, without the page title's extra words. "where" is its city or area in a few words, only if a result says so, else an empty string. "kind" is "company" for an organization that runs markets and "market" for a single farmers market. Skip grocery store chains and anything that is not a farmers market or a company that runs them. Never invent a name. Return an empty list if nothing fits.`,
    output_config: { effort: "low", format: { type: "json_schema", schema: SUGGEST_SCHEMA } },
    messages: [{ role: "user", content: `Typed: ${q}\n\nSearch results:\n${lines}` }]
  });
  const out = JSON.parse(res.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
  const hay = squash(lines);
  const list = (out.suggestions || []).filter((x) => x.name && hay.includes(squash(x.name))).slice(0, 5);
  if (!list.length) console.error("suggest: none for", JSON.stringify(q), "model gave", (out.suggestions || []).length, "results", (found.results || []).length);
  suggestCache.set(k, list);
  return list;
}

const key = (q) => squash(q).replace(/[^a-z0-9 ]/g, "");
const loadSaved = () => { try { return JSON.parse(fs.readFileSync(SAVED, "utf8")); } catch { return {}; } };
function save(question, out) { const all = loadSaved(); all[key(question)] = { ...out, savedAt: new Date().toISOString() }; fs.writeFileSync(SAVED, JSON.stringify(all, null, 2)); }

function send(res, code, body, type = "application/json") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "POST" && url.pathname === "/api/ask") {
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 10_000) return send(res, 413, '{"error":"too long"}'); }
    try {
      const body = JSON.parse(raw || "{}");
      const question = String(body.question || "").trim().slice(0, 300);
      const role = body.role === "manager" || body.role === "vendor" ? body.role : "";
      if (!question) return send(res, 400, '{"error":"empty question"}');
      const started = Date.now();
      try {
        const out = await answer(question, role);
        save(question, out);
        return send(res, 200, JSON.stringify({ sample: false, tookMs: Date.now() - started, ...out }));
      } catch (err) {
        console.error("ask failed:", err.message);
        const saved = loadSaved()[key(question)];
        if (saved) return send(res, 200, JSON.stringify({ sample: false, saved: true, tookMs: Date.now() - started, ...saved }));
        return send(res, 502, '{"error":"failed"}');
      }
    } catch (err) {
      return send(res, 400, '{"error":"bad request"}');
    }
  }

  if (req.method === "POST" && url.pathname === "/api/operators") {
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 2000) return send(res, 413, '{"error":"too long"}'); }
    let area = "";
    let kind = "operators";
    let name = "";
    let page = 0;
    try { const b = JSON.parse(raw || "{}"); area = String(b.area || "").trim().slice(0, 60); if (b.kind === "vendors") kind = "vendors"; name = String(b.name || "").replace(/["\n]/g, " ").trim().slice(0, 60); page = Math.max(0, Math.min(9, parseInt(b.more, 10) || 0)); } catch { return send(res, 400, '{"error":"bad request"}'); }
    if (!area) return send(res, 400, '{"error":"empty area"}');
    const k = kind + " " + area;
    // Streams one JSON line per batch so operators appear on the page as they are found
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
    try {
      const out = await operators(area, (batch) => res.write(JSON.stringify({ operators: batch }) + "\n"), kind, name, page);
      // Live web search returns slightly different pages each run, so results are added to what was found
      // before for this area. The list only grows, and the count stays steady between searches.
      const before = (loadSaved()[key(k)] || {}).operators || [];
      if (before.length) {
        const have = new Set(out.operators.map((o) => opKey(o.name)));
        for (const o of before) if (!have.has(opKey(o.name))) { out.operators.push(o); have.add(opKey(o.name)); }
        out.operators.sort((a, b) => (b.website ? 1 : 0) - (a.website ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
        out.work.verified = out.operators.length;
      }
      if (out.operators.length) {
        res.write(JSON.stringify({ replace: { operators: out.operators } }) + "\n");
        res.write(JSON.stringify({ step: "Finishing up" }) + "\n");
        await Promise.all(out.operators.filter((o) => !o.website).slice(0, 60).map(async (o) => { const site = await findSite(o); if (site) { o.website = site; o.siteFound = true; res.write(JSON.stringify({ site: { name: o.name, website: site } }) + "\n"); } }));
        await findContacts(out.operators, (o) => res.write(JSON.stringify({ contact: { name: o.name, phone: o.phone || "", email: o.email || "" } }) + "\n"));
        out.tookMs = Date.now() - (Date.now() - out.tookMs);
        save(k, out);
      }
      else { const saved = loadSaved()[key(k)]; if (saved) res.write(JSON.stringify({ operators: saved.operators, saved: true }) + "\n"); }
      res.write(JSON.stringify({ done: true, place: area, tookMs: out.tookMs, work: out.work }) + "\n");
    } catch (err) {
      console.error("operators failed:", err.message);
      const saved = loadSaved()[key(k)];
      if (saved) res.write(JSON.stringify({ operators: saved.operators, saved: true }) + "\n");
      res.write(JSON.stringify({ done: true, place: area, tookMs: 0, work: (saved && saved.work) || { read: 0, listed: 0, verified: 0, skills: ["Search"] } }) + "\n");
    }
    return res.end();
  }

  if (req.method === "POST" && url.pathname === "/api/company") {
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 2000) return send(res, 413, '{"error":"too long"}'); }
    let name = "";
    try { name = String(JSON.parse(raw || "{}").company || "").trim().slice(0, 80); } catch { return send(res, 400, '{"error":"bad request"}'); }
    if (!name) return send(res, 400, '{"error":"empty company"}');
    const k = "company " + name;
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
    const line = (o) => res.write(JSON.stringify(o) + "\n");
    const replay = (sv) => { line({ profile: { company: sv.company, website: sv.website, phone: sv.phone, email: sv.email, apply: sv.apply }, saved: true }); if ((sv.requirements || []).length) line({ requirements: sv.requirements }); line({ markets: sv.markets }); line({ done: true, place: sv.place, tookMs: 0, work: sv.work, saved: true }); };
    try {
      const out = await company(name, line);
      if (out.markets.length) { save(k, out); line({ done: true, place: out.place, tookMs: out.tookMs, work: out.work }); }
      else { const sv = loadSaved()[key(k)]; if (sv) replay(sv); else line({ done: true, place: out.place, tookMs: out.tookMs, work: out.work }); }
    } catch (err) {
      console.error("company failed:", err.message);
      const sv = loadSaved()[key(k)];
      if (sv) replay(sv); else line({ error: true });
    }
    return res.end();
  }

  if (req.method === "POST" && url.pathname === "/api/markets") {
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 2000) return send(res, 413, '{"error":"too long"}'); }
    let place = "";
    try { place = String(JSON.parse(raw || "{}").place || "").trim().slice(0, 60); } catch { return send(res, 400, '{"error":"bad request"}'); }
    if (!place) return send(res, 400, '{"error":"empty place"}');
    const k = "markets " + place;
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
    const line = (o) => res.write(JSON.stringify(o) + "\n");
    const replay = (sv) => { line({ profile: { company: sv.company, website: sv.website, phone: sv.phone, email: sv.email, apply: sv.apply }, saved: true }); if ((sv.requirements || []).length) line({ requirements: sv.requirements }); line({ markets: sv.markets }); line({ done: true, place: sv.place, tookMs: 0, work: sv.work, saved: true }); };
    try {
      const out = await markets(place, line);
      if (out.markets.length) { save(k, out); line({ done: true, place: out.place, tookMs: out.tookMs, work: out.work }); }
      else { const sv = loadSaved()[key(k)]; if (sv) replay(sv); else line({ done: true, place: out.place, tookMs: out.tookMs, work: out.work }); }
    } catch (err) {
      console.error("markets failed:", err.message);
      const sv = loadSaved()[key(k)];
      if (sv) replay(sv); else line({ error: true });
    }
    return res.end();
  }

  // Shows a PDF form inside the app. Only files this server itself listed as forms can be opened.
  // ---- Supabase: saves each browser's checklists and stars in a database table (app_state). Off until SUPABASE_URL and SUPABASE_KEY are set. ----
  if (url.pathname === "/api/store") {
    const SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_KEY;
    if (!SB || !KEY) return send(res, 200, '{"on":false}');
    const head = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
    const okId = (v) => /^[a-z0-9-]{8,40}$/.test(v);
    try {
      if (req.method === "GET") {
        const device = String(url.searchParams.get("device") || ""); if (!okId(device)) return send(res, 400, '{"error":"bad device"}');
        const r = await fetch(`${SB}/rest/v1/app_state?device_id=eq.${device}&select=kind,data`, { headers: head, signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error("read " + r.status);
        return send(res, 200, JSON.stringify({ on: true, rows: await r.json() }));
      }
      if (req.method === "POST") {
        let raw = ""; for await (const chunk of req) { raw += chunk; if (raw.length > 400000) return send(res, 413, '{"error":"too long"}'); }
        const b = JSON.parse(raw || "{}");
        if (!okId(String(b.device || "")) || !["checklists", "stars"].includes(b.kind)) return send(res, 400, '{"error":"bad request"}');
        const r = await fetch(`${SB}/rest/v1/app_state?on_conflict=device_id,kind`, { method: "POST", headers: { ...head, Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ device_id: b.device, kind: b.kind, data: b.data ?? null, updated_at: new Date().toISOString() }), signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error("write " + r.status);
        return send(res, 200, '{"on":true,"saved":true}');
      }
    } catch (err) { console.error("store failed:", err.message); return send(res, 502, '{"on":true,"error":"store failed"}'); }
    return send(res, 405, '{"error":"method"}');
  }

  if (req.method === "GET" && url.pathname === "/api/file") {
    const u = String(url.searchParams.get("u") || "");
    if (!allowedFiles.has(u)) return send(res, 403, '{"error":"not listed"}');
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (MarketPass form viewer)" } });
      const type = r.headers.get("content-type") || "";
      if (!r.ok || !/pdf/i.test(type)) return send(res, 415, '{"error":"not a pdf"}');
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 25 * 1024 * 1024) return send(res, 413, '{"error":"too large"}');
      res.writeHead(200, { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff" });
      return res.end(buf);
    } catch { return send(res, 502, '{"error":"failed"}'); }
  }

  if (req.method === "GET" && url.pathname === "/api/suggest") {
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 60);
    if (q.length < 3) return send(res, 200, '{"suggestions":[]}');
    try { return send(res, 200, JSON.stringify({ suggestions: await suggest(q) })); }
    catch (err) { console.error("suggest failed:", err.message); return send(res, 200, '{"suggestions":[]}'); }
  }

  if (req.method !== "GET") return send(res, 405, '{"error":"method"}');
  const file = path.normalize(path.join(PUBLIC, url.pathname === "/" ? "index.html" : url.pathname));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, "Forbidden", "text/plain");
  fs.readFile(file, (err, data) => err ? send(res, 404, "Not found", "text/plain") : send(res, 200, data, TYPES[path.extname(file)] || "application/octet-stream"));
}).listen(PORT, "127.0.0.1", () => console.log(`Open http://localhost:${PORT}`));
