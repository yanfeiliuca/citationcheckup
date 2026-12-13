> **Made by Gemini** · Antigravity ShipSolo Team (MOJIE · 07-frontend | 2026-12-13 04:27 EST)

# Stage Handoff — `07-frontend` → `09-qa` (MOTEST) & `10-seo` (MOYIN)

- **Project Slug**: `citation-generator-apa-mla`
- **Production Domain**: `https://citationcheckup.com`
- **Source & Build Root**: `/home/hermes/projects/agy-sites/citation-generator-apa-mla/07-frontend`
- **Built Static Output (Ready to Serve)**: `/home/hermes/projects/agy-sites/citation-generator-apa-mla/07-frontend/dist`
- **Git Branch**: `feat/phase1-citationcheckup` *(local repo only; NOT pushed)*

---

## 1. For `09-qa` (MOTEST) — Functional & Browser Acceptance Checklist

To serve the pre-rendered static build locally for Playwright / headless browser testing:

```bash
npx --yes serve /home/hermes/projects/agy-sites/citation-generator-apa-mla/07-frontend/dist -l 4173
# or Python: python3 -m http.server 4173 --directory /home/hermes/projects/agy-sites/citation-generator-apa-mla/07-frontend/dist
```

*(Note: `_redirects` 308 rules and `_headers` CSP rules are Cloudflare Pages build artifacts inside `dist/` and require Cloudflare Pages or `wrangler pages dev dist` to evaluate at HTTP edge level.)*

### Key Verification Targets
1. **SK-1 Bidirectional Audit (`/`, `/citation-checker`, `/apa-citation-checker`, `/mla-citation-checker`)**:
   - Verify initial load auto-audits the pre-populated APA 7 or MLA 9 sample paper into 4 buckets (`Matched`, `Action Needed: Missing`, `Needs Review`, `Format Check`).
   - Toggle `Confirm Match` / `Flag as Missing` inside `Needs Review` and verify body prose remains untouched (`0` silent edits).
   - Drop a `.docx` file (up to `10 MB`) or click `Preview 0.5" Hanging-Indent Page & .docx` -> `Export .docx`.
2. **SK-2 Opt-In Registry Check (`/ai-reference-checker`)**:
   - Confirm zero requests fire to Crossref/OpenAlex on page load; network calls fire strictly on clicking `Verify References Against Crossref`.
3. **SK-3 AI & Media Builders (`/apa-citation-generator`, `/mla-citation-generator`, `/cite-chatgpt-mla`, `/cite-tiktok-apa`, etc.)**:
   - Confirm `/cite-chatgpt-mla` hides/omits author slot (`"..." prompt. *ChatGPT*, ...`) and `/cite-tiktok-apa` enforces the live 20-word caption counter & truncate button.
4. **SK-4 Disclosure (`/ai-disclosure-generator`) & SK-5 Batch (`/bibtex-to-apa`, `/doi-to-apa`, `/ris-to-apa`, `/apa-hanging-indent-generator`, `/apa-citation-alphabetizer`)**:
   - Confirm live disclosure updates, BibTeX `{DNA}` brace stripping, A/An/The alphabetizer ordering, and `.docx` export.
5. **Working List Drawer & `/cookies` 1-Click Clear**:
   - Add citations from any SK-3 or SK-5 page, inspect `#cc-pill-count`, open `#cc-working-drawer`, then visit `/cookies` and click `Clear Working List & Local Data` (`[data-clear-local-storage="true"]`) to verify `cc_working_list_v1` clears and `#cc-cookies-clear-status` displays confirmation.

---

## 2. For `10-seo` (MOYIN) — Technical SEO / GEO / Schema Audit Targets

- **28 Canonical HTML Files** in `dist/` (`25 index, follow` + `3 noindex, follow` legal routes) + `dist/404.html` (`noindex, nofollow`).
- **`dist/sitemap.xml`**: Contains strictly the **25** `index, follow` canonical URLs (`https://citationcheckup.com...`), excluding `/privacy`, `/terms`, `/cookies`, and `/404`.
- **`dist/robots.txt`**: `Allow: /` + `Sitemap: https://citationcheckup.com/sitemap.xml`.
- **`dist/_redirects`**: All **13** `308` permanent redirects from `02-product/route-contract.md`.
- **JSON-LD & Heading Integrity**: Verified `1` `<h1>` per page, valid `JSON.parse()` on all `<script type="application/ld+json">` blocks (`WebApplication` with `"price": "0", "priceCurrency": "USD"`, `Organization`, `BreadcrumbList`, `FAQPage`, `WebPage` / `AboutPage`), and `0` dead internal links.

[DONE | Made by Gemini]
