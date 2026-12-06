"""Rule-based CV sync for Yash's Career Voyage.

Reads the CV (.docx) and its PDF, writes site/data/cv.json, and writes a review
report (what changed, ATS score, PDF check, items it could not parse).

Where it looks:
  cv-inbox/  new CV files you want to publish (one .docx + one .pdf)
  cv/        the CV that is currently live
If cv-inbox has a .docx, it is parsed and both files are moved into cv/.
Otherwise the live CV in cv/ is re-checked.

Usage: python scripts/update_cv.py [--report review.md]
"""
import argparse, datetime, json, re, shutil, sys
from pathlib import Path

import docx
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
INBOX, LIVE = ROOT / "cv-inbox", ROOT / "cv"
OUT = ROOT / "site" / "data" / "cv.json"
MAX_PDF_MB = 2.0

SECTIONS = {  # heading text (lower case) -> section key
    "professional summary": "summary", "summary": "summary", "profile": "summary",
    "work experience": "experience", "experience": "experience", "professional experience": "experience",
    "projects": "projects", "education": "education",
    "skills & certificates": "skills", "skills": "skills", "skills and certificates": "skills",
    "certifications": "skills", "certificates": "skills",
}
PLACEHOLDER = re.compile(r"placeholder|\bXX\b|\[[^\]]*\]|\bTBD\b|lorem", re.I)
ACTION_VERBS = set("""achieved analysed analyzed applied automated built championed collaborated created cut
cut delivered designed developed directed drove enabled engineered established executed grew identified
implemented improved increased launched led leveraged managed modelled modeled negotiated onboarded optimised
optimized orchestrated owned partnered performed presented prioritised prioritized produced reduced redesigned
scoped shipped simplified spearheaded streamlined surfaced used wrote defined ran mapped recovered lifted""".split())


# ---------------------------------------------------------------- parsing
def is_bullet(p):
    ppr = p._p.pPr
    return (ppr is not None and ppr.numPr is not None) or "list" in p.style.name.lower() or p.text.lstrip().startswith(("•", "-", "–"))


def parse_docx(path):
    paras = [p for p in docx.Document(path).paragraphs if p.text.strip()]
    data = {"name": "", "headline": "", "contact": {}, "summary": "",
            "experience": [], "projects": [], "education": [], "skills": []}
    issues = []  # things that need a human look

    # Top block: name, headline, contact line (everything before the first section heading)
    top = []
    while paras and paras[0].text.strip().lower() not in SECTIONS:
        top.append(paras.pop(0).text.strip())
    if top: data["name"] = top[0]
    if len(top) > 1: data["headline"] = top[1]
    for line in top[2:]:
        for part in line.split("|"):
            if ":" in part:
                k, v = part.split(":", 1)
                data["contact"][k.strip().lower()] = v.strip()
            else:
                issues.append(("Top block", part.strip(), "Not in 'Label: value' form, so it was skipped. Use e.g. 'Email: you@x.com'."))

    section, entry = None, None
    for p in paras:
        text = p.text.strip().lstrip("•-– ").strip()
        key = SECTIONS.get(text.lower().rstrip(":"))
        if key:
            section, entry = key, None
            continue
        if section is None:
            issues.append(("Unknown section", text, "Text before any known heading. Put it under a standard heading."))
            continue

        if section == "summary":
            data["summary"] = (data["summary"] + " " + text).strip()
        elif section == "skills":
            if ":" in text:
                label, items = text.split(":", 1)
                data["skills"].append({"group": label.strip(), "items": [i.strip() for i in items.split(",") if i.strip()]})
            else:
                issues.append(("Skills", text, "Expected 'Group: item, item'. Add a group label and a colon."))
        elif not is_bullet(p) and "|" in text:
            parts = [x.strip() for x in text.split("|")]
            entry = make_entry(section, parts, issues, text)
            data[section].append(entry)
        elif entry is not None:
            if PLACEHOLDER.search(text):
                issues.append((f"{section.title()}: {entry_label(entry)}", text, "Looks like a placeholder. It's hidden on the site until you replace it."))
            else:
                entry["bullets"].append(text)
        else:
            issues.append((section.title(), text, "Could not tell which role/entry this belongs to. Start the entry with a 'A | B | C' header line."))
    return data, issues


def make_entry(section, parts, issues, raw):
    if section == "experience":
        names = ["title", "company", "dates", "location"]
    elif section == "projects":
        names = ["name", "role", "tools", "org"]
    else:
        names = ["degree", "institution", "dates"]
    entry = {n: (parts[i] if i < len(parts) else "") for i, n in enumerate(names)}
    entry["bullets"] = []
    if len(parts) != len(names):
        issues.append((section.title(), raw, f"Expected {len(names)} parts ({' | '.join(names)}), found {len(parts)}. Check the separators."))
    for n in names:
        if entry[n] and (PLACEHOLDER.search(entry[n]) or entry[n].lower() in ("role", "tools", "company")):
            issues.append((f"{section.title()}: {entry_label(entry)}", entry[n], f"'{n}' looks like a placeholder."))
    return entry


