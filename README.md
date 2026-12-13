> **Made by Gemini** · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)

# CitationCheckup (`https://citationcheckup.com`)

**APA 7th & MLA 9th Pre-Submission Citation Checker, DOI Registry Verifier, 2025–2026 AI & Media Builders, and True 0.5" Hanging-Indent `.docx` Suite.**

- **Team Attribution**: Made by Gemini · Antigravity ShipSolo Team (`07-frontend` · MOJIE)
- **Production Domain**: `https://citationcheckup.com` (`contact@citationcheckup.com`)
- **Architecture**: Zero-Dependency Pure Native Node.js ESM Static Site Generator (`scripts/build.mjs`) + Modular Browser ES Modules (`src/client/*.js`) for Cloudflare Pages (`08-backend: NOT_REQUIRED`).
- **Commercial Phase 1**: Plan A — 100% Free Cold Start, Zero Ads, No Login, No Paywall, `$0.0000` variable server cost.

## Architecture Highlights

1. **Zero Third-Party `npm` Dependencies (`"dependencies": {}`)**:
   - Sub-second Cloudflare Pages builds (`node scripts/build.mjs` -> `dist/`), `<60 MB` peak build RAM, zero supply-chain XSS surface, and strict `Content-Security-Policy: script-src 'self'`.
   - Zero external font or icon CDNs (100% system/academic serif font stacks and inline MIT-style linear SVGs).
2. **100% Browser-Local Manuscript Parsing & True OOXML `.docx` Engine (`src/client/docx-io.js`)**:
   - Reads `.docx` files up to `10 MB` directly in browser memory via `DataView` ZIP Central Directory parsing—extracting `word/document.xml` paragraphs and `<w:i>` italics while **skipping `word/media/*` image binaries in O(1)** to prevent Chromebook/laptop tab crashes.
   - Exports authentic 5-file OOXML `.docx` archives (`US Letter`, `1"` margins `1440 dxa`, centered bold `References` for APA 7 or regular `Works Cited` for MLA 9, `Times New Roman` `12pt`, double-spaced `w:line="480"`, **true 0.5" hanging indent `w:left="720" w:hanging="720"`**, and `<w:i/>` italic runs).
3. **Deterministic Bidirectional APA 7 & MLA 9 Auditor (`src/client/audit-engine.js`)**:
   - Reconciles parenthetical and narrative in-text citations against References / Works Cited up to `20,000 words / 200 entries`.
   - Four colorblind-safe diagnostic states: `Matched`, `Action Needed: Missing` (Orphan In-Text & Uncited Reference), **`Needs Review`** (1-char surname typos, MLA page-only continuations, same-author year collisions—with `Confirm Match` / `Flag as Missing` toggles and **zero silent prose edits**), and `Format Check`.
4. **2025–2026 AI, Disclosure & Digital Media Builders (`src/client/citation-engine.js`)**:
   - Supports Journal, Book, Website, Report, Generative AI (`ChatGPT`, `Claude` + Artifacts/Code, `Gemini` + Image/3.0, `Perplexity`, `Copilot`, `NotebookLM` enforcing APA 7 corporate author + `[Generative AI chat]` and MLA 9 no-author prompt-first rules), AI Disclosure Statements, YouTube (Option A pure local Video ID & `?t=` parser, zero `noembed.com` requests), TikTok (live 20-word caption helper), Podcast, and Reddit.
5. **Batch BibTeX / RIS / DOI & P1 5-Layer Campus Anti-429 Registry Verifier (`src/client/batch-engine.js`, `src/client/registry-verifier.js`)**:
   - 7-day `localStorage` (`cc_meta_cache_v1`) + `sessionStorage` (`cc_lookup_cache_v1`) + in-flight Promise deduplication for public DOI/ISBN metadata (never essay text).
   - Dual-Rate Polite Queue (`<=3` concurrent / `>=220ms` for single DOIs; `<=2` concurrent / `>=380ms` for title queries) with automatic Crossref Polite Pool -> OpenAlex Singleton (`$0` quota) / Google Books -> Crossref ISBN waterfall and `<=3s` manual form fallback.
6. **28 Pre-Rendered Canonical Static Routes + SEO & Security Contracts**:
   - `25 index, follow` tool/methodology/about routes + `3 noindex, follow` legal routes (`/privacy`, `/terms`, `/cookies`) + `404.html` + `sitemap.xml` (strictly 25 indexable URLs) + `robots.txt` + `_redirects` (13 canonical `308` aliases) + `_headers` (CSP & security headers).

## Build & Verification Commands

On constrained hosts, always run builds inside the host OOM build guard:

```bash
~/.hermes/scripts/build-guard.sh --check && \
~/.hermes/scripts/build-guard.sh --begin --need-mb 1200 && \
node scripts/build.mjs && \
~/.hermes/scripts/build-guard.sh --end
```

Run automated verification & compliance test suite:

```bash
node scripts/test-suite.mjs
~/.hermes/scripts/secrets-scan.sh /home/hermes/projects/agy-sites/citation-generator-apa-mla/07-frontend
```

Cloudflare Pages Build Configuration:
- **Build command**: `node scripts/build.mjs`
- **Build output directory**: `dist`
