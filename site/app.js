// Dead Reckoning: renders the page from data/cv.json (synced from the CV) and data/curated.json (hand-written).
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const soon = t => `<span class="soon">Coming soon</span>`;
const $ = id => document.getElementById(id);

Promise.all(["data/cv.json", "data/curated.json"].map(u => fetch(u, {cache: "no-cache"}).then(r => r.json())))
  .then(([cv, cu]) => { render(cv, cu); initRail(); initLog(); initCarousel(cu.caseStudy); })
  .catch(err => console.error("Could not load site data", err));

function render(cv, cu) {
  const current = cv.experience[0] || {};
  const fields = { ...cu, name: cv.name, workingTitle: current.title, updated: fmtDate(cv.meta?.updated) };
  document.querySelectorAll("[data-k]").forEach(el => el.textContent = fields[el.dataset.k] ?? "");
  document.querySelectorAll('[data-link="linkedin"]').forEach(a => a.href = cu.linkedin);

  // CV download: only shown if the PDF actually exists
  if (cv.meta?.pdf) {
    const href = "cv/" + encodeURIComponent(cv.meta.pdf);
    fetch(href, {method: "HEAD"}).then(r => {
      if (!r.ok) return;
      document.querySelectorAll("[data-cv]").forEach(a => { a.href = href; a.download = cv.meta.pdf; a.hidden = false; });
    }).catch(() => {});
  }

  $("ports").innerHTML = cu.ports.map(p => p === cu.currentPort
    ? `<span class="port now">📍 ${esc(p)} · current port</span>` : `<span class="port">${esc(p)}</span>`).join("");

  $("glance").innerHTML = cu.glance.map(g => `<div class="card stat"><div class="n">${esc(g.n)}</div><div class="l">${esc(g.l)}</div><div class="w">${esc(g.w)}</div><div class="co">${esc(g.co)}</div></div>`).join("");

  $("toolkit").innerHTML = cu.toolkit.map(t => `<div class="card skill"><span class="tag">${esc(t.tag)}</span><h3>${esc(t.h)}</h3><p>${esc(t.p)}</p></div>`).join("");

  $("log").innerHTML = cv.experience.map(e => `
    <div class="stop card" tabindex="0" role="button" aria-expanded="false">
      <div class="head"><div><div class="role">${esc(e.title)} · ${esc(e.company)}</div><div class="meta">${esc(e.dates)} · ${esc(e.location.split(",")[0])}</div></div><span class="chev">⌄</span></div>
      <div class="body"><div><ul>${e.bullets.map(b => `<li>${esc(b)}</li>`).join("")}</ul></div></div>
    </div>`).join("");

  const cs = cu.caseStudy;
  $("case-title").textContent = cs.title; $("dlg-title").textContent = cs.title;
  $("case-sub").textContent = cs.sub;
  $("case").innerHTML = cs.steps.map(s => `<div class="step"><b>${esc(s.label)}</b>${s.text ? esc(s.text) : soon()}</div>`).join("");

  $("dives").innerHTML = cu.sideDives.map(d => `<div class="card proj"><div class="kind">${esc(d.kind)}</div><h3>${esc(d.name)}</h3>
    <p>${d.text ? esc(d.text) : soon()}</p><div class="tools">${(d.tools || []).map(t => `<span>${esc(t)}</span>`).join("")}</div></div>`).join("");

  $("edu").innerHTML = cv.education.map(e => `<p><b>${esc(e.degree)}</b><br>${esc(e.institution.split(",")[0])}${
    e.bullets.some(b => /distinction/i.test(b)) ? " · Distinction dissertation" : ""}</p>`).join("");

  $("certs").innerHTML = cu.certifications.map(c => `<a class="cert" href="${esc(c.image)}" target="_blank" rel="noopener">
      <img src="${esc(c.image)}" alt="${esc(c.name)} certificate" loading="lazy"><span><b>${esc(c.name)}</b><small>${esc(c.issuer)} · ${esc(c.issued)}${c.expires ? " – " + esc(c.expires) : ""}</small></span></a>`).join("")
    + cu.achievements.map(a => `<p>${a.text ? esc(a.text) : soon()}</p>`).join("");

  $("skills").innerHTML = cv.skills.map(g => `<div class="grp">${esc(g.group)}</div><div class="tools">${g.items.map(i => `<span>${esc(i)}</span>`).join("")}</div>`).join("");
}

function fmtDate(iso) {
  return iso ? new Date(iso).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"}) : "";
}

/* depth rail: one point per zone, the diver follows scroll */
function initRail() {
  const zones = [...document.querySelectorAll("[data-zone]")];
  const pts = [...document.querySelectorAll(".rail .pt")];
  const diver = document.querySelector(".diver");
  const TOP = 90, PAD = 40, len = () => innerHeight - TOP - PAD;
  const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const onScroll = () => {
    diver.style.top = (TOP + (scrollY / maxScroll()) * len() - 24) + "px";
    let active = 0;
    zones.forEach((z, i) => { if (scrollY + innerHeight * 0.4 >= z.offsetTop) active = i; });
    pts.forEach((p, i) => p.classList.toggle("on", i === active));
  };
  const layout = () => {
    zones.forEach((z, i) => pts[i].style.top = (TOP + Math.min(1, Math.max(0, (z.offsetTop - 80) / maxScroll())) * len() - 7) + "px");
    onScroll();
  };
  pts.forEach(p => p.addEventListener("click", () => $(p.dataset.go).scrollIntoView({behavior: "smooth"})));
  addEventListener("scroll", onScroll, {passive: true});
  addEventListener("resize", layout);
  addEventListener("load", layout);
  document.fonts?.ready.then(layout);
  layout();
}

/* voyage log: click anywhere on a card; all close when the visitor leaves the section */
function initLog() {
  const stops = [...document.querySelectorAll(".stop")];
  const set = (s, o) => { s.classList.toggle("open", o); s.setAttribute("aria-expanded", o); };
  stops.forEach(s => {
    s.addEventListener("click", () => set(s, !s.classList.contains("open")));
    s.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); s.click(); } });
  });
  new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) stops.forEach(s => set(s, false)); }))
    .observe($("log-sec"));
}

/* voyage details carousel */
function initCarousel(cs) {
  const dlg = $("voyage"), box = $("slides"), dots = dlg.querySelector(".dots");
  cs.screens.forEach((s, i) => {
    const d = document.createElement("div");
    d.className = "slide";
    d.innerHTML = s.image ? `<img src="${esc(s.image)}" alt="${esc(s.caption || "Screen " + (i + 1))}">`
                          : `<b>Screen ${i + 1}</b><span>Screenshot coming soon</span>`;
    box.insertBefore(d, box.querySelector(".prev"));
    const b = document.createElement("button");
    b.setAttribute("aria-label", "Screen " + (i + 1));
    b.onclick = () => show(i);
    dots.appendChild(b);
  });
  const slides = [...box.querySelectorAll(".slide")];
  let idx = 0;
  const show = i => {
    idx = (i + slides.length) % slides.length;
    slides.forEach((s, j) => s.classList.toggle("on", j === idx));
    [...dots.children].forEach((d, j) => d.classList.toggle("on", j === idx));
  };
  $("openVoyage").onclick = () => { show(0); dlg.showModal(); };
  dlg.querySelector(".x").onclick = () => dlg.close();
  dlg.querySelector(".prev").onclick = () => show(idx - 1);
  dlg.querySelector(".next").onclick = () => show(idx + 1);
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("keydown", e => { if (e.key === "ArrowLeft") show(idx - 1); if (e.key === "ArrowRight") show(idx + 1); });
}