def entry_label(e):
    return e.get("title") and f"{e['title']} · {e.get('company','')}" or e.get("name") or e.get("degree", "")


# ---------------------------------------------------------------- PDF check
def norm(s):
    return re.sub(r"[^a-z0-9₹%]+", "", s.lower())


def check_pdf(pdf, data):
    res = {"found": bool(pdf), "file": pdf.name if pdf else None, "size_mb": None, "text_ok": False, "missing": [], "error": None}
    if not pdf:
        return res
    res["size_mb"] = round(pdf.stat().st_size / 1_048_576, 2)
    try:
        text = norm(" ".join((pg.extract_text() or "") for pg in PdfReader(str(pdf)).pages))
    except Exception as e:  # unreadable PDF
        res["error"] = str(e)
        return res
    res["text_ok"] = len(text) > 200
    wanted = [data["name"], data["headline"]]
    for e in data["experience"]:
        wanted += [e["title"], e["company"]] + [b[:60] for b in e["bullets"]]
    for e in data["education"]:
        wanted.append(e["degree"])
    for w in filter(None, wanted):
        if norm(w) and norm(w) not in text:
            res["missing"].append(w)
    return res


# ---------------------------------------------------------------- ATS estimate
def ats_score(data, pdf):
    bullets = [b for k in ("experience", "projects") for e in data[k] for b in e["bullets"]]
    nb = max(len(bullets), 1)
    c = data["contact"]
    parts = {
        "Contact details (email, phone, LinkedIn)": (4 * any("mail" in k for k in c) + 3 * any(k in ("mobile", "phone") for k in c) + 3 * any("linkedin" in k for k in c), 10),
        "Standard sections present": (5 * bool(data["summary"]) + 5 * bool(data["experience"]) + 5 * bool(data["education"]) + 5 * bool(data["skills"]), 20),
        "Bullets start with an action verb": (round(20 * sum(b.split()[0].lower().strip(",") in ACTION_VERBS for b in bullets) / nb), 20),
        "Bullets include a number": (round(20 * sum(bool(re.search(r"\d", b)) for b in bullets) / nb), 20),
        "Bullet length 8–35 words": (round(10 * sum(8 <= len(b.split()) <= 35 for b in bullets) / nb), 10),
        "No placeholders left": (10, 10),
        "PDF readable and under 2 MB": (4 * pdf["found"] + 3 * pdf["text_ok"] + 3 * bool(pdf["text_ok"] and pdf["size_mb"] <= MAX_PDF_MB), 10),
    }
    return parts


