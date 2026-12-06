# Yash's Career Voyage

An interactive CV for Yash Karnik. Visitors dive from **Surface** (30 seconds) to **Snorkel** (3 minutes) to **Deep Dive** (everything).

Live at GitHub Pages. It's a static site with no server and no paid services.

## Folder map
| Path | What it is |
|---|---|
| `cv/` | The **live** CV: one `.docx` (read by the parser) and one `.pdf` (what visitors download). |
| `cv-inbox/` | Drop a **new** CV here (one `.docx` + one `.pdf`) when you want to update the site. |
| `site/` | The website. `data/cv.json` is generated from the CV; `data/curated.json` is hand-written and never overwritten. |
| `scripts/update_cv.py` | Rule-based CV parser and review report. |
| `V2_IDEAS.md` | Parked ideas and placeholders for version 2. |

## Updating the site from a new CV
1. Export your CV from Word as both `.docx` and `.pdf`.
2. On GitHub, open `cv-inbox/` → **Add file → Upload files**, drop both files and commit.
3. Go to **Actions → Update CV → Run workflow**.
4. Open the pull request **"CV update: review & approve"**. It shows:
   - what changed (major vs minor),
   - the ATS score before → after (points and %),
   - whether the PDF matches the .docx,
   - anything the parser couldn't read, with a suggested next step.
5. **Merge** to publish (the site updates in about a minute). To make changes, upload corrected files to `cv-inbox/` and run the workflow again; the same pull request is refreshed.

### CV format the parser expects
- Line 1 is your name, line 2 your headline, line 3 `Label: value | Label: value` contact details.
- Section headings: Professional Summary, Work Experience, Projects, Education, Skills & Certificates.
- Role lines: `Title | Company | Dates | Location`, followed by bullet points.
- Skills: `Group: item, item, item`.

Anything that doesn't fit is listed under **Needs your review**. It is never silently dropped.

## Run locally
```bash
pip install -r scripts/requirements.txt
python scripts/update_cv.py --rebuild     # regenerate site/data/cv.json from cv/
mkdir -p site/cv && cp cv/*.pdf site/cv/  # optional, for the download button
python -m http.server -d site 8000        # open http://localhost:8000
```

## One-time GitHub setup
- **Settings → Pages → Source: GitHub Actions**
- **Settings → Actions → General → Workflow permissions:** tick *Allow GitHub Actions to create and approve pull requests*
