// Floating assistant: pick vendor or market operator, ask anything, get an answer built only from official pages.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fab = $("#fab"), chat = $("#chat"), log = $("#chatLog"), form = $("#chatForm"), input = $("#chatQ"), send = $("#chatSend");
  let role = "vendor", busy = false;
  const EX = {
    vendor: ["What health permit do I need to sell food at a market in Orange County?", "Do I need a seller's permit to sell at a farmers market?"],
    manager: ["What does Orange County charge for a certified farmers' market health permit?", "Who issues the certified farmers' market certificate?"]
  };
  const hint = () => `<div class="chat-hint"><p>Ask anything about ${role === "vendor" ? "selling at a market" : "opening or running a market"} in California. If the official pages don't say, you get the questions to ask and who to call.</p>${EX[role].map((q) => `<button type="button" class="chat-ex" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>`;
  const open = (on) => { chat.hidden = !on; fab.setAttribute("aria-expanded", String(on)); fab.classList.toggle("on", on); if (on) { if (!log.children.length) log.innerHTML = hint(); input.focus(); } };
  fab.addEventListener("click", () => open(chat.hidden));
  $("#chatClose").addEventListener("click", () => open(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !chat.hidden) open(false); });
  chat.querySelectorAll("[data-role]").forEach((b) => b.addEventListener("click", () => {
    role = b.dataset.role;
    chat.querySelectorAll("[data-role]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    if (log.querySelector(".chat-hint") && log.children.length === 1) log.innerHTML = hint();
    input.focus();
  }));

  const clean = (t) => String(t).replace(/\s*\[\d+\]/g, "").replace(/\s+([.,])/g, "$1").trim();
  function render(q, d) {
    const lines = String(d.answer || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    const bullets = lines.filter((x) => /^[-•]\s+/.test(x)).map((x) => clean(x.replace(/^[-•]\s+/, "")));
    const lead = lines.filter((x) => !/^[-•]\s+/.test(x)).map(clean);
    const ask = d.ask || [], src = d.sources || [];
    const ok = d.status === "answered";
    const items = [...bullets, ...ask.map((x) => "Ask: " + x)];
    const pack = { title: q.length > 70 ? q.slice(0, 67) + "…" : q, items, contact: d.contact && d.contact.value ? `${d.contact.label}: ${d.contact.value}` : "", forms: d.forms || [] };
    const row = (t) => { const m = t.match(/^([^:]{3,60}):\s+(.+)$/); return m ? `<li><strong>${esc(m[1])}</strong><span>${esc(m[2].charAt(0).toUpperCase() + m[2].slice(1))}</span></li>` : `<li><span>${esc(t)}</span></li>`; };
    return `<article class="chat-a">
      ${ok ? lead.map((p) => `<p>${esc(p)}</p>`).join("") : `<p><strong>${d.reason === "conflict" ? "Two official pages disagree" : "This isn't published online"}</strong></p><p>${esc(d.handoffReason || "")}</p>`}
      ${bullets.length ? `<ul class="reqs plain">${bullets.map(row).join("")}</ul>` : ""}
      ${ask.length ? `<p class="chat-label">Ask the office</p><ul class="reqs plain ask-list">${ask.map((x) => `<li><span>${esc(x)}</span></li>`).join("")}</ul>` : ""}
      ${pack.contact ? `<p class="chat-contact"><strong>Who to ask.</strong> ${esc(pack.contact)}</p>` : ""}
      ${(d.forms || []).length && window.formsHtml ? `<p class="chat-label">Applications and forms</p>${window.formsHtml(d.forms.slice(0, 3))}` : ""}
      <footer class="chat-foot">
        ${items.length ? `<button type="button" class="btn-save small" data-save="${esc(JSON.stringify(pack))}">Create checklist</button>` : "<span></span>"}
        ${src.length ? `<p class="chat-src">Sources: ${src.filter((s, i, a) => a.findIndex((x) => (x.domain || x.title) === (s.domain || s.title)) === i).slice(0, 3).map((s) => `<a href="${esc(/^https?:/.test(s.url) ? s.url : "#")}" target="_blank" rel="noopener">${esc(s.domain || s.title)}</a>`).join(" · ")}</p>` : ""}
      </footer>
    </article>`;
  }
  async function ask(q) {
    q = q.trim(); if (!q || busy) return;
    busy = true; send.disabled = true; input.value = "";
    const h = log.querySelector(".chat-hint"); if (h) h.remove();
    log.insertAdjacentHTML("beforeend", `<p class="chat-q">${esc(q)}</p><div class="chat-wait">${window.loaderHtml ? window.loaderHtml("Searching official pages") : "Searching"}</div>`);
    const wait = log.lastElementChild; log.scrollTop = log.scrollHeight;
    const steps = ["Reading the pages", "Writing the answer from that text only", "Checking every quote word for word"]; let i = 0;
    const t = setInterval(() => { if (i < steps.length && window.loaderSay) window.loaderSay(wait, steps[i++]); }, 5000);
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: `${q} (Keep it brief and plain: one short sentence, then at most 3 checklist lines of under 14 words each, and at most 2 questions to ask.)`, role }) });
      if (!res.ok) throw new Error("failed");
      wait.outerHTML = render(q, await res.json());
    } catch { wait.outerHTML = `<article class="chat-a"><p><strong>Couldn't reach the search</strong></p><p>Nothing was looked up. Check the connection and ask again.</p></article>`; }
    finally { clearInterval(t); busy = false; send.disabled = false; const a = log.querySelectorAll(".chat-q"); if (a.length) a[a.length - 1].scrollIntoView({ block: "start", behavior: "smooth" }); input.focus(); }
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });
  log.addEventListener("click", (e) => {
    const ex = e.target.closest(".chat-ex"); if (ex) return ask(ex.dataset.q);
    const b = e.target.closest(".btn-save"); if (b && window.saveChecklist) { window.saveChecklist(JSON.parse(b.dataset.save)); b.outerHTML = `<p class="saved-ok">Saved to My Checklists</p>`; }
  });
})();