# ---------------------------------------------------------------- diff
def diff(old, new):
    major, minor = [], []
    if not old:
        return ["First sync: everything is new."], []
    if old.get("name") != new["name"]: major.append(f"Name: '{old.get('name')}' → '{new['name']}'")
    if old.get("headline") != new["headline"]: major.append(f"Headline: '{old.get('headline')}' → '{new['headline']}'")
    for sec, key in (("experience", lambda e: (e["company"], e["title"])), ("education", lambda e: e["degree"]), ("projects", lambda e: e["name"])):
        o = {key(e): e for e in old.get(sec, [])}
        n = {key(e): e for e in new[sec]}
        for k in n.keys() - o.keys(): major.append(f"New {sec} entry: {entry_label(n[k])}")
        for k in o.keys() - n.keys(): major.append(f"Removed {sec} entry: {entry_label(o[k])}")
        for k in n.keys() & o.keys():
            for f in ("dates", "location"):
                if o[k].get(f) != n[k].get(f): major.append(f"{entry_label(n[k])}: {f} '{o[k].get(f)}' → '{n[k].get(f)}'")
            added = set(n[k]["bullets"]) - set(o[k]["bullets"])
            removed = set(o[k]["bullets"]) - set(n[k]["bullets"])
            if added or removed: minor.append(f"{entry_label(n[k])}: {len(added)} bullet(s) added/reworded, {len(removed)} removed")
    if old.get("summary") != new["summary"]: minor.append("Professional summary reworded")
    if old.get("skills") != new["skills"]: minor.append("Skills list changed")
    return major, minor


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--report", default="review.md")
    ap.add_argument("--rebuild", action="store_true", help="re-write cv.json from the live CV even if cv-inbox is empty")
    args = ap.parse_args()

    src = INBOX if list(INBOX.glob("*.docx")) else LIVE
    if src == LIVE and not args.rebuild:
        print("cv-inbox/ is empty: checking the live CV only, nothing will be changed.\n")
    docs, pdfs = sorted(src.glob("*.docx")), sorted(src.glob("*.pdf"))
    if not docs:
        sys.exit(f"No .docx CV found in {INBOX.name}/ or {LIVE.name}/")
    if len(docs) > 1 or len(pdfs) > 1:
        sys.exit(f"Found more than one CV file in {src.name}/. Keep exactly one .docx and one .pdf.")
    pdf = pdfs[0] if pdfs else None

    data, issues = parse_docx(docs[0])
    pdf_res = check_pdf(pdf, data)
    old = json.loads(OUT.read_text()) if OUT.exists() else None

    parts = ats_score(data, pdf_res)
    ph = sum("placeholder" in s.lower() for *_, s in issues)
    parts["No placeholders left"] = (max(0, 10 - 5 * ph), 10)
    score = sum(v for v, _ in parts.values())
    old_score = (old or {}).get("meta", {}).get("ats_score")

    major, minor = diff(old, data)

    # Move inbox files live (the PR / approval decides whether this reaches the site)
    if src == INBOX:
        for f in list(LIVE.glob("*.docx")) + list(LIVE.glob("*.pdf")):
            f.unlink()
        for f in docs + pdfs:
            shutil.move(str(f), LIVE / f.name)

    # Keep personal contact details out of the public site data (they stay in the PDF)
    data["contact"] = {k: v for k, v in data["contact"].items() if "linkedin" in k}
    data["meta"] = {"updated": datetime.date.today().isoformat(), "source": docs[0].name,
                    "pdf": pdf.name if pdf else None, "ats_score": score}
    if src == INBOX or args.rebuild:
        OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False))

    # ---------- report
    L = ["# CV update: review before it goes live", ""]
    if src == LIVE and not args.rebuild:
        L += ["> ℹ️ `cv-inbox/` was empty, so this is a check of the **live** CV. No pull request was opened.", ""]
    L += ["## 1. What changed", ""]
    L += ["**Major** (shows on the site):"] + ([f"- {m}" for m in major] or ["- None"]) + [""]
    L += ["**Minor** (wording only):"] + ([f"- {m}" for m in minor] or ["- None"]) + [""]

    L += ["## 2. ATS score (estimate)", ""]
    if old_score is not None:
        delta = score - old_score
        pct = (delta / old_score * 100) if old_score else 0
        L.append(f"**{old_score} → {score} / 100** ({'+' if delta >= 0 else ''}{delta} pts, {'+' if pct >= 0 else ''}{pct:.1f}%)")
    else:
        L.append(f"**{score} / 100** (first sync, no previous score)")
    L += ["", "| Check | Score |", "|---|---|"] + [f"| {k} | {v}/{m} |" for k, (v, m) in parts.items()]
    L += ["", "_This is our own rubric, not a real ATS vendor's score. Use it to compare versions._", ""]

    L += ["## 3. PDF check", ""]
    if not pdf_res["found"]:
        L.append("⚠️ **No PDF found.** Export the CV from Word as PDF and add it next to the .docx. The download button stays hidden until then.")
    else:
        L.append(f"- File: `{pdf_res['file']}` ({pdf_res['size_mb']} MB){' ⚠️ over 2 MB, please compress it' if pdf_res['size_mb'] > MAX_PDF_MB else ''}")
        L.append(f"- Text readable by ATS: {'yes' if pdf_res['text_ok'] else '⚠️ no (is it a scanned image?)'}")
        if pdf_res["error"]:
            L.append(f"- ⚠️ **Could not read the PDF** ({pdf_res['error']}). Re-export it from Word and try again.")
        elif pdf_res["missing"]:
            L.append(f"- ⚠️ **PDF doesn't match the .docx.** {len(pdf_res['missing'])} item(s) from the .docx were not found in the PDF:")
            L += [f"  - {m}" for m in pdf_res["missing"][:15]]
            L.append("  - **Suggestion:** re-export the PDF from the same .docx, then run the update again.")
        else:
            L.append("- PDF matches the .docx ✅")
    L.append("")

    L += ["## 4. Needs your review", ""]
    if issues:
        L += ["| Where | Text | Suggested next step |", "|---|---|---|"]
        L += [f"| {w} | {t[:90].replace('|', '/')} | {s} |" for w, t, s in issues]
    else:
        L.append("Nothing. Everything was parsed ✅")
    L += ["", "## How to proceed", "",
          "- **Approve:** click **Merge pull request**. The site updates in about a minute.",
          "- **Make changes:** fix the CV in Word, drop the new .docx + .pdf into `cv-inbox/`, and run the workflow again. This PR updates itself."]
    report = "\n".join(L)
    Path(args.report).write_text(report)
    print(report)


if __name__ == "__main__":
    main()
