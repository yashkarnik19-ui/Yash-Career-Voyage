// Yash's Career Voyage: renders the page from data/cv.json (synced from the CV) and data/curated.json (hand-written).
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const soon = t => `<span class="soon">Coming soon</span>`;
const $ = id => document.getElementById(id);

Promise.all(["data/cv.json", "data/curated.json"].map(u => fetch(u, {cache: "no-cache"}).then(r => r.json())))
  .then(([cv, cu]) => {
    initGallery();
    if (document.body.dataset.page === "case") return renderCase(cu);   // the "Explore further" sub-page
    render(cv, cu); initRail(); initPorts(cv); initContact(cu.email); initWhale(); clampCards();
  })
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

  // ports of call: hand-written list in curated.json; each one opens the roles held there (from the CV)
  $("ports").innerHTML = cu.ports.map(p => `<li class="port${p.current ? " now" : ""}">
    <button type="button" data-port="${esc(p.city)}" aria-expanded="false" aria-controls="drawer"><i></i>
    <b>${esc(p.city)}</b><small>${esc(p.country)}</small>
    <span>${esc(p.years) || "&nbsp;"}</span>${p.current ? `<em>Current port</em>` : ""}<u aria-hidden="true">⌄</u></button></li>`).join("");

  // at a glance: one number in the spotlight at a time, labels listed beside it
  $("glance").innerHTML = `<div class="spot card">
    <div class="spot-main" aria-live="polite"><div class="n"></div><div class="l"></div><div class="w"></div><div class="spot-bar"><i></i></div></div>
    <ol class="spot-list">${cu.glance.map((g, i) => `<li><button type="button" data-i="${i}">${esc(g.l)}</button></li>`).join("")}</ol></div>`;
  initSpotlight(cu.glance);

  const cs = cu.caseStudy;
  $("case-title").textContent = cs.title;
  $("case-sub").textContent = cs.sub;
  $("case").innerHTML = steps(cs, "short");
  carousel($("caseCar"), cs.screens, cs.title);

  $("dives").innerHTML = cu.sideDives.map((d, i) => `<div class="card proj"><div class="kind">${esc(d.kind)}</div><h3>${esc(d.name)}</h3>
    <p>${d.text ? esc(d.text) : soon()}</p><div class="tools">${(d.tools || []).map(t => `<span>${esc(t)}</span>`).join("")}</div>
    ${(d.screens || []).length ? `<button class="peek" data-dive="${i}" aria-label="View ${esc(d.name)} screens">▣ Screens</button>` : ""}</div>`).join("");
  document.querySelectorAll("[data-dive]").forEach(b => b.onclick = () => {
    const d = cu.sideDives[b.dataset.dive]; window.openGallery(d.name, d.screens);
  });

  // education: degree (years) from the CV, extra bullets from curated.json
  $("edu").innerHTML = cv.education.map(e => {
    const y = (e.dates.match(/\d{4}/g) || []), yrs = y.length > 1 ? `${y[0]}–${y[y.length - 1].slice(2)}` : y[0] || "";
    const notes = Object.entries(cu.educationNotes || {}).find(([k]) => e.degree.startsWith(k))?.[1] || [];
    const grade = notes.find(n => /^grade/i.test(n)), rest = notes.filter(n => n !== grade);
    return `<div class="edu">
      <div class="edu-top"><span class="yr">${esc(yrs)}</span>${grade ? `<span class="grade">${esc(grade.replace(/^grade\s*[:\-–]\s*/i, ""))}</span>` : ""}</div>
      <b>${esc(e.degree)}</b><small>${esc(e.institution.split(",")[0])}</small>
      ${rest.length ? `<ul>${rest.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}</div>`;
  }).join("");

  $("certs").innerHTML = cu.certifications.map(c => `<a class="cert" href="${esc(c.image)}" target="_blank" rel="noopener">
      <img src="${esc(c.image)}" alt="${esc(c.name)} certificate" loading="lazy"><span><b>${esc(c.name)}${c.id ? ` <span class="cid">(ID ${esc(c.id)})</span>` : ""}</b><small>${esc(c.issuer)} · ${esc(c.issued)}${c.expires ? " – " + esc(c.expires) : ""}</small></span></a>`).join("")
    + cu.achievements.map(a => `<p>${a.text ? esc(a.text) : soon()}</p>`).join("");

  // tools: a small logo where one exists, otherwise a lettered badge
  const logo = i => cu.skillLogos?.[i] ? `<img src="assets/logos/${esc(cu.skillLogos[i])}.svg" alt="" loading="lazy">`
    : `<i>${esc(i.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase())}</i>`;
  $("skills").innerHTML = cv.skills.filter(g => !cu.skillGroups || cu.skillGroups.includes(g.group)).map(g =>
    `<div class="grp">${esc(g.group)}</div><div class="sk">${g.items.map(i => `<span>${logo(i)}${esc(i)}</span>`).join("")}</div>`).join("");
}

function steps(cs, key) {
  return cs.steps.map((s, i) => `<div class="step"><b><span>0${i + 1}</span>${esc(s.label)}</b>${s[key] || s.text ? esc(s[key] || s.text) : soon()}</div>`).join("");
}

/* the "Explore further" sub-page: full case study and product toolkit */
function renderCase(cu) {
  const cs = cu.caseStudy;
  $("case-title").textContent = cs.title;
  $("case-sub").textContent = cs.sub;
  $("case").innerHTML = steps(cs, "text");
  $("case-teams").innerHTML = (cs.teams || []).length ? `<small>Five dashboards, one per team</small>` + cs.teams.map(t => `<span>${esc(t)}</span>`).join("") : "";
  $("toolkit").innerHTML = cu.toolkit.map(t => `<div class="card skill"><span class="tag">${esc(t.tag)}</span><h3>${esc(t.h)}</h3><p>${esc(t.p)}</p></div>`).join("");
  carousel($("caseCar"), cs.allScreens || cs.screens, cs.title);   // the sub-page shows every screen
  document.querySelectorAll('[data-link="linkedin"]').forEach(a => a.href = cu.linkedin);
}

/* inline screenshot carousel; clicking a screen opens it large */
function carousel(el, screens, title) {
  if (!el || !screens?.length) return;
  el.innerHTML = screens.map((s, i) => `<figure class="cs${i ? "" : " on"}">${s.image
      ? `<img src="${esc(s.image)}" alt="${esc(s.caption || "")}" loading="lazy">` : `<b>Screenshot coming soon</b>`}
      <figcaption>${esc(s.caption || "")}</figcaption></figure>`).join("")
    + (screens.length > 1 ? `<button class="nav prev" aria-label="Previous">‹</button><button class="nav next" aria-label="Next">›</button>
      <div class="dots">${screens.map(() => "<button></button>").join("")}</div>` : "");
  const figs = [...el.querySelectorAll("figure")], dots = [...el.querySelectorAll(".dots button")];
  let idx = 0;
  const show = i => { idx = (i + figs.length) % figs.length;
    figs.forEach((f, j) => f.classList.toggle("on", j === idx)); dots.forEach((d, j) => d.classList.toggle("on", j === idx)); };
  el.querySelector(".prev")?.addEventListener("click", () => show(idx - 1));
  el.querySelector(".next")?.addEventListener("click", () => show(idx + 1));
  dots.forEach((d, j) => { d.setAttribute("aria-label", "Screen " + (j + 1)); d.onclick = () => show(j); });
  figs.forEach(f => f.querySelector("img")?.addEventListener("click", () => window.openGallery(title, screens, idx)));
  show(0);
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

/* spotlight: changes every few seconds until the visitor picks one; pauses on hover and off-screen */
function initSpotlight(items) {
  const box = document.querySelector(".spot"), main = box.querySelector(".spot-main"), btns = [...box.querySelectorAll("[data-i]")];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let idx = 0, auto = !still, hover = false, seen = false, timer;
  const show = i => {
    idx = (i + items.length) % items.length;
    const g = items[idx];
    main.classList.remove("in"); void main.offsetWidth;
    main.querySelector(".n").textContent = g.n; main.querySelector(".l").textContent = g.l; main.querySelector(".w").textContent = g.w;
    main.classList.add("in");
    btns.forEach((b, j) => { b.classList.toggle("on", j === idx); b.setAttribute("aria-current", j === idx); });
    main.classList.toggle("ticking", auto);
    const list = box.querySelector(".spot-list");   // on phones the labels scroll sideways: keep the active one in view
    if (list.scrollWidth > list.clientWidth) list.scrollTo({left: btns[idx].offsetLeft - 10, behavior: "smooth"});
  };
  const tick = () => { clearTimeout(timer); if (auto && !hover && seen) timer = setTimeout(() => { show(idx + 1); tick(); }, 5000); };
  btns.forEach(b => b.onclick = () => { auto = false; clearTimeout(timer); show(+b.dataset.i); });
  box.addEventListener("mouseenter", () => { hover = true; clearTimeout(timer); box.classList.add("paused"); });
  box.addEventListener("mouseleave", () => { hover = false; box.classList.remove("paused"); if (auto) { show(idx); tick(); } });
  new IntersectionObserver(es => es.forEach(e => { seen = e.isIntersecting; if (seen && auto) { show(idx); tick(); } else clearTimeout(timer); })).observe(box);
  show(0);
}

/* ports + voyage log: clicking a port opens a drawer with every role held there; one port at a time */
function initPorts(cv) {
  const drawer = $("drawer"), btns = [...document.querySelectorAll("[data-port]")];
  const close = () => { drawer.classList.remove("open"); btns.forEach(b => { b.setAttribute("aria-expanded", "false"); b.parentElement.classList.remove("sel"); }); };
  btns.forEach(b => b.onclick = () => {
    const was = b.getAttribute("aria-expanded") === "true";
    close();
    if (was) return;
    const roles = cv.experience.filter(e => e.location.split(",")[0].trim() === b.dataset.port);
    drawer.innerHTML = `<div>${roles.map(e => `<article class="role-card">
        <header><b>${esc(e.title)}</b><span>${esc(e.company)}</span><time>${esc(e.dates)}</time></header>
        <ul>${e.bullets.map(x => `<li>${esc(x)}</li>`).join("")}</ul></article>`).join("") || `<p class="soon">No roles logged here yet.</p>`}</div>`;
    b.setAttribute("aria-expanded", "true"); b.parentElement.classList.add("sel");
    drawer.classList.add("open");
  });
  // everything folds away again once the visitor scrolls past the route
  new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) close(); })).observe(document.querySelector(".route"));
}

/* screenshot carousel, shared by the case study and the side dives */
function initGallery() {
  const dlg = $("voyage"), box = $("slides"), dots = dlg.querySelector(".dots");
  let slides = [], idx = 0;
  const show = i => {
    idx = (i + slides.length) % slides.length;
    slides.forEach((s, j) => s.classList.toggle("on", j === idx));
    [...dots.children].forEach((d, j) => d.classList.toggle("on", j === idx));
  };
  const open = (title, screens, start = 0) => {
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
    show(start); dlg.showModal();
  };
  window.openGallery = open;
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
  const h = $("certs").scrollHeight;   // certificates set the height; the tools card fits to it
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
