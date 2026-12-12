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

  const STEPS = ["Tavily searches official sites", "Tavily extracts the pages", "Claude answers from the text only", "Every quote is checked word for word"];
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
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });
  // The two doors: a manager applies to the city, a vendor applies to the manager. Each door asks the matching question for the city typed.
  const DOORS = {
    manager: (city) => `What permits and approvals do I need to open a farmers market in ${city}, California, and who issues each one?`,
    vendor: (city) => `What does the farmers market in ${city}, California require from vendors who want to sell there, and who is the manager to apply to?`
  };
  $("#doorForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const city = $("#city").value.trim(); if (!city) { $("#city").focus(); return; }
    const view = document.body.dataset.view;
    if (view === "find") { if (window.findMarkets) window.findMarkets(city); return; }
    const role = view === "open" ? "manager" : "vendor";
    ask(DOORS[role](city), role);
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
      <header class="slip-head">
        <div class="slip-meta">
          <p class="slip-title">Answer on record</p>
          <p>${no ? "No. " + String(no).padStart(3, "0") + " · " : ""}${esc(when || stampTime())}</p>
          <p>${esc(C.place)}</p>
        </div>
        ${stampHtml}
      </header>
      <section class="row"><p class="label">Asked</p><p class="asked">${esc(question)}</p></section>
      ${body}
    </article></div>`;
  }

  desk.innerHTML = slip({
    question: "No question yet", extraClass: "blank",
    body: `<section class="row"><p class="label">Answer</p><div class="rule"></div><div class="rule"></div></section>
           <section class="row"><p class="label">From the record</p><div class="rule"></div></section>`
  });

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

  async function ask(raw, role) {
    const question = (raw || "").trim();
    if (!question || busy) { if (!question) input.focus(); return; }
    setBusy(true);
    input.value = "";
    markAsked(question);
    document.body.classList.add("has-result");
    desk.classList.remove("no-anim");
    slipNo += 1;
    const no = slipNo, when = stampTime();
    // On a phone the slip is below the form, so bring it into view
    if (window.matchMedia("(max-width: 900px)").matches) desk.scrollIntoView({ block: "start" }); else window.scrollTo({ top: 0 });
    status.textContent = "Checking the record";

    desk.innerHTML = slip({
      question, when, no,
      body: `<section class="row"><p class="label">Checking the record</p><ol class="print">` + STEPS.map((s, i) =>
        `<li data-state="${i === 0 ? "active" : "pending"}"><span>${esc(s)}</span><span class="leader"></span><span class="st"></span></li>`).join("") + `</ol></section>`
    });
    const lines = [...desk.querySelectorAll(".print li")];
    let at = 0;
    const tick = setInterval(() => {
      if (at >= lines.length - 1) return; // the last line stays "working" until the answer arrives
      lines[at].dataset.state = "done"; at += 1; lines[at].dataset.state = "active";
    }, 2600);

    try {
      const [res] = await Promise.all([
        fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, role: role || "" }) }),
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
      const verdict = ok ? "On record" : conflict ? "Pages conflict" : "Not on record";
      slips.push({ no, question, html, ok, verdict });
      show(slips.length - 1, true);
      status.textContent = ok ? `On record. ${data.answer.replace(/\s*\[\d+\]/g, "").replace(/\n-? ?/g, " ")}` : `${verdict}. Not answered, needs a person.`;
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
    const flush = () => { if (list.length) { out.push(`<ul class="reqs">${list.map((l) => `<li>${withCitations(l, sources)}</li>`).join("")}</ul>`); list = []; } };
    const long = text.replace(/\s*\[\d+\]/g, "").length > 150;
    for (const raw of String(text).split(/\n+/)) {
      const line = raw.trim(); if (!line) continue;
      if (/^[-•]\s+/.test(line)) list.push(line.replace(/^[-•]\s+/, ""));
      else { flush(); out.push(`<p class="${out.length ? "answer-more" : "answer" + (long ? " long" : "")}">${withCitations(line, sources)}</p>`); }
    }
    flush();
    return out.join("");
  }
  const contactRow = (d) => d.contact && d.contact.value ? `<section class="row"><p class="label">Who to ask</p><p class="contact">${esc(d.contact.label)}<br>${d.contact.href ? `<a href="${esc(d.contact.href)}" target="_blank" rel="noopener">${esc(d.contact.value)}</a>` : esc(d.contact.value)}</p></section>` : "";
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

  function answered(question, d, when, no) {
    const src = d.sources || [];
    return slip({
      question, when, no,
      stampHtml: stamp("ok", "On record", d.work && d.work.quotesVerified ? `${plural(d.work.quotesVerified, "quote")} verified` : src.length > 1 ? `${src.length} pages agree` : "1 page"),
      body: `<section class="row"><p class="label">Answer</p>${renderAnswer(d.answer, src)}</section>
             <section class="row"><p class="label">From the record</p>${records(src, true)}</section>
             ${foot(d, src.length)}`
    });
  }

  function handoff(question, d, when, no) {
    const src = d.sources || [];
    const conflict = d.reason === "conflict";
    // On a conflict, each highlighted claim carries its own page, so the pages are not listed twice
    const claims = (d.conflicts || []).map((c) => {
      const s = src.find((x) => x.n === c.source);
      return `<li><span class="rec-n">${esc(s ? s.n : "")}</span><div><p class="claim-text"><mark>${esc(c.claim)}</mark></p>${s ? `<span class="claim-src">${pageLink(s)}</span>` : ""}</div></li>`;
    }).join("");
    return slip({
      question, when, no,
      stampHtml: stamp("no", conflict ? "Pages conflict" : "Not on record", "needs a person"),
      body: `<section class="row"><p class="label">Answer</p>
               <p class="answer">${esc(d.headline || "I won't guess on this one")}</p>
               <p class="reason">${esc(d.handoffReason)}</p>
               ${claims ? `<ul class="claims">${claims}</ul>` : ""}
             </section>
             ${claims ? "" : `<section class="row"><p class="label">Pages checked</p>${records(src, false)}</section>`}
             ${contactRow(d)}
             <section class="stub">
               <div class="stub-body">
                 <button type="button" class="btn btn-handoff">${esc(C.handoffLabel)}</button>
                 <span class="stub-hint">${esc(C.handoffHint)}</span>
               </div>
               <dl class="note" hidden>
                 <dt>Question</dt><dd>${esc(question)}</dd>
                 <dt>Checked</dt><dd>${esc(src.map(pageRef).join(", ") || "No pages found")}</dd>
                 <dt>Why stopped</dt><dd>${conflict ? "Public pages give different answers" : "No public page answers this"}</dd>
               </dl>
             </section>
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
