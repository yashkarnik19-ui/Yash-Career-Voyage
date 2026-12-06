# Yash's Career Voyage: version 2 ideas

Parked items to pick up after version 1 is live. The site shows "Coming soon" wherever one of these is still open.

## Content to fill in (`site/data/curated.json`)
- [ ] **HexaBoards screenshots** for the "Voyage details" carousel. Add each one to `site/assets/` and set `"image": "assets/<file>"` in `caseStudy.screens`.
- [ ] **HexaBoards case study:** the *Problem* and *What I found* steps, and what was cut in *Decisions*, and why.
- [ ] **Side dives:** full write-ups (question, approach, finding, tools) for COVID-19 Analysis, Netflix Userbase and Spotify Analysis, plus links to code or demos. The Trade Reconciliation write-up could be expanded too.
- [ ] **Other achievements** for the Certifications & achievements card.

## CV items the parser flagged (fix in the CV, then run *Update CV*)
- [ ] Post Office Ltd.: 2 placeholder revenue-impact bullets.
- [ ] Investment Reconciliation Dashboard project: placeholder role, tools, company and bullets.
- [ ] Export a **PDF** of the CV. The download button stays hidden until one exists.

## Features
- [ ] Switch the CV parser from rules to an AI model (needs an Anthropic API key) so it copes with layout changes and writes smarter change summaries.
- [ ] "Paste a job description" matcher: maps your experience to a role. Needs a small serverless function; out of scope for static hosting.
- [ ] Visitor analytics (privacy-friendly, cookie-free), to see which depth people reach and how often the CV is downloaded.
- [ ] Custom domain once the project graduates from the free `github.io` address.
- [ ] Social preview image (og:image) so links shared on LinkedIn show a card.
