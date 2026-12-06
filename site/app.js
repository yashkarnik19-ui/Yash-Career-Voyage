// Yash's Career Voyage: renders the page from data/cv.json (synced from the CV) and data/curated.json (hand-written).
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const soon = t => `<span class="soon">Coming soon</span>`;
const $ = id => document.getElementById(id);

Promise.all(["data/cv.json", "data/curated.json"].map(u => fetch(u, {cache: "no-cache"}).then(r => r.json())))
  .then(([cv, cu]) => { render(cv, cu); initRail(); initLog(); initGallery(cu); initContact(cu.email); initWhale(); clampCards(); })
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

  // ports of call: hand-written list in curated.json
  $("ports").innerHTML = cu.ports.map(p => `<li class="port${p.current ? " now" : ""}"><i></i>
    <b>${esc(p.city)}</b><small>${esc(p.country)}</small>
    <span>${esc(p.years) || "&nbsp;"}</span>${p.current ? `<em>Current port</em>` : ""}</li>`).join("");

  $("glance").innerHTML = cu.glance.map(g => `<div class="card stat"><div class="n">${esc(g.n)}</div><div class="l">${esc(g.l)}</div><div class="w">${esc(g.w)}</div></div>`).join("");

  $("toolkit").innerHTML = cu.toolkit.map(t => `<div class="card skill"><span class="tag">${esc(t.tag)}</span><h3>${esc(t.h)}</h3><p>${esc(t.p)}</p></div>`).join("");

  $("log").innerHTML = cv.experience.map(e => `
    <div class="stop card" tabindex="0" role="button" aria-expanded="false">
      <div class="head"><div><div class="role">${esc(e.title)} · ${esc(e.company)}</div><div class="meta">${esc(e.dates)} · ${esc(e.location.split(",")[0])}</div></div><span class="chev">⌄</span></div>
      <div class="body"><div><ul>${e.bullets.map(b => `<li>${esc(b)}</li>`).join("")}</ul></div></div>
    </div>`).join("");

  const cs = cu.caseStudy;
  $("case-title").textContent = cs.title;
  $("case-sub").textContent = cs.sub;
  $("case").innerHTML = cs.steps.map((s, i) => `<div class="step"><b><span>0${i + 1}</span>${esc(s.label)}</b>${s.text ? esc(s.text) : soon()}</div>`).join("");
  $("case-teams").innerHTML = (cs.teams || []).length ? `<small>Five dashboards, one per team</small>` + cs.teams.map(t => `<span>${esc(t)}</span>`).join("") : "";

  $("dives").innerHTML = cu.sideDives.map((d, i) => `<div class="card proj"><div class="kind">${esc(d.kind)}</div><h3>${esc(d.name)}</h3>
    <p>${d.text ? esc(d.text) : soon()}</p><div class="tools">${(d.tools || []).map(t => `<span>${esc(t)}</span>`).join("")}</div>
    ${(d.screens || []).length ? `<button class="peek" data-dive="${i}" aria-label="View ${esc(d.name)} screens">▣ Screens</button>` : ""}</div>`).join("");

  // education: degree (years) from the CV, extra bullets from curated.json
  $("edu").innerHTML = cv.education.map(e => {
    const y = (e.dates.match(/\d{4}/g) || []), yrs = y.length > 1 ? ` (${y[0]}–${y[y.length - 1].slice(2)})` : y[0] ? ` (${y[0]})` : "";
    const notes = Object.entries(cu.educationNotes || {}).find(([k]) => e.degree.startsWith(k))?.[1] || [];
    return `<div class="edu"><b>${esc(e.degree)}${yrs}</b><small>${esc(e.institution.split(",")[0])}</small>
      ${notes.length ? `<ul>${notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}</div>`;
  }).join("");

  $("certs").innerHTML = cu.certifications.map(c => `<a class="cert" href="${esc(c.image)}" target="_blank" rel="noopener">
      <img src="${esc(c.image)}" alt="${esc(c.name)} certificate" loading="lazy"><span><b>${esc(c.name)}${c.id ? ` <span class="cid">(ID ${esc(c.id)})</span>` : ""}</b><small>${esc(c.issuer)} · ${esc(c.issued)}${c.expires ? " – " + esc(c.expires) : ""}</small></span></a>`).join("")
    + cu.achievements.map(a => `<p>${a.text ? esc(a.text) : soon()}</p>`).join("");

  $("skills").innerHTML = cv.skills.filter(g => !cu.skillGroups || cu.skillGroups.includes(g.group)).map(g => `<div class="grp">${esc(g.group)}</div><div class="tools">${g.items.map(i => `<span>${esc(i)}</span>`).join("")}</div>`).join("");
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
    const f = Math.min(1, scrollY / maxScroll());
    diver.style.top = (TOP + f * len() - 24) + "px";
    let active = 0;
    zones.forEach((z, i) => { if (scrollY + innerHeight * 0.4 >= z.offsetTop) active = i; });
    pts.forEach((p, i) => p.classList.toggle("on", i === active));
    $("depthZone").textContent = pts[active].textContent;   // header depth gauge
    $("depthM").textContent = Math.round(f * 100) + " m";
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

/* screenshot carousel, shared by the case study and the side dives */
function initGallery(cu) {
  const dlg = $("voyage"), box = $("slides"), dots = dlg.querySelector(".dots");
  let slides = [], idx = 0;
  const show = i => {
    idx = (i + slides.length) % slides.length;
    slides.forEach((s, j) => s.classList.toggle("on", j === idx));
    [...dots.children].forEach((d, j) => d.classList.toggle("on", j === idx));
  };
  const open = (title, screens) => {
    box.querySelectorAll(".slide").forEach(s => s.remove()); dots.innerHTML = "";
    $("dlg-title").textContent = title;
    screens.forEach((s, i) => {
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
    slides = [...box.querySelectorAll(".slide")];
    dlg.classList.toggle("single", slides.length < 2);
    show(0); dlg.showModal();
  };
  $("openVoyage").onclick = () => open("Voyage details · " + cu.caseStudy.title, cu.caseStudy.screens);
  document.querySelectorAll("[data-dive]").forEach(b => b.onclick = () => {
    const d = cu.sideDives[b.dataset.dive]; open(d.name, d.screens);
  });
  dlg.querySelector(".x").onclick = () => dlg.close();
  dlg.querySelector(".prev").onclick = () => show(idx - 1);
  dlg.querySelector(".next").onclick = () => show(idx + 1);
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("keydown", e => { if (e.key === "ArrowLeft") show(idx - 1); if (e.key === "ArrowRight") show(idx + 1); });
}

/* contact captain pop-up: shows the email, with a copy button */
function initContact(email) {
  const dlg = $("contact"), a = dlg.querySelector("[data-email]"), copy = dlg.querySelector("[data-copy]");
  a.textContent = email; a.href = "mailto:" + email;
  document.querySelectorAll("[data-contact]").forEach(b => b.onclick = () => dlg.showModal());
  dlg.querySelector(".x").onclick = () => dlg.close();
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  copy.onclick = () => navigator.clipboard?.writeText(email).then(() => {
    copy.textContent = "Copied ✓"; setTimeout(() => copy.textContent = "Copy email", 1800);
  });
}

/* the three bottom cards share one height; long ones get "View more" */
function clampCards() {
  const h = $("edu").scrollHeight;   // education sets the height; the others fit to it
  document.querySelectorAll(".inst-body").forEach(b => b.style.maxHeight = h + "px");
  document.querySelectorAll(".inst").forEach(c => {
    const body = c.querySelector(".inst-body");
    if (!body || body.scrollHeight <= body.clientHeight + 4) return;
    c.classList.add("clamped");
    const b = document.createElement("button");
    b.className = "more"; b.textContent = "View more";
    b.onclick = () => { const o = c.classList.toggle("expanded"); b.textContent = o ? "View less" : "View more";
      c.querySelector(".inst-body").style.maxHeight = o ? "none" : h + "px"; };
    c.appendChild(b);
  });
}

/* whale: hidden under the water, surfaces now and then at a random spot, swimming either way */
function initWhale() {
  const w = document.querySelector(".sea .whale"), sea = w?.parentElement;
  if (!w || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const surface = () => {
    const W = sea.clientWidth, dir = Math.random() < .5 ? 1 : -1, run = Math.min(170, W * .3);
    const x0 = dir > 0 ? Math.random() * (W - run - 80) : run + Math.random() * (W - run - 80);
    const at = (k, y) => ({transform: `translate(${x0 + dir * run * k}px, ${y}px) scaleX(${dir})`});
    w.animate([at(0, 80), at(.2, 0), at(.8, 0), at(1, 80)], {duration: 5200, easing: "ease-in-out"})
      .finished.then(() => setTimeout(surface, 5000 + Math.random() * 9000));
  };
  setTimeout(surface, 1500 + Math.random() * 2500);
}
