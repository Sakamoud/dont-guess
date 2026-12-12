// The page only knows one thing about the server: POST /api/ask returns the JSON shape described in server.js.
(function () {
  const C = window.APP_CONFIG;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  // "anaheim.net/library/hours" reads as a specific page; a bare domain does not
  const pageRef = (s) => {
    try { const u = new URL(s.url); const p = u.pathname.replace(/\/$/, ""); return u.hostname.replace(/^www\./, "") + (p.length > 28 ? p.slice(0, 27) + "…" : p); }
    catch { return s.domain || ""; }
  };

  const STEPS = ["Searching official pages", "Reading the pages", "Writing the answer from that text only", "Checking every quote word for word"];
  const form = $("#askForm"), input = $("#q"), btn = $("#askBtn"), desk = $("#result"), examples = $("#examples");
  const filed = $("#filed"), filedList = $("#filedList"), status = $("#status");
  const slips = []; // finished slips, so earlier answers and refusals stay reachable
  let busy = false, slipNo = 0;

  // Text from config.js
  document.title = C.name;
  $("#brandName").textContent = C.name;
  $("#brandPlace").textContent = C.place;
  $("#tagline").textContent = C.tagline;
  $("#sub").textContent = C.sub;
  $("#askLabel").textContent = C.askLabel;
  $("#foot").textContent = C.footer;
  input.placeholder = C.placeholder;
  C.examples.forEach((q) => {
    const li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.textContent = q;
    b.addEventListener("click", () => ask(q));
    li.appendChild(b); examples.appendChild(li);
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value, document.body.dataset.view === "askop" ? "manager" : "vendor"); });
  // The two doors: a manager applies to the city, a vendor applies to the manager. Each door asks the matching question for the city typed.
  const DOORS = {
    manager: (city, site) => `What does a market operator${site ? ` (${site})` : ""} need to open a new farmers market in ${city}, California? List everything in one checklist: what the city requires, what its county requires (health permit) and what the state requires (certification), and who issues each one. Also name the city department or person in ${city} responsible for approving farmers markets or special events, with their phone or email, and give that as the contact.`,
    vendor: (city) => `What does the farmers market in ${city}, California require from vendors who want to sell there, and who is the manager to apply to?`
  };
  $("#doorForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const city = $("#city").value.trim() || (window.viewStart ? window.viewStart() : ""); if (!city) { $("#city").focus(); return; }
    const view = document.body.dataset.view;
    if (view === "find" || view === "company" || view === "directory" || view === "vendors") { if (window.findMarkets) window.findMarkets(view, city); return; }
    if (view === "county") { ask(`What does ${/county/i.test(city) ? city : city + " County"}, California require from a market operator to run a certified farmers market there (health permit, certification and fees), and who issues each one?`, "manager"); return; }
    const role = view === "open" ? "manager" : "vendor";
    ask(DOORS[role](city, ($("#site").value || "").trim()), role, role === "manager" ? `Open a farmers market in ${city}` : `Sell at a farmers market: ${city}`);
  });
  window.askDesk = ask;

  const stampTime = () => {
    const d = new Date();
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + " · " +
      d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  };
  const clock = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  function stamp(kind, main, sub) {
    return `<div class="stamp ${kind}" aria-hidden="true"><span class="stamp-main">${esc(main)}</span><span class="stamp-sub">${esc(sub)}</span></div>`;
  }

  // Every state is the same slip with a different body
  function slip({ question, body, stampHtml = "", extraClass = "", when, no }) {
    return `<div class="slip-wrap enter"><article class="slip ${extraClass}">
      <header class="res-head"><p class="slip-title">Checklist</p><h2 class="res-title">${esc(shownTitle || question)}</h2></header>
      ${body}
    </article></div>`;
  }

  desk.innerHTML = `<div class="mk-empty"><h3>Your checklist appears here</h3><p>Pick a place above. Each step links to the official page it came from, and you can save it as a checklist.</p></div>`;

  function setBusy(on) {
    busy = on;
    btn.disabled = on;
    btn.textContent = on ? "Checking" : "Ask"; $("#doorBtn").disabled = on; document.body.classList.toggle("busy", on);
    desk.setAttribute("aria-busy", on ? "true" : "false");
    document.querySelectorAll("#examples button, #filedList button").forEach((b) => (b.disabled = on));
  }
  function setMode(isSample) {
    $("#mode").dataset.mode = isSample ? "sample" : "live";
    $("#modeText").textContent = isSample === "saved" ? "Saved result, shown offline" : isSample ? "Sample data, not live" : "Live: Tavily + Claude";
  }
  function markAsked(question) {
    examples.querySelectorAll("button").forEach((b) => b.toggleAttribute("aria-current", false));
    const hit = [...examples.querySelectorAll("button")].find((b) => b.textContent === question);
    if (hit) hit.setAttribute("aria-current", "true");
  }

  let shownTitle = "";
  async function ask(raw, role, title) {
    const question = (raw || "").trim();
    if (question && !busy) shownTitle = title || question;
    if (!question || busy) { if (!question) input.focus(); return; }
    setBusy(true);
    input.value = "";
    markAsked(question);
    document.body.classList.add("has-result");
    desk.classList.remove("no-anim");
    slipNo += 1;
    const no = slipNo, when = stampTime();
    // On a phone the slip is below the form, so bring it into view
    if (window.matchMedia("(max-width: 900px)").matches) desk.scrollIntoView({ block: "start" }); else desk.scrollIntoView({ block: "nearest", behavior: "smooth" });
    status.textContent = "Checking the record";

    desk.innerHTML = slip({ question, when, no, body: `<section class="row">${window.loaderHtml ? window.loaderHtml(STEPS[0]) : ""}</section>` });
    const lines = [];
    let at = 0;
    const tick = setInterval(() => {
      if (at >= STEPS.length - 1) return;
      at += 1; if (window.loaderSay) window.loaderSay(desk, STEPS[at]);
    }, 5000);

    try {
      const [res] = await Promise.all([
        // One quiet retry, so a brief server hiccup does not show an error
        (async () => { const go = () => fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, role: role || "" }) });
          try { const r = await go(); if (r.ok) return r; throw new Error("retry"); } catch { await wait(4000); return go(); } })(),
        wait(2000) // long enough to read the lines on video
      ]);
      if (!res.ok) throw new Error("Server said " + res.status);
      const data = await res.json();
      clearInterval(tick);
      lines.forEach((li) => (li.dataset.state = "done"));
      await wait(280);
      setMode(data.saved ? "saved" : !!data.sample);
      if (window.onAnswer) window.onAnswer(data);
      const ok = data.status === "answered", conflict = data.reason === "conflict";
      const html = ok ? answered(question, data, when, no) : handoff(question, data, when, no);
      const verdict = ok ? "Checklist ready" : conflict ? "Sources disagree" : "Ask the office";
      slips.push({ no, question, html, ok, verdict });
      show(slips.length - 1, true);
      status.textContent = ok ? `Checklist ready. ${data.answer.replace(/\s*\[\d+\]/g, "").replace(/\n-? ?/g, " ")}` : `${verdict}. The public pages do not confirm this.`;
    } catch (err) {
      clearInterval(tick);
      desk.innerHTML = slip({
        question, when, no, stampHtml: stamp("no", "Not checked", "no connection"),
        body: `<section class="row"><p class="label">Answer</p><p class="answer">No answer given</p>
               <p class="reason">The search didn't go through, so nothing was checked and nothing was guessed.</p>
               <button type="button" class="btn-quiet">Try again</button></section>`
      });
      status.textContent = "Not checked. The search didn't go through.";
      $(".btn-quiet", desk)?.addEventListener("click", () => ask(question));
    } finally {
      setBusy(false);
    }
  }

  // Put a finished slip on the desk and refresh the list of slips so far
  function show(i, fresh) {
    const s = slips[i];
    desk.classList.toggle("no-anim", !fresh);
    desk.innerHTML = s.html;
    wire(s);
    markAsked(s.question);
    filed.hidden = false;
    filedList.innerHTML = slips.map((x, k) =>
      `<li><button type="button" data-i="${k}" ${k === i ? 'aria-current="true"' : ""}><span class="tab ${x.ok ? "" : "no"}">${esc(x.verdict)}</span><span class="q">${esc(x.question)}</span></button></li>`).join("");
    filedList.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { if (!busy) show(Number(b.dataset.i), false); }));
  }

  function withCitations(text, sources) {
    return esc(text).replace(/\s*\[(\d+)\]/g, (m, n) => {
      const s = sources.find((x) => String(x.n) === n);
      return s ? `<a class="cite" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener" data-n="${n}" aria-label="Source ${n}: ${esc(s.title)}">${n}</a>` : "";
    });
  }
  // The first lines are the answer; lines starting with "- " become a checklist under it
  function renderAnswer(text, sources) {
    const out = []; let list = [];
    const flush = () => { if (list.length) { out.push(`<ul class="reqs plain">${list.map((l) => { const m = l.match(/^([^:]{3,60}):\s+(.+)$/); return m ? `<li><strong>${esc(m[1])}</strong><span>${withCitations(m[2].charAt(0).toUpperCase() + m[2].slice(1), sources)}</span></li>` : `<li><span>${withCitations(l, sources)}</span></li>`; }).join("")}</ul>`); list = []; } };
    const long = text.replace(/\s*\[\d+\]/g, "").length > 150;
    for (const raw of String(text).split(/\n+/)) {
      const line = raw.trim(); if (!line) continue;
      if (/^[-•]\s+/.test(line)) list.push(line.replace(/^[-•]\s+/, ""));
      else { flush(); out.push(`<p class="${out.length ? "answer-more" : "answer" + (long ? " long" : "")}">${withCitations(line, sources)}</p>`); }
    }
    flush();
    return out.join("");
  }
  const contactRow = (d) => d.contact && d.contact.value ? `<section class="row"><p class="label">${shownTitle && /^Open a farmers market/i.test(shownTitle) ? "Who is responsible" : "Who to ask"}</p><p class="contact">${esc(d.contact.label)}<br>${d.contact.href ? `<a href="${esc(d.contact.href)}" target="_blank" rel="noopener">${esc(d.contact.value)}</a>` : esc(d.contact.value)}</p></section>` : "";
  const pageLink = (s) => `<a class="rec-title" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.title)}</a><span class="rec-domain">${esc(pageRef(s))}</span>`;

  function records(sources, highlight) {
    return `<ol class="records ${highlight ? "" : "plain"}">` + sources.map((s) => `<li id="rec-${esc(s.n)}">
      <span class="rec-n">${esc(s.n)}</span>
      <div>${pageLink(s)}${s.snippet ? `<p class="rec-quote">${highlight ? `<mark>${esc(s.snippet)}</mark>` : esc(s.snippet)}</p>` : ""}</div></li>`).join("") + "</ol>";
  }

  function foot(d, n) {
    const time = d.tookMs >= 100 ? (d.tookMs / 1000).toFixed(1) + "s" : "";
    const w = d.work || {};
    const model = w.model ? "Claude " + w.model.replace(/^claude-/, "").replace(/-(\d)-(\d)$/, " $1.$2").replace(/-(\d)$/, " $1").replace(/^./, (c) => c.toUpperCase()) : "";
    const parts = [
      w.skills ? "Tavily " + w.skills.join(" + ") : "",
      w.searched ? `${w.searched} results found, ${plural(w.read || n, "page")} read` : `Checked ${plural(n, "page")}`,
      model,
      w.quotesChecked ? `${w.quotesVerified} of ${w.quotesChecked} quotes matched word for word` : "",
      d.saved ? "saved result" : time
    ].filter(Boolean);
    return `<p class="slip-foot">${parts.map(esc).join(" · ")}${d.sample ? " · sample data" : ""}</p>`;
  }

  const askRow = (d, label) => (d.ask || []).length ? `<section class="row"><p class="label">${label}</p><ul class="reqs plain ask-list">${d.ask.map((q) => `<li><span>${esc(q)}</span></li>`).join("")}</ul></section>` : "";
  const sourcesRow = (src, highlight) => src.length ? `<details class="row srcs"><summary>Where this comes from · ${plural(src.length, "official page")}</summary>${records(src, highlight)}</details>` : "";

  // The button carries everything the saved checklist needs, so it still works after a refresh
  const formsRow = (d) => (d.forms || []).length ? `<section class="row"><p class="label">Applications and forms</p>${window.formsHtml ? window.formsHtml(d.forms) : ""}</section>` : "";
  const saveRow = (d) => {
    const clean = (t) => t.replace(/\s*\[\d+\]/g, "").replace(/\s+([.,])/g, "$1").trim();
    const lines = String(d.answer || "").split(/\n+/).map((x) => x.trim()).filter((x) => /^[-•]\s+/.test(x)).map((x) => clean(x.replace(/^[-•]\s+/, "")));
    const items = [...lines, ...(d.ask || []).map((q) => "Ask: " + q)];
    if (!items.length) return "";
    const pack = { title: shownTitle, items, contact: d.contact && d.contact.value ? `${d.contact.label}: ${d.contact.value}` : "", forms: d.forms || [] };
    return `<section class="row save-row"><button type="button" class="btn btn-save" data-save="${esc(JSON.stringify(pack))}">Create checklist</button><span class="save-hint">${plural(items.length, "step")}${(d.forms || []).length ? ` and ${plural(d.forms.length, "form")}` : ""} · saved on this computer</span></section>`;
  };
  desk.addEventListener("click", (e) => {
    const b = e.target.closest(".btn-save"); if (b && window.saveChecklist) { window.saveChecklist(JSON.parse(b.dataset.save)); b.closest(".save-row").innerHTML = `<span class="saved-ok">Saved to My checklists</span><button type="button" class="btn btn-open-saved">Open My checklists</button>`; if (window.keepDesk) window.keepDesk(); return; }
    if (e.target.closest(".btn-open-saved") && window.goView) window.goView("saved");
  });

  function answered(question, d, when, no) {
    const src = d.sources || [];
    return slip({
      question, when, no,
      body: `<section class="row"><p class="label">What you need</p>${renderAnswer(d.answer, src)}</section>
             ${askRow(d, "Still to ask")}
             ${formsRow(d)}
             ${saveRow(d)}
             ${contactRow(d)}
             ${sourcesRow(src, true)}
             ${foot(d, src.length)}`
    });
  }

  function handoff(question, d, when, no) {
    const src = d.sources || [];
    const claims = (d.conflicts || []).map((c) => {
      const s = src.find((x) => x.n === c.source);
      return `<li><span class="rec-n">${esc(s ? s.n : "")}</span><div><p class="claim-text"><mark>${esc(c.claim)}</mark></p>${s ? `<span class="claim-src">${pageLink(s)}</span>` : ""}</div></li>`;
    }).join("");
    return slip({
      question, when, no,
      body: `<section class="row"><p class="label">What we found</p>
               <p class="answer">${esc(d.reason === "conflict" ? "Two official pages disagree" : "This isn't published online")}</p>
               <p class="reason">${esc(d.handoffReason)}</p>
               ${claims ? `<ul class="claims">${claims}</ul>` : ""}
             </section>
             ${askRow(d, "Your checklist: ask the office")}
             ${formsRow(d)}
             ${saveRow(d)}
             ${contactRow(d)}
             ${sourcesRow(src, false)}
             ${foot(d, src.length)}`
    });
  }

  function wire(s) {
    // Hovering a citation number points at its page in the record
    desk.querySelectorAll(".cite").forEach((a) => {
      const rec = document.getElementById("rec-" + a.dataset.n);
      if (!rec) return;
      const on = () => rec.classList.add("lit"), off = () => rec.classList.remove("lit");
      a.addEventListener("mouseenter", on); a.addEventListener("mouseleave", off);
      a.addEventListener("focus", on); a.addEventListener("blur", off);
    });
    // Checklist lines can be ticked off
    desk.querySelectorAll(".reqs.tick-here li").forEach((li) => { li.tabIndex = 0; li.setAttribute("role", "checkbox"); li.setAttribute("aria-checked", "false"); const t = () => li.setAttribute("aria-checked", String(li.classList.toggle("ticked"))); li.addEventListener("click", (e) => { if (!e.target.closest("a")) t(); }); li.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); t(); } }); });
    const hb = $(".btn-handoff", desk);
    if (hb) hb.addEventListener("click", () => {
      $(".stub-body", desk).innerHTML = `<p class="handed" tabindex="-1">${esc(C.handedText)} · ${esc(clock())}</p>`;
      $(".note", desk).hidden = false;
      $(".handed", desk).focus(); // keep keyboard focus on the slip instead of losing it
      status.textContent = C.handedText;
      s.html = desk.innerHTML; // so coming back to this slip shows it as handed off
    });
  }
})();
