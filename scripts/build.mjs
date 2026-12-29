/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Zero-Dependency Static Site Compiler (`scripts/build.mjs`) for CitationCheckup (`https://citationcheckup.com`).
 *
 * Compiles:
 * - `dist/assets/styles.css` (from `src/styles/design-tokens.css` + supplementary layout rules)
 * - `dist/assets/js/*.js` (all 8 pure ES Module client engines from `src/client/`)
 * - 28 Canonical HTML Routes (`/` -> `dist/index.html`, `/<slug>` -> `dist/<slug>/index.html`)
 * - `dist/404.html` (`noindex, nofollow` recovery page)
 * - `dist/sitemap.xml` (strictly the 25 `index, follow` routes)
 * - `dist/robots.txt`, `dist/_redirects` (13 `308` permanent redirects), `dist/_headers` (CSP & security headers)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_PAPERS } from '../src/client/audit-engine.js';
import { AI_PROVIDERS, escapeHtml, formatCitationItem, renderCitationHtml, stripItalicMarkers } from '../src/client/citation-engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const BUILD_DATE = '2026-12-28';

const ROUTES_MATRIX = JSON.parse(
  fs.readFileSync(path.join(SRC_DIR, 'data', 'routes-copy-matrix.json'), 'utf8')
);
const LEGAL_DATA = JSON.parse(
  fs.readFileSync(path.join(SRC_DIR, 'data', 'legal-copy-frozen.json'), 'utf8')
);

const SITE_URL = (ROUTES_MATRIX.siteUrl || 'https://citationcheckup.com').replace(/\/+$/, '');
const ROOT_CANONICAL_URL = `${SITE_URL}/`;
const BRAND_NAME = ROUTES_MATRIX.brandName || 'CitationCheckup';

const SUPPLEMENTARY_CSS = `
/* ==========================================================================
   07-frontend Supplementary Build Styles (Made by Gemini · MOJIE)
   ========================================================================== */
.cc-legal-prose table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--cc-text-sm);
}

.cc-legal-prose th,
.cc-legal-prose td {
  padding: var(--cc-space-3);
  border-bottom: 1px solid var(--cc-border-subtle);
  text-align: left;
  vertical-align: top;
}

.cc-legal-prose th {
  background: var(--cc-bg-subtle);
  color: var(--cc-text-primary);
  font-weight: 700;
}

.cc-ai-preset-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cc-in-text-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--cc-space-2);
}

.cc-in-text-card {
  padding: var(--cc-space-3);
  background: var(--cc-bg-surface);
  border: 1px solid var(--cc-border-subtle);
  border-radius: var(--cc-radius-md);
}

.cc-in-text-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.cc-in-text-head strong {
  font-size: var(--cc-text-xs);
  color: var(--cc-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.cc-gen-secondary-box {
  padding: var(--cc-space-3);
  background: var(--cc-bg-subtle);
  border: 1px solid var(--cc-border-subtle);
  border-radius: var(--cc-radius-md);
}

.cc-secondary-heading {
  display: block;
  font-size: var(--cc-text-xs);
  font-weight: 700;
  color: var(--cc-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.03em;
  margin-bottom: 6px;
}

.cc-advisor-box {
  padding: var(--cc-space-3);
  border-radius: var(--cc-radius-md);
  background: var(--cc-brand-soft);
  border: 1px solid var(--cc-brand-border);
  color: var(--cc-brand-hover);
  font-size: var(--cc-text-xs);
  line-height: 1.5;
}

.cc-mode-locked-note {
  font-size: var(--cc-text-xs);
  font-weight: 600;
  color: var(--cc-text-secondary);
}

.cc-toc-mobile summary {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--cc-touch-min);
  padding: 0 var(--cc-space-3);
  background: var(--cc-bg-surface);
  border: 1px solid var(--cc-border-subtle);
  border-radius: var(--cc-radius-md);
  font-weight: 600;
  font-size: var(--cc-text-sm);
  cursor: pointer;
}

.cc-toc-mobile summary::-webkit-details-marker {
  display: none;
}

.cc-toc-mobile[open] summary {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}

.cc-toc-mobile-list {
  padding: var(--cc-space-2) var(--cc-space-3);
  background: var(--cc-bg-surface);
  border: 1px solid var(--cc-border-subtle);
  border-top: 0;
  border-bottom-left-radius: var(--cc-radius-md);
  border-bottom-right-radius: var(--cc-radius-md);
}

.cc-disclosure-box {
  padding: var(--cc-space-4);
  background: var(--cc-bg-surface);
  border: 1px solid var(--cc-border-strong);
  border-radius: var(--cc-radius-md);
  font-family: var(--cc-font-serif);
  font-size: 1.02rem;
  line-height: 1.75;
  color: var(--cc-text-primary);
  white-space: pre-wrap;
}

/* SK-8: MLA 9 Heading, Running Header, Examples & Google Docs Template */
.cc-mla-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  gap: 24px;
  align-items: start;
}

.cc-paper-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cc-paper-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 0.82rem;
  color: var(--cc-text-secondary);
}

.cc-paper-sheet {
  background: #FFFFFF;
  border: 1px solid var(--cc-border-strong);
  border-radius: 10px;
  box-shadow: 0 10px 30px rgba(27, 28, 26, 0.06);
  padding: 28px 34px 36px;
  font-family: "Times New Roman", Times, Georgia, serif;
  font-size: 1rem;
  line-height: 2;
  color: #1B1C1A;
  min-height: 360px;
}

.cc-paper-running-head {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-bottom: 18px;
  font-size: 0.95rem;
  color: #1B1C1A;
}

.cc-paper-heading-block {
  text-align: left;
  margin: 0;
}

.cc-paper-title {
  text-align: center;
  font-weight: 400;
  font-style: normal;
  text-decoration: none;
  margin: 0;
}

.cc-paper-body {
  text-indent: 0.5in;
  margin: 0;
  text-align: left;
}

.cc-paper-sec-l1 {
  font-weight: 700;
  text-align: left;
  margin: 8px 0 0;
}

.cc-paper-sec-l2 {
  font-style: italic;
  text-align: left;
  margin: 8px 0 0;
}

.cc-annot-badge {
  display: none;
  font-family: var(--cc-font-sans);
  font-size: 0.68rem;
  font-weight: 600;
  line-height: 1.25;
  padding: 2px 7px;
  border-radius: 999px;
  background: #EEF2FF;
  color: #3730A3;
  border: 1px solid #C7D2FE;
  vertical-align: middle;
}

.cc-annot-row {
  display: none;
  align-items: center;
  margin: 2px 0 6px;
}

.cc-show-annot .cc-annot-badge {
  display: inline-block;
}

.cc-show-annot .cc-annot-row {
  display: flex;
}

.cc-paper-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.cc-paper-mini {
  background: #FFFFFF;
  border: 1px solid var(--cc-border-strong);
  border-radius: 8px;
  padding: 12px 12px 18px;
  min-height: 160px;
  box-shadow: 0 4px 14px rgba(27, 28, 26, 0.05);
}

.cc-paper-mini-head {
  text-align: right;
  font-family: "Times New Roman", Times, Georgia, serif;
  font-size: 0.78rem;
  color: #1B1C1A;
  padding-bottom: 10px;
  border-bottom: 1px dashed var(--cc-border-subtle);
}

.cc-paper-mini-label {
  margin: 10px 0 8px;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--cc-text-secondary);
}

.cc-paper-mini-lines {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.cc-paper-mini-lines span {
  display: block;
  height: 5px;
  border-radius: 3px;
  background: #ECEAE3;
}

.cc-paper-mini-lines span:last-child {
  width: 68%;
}

.cc-setup-list {
  margin: 0;
  padding-left: 18px;
  font-size: 0.88rem;
  line-height: 1.65;
  color: var(--cc-text-secondary);
}

.cc-preset-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cc-mistake-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.cc-mistake-card {
  padding: 18px 20px;
  border-radius: 10px;
  border: 1px solid var(--cc-border-subtle);
  background: #FFFFFF;
}

.cc-mistake-card--bad {
  border-color: #FECACA;
  background: #FEF2F2;
}

.cc-mistake-card--good {
  border-color: #A7F3D0;
  background: #ECFDF5;
}

.cc-gdocs-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.cc-check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.88rem;
  color: var(--cc-text-primary);
  cursor: pointer;
}

@media (max-width: 960px) {
  .cc-mla-grid,
  .cc-mistake-grid,
  .cc-gdocs-steps {
    grid-template-columns: minmax(0, 1fr);
  }
  .cc-paper-strip {
    grid-template-columns: minmax(0, 1fr);
  }
  .cc-paper-sheet {
    padding: 20px 18px 26px;
  }
}

.cc-nav-cta-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cc-space-2);
  margin-top: var(--cc-space-5);
  padding-top: var(--cc-space-4);
  border-top: 1px solid var(--cc-border-subtle);
}

.cc-footer-directory {
  margin-top: var(--cc-space-4);
  padding: var(--cc-space-4) 0;
  border-bottom: 1px solid var(--cc-border-subtle);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--cc-space-4);
}

.cc-footer-dir-title {
  display: block;
  margin-bottom: var(--cc-space-2);
  color: var(--cc-text-primary);
  font-size: var(--cc-text-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.cc-footer-dir-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cc-footer-dir-list a {
  display: inline-block;
  padding: 2px 0;
  color: var(--cc-text-secondary);
  font-size: var(--cc-text-xs);
  text-decoration: none;
}

.cc-footer-dir-list a:hover {
  color: var(--cc-brand-primary);
  text-decoration: underline;
}

@media (max-width: 1023px) {
  .cc-footer-directory {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 767px) {
  .cc-in-text-grid,
  .cc-footer-directory {
    grid-template-columns: minmax(0, 1fr);
  }
}
`;

const ICONS = {
  brand: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path><path d="m9 10 2 2 4-4"></path></svg>',
  bookmark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path></svg>',
  menu: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>',
  shield: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="m9 12 2 2 4-4"></path></svg>',
  lock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
  upload: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><path d="M12 18v-6"></path><path d="m9 15 3-3 3 3"></path></svg>',
  searchCheck: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><path d="m8.5 11 1.8 1.8 3.5-3.5"></path></svg>',
  chevronDown: '<svg class="cc-faq-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>',
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
  download: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
  globe: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>',
  info: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>'
};

function slugifyHeading(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/`[^`]+`/g, (m) => m.slice(1, -1))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';
}

/**
 * Converts safe inline markdown (`**bold**`, `*italic*`, `` `code` ``, `[label](url)`) to HTML.
 * Protects `` `code` `` spans as opaque tokens first so characters like `*` inside code (e.g. `cc_lookup_cache_*`)
 * never collide with `**bold**` or `*italic*` rules.
 */
function renderInlineMarkdown(str) {
  const codeTokens = [];
  let out = escapeHtml(str || '');
  // 1. Extract and protect inline code spans first
  out = out.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${code}</code>`);
    return `@@CCCODE${idx}@@`;
  });
  // 2. Links: [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawHref) => {
    const href = rawHref.replace(/&amp;/g, '&');
    const isExternal = /^https?:\/\//i.test(href) && !href.startsWith(SITE_URL);
    const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(href)}"${extra}>${label}</a>`;
  });
  // 3. Bold (**...**) and Italic (*...*)
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // 4. Restore protected <code>...</code> spans
  out = out.replace(/@@CCCODE(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] ?? '');
  return out;
}

function stripMarkdownForSchema(str) {
  const codeTokens = [];
  let out = String(str || '').replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(code);
    return `@@CCCODE${idx}@@`;
  });
  out = stripItalicMarkers(out)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1');
  return out.replace(/@@CCCODE(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] ?? '');
}

/**
 * Converts frozen legal Markdown into semantic HTML (`h2`, `h3`, `p`, `ul`, `ol`, `table`, `hr`) + TOC list.
 * Strips the leading `# H1` line so each page keeps strictly ONE `<h1>` in the Hero.
 */
function convertMarkdownToHtmlAndToc(markdownBody) {
  const lines = String(markdownBody || '').replace(/\r\n/g, '\n').split('\n');
  if (lines.length > 0 && /^#\s+/.test(lines[0])) {
    lines.shift();
  }

  const toc = [];
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push('<hr>');
      i++;
      continue;
    }

    const h2Match = trimmed.match(/^##\s+(.+)$/);
    if (h2Match) {
      const id = `sec-${slugifyHeading(h2Match[1])}`;
      toc.push({ id, title: h2Match[1].replace(/\*\*|`|\*/g, '') });
      blocks.push(`<h2 id="${id}">${renderInlineMarkdown(h2Match[1])}</h2>`);
      i++;
      continue;
    }

    const h3Match = trimmed.match(/^###\s+(.+)$/);
    if (h3Match) {
      const id = `sub-${slugifyHeading(h3Match[1])}`;
      blocks.push(`<h3 id="${id}">${renderInlineMarkdown(h3Match[1])}</h3>`);
      i++;
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s|:-]+\|$/.test(lines[i + 1].trim())) {
      const parseRow = (line) =>
        line
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(trimmed);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th scope="col">${renderInlineMarkdown(h)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${r.map((cell) => `<td>${renderInlineMarkdown(cell)}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      blocks.push(`<div class="cc-table-scroll"><table class="cc-table">${thead}${tbody}</table></div>`);
      continue;
    }

    // Unordered list (supports nested numbered sub-items cleanly)
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length) {
        const cur = lines[i];
        const curTrim = cur.trim();
        if (/^[-*]\s+/.test(curTrim)) {
          items.push({ html: renderInlineMarkdown(curTrim.replace(/^[-*]\s+/, '')), sub: [] });
          i++;
        } else if (/^\s{2,}\d+\.\s+/.test(cur) && items.length > 0) {
          items[items.length - 1].sub.push(renderInlineMarkdown(curTrim.replace(/^\d+\.\s+/, '')));
          i++;
        } else {
          break;
        }
      }
      const liHtml = items
        .map((it) => {
          const subHtml = it.sub.length
            ? `<ol>${it.sub.map((s) => `<li>${s}</li>`).join('')}</ol>`
            : '';
          return `<li>${it.html}${subHtml}</li>`;
        })
        .join('');
      blocks.push(`<ul>${liHtml}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i++;
      }
      blocks.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (join consecutive plain lines; preserve trailing 2-space linebreaks)
    const pParts = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(##|###|---|\||[-*]\s+|\d+\.\s+)/.test(lines[i].trim())
    ) {
      const lineRaw = lines[i];
      const hasBr = /  $/.test(lineRaw);
      pParts.push(renderInlineMarkdown(lineRaw.trim()) + (hasBr ? '<br>' : ' '));
      i++;
    }
    blocks.push(`<p>${pParts.join('').trim()}</p>`);
  }

  return { html: blocks.join('\n'), toc };
}

function getSkeletonForToolMode(toolMode) {
  if (toolMode === 'suite' || toolMode === 'checker') return 'SK-1';
  if (toolMode === 'ai_verify') return 'SK-2';
  if (toolMode === 'generator_hub' || toolMode === 'ai_source' || toolMode === 'media_source') return 'SK-3';
  if (toolMode === 'disclosure') return 'SK-4';
  if (
    toolMode === 'batch_bibtex' ||
    toolMode === 'batch_doi' ||
    toolMode === 'batch_ris' ||
    toolMode === 'hanging_indent' ||
    toolMode === 'alphabetizer'
  ) {
    return 'SK-5';
  }
  if (toolMode === 'mla_in_text') return 'SK-10';
  if (toolMode === 'template_hub') return 'SK-7';
  if (
    toolMode === 'mla_heading' ||
    toolMode === 'mla_header' ||
    toolMode === 'mla_heading_example' ||
    toolMode === 'mla_gdocs_template'
  ) {
    return 'SK-8';
  }
  if (
    toolMode === 'apa_title_page' ||
    toolMode === 'apa_heading' ||
    toolMode === 'apa_header' ||
    toolMode === 'apa_gdocs_template'
  ) {
    return 'SK-9';
  }
  return 'SK-6';
}

function renderJsonLdScripts(route) {
  const types = Array.isArray(route.schemaTypes) ? route.schemaTypes : [];
  const scripts = [];

  if (types.includes('WebApplication')) {
    scripts.push({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: `${route.h1} — ${BRAND_NAME}`,
      url: route.canonicalUrl,
      description: route.metaDescription,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Any (Browser-Local)',
      browserRequirements: 'Requires JavaScript',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD'
      }
    });
  }

  if (types.includes('Organization')) {
    scripts.push({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: BRAND_NAME,
      url: ROOT_CANONICAL_URL,
      logo: `${SITE_URL}/assets/icon-512.png`,
      image: `${SITE_URL}/assets/og-preview.png`,
      email: ROUTES_MATRIX.contactEmail || 'support@citationcheckup.com',
      description: ROUTES_MATRIX.globalUi.brandTagline
    });
  }

  if (types.includes('WebPage') || types.includes('AboutPage')) {
    const isAbout = types.includes('AboutPage');
    scripts.push({
      '@context': 'https://schema.org',
      '@type': isAbout ? 'AboutPage' : 'WebPage',
      name: route.title,
      description: route.metaDescription,
      url: route.canonicalUrl,
      ...(isAbout
        ? {
            image: `${SITE_URL}/assets/og-preview.png`,
            primaryImageOfPage: `${SITE_URL}/assets/og-preview.png`
          }
        : {})
    });
  }

  if (types.includes('BreadcrumbList') && route.path !== '/') {
    const items = [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: ROOT_CANONICAL_URL
      }
    ];
    if (route.group === 'ai_media' && route.path !== '/ai-citation-generator') {
      items.push({
        '@type': 'ListItem',
        position: 2,
        name: 'AI & Media Citation Tools',
        item: `${SITE_URL}/ai-citation-generator`
      });
      items.push({
        '@type': 'ListItem',
        position: 3,
        name: route.h1,
        item: route.canonicalUrl
      });
    } else {
      items.push({
        '@type': 'ListItem',
        position: 2,
        name: route.h1,
        item: route.canonicalUrl
      });
    }
    scripts.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items
    });
  }

  if (types.includes('FAQPage') && Array.isArray(route.faqs) && route.faqs.length > 0) {
    scripts.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: route.faqs.map((faq) => ({
        '@type': 'Question',
        name: stripMarkdownForSchema(faq.question),
        acceptedAnswer: {
          '@type': 'Answer',
          text: stripMarkdownForSchema(faq.answer)
        }
      }))
    });
  }

  return scripts
    .map((obj) => `  <script type="application/ld+json">${JSON.stringify(obj)}</script>`)
    .join('\n');
}

function renderHeader(activePath) {
  const navLinks = ROUTES_MATRIX.globalUi.navigation.primaryLinks;
  const desktopNav = navLinks
    .map((lnk) => {
      const current = activePath === lnk.path ? ' aria-current="page"' : '';
      return `        <a class="cc-nav-link" href="${escapeHtml(lnk.path)}"${current}>${escapeHtml(lnk.label)}</a>`;
    })
    .join('\n');

  const mobileNav = navLinks
    .map((lnk) => `            <a href="${escapeHtml(lnk.path)}">${escapeHtml(lnk.label)}</a>`)
    .join('\n');

  return `  <a class="cc-skip-link" href="#cc-main">Skip to Citation Workbench</a>
  <header class="cc-header">
    <div class="cc-container cc-header-inner">
      <a class="cc-brand" href="/" aria-label="${BRAND_NAME} Home">
        <span class="cc-brand-icon" aria-hidden="true">${ICONS.brand}</span>
        <span>${BRAND_NAME}</span>
      </a>

      <nav class="cc-nav-desktop" aria-label="Primary Navigation">
${desktopNav}
      </nav>

      <div class="cc-header-actions">
        <button type="button" class="cc-working-pill" id="cc-open-drawer-btn" aria-label="Open saved local Working Reference List drawer" aria-haspopup="dialog" aria-controls="cc-working-drawer">
          ${ICONS.bookmark}
          <span>Working List</span>
          <span class="cc-working-count" id="cc-pill-count">0</span>
        </button>

        <details class="cc-nav-mobile">
          <summary aria-label="Toggle navigation menu">${ICONS.menu}</summary>
          <nav class="cc-nav-mobile-panel" aria-label="Mobile Navigation">
${mobileNav}
            <a href="/ai-reference-checker">AI &amp; DOI Verifier</a>
            <a href="/ai-disclosure-generator">AI Disclosure Builder</a>
          </nav>
        </details>
      </div>
    </div>
  </header>`;
}

function renderBreadcrumbs(route) {
  if (route.path === '/') return '';
  const middle =
    route.group === 'ai_media' && route.path !== '/ai-citation-generator'
      ? ` <span aria-hidden="true">/</span> <a href="/ai-citation-generator">AI &amp; Media</a>`
      : '';
  return `        <nav class="cc-breadcrumb" aria-label="Breadcrumb">
          <a href="/">Home</a>${middle} <span aria-hidden="true">/</span> <span aria-current="page">${escapeHtml(route.h1)}</span>
        </nav>`;
}

function renderHero(route, isOptInPrimary = false) {
  const pillClass = isOptInPrimary ? 'cc-trust-pill cc-trust-pill--optin' : 'cc-trust-pill';
  const pillText = isOptInPrimary
    ? 'Opt-In Registry Lookup Only — sends ONLY extracted DOIs or title strings (never essay body) to Crossref & OpenAlex.'
    : ROUTES_MATRIX.globalUi.privacyBadges.localAudit;

  return `    <section class="cc-hero-compact">
      <div class="cc-container">
${renderBreadcrumbs(route)}
        <div class="cc-hero-top-row">
          <span class="cc-hero-badge">${ICONS.shield} ${escapeHtml(route.heroBadge)}</span>
          <span class="${pillClass}" id="cc-active-privacy-pill">${ICONS.lock} ${escapeHtml(pillText)}</span>
        </div>
        <h1>${escapeHtml(route.h1)}</h1>
        <p class="cc-hero-subtitle">${renderInlineMarkdown(route.heroSubtitle)}</p>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-1: Bidirectional Paper Checker & Homepage Suite
   ========================================================================== */
function renderSk1Workbench(route) {
  const isMlaDefault = route.defaultStyle === 'mla9';
  const isSuite = route.toolMode === 'suite';
  const refPlaceholder = route.workbenchUi?.refBoxPlaceholder || 'Paste your APA 7 References or MLA 9 Works Cited list here (up to 200 entries)...';

  const cardTopTabs = isSuite
    ? `<div class="cc-card-tabs" role="tablist" aria-label="Suite Tool Modes">
            <button type="button" class="cc-card-tab" role="tab" data-suite-mode="audit" aria-selected="true">Check Paper</button>
            <button type="button" class="cc-card-tab" role="tab" data-suite-mode="quickcite" aria-selected="false">Quick Cite</button>
            <button type="button" class="cc-card-tab" role="tab" data-suite-mode="batch" aria-selected="false">0.5&quot; .docx Export</button>
          </div>`
    : '';

  const quickSampleItem = formatCitationItem({
    sourceType: 'journal',
    authors: 'Kowalski, T. R.; Mensah, D. A.',
    year: '2025',
    title: 'Sleep regularity and exam recall among commuter undergraduates',
    containerTitle: 'Journal of Campus Learning Research',
    volume: '19',
    issue: '2',
    page: '142-158',
    doi: '10.5555/jclr.2025.1902'
  });

  const suiteQuickCiteHtml = isSuite
    ? `          <div id="cc-suite-quickcite-panel" class="cc-quickcite-card-body" hidden>
            <div class="cc-lookup-bar">
              <input id="cc-qc-lookup" class="cc-input" type="text" aria-label="DOI, ISBN, or Paper Title" placeholder="Paste a DOI (10.xxxx/...), ISBN-13, or paper title...">
              <button type="button" class="cc-btn cc-btn--primary" id="cc-qc-lookup-btn">Autofill</button>
            </div>
            <div class="cc-form-grid">
              <div class="cc-field-group">
                <label class="cc-label" for="cc-qc-author">Author(s)</label>
                <input id="cc-qc-author" class="cc-input" type="text" value="Kowalski, T. R.; Mensah, D. A.">
              </div>
              <div class="cc-field-group">
                <label class="cc-label" for="cc-qc-year">Year</label>
                <input id="cc-qc-year" class="cc-input" type="text" value="2025">
              </div>
            </div>
            <div class="cc-form-grid">
              <div class="cc-field-group">
                <label class="cc-label" for="cc-qc-title">Title</label>
                <input id="cc-qc-title" class="cc-input" type="text" value="Sleep regularity and exam recall among commuter undergraduates">
              </div>
              <div class="cc-field-group">
                <label class="cc-label" for="cc-qc-container">Journal / Website</label>
                <input id="cc-qc-container" class="cc-input" type="text" value="Journal of Campus Learning Research">
              </div>
            </div>
            <div class="cc-snippet-box cc-snippet-box--serif" id="cc-qc-out-apa">${renderCitationHtml(quickSampleItem.apa7.reference)}</div>
            <div class="cc-snippet-box cc-snippet-box--serif" id="cc-qc-out-mla">${renderCitationHtml(quickSampleItem.mla9.reference)}</div>
            <div class="cc-btn-row">
              <button type="button" class="cc-btn cc-btn--primary cc-btn--compact" id="cc-qc-add-wl">+ Working List</button>
              <a class="cc-btn cc-btn--secondary cc-btn--compact" href="/apa-citation-generator">APA 7 Builder</a>
              <a class="cc-btn cc-btn--secondary cc-btn--compact" href="/mla-citation-generator">MLA 9 Builder</a>
              <a class="cc-btn cc-btn--secondary cc-btn--compact" href="/ai-citation-generator">AI &amp; Media</a>
            </div>
          </div>`
    : '';

  return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="Interactive Citation Audit Workbench">
      <div class="cc-container">
        <div class="cc-minimal-hero-grid">
          <div class="cc-minimal-copy">
${renderBreadcrumbs(route)}
            <span class="cc-minimal-eyebrow">${ICONS.shield} ${escapeHtml(route.heroBadge)}</span>
            <h1>${escapeHtml(route.h1)}</h1>
            <p class="cc-minimal-subtitle">${renderInlineMarkdown(route.heroSubtitle)}</p>

            <div class="cc-minimal-callout">
              <p class="cc-minimal-callout-title">Complete pre-submission citation toolkit</p>
              <p class="cc-minimal-callout-desc">APA 7th, MLA 9th, Crossref &amp; OpenAlex DOI verification, AI/media builders, and true 0.5&quot; hanging-indent .docx export.</p>
              <a class="cc-minimal-callout-btn" href="/ai-citation-generator">AI &amp; Media Citation Builders &rarr;</a>
            </div>
          </div>

          <div class="cc-minimal-card-wrap">
            <div class="cc-minimal-card" id="cc-docx-dropzone">
${cardTopTabs}
              <div id="cc-suite-checker-panel">
                <div class="cc-card-toolbar">
                  <div class="cc-card-toolbar-left">
                    <span>Paste your text or</span>
                    <label class="cc-upload-chip" for="cc-docx-file">
                      ${ICONS.upload}
                      <span>Upload .docx / .txt</span>
                      <input type="file" id="cc-docx-file" class="cc-sr-only" accept=".docx,.txt">
                    </label>
                  </div>

                  <div class="cc-style-toggle cc-style-toggle--compact" role="group" aria-label="Citation Style Edition">
                    <button type="button" class="cc-style-btn" id="cc-style-apa" aria-pressed="${isMlaDefault ? 'false' : 'true'}">APA 7</button>
                    <button type="button" class="cc-style-btn" id="cc-style-mla" aria-pressed="${isMlaDefault ? 'true' : 'false'}">MLA 9</button>
                  </div>
                </div>

                <textarea id="cc-body-input" class="cc-card-textarea" rows="8" aria-label="Paper text or full manuscript" placeholder="Paste your paper here (including References or Works Cited) — or drag &amp; drop a .docx file anywhere on this card..."></textarea>

                <div id="cc-split-box" class="cc-split-box cc-card-inline-notice" hidden>
                  <div id="cc-split-status">Adjust split point between body text and bibliography:</div>
                  <input id="cc-split-slider" type="range" min="1" max="10" value="5" aria-label="Manuscript bibliography split paragraph">
                </div>

                <div id="cc-checker-guardrail" class="cc-guardrail-notice cc-card-inline-notice" hidden></div>

                <div id="cc-ref-drawer" class="cc-ref-drawer" hidden>
                  <div class="cc-field-header">
                    <label class="cc-label" for="cc-ref-input" id="cc-ref-label">${isMlaDefault ? 'MLA 9th Works Cited List' : 'APA 7th References List'}</label>
                    <span class="cc-counter" id="cc-ref-counter">0 / 200 entries</span>
                  </div>
                  <textarea id="cc-ref-input" class="cc-textarea cc-textarea--refs" rows="4" placeholder="${escapeHtml(refPlaceholder)}"></textarea>
                </div>

                <div class="cc-card-examples">
                  <div class="cc-card-examples-left">
                    <span>Examples:</span>
                    <button type="button" class="cc-example-chip" id="cc-load-sample-apa">APA 7 sample</button>
                    <button type="button" class="cc-example-chip cc-example-chip--alt" id="cc-load-sample-mla">MLA 9 sample</button>
                    <button type="button" class="cc-text-link-btn" id="cc-clear-draft-btn" hidden>Clear</button>
                  </div>
                  <button type="button" class="cc-text-link-btn" id="cc-toggle-refs-btn">+ Separate References box</button>
                </div>

                <div class="cc-card-footer">
                  <div class="cc-card-footer-meta">
                    <span class="cc-counter" id="cc-word-counter">0 / 20,000 words</span>
                    <span class="cc-helper-note" id="cc-docx-meta-note" style="margin:0;font-size:0.72rem;" hidden></span>
                  </div>
                  <button type="button" class="cc-pill-cta" id="cc-run-audit-btn">
                    <span>Check Citations</span>
                    <span aria-hidden="true">&rarr;</span>
                  </button>
                </div>
              </div>
${suiteQuickCiteHtml}
            </div>

            <p class="cc-card-privacy" id="cc-active-privacy-pill">
              ${ICONS.lock}
              <span>Privacy Guarantee &middot; 100% browser-local RAM &middot; 0 bytes uploaded</span>
            </p>
          </div>
        </div>

        <div class="cc-results-region" id="cc-checker-output" aria-live="polite" hidden></div>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-2: AI Reference & DOI Verifier (/ai-reference-checker)
   ========================================================================== */
function renderSk2Verifier(route) {
  const sampleRefs = `Kowalski, T. R., & Mensah, D. A. (2025). Sleep regularity and exam recall among commuter undergraduates. *Journal of Campus Learning Research*, *19*(2), 142–158.

OpenAI. (2026, February 10). *Study schedule outline prompt* [Generative AI chat]. ChatGPT. https://chatgpt.com

"Fall 2026 Undergraduate Academic Calendar." *State University Registrar*, 15 Aug. 2026, https://registrar.stateu.edu/fall-2026.`;

  return `    <section class="cc-container" id="cc-workbench" aria-label="Registry Reference Verifier">
      <div class="cc-workbench-shell">
        <div class="cc-workbench-topbar">
          <div class="cc-mode-locked-note">Opt-In Crossref Polite Pool + OpenAlex DOI &amp; Title Existence Check (Max 50 Entries / Run)</div>
          <a class="cc-btn cc-btn--secondary cc-btn--compact" href="/citation-checker">Switch to Full In-Text Audit</a>
        </div>

        <div class="cc-workbench-grid cc-workbench-grid--even">
          <div class="cc-pane-input">
            <div class="cc-field-group">
              <div class="cc-field-header">
                <label class="cc-label" for="cc-verify-input">Paste Reference List or DOIs (1–50 entries)</label>
                <span class="cc-counter" id="cc-verify-counter">3 / 50 entries per batch</span>
              </div>
              <textarea id="cc-verify-input" class="cc-textarea cc-textarea--refs" rows="10" placeholder="${escapeHtml(
                route.workbenchUi?.inputPlaceholder || 'Paste up to 50 APA 7 or MLA 9 reference entries...'
              )}">${escapeHtml(sampleRefs)}</textarea>
            </div>

            <div class="cc-advisor-box">
              <strong>Opt-In Privacy Disclosure:</strong> ${escapeHtml(
                route.workbenchUi?.optInPrivacyNotice ||
                  'Clicking Verify References sends ONLY extracted DOIs and title strings directly from your browser to public Crossref and OpenAlex APIs.'
              )}
            </div>

            <div class="cc-btn-row">
              <button type="button" class="cc-btn cc-btn--primary" id="cc-run-verify-btn">${ICONS.globe} ${escapeHtml(route.primaryCta)}</button>
              <button type="button" class="cc-btn cc-btn--secondary" id="cc-verify-sample-btn">Load Sample Entries</button>
              <button type="button" class="cc-btn cc-btn--danger-outline" id="cc-stop-verify-btn" hidden>Pause Queue</button>
            </div>
          </div>

          <div class="cc-pane-output" id="cc-verify-output" aria-live="polite">
            <div class="cc-audit-card cc-audit-card--slate">
              <div class="cc-audit-card-head">
                <span class="cc-status-badge cc-status-badge--slate">${ICONS.info} Ready to Verify Against Crossref &amp; OpenAlex</span>
                <span class="cc-sub-tag">Zero Auto-Requests on Page Load</span>
              </div>
              <p class="cc-helper-note" style="margin-top:0;">
                Click <strong>${escapeHtml(route.primaryCta)}</strong> on the left to query public scholarly registries using our campus-safe polite queue (&le;3 concurrent DOIs, &le;2 title queries, 7-day local cache).
              </p>
              <div class="cc-card-stack" style="margin-top:12px;">
                <div class="cc-snippet-box"><strong style="color:var(--cc-emerald-text);">Verified Match:</strong> DOI or title/author matches an active Crossref/OpenAlex publication record.</div>
                <div class="cc-snippet-box"><strong style="color:var(--cc-crimson-text);">DOI Mismatch Warning:</strong> Cited DOI resolves to a different paper title, author, or year (side-by-side comparison shown).</div>
                <div class="cc-snippet-box"><strong style="color:var(--cc-slate-text);">Not Indexed in Academic DOI Registries:</strong> Neutral notice for websites, news, books without DOIs, social media, and AI chats—verify manually.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-3: Generator Hubs, 6 AI Builders & 4 Media Builders (12 Routes)
   ========================================================================== */
function getSk3PresetDefaults(preset) {
  const base = {
    activeSourceType: 'journal',
    authors: 'Kowalski, T. R.; Mensah, D. A.',
    date: '2025-05-14',
    year: '2025',
    title: 'Sleep regularity and exam recall among commuter undergraduates',
    containerTitle: 'Journal of Campus Learning Research',
    volume: '19',
    issue: '2',
    page: '142-158',
    publisher: 'Academic Press',
    edition: '',
    reportNumber: '',
    doi: '10.5555/jclr.2025.1902',
    url: 'https://doi.org/10.5555/jclr.2025.1902',
    locator: '',
    aiProvider: 'chatgpt',
    company: 'OpenAI',
    platform: 'ChatGPT',
    model: 'GPT-4o',
    aiMode: 'specific_chat',
    prompt: 'Summarize three spaced-repetition study schedules for commuter undergraduates',
    channelName: 'University Writing Center',
    timestamp: '4:18',
    handle: '@campusstudylab',
    displayName: 'Campus Study Lab',
    caption: 'Three fast APA 7 reference list checks you should always run before turning in your final paper tonight',
    podcastScope: 'episode',
    host: 'Chen, R. K.',
    episodeNumber: '42',
    username: 'u/thesis_navigator',
    redditType: 'post',
    parentPostTitle: 'Literature review organization tips'
  };

  if (preset === 'website') {
    return {
      ...base,
      activeSourceType: 'website',
      authors: 'World Health Organization',
      date: '2025-10-14',
      year: '2025',
      title: 'Campus sleep hygiene and student mental health framework',
      containerTitle: 'World Health Organization',
      doi: '',
      url: 'https://www.who.int/publications/campus-sleep'
    };
  }
  if (preset === 'ai_unified' || preset === 'chatgpt') {
    return {
      ...base,
      activeSourceType: 'ai_chat',
      aiProvider: 'chatgpt',
      company: 'OpenAI',
      platform: 'ChatGPT',
      model: 'GPT-4o',
      date: '2026-02-10',
      year: '2026',
      prompt: 'Summarize three spaced-repetition study schedules for commuter undergraduates',
      title: 'Summarize three spaced-repetition study schedules for commuter undergraduates',
      doi: '',
      url: 'https://chatgpt.com/share/6798f21a-study-plan'
    };
  }
  if (preset === 'claude') {
    return {
      ...base,
      activeSourceType: 'ai_chat',
      aiProvider: 'claude',
      company: 'Anthropic',
      platform: 'Claude',
      model: 'Claude 3.7 Sonnet',
      date: '2026-02-14',
      year: '2026',
      prompt: 'Create an annotated reading timeline for a senior history seminar',
      title: 'Create an annotated reading timeline for a senior history seminar',
      doi: '',
      url: 'https://claude.ai/public/artifacts/senior-seminar-timeline'
    };
  }
  if (preset === 'gemini') {
    return {
      ...base,
      activeSourceType: 'ai_chat',
      aiProvider: 'gemini',
      company: 'Google',
      platform: 'Gemini',
      model: 'Gemini 2.5 Pro',
      date: '2026-02-18',
      year: '2026',
      prompt: 'Compare qualitative coding methods for undergraduate interview transcripts',
      title: 'Compare qualitative coding methods for undergraduate interview transcripts',
      doi: '',
      url: 'https://gemini.google.com'
    };
  }
  if (preset === 'perplexity') {
    return {
      ...base,
      activeSourceType: 'ai_chat',
      aiProvider: 'perplexity',
      company: 'Perplexity AI',
      platform: 'Perplexity',
      model: 'Perplexity Pro',
      date: '2026-02-20',
      year: '2026',
      prompt: 'Synthesize recent empirical findings on college sleep schedules and GPA',
      title: 'Synthesize recent empirical findings on college sleep schedules and GPA',
      doi: '',
      url: 'https://www.perplexity.ai'
    };
  }
  if (preset === 'youtube') {
    return {
      ...base,
      activeSourceType: 'youtube',
      authors: '',
      channelName: 'University Writing Center',
      date: '2025-09-12',
      year: '2025',
      title: 'How to format a 0.5-inch hanging indent in Word and Google Docs',
      doi: '',
      url: 'https://www.youtube.com/watch?v=k7xL9mQp2Rs&t=258s',
      timestamp: '4:18'
    };
  }
  if (preset === 'tiktok') {
    return {
      ...base,
      activeSourceType: 'tiktok',
      displayName: 'Campus Study Lab',
      handle: '@campusstudylab',
      date: '2026-01-19',
      year: '2026',
      caption: 'Three fast APA 7 reference list checks you should always run before turning in your final paper tonight',
      title: 'Three fast APA 7 reference list checks you should always run before turning in your final paper tonight',
      doi: '',
      url: 'https://www.tiktok.com/@campusstudylab/video/7461902837123456789'
    };
  }
  if (preset === 'podcast') {
    return {
      ...base,
      activeSourceType: 'podcast',
      authors: 'Chen, R. K.',
      host: 'Chen, R. K.',
      podcastScope: 'episode',
      date: '2025-11-04',
      year: '2025',
      title: 'Designing distraction-free library spaces for night-shift students',
      episodeNumber: '42',
      containerTitle: 'Higher Ed Research Weekly',
      publisher: 'Academic Audio Network',
      doi: '',
      url: 'https://higheredweekly.edu/episodes/42'
    };
  }
  if (preset === 'reddit') {
    return {
      ...base,
      activeSourceType: 'reddit',
      username: 'u/thesis_navigator',
      redditType: 'post',
      date: '2026-01-25',
      year: '2026',
      title: 'How do you organize 60 journal PDFs without losing page numbers during literature review',
      doi: '',
      url: 'https://www.reddit.com/r/GradSchool/comments/1a2b3c4/how_do_you_organize_60_journal_pdfs/'
    };
  }
  return base;
}

function renderSk3Generator(route) {
  const isMlaDefault = route.defaultStyle === 'mla9';
  const activeStyle = isMlaDefault ? 'mla9' : 'apa7';
  const preset = route.sourcePreset || 'journal';
  const d = getSk3PresetDefaults(preset);
  const initialFormatted = formatCitationItem(d);
  const primary = initialFormatted[activeStyle];
  const secondaryStyle = activeStyle === 'apa7' ? 'mla9' : 'apa7';
  const secondary = initialFormatted[secondaryStyle];

  const isHub = route.toolMode === 'generator_hub';
  const isAi = route.toolMode === 'ai_source';
  const isMedia = route.toolMode === 'media_source';

  let sourceTabsHtml = '';
  if (isHub) {
    const hubTabs = [
      { id: 'journal', label: 'Journal Article' },
      { id: 'book', label: 'Book / Anthology' },
      { id: 'website', label: 'Website' },
      { id: 'ai_chat', label: 'Generative AI' },
      { id: 'youtube', label: 'YouTube / Video' },
      { id: 'report', label: 'Report / Gov' }
    ];
    sourceTabsHtml = `<div class="cc-source-tabs" role="group" aria-label="Source Type Presets">
            ${hubTabs
              .map(
                (t) =>
                  `<button type="button" class="cc-source-tab" data-source-tab="${t.id}" aria-pressed="${
                    d.activeSourceType === t.id ? 'true' : 'false'
                  }">${t.label}</button>`
              )
              .join('')}
          </div>`;
  } else if (isMedia) {
    const mediaTabs = [
      { id: 'youtube', label: 'YouTube Video' },
      { id: 'tiktok', label: 'TikTok Video' },
      { id: 'podcast', label: 'Podcast' },
      { id: 'reddit', label: 'Reddit Post' }
    ];
    sourceTabsHtml = `<div class="cc-source-tabs" role="group" aria-label="Digital Media Source Type">
            ${mediaTabs
              .map(
                (t) =>
                  `<button type="button" class="cc-source-tab" data-source-tab="${t.id}" aria-pressed="${
                    d.activeSourceType === t.id ? 'true' : 'false'
                  }">${t.label}</button>`
              )
              .join('')}
          </div>`;
  } else {
    sourceTabsHtml = `<div class="cc-source-tabs" role="group" aria-label="AI Citation Mode">
            <button type="button" class="cc-source-tab" data-source-tab="ai_chat" aria-pressed="true">Generative AI Source</button>
            <a class="cc-source-tab" style="display:inline-flex;align-items:center;text-decoration:none;" href="/ai-disclosure-generator">AI Disclosure Builder &rarr;</a>
          </div>`;
  }

  const aiProviderOptions = Object.values(AI_PROVIDERS)
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}"${d.aiProvider === p.id ? ' selected' : ''}>${escapeHtml(p.label)}</option>`
    )
    .join('');

  const aiPresetButtons =
    preset === 'claude'
      ? `<div class="cc-ai-preset-row" data-field-for="ai_chat">
                  <button type="button" class="cc-source-tab" data-ai-preset-mode="specific_chat" aria-pressed="true">Standard Claude Chat</button>
                  <button type="button" class="cc-source-tab" data-ai-preset-mode="artifact" aria-pressed="false">Claude Public Artifact</button>
                  <button type="button" class="cc-source-tab" data-ai-preset-mode="code" aria-pressed="false">Claude Code / Coding Assistance</button>
                </div>`
      : preset === 'gemini'
        ? `<div class="cc-ai-preset-row" data-field-for="ai_chat">
                  <button type="button" class="cc-source-tab" data-ai-preset-mode="specific_chat" aria-pressed="true">Text Chat ([Generative AI chat])</button>
                  <button type="button" class="cc-source-tab" data-ai-preset-mode="image" aria-pressed="false">AI-Generated Image ([AI-generated image])</button>
                </div>`
        : `<div class="cc-ai-preset-row" data-field-for="ai_chat">
                  <button type="button" class="cc-source-tab" data-ai-preset-mode="specific_chat" aria-pressed="true">Specific Chat ([Generative AI chat])</button>
                  <button type="button" class="cc-source-tab" data-ai-preset-mode="general_model" aria-pressed="false">General Model ([Large language model])</button>
                </div>`;

  const advisorCallout =
    preset === 'perplexity' && route.workbenchUi?.primarySourceAdvisor
      ? `<div class="cc-advisor-box">${escapeHtml(route.workbenchUi.primarySourceAdvisor)}</div>`
      : '';

  const hideIf = (allowedTypes) => (allowedTypes.includes(d.activeSourceType) ? '' : ' hidden');

  return `    <section class="cc-container" id="cc-workbench" aria-label="Interactive Citation Generator Workbench">
      <div class="cc-workbench-shell">
        <div class="cc-workbench-topbar">
          ${sourceTabsHtml}
          <div class="cc-style-toggle" role="group" aria-label="Citation Style Edition">
            <button type="button" class="cc-style-btn" id="cc-gen-style-apa" aria-pressed="${isMlaDefault ? 'false' : 'true'}">APA 7th Edition</button>
            <button type="button" class="cc-style-btn" id="cc-gen-style-mla" aria-pressed="${isMlaDefault ? 'true' : 'false'}">MLA 9th Edition</button>
          </div>
        </div>

        <div class="cc-workbench-grid cc-workbench-grid--even">
          <div class="cc-pane-input">
            <div data-field-for="journal,book,website,report"${hideIf(['journal', 'book', 'website', 'report'])}>
              <div class="cc-lookup-bar">
                <input id="cc-gen-lookup-input" class="cc-input" type="text" aria-label="DOI, ISBN, or Title Autofill" placeholder="${escapeHtml(
                  route.workbenchUi?.lookupPlaceholder || 'Paste a DOI (10.xxxx/...), ISBN-13, or paper title to autofill...'
                )}">
                <button type="button" class="cc-btn cc-btn--primary" id="cc-gen-lookup-btn">Autofill</button>
              </div>
              <p id="cc-gen-lookup-status" class="cc-helper-note" hidden></p>
            </div>

            ${advisorCallout}

            <div id="cc-mla-noauthor-banner" class="cc-advisor-box" ${
              d.activeSourceType === 'ai_chat' && activeStyle === 'mla9' ? '' : 'hidden'
            }>
              <strong>MLA 9th No-Author Rule Enforced:</strong> Author slot is intentionally omitted for AI prompts—entries begin directly with your prompt in quotation marks followed by <code>prompt.</code>
            </div>

            <form id="cc-gen-form" class="cc-card-stack" style="gap:10px;" onsubmit="return false;">
              ${aiPresetButtons}

              <div class="cc-form-grid" data-field-for="ai_chat"${hideIf(['ai_chat'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-aiprovider">AI Tool</label>
                  <select id="cc-f-aiprovider" class="cc-select">${aiProviderOptions}</select>
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-aimode">Format Mode</label>
                  <select id="cc-f-aimode" class="cc-select">
                    <option value="specific_chat" selected>Specific Chat ([Generative AI chat])</option>
                    <option value="general_model">General Model ([Large language model])</option>
                    <option value="artifact">Public Artifact ([AI-generated artifact])</option>
                    <option value="image">AI-Generated Image ([AI-generated image])</option>
                    <option value="code">Coding Assistant ([AI coding assistant])</option>
                  </select>
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="ai_chat"${hideIf(['ai_chat'])}>
                <div class="cc-field-group" id="cc-field-ai-company-wrap">
                  <label class="cc-label" for="cc-f-aicompany">${
                    isMlaDefault ? 'Publisher Organization (MLA 9 omits Author slot)' : 'Corporate Author (APA 7th Creator Organization)'
                  }</label>
                  <input id="cc-f-aicompany" class="cc-input" type="text" value="${escapeHtml(d.company)}">
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-aiplatform">Platform Name</label>
                  <input id="cc-f-aiplatform" class="cc-input" type="text" value="${escapeHtml(d.platform)}">
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="ai_chat"${hideIf(['ai_chat'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-aimodel">Model Version</label>
                  <input id="cc-f-aimodel" class="cc-input" type="text" value="${escapeHtml(d.model)}">
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-date">Date (YYYY-MM-DD)</label>
                  <input id="cc-f-date" class="cc-input" type="text" value="${escapeHtml(d.date)}">
                </div>
              </div>

              <div class="cc-field-group" data-field-for="ai_chat"${hideIf(['ai_chat'])}>
                <label class="cc-label" for="cc-f-prompt">Prompt or Topic Description</label>
                <input id="cc-f-prompt" class="cc-input" type="text" value="${escapeHtml(d.prompt)}" placeholder="${escapeHtml(
                  route.workbenchUi?.promptPlaceholder || 'Describe your exact prompt or chat topic...'
                )}">
              </div>

              <div class="cc-field-group" data-field-for="journal,book,website,report,youtube"${hideIf(['journal', 'book', 'website', 'report', 'youtube'])}>
                <label class="cc-label" for="cc-f-authors">Author(s) / Organization (separate multiple with <code>;</code>)</label>
                <input id="cc-f-authors" class="cc-input" type="text" value="${escapeHtml(d.authors)}" placeholder="Last, F. M.; Last2, F. M. (optional for YouTube)">
              </div>

              <div class="cc-form-grid" data-field-for="journal,book,website,report"${hideIf(['journal', 'book', 'website', 'report'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-year">Year (or <code>n.d.</code>)</label>
                  <input id="cc-f-year" class="cc-input" type="text" value="${escapeHtml(d.year)}">
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-locator">In-Text Page / Section (Optional)</label>
                  <input id="cc-f-locator" class="cc-input" type="text" value="${escapeHtml(d.locator)}" placeholder="e.g. 147">
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="youtube"${hideIf(['youtube'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-channel">YouTube Channel Name</label>
                  <input id="cc-f-channel" class="cc-input" type="text" value="${escapeHtml(d.channelName)}">
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-timestamp">Timestamp Anchor (Optional)</label>
                  <input id="cc-f-timestamp" class="cc-input" type="text" value="${escapeHtml(d.timestamp)}" placeholder="e.g. 4:18">
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="tiktok"${hideIf(['tiktok'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-displayname">Creator Display Name</label>
                  <input id="cc-f-displayname" class="cc-input" type="text" value="${escapeHtml(d.displayName)}">
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-handle">TikTok @Handle</label>
                  <input id="cc-f-handle" class="cc-input" type="text" value="${escapeHtml(d.handle)}">
                </div>
              </div>

              <div class="cc-field-group" data-field-for="tiktok"${hideIf(['tiktok'])}>
                <div class="cc-field-header">
                  <label class="cc-label" for="cc-f-caption">Video Caption (APA 7 uses first 20 words)</label>
                  <span class="cc-counter" id="cc-20word-counter">0 / 20 words</span>
                </div>
                <textarea id="cc-f-caption" class="cc-textarea" rows="3">${escapeHtml(d.caption)}</textarea>
                <div class="cc-btn-row">
                  <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-truncate-20-btn">Truncate to First 20 Words</button>
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="podcast"${hideIf(['podcast'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-podcastscope">Podcast Scope</label>
                  <select id="cc-f-podcastscope" class="cc-select">
                    <option value="episode" selected>Single Podcast Episode</option>
                    <option value="series">Whole Podcast Series</option>
                  </select>
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-host">Host(s) (Last, F. M.)</label>
                  <input id="cc-f-host" class="cc-input" type="text" value="${escapeHtml(d.host)}">
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="podcast"${hideIf(['podcast'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-episodeno">Episode Number (Optional)</label>
                  <input id="cc-f-episodeno" class="cc-input" type="text" value="${escapeHtml(d.episodeNumber)}">
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-publisher">Production Company / Publisher</label>
                  <input id="cc-f-publisher" class="cc-input" type="text" value="${escapeHtml(d.publisher)}">
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="reddit"${hideIf(['reddit'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-reddittype">Entry Type</label>
                  <select id="cc-f-reddittype" class="cc-select">
                    <option value="post" selected>Original Forum Post</option>
                    <option value="comment">Comment / Reply on Post</option>
                  </select>
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-username">Reddit Username (u/...)</label>
                  <input id="cc-f-username" class="cc-input" type="text" value="${escapeHtml(d.username)}">
                </div>
              </div>

              <div class="cc-field-group" data-field-for="reddit"${hideIf(['reddit'])}>
                <label class="cc-label" for="cc-f-parentpost">Parent Thread Title (for comments)</label>
                <input id="cc-f-parentpost" class="cc-input" type="text" value="${escapeHtml(d.parentPostTitle)}">
              </div>

              <div class="cc-field-group" data-field-for="journal,book,website,report,youtube,podcast,reddit"${hideIf(['journal', 'book', 'website', 'report', 'youtube', 'podcast', 'reddit'])}>
                <label class="cc-label" for="cc-f-title">Title (Article / Book / Video / Episode / Post)</label>
                <input id="cc-f-title" class="cc-input" type="text" value="${escapeHtml(d.title)}">
              </div>

              <div class="cc-form-grid" data-field-for="journal,website,podcast"${hideIf(['journal', 'website', 'podcast'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-container">Journal / Site / Podcast Name</label>
                  <input id="cc-f-container" class="cc-input" type="text" value="${escapeHtml(d.containerTitle)}">
                </div>
                <div class="cc-field-group" data-field-for="journal"${hideIf(['journal'])}>
                  <label class="cc-label" for="cc-f-doi">DOI (e.g. 10.xxxx/...)</label>
                  <input id="cc-f-doi" class="cc-input" type="text" value="${escapeHtml(d.doi)}">
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="journal"${hideIf(['journal'])}>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-volume">Volume</label>
                  <input id="cc-f-volume" class="cc-input" type="text" value="${escapeHtml(d.volume)}">
                </div>
                <div class="cc-field-group">
                  <label class="cc-label" for="cc-f-issue">Issue</label>
                  <input id="cc-f-issue" class="cc-input" type="text" value="${escapeHtml(d.issue)}">
                </div>
              </div>

              <div class="cc-form-grid" data-field-for="journal,book"${hideIf(['journal', 'book'])}>
                <div class="cc-field-group" data-field-for="journal"${hideIf(['journal'])}>
                  <label class="cc-label" for="cc-f-page">Page Range (e.g. 142-158)</label>
                  <input id="cc-f-page" class="cc-input" type="text" value="${escapeHtml(d.page)}">
                </div>
                <div class="cc-field-group" data-field-for="book"${hideIf(['book'])}>
                  <label class="cc-label" for="cc-f-edition">Edition (Optional)</label>
                  <input id="cc-f-edition" class="cc-input" type="text" value="${escapeHtml(d.edition)}">
                </div>
              </div>

              <div class="cc-field-group" data-field-for="report"${hideIf(['report'])}>
                <label class="cc-label" for="cc-f-reportno">Report / Document Number</label>
                <input id="cc-f-reportno" class="cc-input" type="text" value="${escapeHtml(d.reportNumber)}">
              </div>

              <div class="cc-field-group" data-field-for="all">
                <label class="cc-label" for="cc-f-url">URL or Share Link (Parsed 100% Locally)</label>
                <input id="cc-f-url" class="cc-input" type="url" value="${escapeHtml(d.url)}" placeholder="${escapeHtml(
                  route.workbenchUi?.urlPlaceholder || 'https://...'
                )}">
                <p id="cc-local-url-parsed-badge" class="cc-helper-note" hidden></p>
              </div>
            </form>
          </div>

          <div class="cc-pane-output" aria-live="polite">
            <div class="cc-paper-preview">
              <p id="cc-gen-paper-heading" class="cc-paper-heading ${
                isMlaDefault ? 'cc-paper-heading--mla' : 'cc-paper-heading--apa'
              }">${isMlaDefault ? 'Works Cited' : 'References'}</p>
              <p id="cc-gen-out-ref" class="cc-hanging-entry">${renderCitationHtml(primary.reference)}</p>
            </div>

            <div class="cc-btn-row">
              <button type="button" class="cc-btn cc-btn--primary" id="cc-gen-copy-btn">Copy Citation (Preserve Italics)</button>
              <button type="button" class="cc-btn cc-btn--secondary" id="cc-gen-add-wl-btn">+ Add to Working List</button>
              <button type="button" class="cc-btn cc-btn--secondary" id="cc-gen-docx-btn">${ICONS.download} Export .docx</button>
            </div>

            <div class="cc-in-text-grid">
              <div class="cc-in-text-card">
                <div class="cc-in-text-head">
                  <strong>Parenthetical In-Text</strong>
                  <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-gen-copy-paren">Copy</button>
                </div>
                <code id="cc-gen-out-paren">${escapeHtml(primary.parenthetical)}</code>
              </div>
              <div class="cc-in-text-card">
                <div class="cc-in-text-head">
                  <strong>Narrative In-Text</strong>
                  <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-gen-copy-narr">Copy</button>
                </div>
                <span id="cc-gen-out-narr" style="font-size:0.875rem;">${renderCitationHtml(primary.narrative)}</span>
              </div>
            </div>

            <div id="cc-gen-out-secondary-box" class="cc-gen-secondary-box">
              <span id="cc-gen-secondary-style-label" class="cc-secondary-heading">${
                secondaryStyle === 'mla9' ? 'Simultaneous MLA 9th Works Cited' : 'Simultaneous APA 7th Reference'
              }</span>
              <div id="cc-gen-out-secondary-ref" class="cc-hanging-entry" style="font-size:0.9375rem;line-height:1.65;">${renderCitationHtml(
                secondary.reference
              )}</div>
            </div>
          </div>
        </div>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-4: Academic AI Disclosure Statement Builder (/ai-disclosure-generator)
   ========================================================================== */
function renderSk4Disclosure(route) {
  const ui = route.workbenchUi || {};
  const tools = ui.toolCheckboxes || ['ChatGPT (OpenAI)', 'Claude (Anthropic)', 'Google Gemini', 'Perplexity AI'];
  const purposes = ui.purposeCheckboxes || [
    'Topic brainstorming & research question scoping',
    'Grammar, clarity & conciseness editing on author-written prose'
  ];

  return `    <section class="cc-container" id="cc-workbench" aria-label="AI Disclosure Statement Builder">
      <div class="cc-workbench-shell">
        <div class="cc-workbench-topbar">
          <div class="cc-mode-locked-note">Transparent Academic AI Acknowledgement Builder (APA 7 Method Note · MLA 9 Prose · Course Syllabus)</div>
          <a class="cc-btn cc-btn--secondary cc-btn--compact" href="/ai-citation-generator">Cite Specific AI Output &rarr;</a>
        </div>

        <div class="cc-workbench-grid cc-workbench-grid--even">
          <div class="cc-pane-input">
            <form id="cc-disclosure-form" class="cc-card-stack" onsubmit="return false;">
              <div class="cc-field-group">
                <span class="cc-label">1. Select AI Tool(s) Consulted</span>
                <div class="cc-checkbox-grid">
                  ${tools
                    .map(
                      (t, idx) => `<label class="cc-checkbox-row">
                    <input type="checkbox" name="ai_tool" value="${escapeHtml(t)}"${idx === 0 ? ' checked' : ''}>
                    <span>${escapeHtml(t)}</span>
                  </label>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="cc-field-group">
                <span class="cc-label">2. Permitted Assistance Scope</span>
                <div class="cc-checkbox-list">
                  ${purposes
                    .map(
                      (p, idx) => `<label class="cc-checkbox-row">
                    <input type="checkbox" name="ai_purpose" value="${escapeHtml(p)}"${idx < 2 ? ' checked' : ''}>
                    <span>${escapeHtml(p)}</span>
                  </label>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="cc-field-group">
                <span class="cc-label">3. Disclosure Tone &amp; Placement</span>
                <div class="cc-checkbox-list">
                  <label class="cc-checkbox-row"><input type="radio" name="ai_tone" value="apa_method" checked><span>APA 7th Method / Author Note</span></label>
                  <label class="cc-checkbox-row"><input type="radio" name="ai_tone" value="mla_prose"><span>MLA 9th Prose / Endnote Acknowledgement</span></label>
                  <label class="cc-checkbox-row"><input type="radio" name="ai_tone" value="syllabus_general"><span>Course Syllabus Submission Declaration</span></label>
                </div>
              </div>

              <div class="cc-field-group">
                <label class="cc-label" for="cc-disc-date">Term or Date Used</label>
                <input id="cc-disc-date" class="cc-input" type="text" value="Spring 2026">
              </div>

              <label class="cc-checkbox-row">
                <input type="checkbox" id="cc-disc-human-verify" checked>
                <span>${escapeHtml(
                  ui.humanVerificationCheckbox ||
                    'Include confirmation that the human author reviewed, edited, and verified all factual claims and bibliographic citations.'
                )}</span>
              </label>
            </form>
          </div>

          <div class="cc-pane-output" aria-live="polite">
            <div class="cc-output-header">
              <span class="cc-status-badge cc-status-badge--emerald" id="cc-disclosure-tone-label">APA 7th Method / Author Note</span>
              <span class="cc-counter" id="cc-disclosure-wordcount">0 words</span>
            </div>
            <div id="cc-disclosure-output" class="cc-disclosure-box"></div>
            <div class="cc-btn-row">
              <button type="button" class="cc-btn cc-btn--primary" id="cc-disclosure-copy-btn">${escapeHtml(route.primaryCta)}</button>
              <a class="cc-btn cc-btn--secondary" href="/ai-reference-checker">Verify References via Crossref</a>
            </div>
          </div>
        </div>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-5: Batch Converters, 0.5" Hanging Indent & Alphabetizer (5 Routes)
   ========================================================================== */
function getSk5SampleInput(preset) {
  if (preset === 'bibtex') {
    return `@article{kowalski2025sleep,
  author = {Kowalski, Thomas R. and Mensah, David A.},
  title = {Sleep Regularity and {APA} Exam Recall among Commuter Undergraduates},
  journal = {Journal of Campus Learning Research},
  year = {2025},
  volume = {19},
  number = {2},
  pages = {142--158},
  doi = {10.5555/jclr.2025.1902}
}

@book{alvarez2024writing,
  author = {Alvarez, Maria J.},
  title = {Academic Writing in the Digital Era},
  publisher = {University Press of New England},
  year = {2024},
  edition = {2nd ed.}
}`;
  }
  if (preset === 'doi_batch') {
    return `10.1038/s41586-020-2649-2
https://doi.org/10.1126/science.abf1046`;
  }
  if (preset === 'ris') {
    return `TY  - JOUR
AU  - Kowalski, Thomas R.
AU  - Mensah, David A.
TI  - Sleep regularity and exam recall among commuter undergraduates
JO  - Journal of Campus Learning Research
PY  - 2025
VL  - 19
IS  - 2
SP  - 142
EP  - 158
DO  - 10.5555/jclr.2025.1902
ER  -

TY  - BOOK
AU  - Alvarez, Maria J.
TI  - Academic writing in the digital era
PB  - University Press of New England
PY  - 2024
ER  -`;
  }
  if (preset === 'works_cited') {
    return `Kowalski, Thomas R., and David A. Mensah. "Sleep Regularity and Exam Recall among Commuter Undergraduates." *Journal of Campus Learning Research*, vol. 19, no. 2, 2025, pp. 142–58. https://doi.org/10.5555/jclr.2025.1902

The Atlantic Writing Collective. *Collaborative Peer Review in Commuter Seminars*. Beacon Press, 2024.

Alvarez, Maria J. *Academic Writing in the Digital Era*. 2nd ed., University Press of New England, 2024.`;
  }
  // hanging_indent or alphabetizer (intentionally unsorted + leading "The")
  return `Vance, H. L. (2022). Library quiet zones and finals week retention. *Academic Space Quarterly*, *11*(4), 88–102. https://doi.org/10.5555/asq.2022.1104

The Atlantic Writing Collective. (2024). *Collaborative peer review in commuter seminars*. Beacon Press.

Kowalski, T. R., & Mensah, D. A. (2025). Sleep regularity and exam recall among commuter undergraduates. *Journal of Campus Learning Research*, *19*(2), 142–158. https://doi.org/10.5555/jclr.2025.1902`;
}

function renderSk5Batch(route) {
  const preset = route.sourcePreset || 'bibtex';
  const isMlaDefault = route.defaultStyle === 'mla9';
  const sampleInput = getSk5SampleInput(preset);
  const badges = route.workbenchUi?.cleanupBadges || route.workbenchUi?.rulePills || [];

  const fileDropHtml =
    preset === 'bibtex' || preset === 'ris'
      ? `<label class="cc-dropzone" for="cc-batch-file">
                <span class="cc-dropzone-icon" aria-hidden="true">${ICONS.upload}</span>
                <span>
                  <span class="cc-dropzone-title">${escapeHtml(
                    route.workbenchUi?.dropzoneLabel || 'Drop local .bib / .ris file (up to 10 MB) or paste below'
                  )}</span>
                  <span class="cc-dropzone-meta">Parsed 100% locally in browser memory · 0 bytes uploaded</span>
                </span>
                <input type="file" id="cc-batch-file" class="cc-sr-only" accept=".bib,.ris,.txt">
              </label>`
      : '';

  const optInNotice =
    preset === 'doi_batch' && route.workbenchUi?.optInNotice
      ? `<div class="cc-advisor-box">${escapeHtml(route.workbenchUi.optInNotice)}</div>`
      : '';

  const specBadge = route.workbenchUi?.fontSpecBadge
    ? `<div class="cc-advisor-box">${escapeHtml(route.workbenchUi.fontSpecBadge)}</div>`
    : '';

  return `    <section class="cc-container" id="cc-workbench" aria-label="Batch Citation Workbench">
      <div class="cc-workbench-shell">
        <div class="cc-workbench-topbar">
          <label class="cc-checkbox-row" style="min-height:38px;padding:4px 12px;">
            <input type="checkbox" id="cc-batch-sort-toggle" checked>
            <span>Auto-Alphabetize A–Z (Ignores A / An / The)</span>
          </label>
          <div class="cc-style-toggle" role="group" aria-label="Output Citation Style">
            <button type="button" class="cc-style-btn" id="cc-batch-style-apa" aria-pressed="${isMlaDefault ? 'false' : 'true'}">APA 7th Edition</button>
            <button type="button" class="cc-style-btn" id="cc-batch-style-mla" aria-pressed="${isMlaDefault ? 'true' : 'false'}">MLA 9th Edition</button>
          </div>
        </div>

        <div class="cc-workbench-grid">
          <div class="cc-pane-input">
            ${fileDropHtml}
            ${optInNotice}
            ${specBadge}

            <div class="cc-field-group">
              <div class="cc-field-header">
                <label class="cc-label" for="cc-batch-input">Paste Input Entries</label>
                <span class="cc-counter" id="cc-batch-counter">0 / 200 entries</span>
              </div>
              <textarea id="cc-batch-input" class="cc-textarea cc-textarea--refs" rows="10" placeholder="${escapeHtml(
                route.workbenchUi?.inputPlaceholder || 'Paste entries here...'
              )}">${escapeHtml(sampleInput)}</textarea>
            </div>

            <div id="cc-batch-status" class="cc-guardrail-notice" hidden></div>

            <div class="cc-btn-row">
              <button type="button" class="cc-btn cc-btn--primary" id="cc-batch-run-btn">${escapeHtml(route.primaryCta)}</button>
              <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-batch-load-wl-btn">Load Working List</button>
              <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-batch-export-docx">${ICONS.download} Export .docx</button>
              <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-batch-copy-btn">Copy Rich Text</button>
              <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-batch-add-wl-btn">+ Working List</button>
            </div>

            ${
              badges.length
                ? `<ul class="cc-pill-list">${badges.map((b) => `<li class="cc-pill-item">${escapeHtml(b)}</li>`).join('')}</ul>`
                : ''
            }
          </div>

          <div class="cc-pane-output" aria-live="polite">
            <div class="cc-paper-toolbar">
              <span>US Letter Preview &middot; Times New Roman 12pt &middot; Double-Spaced &middot; True 0.5&quot; Hanging Indent</span>
            </div>
            <div id="cc-batch-paper-slot"></div>
          </div>
        </div>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-6: Trust, Methodology, About & Frozen Legal Pages (5 Routes)
   ========================================================================== */
function renderSk6Reading(route) {
  let proseHtml = '';
  let toc = [];
  let extraCookiesBox = '';

  if (route.toolMode === 'legal') {
    const key = route.sourcePreset; // 'privacy' | 'terms' | 'cookies'
    const legalPage = LEGAL_DATA.pages[key];
    const converted = convertMarkdownToHtmlAndToc(legalPage.markdownBody);
    proseHtml = converted.html;
    toc = converted.toc;

    if (key === 'cookies') {
      extraCookiesBox = `<div class="cc-storage-manager" role="region" aria-label="Browser Local Storage Manager">
              <div>
                <strong style="display:block;color:var(--cc-brand-hover);margin-bottom:4px;">Interactive Browser Storage Controls</strong>
                <div class="cc-helper-note" style="margin:0;">
                  Working List: <strong id="cc-cookies-wl-count">0 / 250 saved entries</strong> &middot;
                  Lookup Cache: <strong id="cc-cookies-cache-count">0 records</strong>
                </div>
                <p id="cc-cookies-clear-status" class="cc-helper-note" style="color:var(--cc-emerald-text);font-weight:600;" hidden></p>
              </div>
              <button type="button" class="cc-btn cc-btn--primary" data-clear-local-storage="true">
                ${ICONS.trash} Clear Working List &amp; Local Data
              </button>
            </div>`;
    }
  } else {
    const sections = Array.isArray(route.trustSections) ? route.trustSections : [];
    toc = sections.map((sec) => ({
      id: `sec-${slugifyHeading(sec.heading)}`,
      title: sec.heading
    }));
    proseHtml = sections
      .map(
        (sec) =>
          `<h2 id="sec-${slugifyHeading(sec.heading)}">${escapeHtml(sec.heading)}</h2>\n<p>${renderInlineMarkdown(
            sec.body
          )}</p>`
      )
      .join('\n');
  }

  let extraAboutAssetsBox = '';
  if (route.path === '/about') {
    toc.push({ id: 'sec-brand-assets', title: 'Brand & Press Assets' });
    extraAboutAssetsBox = `<section id="sec-brand-assets" aria-label="Brand and Press Assets" style="margin-top:28px;padding-top:24px;border-top:1px solid var(--cc-border-subtle);">
              <h2 style="margin-top:0;">Brand &amp; Press Assets</h2>
              <p>Directories, university LibGuides, writing centers, and reviewers are welcome to fetch or reuse the official logo icon and product interface preview below.</p>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px;align-items:start;margin-top:14px;">
                <figure style="margin:0;padding:16px;background:var(--cc-bg-subtle);border:1px solid var(--cc-border-subtle);border-radius:10px;text-align:center;">
                  <img src="/assets/icon-512.png" alt="CitationCheckup 512x512 logo icon" width="128" height="128" loading="lazy" style="width:128px;height:128px;display:block;margin:0 auto 12px;border-radius:20px;">
                  <figcaption style="font-size:0.85rem;color:var(--cc-text-secondary);">
                    <strong>Logo Icon (512 &times; 512 PNG)</strong><br>
                    <a href="/assets/icon-512.png" download="citationcheckup-icon-512.png">Download /assets/icon-512.png</a>
                  </figcaption>
                </figure>
                <figure style="margin:0;padding:16px;background:var(--cc-bg-subtle);border:1px solid var(--cc-border-subtle);border-radius:10px;">
                  <img src="/assets/og-preview.png" alt="CitationCheckup APA 7 and MLA 9 citation checker product interface preview" width="1280" height="720" loading="lazy" style="width:100%;height:auto;display:block;margin:0 auto 12px;border-radius:8px;border:1px solid var(--cc-border-subtle);">
                  <figcaption style="font-size:0.85rem;color:var(--cc-text-secondary);text-align:center;">
                    <strong>Product Preview (1280 &times; 720 PNG, 16:9)</strong><br>
                    <a href="/assets/og-preview.png" download="citationcheckup-product-1280x720.png">Download /assets/og-preview.png</a>
                  </figcaption>
                </figure>
              </div>
            </section>`;
  }

  const tocLinksHtml = toc
    .map((item) => `<li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.title)}</a></li>`)
    .join('');

  const ctaPrimaryHref = route.toolMode === 'legal' ? '/' : '/citation-checker';
  const ctaPrimaryLabel = route.toolMode === 'legal' ? 'Back to Citation Suite' : route.primaryCta;

  return `    <section class="cc-reading-shell">
      <div class="cc-container">
        <div class="cc-reading-grid">
          <aside class="cc-toc-sticky" aria-label="On This Page">
            <span class="cc-toc-title">On This Page</span>
            <ul class="cc-toc-list">${tocLinksHtml}</ul>
          </aside>

          <article class="cc-legal-card cc-legal-prose">
            <details class="cc-toc-mobile">
              <summary>On This Page ${ICONS.chevronDown}</summary>
              <div class="cc-toc-mobile-list">
                <ul class="cc-toc-list">${tocLinksHtml}</ul>
              </div>
            </details>

            ${extraCookiesBox}
            ${proseHtml}
            ${extraAboutAssetsBox}

            <div class="cc-nav-cta-row">
              <a class="cc-btn cc-btn--primary" href="${ctaPrimaryHref}">${escapeHtml(ctaPrimaryLabel)}</a>
              <a class="cc-btn cc-btn--secondary" href="/methodology">Verification Methodology</a>
              <a class="cc-btn cc-btn--secondary" href="/privacy">Privacy Policy</a>
            </div>
          </article>
        </div>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-7: Free APA 7 & MLA 9 Word Templates (.docx) + 2026 AI Citation Cheat Sheet (Link-Magnet)
   ========================================================================== */
function renderSk7TemplateHub() {
  const cheatRows = [
    {
      source: 'ChatGPT (OpenAI)',
      apa: 'OpenAI. (2026, Month Day). *Prompt description* [Generative AI chat]. ChatGPT. https://chatgpt.com',
      mla: '"Prompt description" prompt. *ChatGPT*, model GPT-4o, OpenAI, Day Mon. 2026, chatgpt.com.',
      link: '/cite-chatgpt-apa'
    },
    {
      source: 'Claude (Anthropic)',
      apa: 'Anthropic. (2026, Month Day). *Prompt description* [Generative AI chat]. Claude. https://claude.ai',
      mla: '"Prompt description" prompt. *Claude*, Anthropic, Day Mon. 2026, claude.ai.',
      link: '/cite-claude-apa'
    },
    {
      source: 'Gemini (Google)',
      apa: 'Google. (2026, Month Day). *Prompt description* [Generative AI chat]. Gemini. https://gemini.google.com',
      mla: '"Prompt description" prompt. *Gemini*, Google, Day Mon. 2026, gemini.google.com.',
      link: '/cite-gemini-apa'
    },
    {
      source: 'Perplexity AI',
      apa: 'Perplexity AI. (2026, Month Day). *Query description* [Generative AI answer]. Perplexity. https://www.perplexity.ai',
      mla: '"Query description" prompt. *Perplexity*, Perplexity AI, Day Mon. 2026, perplexity.ai.',
      link: '/cite-perplexity-apa'
    },
    {
      source: 'YouTube Video',
      apa: 'Channel Name. (2026, Month Day). *Video title* [Video]. YouTube. https://www.youtube.com/watch?v=ID',
      mla: '"Video Title." *YouTube*, uploaded by Channel Name, Day Mon. 2026, youtube.com/watch?v=ID.',
      link: '/cite-youtube-apa'
    },
    {
      source: 'TikTok Video',
      apa: 'Display Name [@handle]. (2026, Month Day). *First 20 words of caption* [Video]. TikTok. URL',
      mla: 'Display Name (@handle). "First 20 words of caption." *TikTok*, Day Mon. 2026, URL.',
      link: '/cite-tiktok-apa'
    },
    {
      source: 'Podcast Episode',
      apa: 'Host, A. A. (Host). (2026, Month Day). Episode title (No. 42) [Audio podcast episode]. In *Show Title*. Publisher.',
      mla: '"Episode Title." *Show Title*, hosted by A. A. Host, Publisher, Day Mon. 2026, URL.',
      link: '/cite-podcast-apa'
    },
    {
      source: 'Reddit Post',
      apa: 'Username. (2026, Month Day). *Post title* [Online forum post]. Reddit. https://www.reddit.com/r/sub/...',
      mla: 'Username. "Post Title." *Reddit*, Day Mon. 2026, reddit.com/r/sub/....',
      link: '/cite-reddit-apa'
    }
  ];

  const resourceHtmlSnippet = '<a href="https://citationcheckup.com/free-apa-mla-word-template">Free APA 7 &amp; MLA 9 Word Templates (.docx) &amp; 2026 AI Citation Cheat Sheet — CitationCheckup</a>';

  return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="Free Word Templates and 2026 Citation Cheat Sheet">
      <div class="cc-container">
        <div class="cc-examples-grid" style="gap:24px;">
          <article class="cc-minimal-card" style="padding:28px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:12px;">APA 7th Edition &middot; Ready for Word &amp; Google Docs</span>
            <h2 style="font-family:var(--cc-font-editorial);font-size:1.5rem;font-weight:500;margin:0 0 10px;color:#1B1C1A;">APA 7 References Word Template (.docx)</h2>
            <p class="cc-helper-note" style="margin:0 0 16px;font-size:0.9rem;color:#45464C;">
              US Letter &middot; 1&quot; margins &middot; Times New Roman 12pt &middot; Double-spaced &middot; Centered <strong>Bold References</strong> &middot; True 0.5&quot; hanging indent (<code>w:hanging=&quot;720&quot;</code>) with replaceable Journal + 2026 ChatGPT examples.
            </p>
            <button type="button" class="cc-pill-cta" id="cc-dl-apa-template">
              ${ICONS.download}
              <span>Download APA 7 .docx Template</span>
            </button>
          </article>

          <article class="cc-minimal-card" style="padding:28px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:12px;">MLA 9th Edition &middot; Ready for Word &amp; Google Docs</span>
            <h2 style="font-family:var(--cc-font-editorial);font-size:1.5rem;font-weight:500;margin:0 0 10px;color:#1B1C1A;">MLA 9 Works Cited Word Template (.docx)</h2>
            <p class="cc-helper-note" style="margin:0 0 16px;font-size:0.9rem;color:#45464C;">
              US Letter &middot; 1&quot; margins &middot; Times New Roman 12pt &middot; Double-spaced &middot; Centered plain <strong>Works Cited</strong> &middot; True 0.5&quot; hanging indent (<code>w:hanging=&quot;720&quot;</code>) with replaceable Journal + 2026 MLA AI prompt examples.
            </p>
            <button type="button" class="cc-pill-cta" id="cc-dl-mla-template" style="background:#1D4ED8;border-color:#1D4ED8;">
              ${ICONS.download}
              <span>Download MLA 9 .docx Template</span>
            </button>
          </article>
        </div>

        <p class="cc-card-privacy" style="margin-top:18px;">
          ${ICONS.lock}
          <span>Generated 100% locally in your browser &middot; Zero signup &middot; Zero macros &middot; Free to share on university LibGuides &amp; syllabi</span>
        </p>
      </div>
    </section>

    <section class="cc-section" id="cc-ai-cheat-sheet">
      <div class="cc-container">
        <div class="cc-section-head">
          <h2>2026 APA 7th vs. MLA 9th AI &amp; Digital Media Citation Cheat Sheet</h2>
          <p>Quick-reference formatting patterns for generative AI tools and modern digital sources. Click any source to open its interactive citation builder.</p>
        </div>
        <div class="cc-table-scroll">
          <table class="cc-table">
            <thead>
              <tr>
                <th scope="col">Source Type</th>
                <th scope="col">APA 7th Edition Pattern</th>
                <th scope="col">MLA 9th Edition Pattern</th>
                <th scope="col">Interactive Builder</th>
              </tr>
            </thead>
            <tbody>
              ${cheatRows
                .map(
                  (row) => `<tr>
                <td><strong>${escapeHtml(row.source)}</strong></td>
                <td style="font-family:var(--cc-font-serif);font-size:0.9rem;">${renderInlineMarkdown(row.apa)}</td>
                <td style="font-family:var(--cc-font-serif);font-size:0.9rem;">${renderInlineMarkdown(row.mla)}</td>
                <td><a href="${escapeHtml(row.link)}">Open Builder &rarr;</a></td>
              </tr>`
                )
                .join('\n              ')}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="cc-section" style="padding-top:0;">
      <div class="cc-container">
        <div class="cc-minimal-callout" style="max-width:none;">
          <p class="cc-minimal-callout-title">For Librarians, Writing Centers &amp; Course Syllabi: Link This Free Resource</p>
          <p class="cc-minimal-callout-desc">You are welcome to link directly to <code>https://citationcheckup.com/free-apa-mla-word-template</code> on university LibGuides, Canvas/Blackboard modules, or student writing blogs. No login or paywall is ever required.</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
            <code id="cc-resource-embed-code" style="flex:1;min-width:260px;padding:10px 12px;background:#FFFFFF;border:1px solid #C6C6CD;border-radius:8px;font-size:0.78rem;overflow-x:auto;">${escapeHtml(resourceHtmlSnippet)}</code>
            <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-copy-resource-html">Copy HTML Link</button>
          </div>
        </div>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-8: MLA 9th Edition Heading, Running Header, Examples & Google Docs Template
   ========================================================================== */
function renderSk8MlaFormatTool(route) {
  const mode = route.toolMode;
  const headingDefaultFields = `
            <div class="cc-field">
              <label class="cc-label" for="cc-mla-student">Student Full Name</label>
              <input class="cc-input" type="text" id="cc-mla-student" value="Jordan Alvarez" autocomplete="off">
            </div>
            <div id="cc-mla-coauthors-wrap" class="cc-card-stack" style="gap:8px;"></div>
            <div>
              <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-mla-add-coauthor">+ Add Co-Author</button>
            </div>
            <div class="cc-form-grid">
              <div class="cc-field">
                <label class="cc-label" for="cc-mla-instructor">Instructor Name</label>
                <input class="cc-input" type="text" id="cc-mla-instructor" value="Professor Elena Brooks" autocomplete="off">
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-mla-course">Course Name or Number</label>
                <input class="cc-input" type="text" id="cc-mla-course" value="ENG 101: College Composition" autocomplete="off">
              </div>
            </div>
            <div class="cc-form-grid">
              <div class="cc-field">
                <label class="cc-label" for="cc-mla-date">Due Date</label>
                <input class="cc-input" type="date" id="cc-mla-date" value="2026-12-20">
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-mla-date-preview">Formatted MLA Date</label>
                <div class="cc-snippet-box" id="cc-mla-date-preview" style="min-height:42px;display:flex;align-items:center;font-family:var(--cc-font-serif);">20 Dec. 2026</div>
              </div>
            </div>
            <div class="cc-field">
              <label class="cc-label" for="cc-mla-title">Paper Title (Plain Title Case)</label>
              <input class="cc-input" type="text" id="cc-mla-title" value="Digital Reading Habits Among First-Year College Students" autocomplete="off">
              <p class="cc-helper-note" id="cc-mla-title-warn" hidden style="color:#9A3412;margin:6px 0 0;"></p>
            </div>`;

  if (mode === 'mla_heading') {
    return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="MLA 9 Heading Builder">
      <div class="cc-container">
        <div class="cc-mla-grid">
          <div class="cc-minimal-card" style="padding:24px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:10px;">Page-One Identifying Block</span>
            <div class="cc-card-stack" style="gap:12px;">
${headingDefaultFields}
              <label class="cc-check-row">
                <input type="checkbox" id="cc-mla-include-wc" checked>
                <span>Append pre-formatted Works Cited page (0.5&quot; hanging indent)</span>
              </label>
              <div class="cc-btn-row">
                <button type="button" class="cc-pill-cta" id="cc-mla-dl-docx">${ICONS.download}<span>Download MLA 9 .docx</span></button>
                <button type="button" class="cc-btn cc-btn--secondary" id="cc-mla-copy-text">${ICONS.copy}<span>Copy Heading</span></button>
              </div>
            </div>
          </div>

          <div class="cc-paper-wrap" aria-label="Live US Letter Page Preview">
            <div class="cc-paper-toolbar">
              <span>Live Page 1 Preview (US Letter · 1&quot; Margins · 12pt)</span>
              <span class="cc-status-badge cc-status-badge--emerald">Double-Spaced</span>
            </div>
            <div class="cc-paper-sheet" id="cc-mla-paper-preview">
              <div class="cc-paper-running-head" id="cc-prev-header">Alvarez 1</div>
              <div class="cc-paper-heading-block" id="cc-prev-block">
                <div>Jordan Alvarez</div>
                <div>Professor Elena Brooks</div>
                <div>ENG 101: College Composition</div>
                <div>20 Dec. 2026</div>
              </div>
              <div class="cc-paper-title" id="cc-prev-title">Digital Reading Habits Among First-Year College Students</div>
              <p class="cc-paper-body">Your opening paragraph starts on the next double-spaced line with a 0.5-inch first-line indent. Keep the title centered and plain without bold or underlining.</p>
            </div>
          </div>
        </div>
        <p class="cc-card-privacy" style="margin-top:16px;">${ICONS.lock}<span>Runs 100% locally in your browser &middot; Includes automatic <code>word/header1.xml</code> dynamic page numbering &middot; Zero signup</span></p>
      </div>
    </section>

    <section class="cc-section" style="padding-top:0;">
      <div class="cc-container">
        <div class="cc-section-head">
          <h2>Heading vs. Running Header: Quick Comparison</h2>
        </div>
        <div class="cc-table-scroll">
          <table class="cc-table">
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">First-Page Block (Heading)</th>
                <th scope="col">Running Header (Header)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Where It Appears</strong></td>
                <td>Page 1 only, top-left margin</td>
                <td>Every page, top-right corner (0.5&quot; from top)</td>
              </tr>
              <tr>
                <td><strong>Exact Content</strong></td>
                <td>Name, Instructor, Course, Day Month Year Date</td>
                <td>Last name + space + auto page number (<code>Alvarez 1</code>)</td>
              </tr>
              <tr>
                <td><strong>Line Spacing</strong></td>
                <td>Double-spaced, no blank gap before title</td>
                <td>Single line aligned flush right</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>`;
  }

  if (mode === 'mla_header') {
    return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="MLA 9 Running Header Builder">
      <div class="cc-container">
        <div class="cc-mla-grid">
          <div class="cc-minimal-card" style="padding:24px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:10px;">Top-Right Running Head Settings</span>
            <div class="cc-card-stack" style="gap:12px;">
              <div class="cc-field">
                <label class="cc-label" for="cc-hdr-mode">Author Count</label>
                <select class="cc-select" id="cc-hdr-mode">
                  <option value="single">Single Author</option>
                  <option value="two">Two Co-Authors</option>
                  <option value="three">Three or More Authors (et al.)</option>
                </select>
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-hdr-s1">Primary Last Name</label>
                  <input class="cc-input" type="text" id="cc-hdr-s1" value="Smith" autocomplete="off">
                </div>
                <div class="cc-field" id="cc-hdr-s2-wrap" hidden>
                  <label class="cc-label" for="cc-hdr-s2">Second Last Name</label>
                  <input class="cc-input" type="text" id="cc-hdr-s2" value="Patel" autocomplete="off">
                </div>
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-hdr-start">Preview Start Page</label>
                  <input class="cc-input" type="number" id="cc-hdr-start" value="1" min="1" max="500">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-hdr-font">12pt Font Family</label>
                  <select class="cc-select" id="cc-hdr-font">
                    <option value="Times New Roman">Times New Roman (12pt)</option>
                    <option value="Georgia">Georgia (12pt)</option>
                    <option value="Arial">Arial (12pt)</option>
                  </select>
                </div>
              </div>
              <label class="cc-check-row">
                <input type="checkbox" id="cc-hdr-suppress-p1">
                <span>Hide header on Page 1 (for instructors requesting a separate cover page)</span>
              </label>
              <div class="cc-btn-row">
                <button type="button" class="cc-pill-cta" id="cc-hdr-dl-docx">${ICONS.download}<span>Download Auto-Header .docx</span></button>
                <button type="button" class="cc-btn cc-btn--secondary" id="cc-hdr-copy-text">${ICONS.copy}<span>Copy Header Label</span></button>
              </div>
            </div>
          </div>

          <div class="cc-paper-wrap" aria-label="Three-Page Running Header Strip">
            <div class="cc-paper-toolbar">
              <span>Live Multi-Page Running Header Strip</span>
              <span class="cc-status-badge cc-status-badge--emerald" id="cc-hdr-badge">Every Page</span>
            </div>
            <div class="cc-paper-strip">
              <div class="cc-paper-mini">
                <div class="cc-paper-mini-head" id="cc-hdr-p1">Smith 1</div>
                <div class="cc-paper-mini-label">Page 1</div>
                <div class="cc-paper-mini-lines"><span></span><span></span><span></span></div>
              </div>
              <div class="cc-paper-mini">
                <div class="cc-paper-mini-head" id="cc-hdr-p2">Smith 2</div>
                <div class="cc-paper-mini-label">Page 2</div>
                <div class="cc-paper-mini-lines"><span></span><span></span><span></span><span></span></div>
              </div>
              <div class="cc-paper-mini">
                <div class="cc-paper-mini-head" id="cc-hdr-p3">Smith 3</div>
                <div class="cc-paper-mini-label">Works Cited</div>
                <div class="cc-paper-mini-lines"><span></span><span></span></div>
              </div>
            </div>

            <div class="cc-minimal-card" style="padding:18px;margin-top:14px;">
              <div class="cc-btn-row" style="margin-bottom:10px;" role="tablist" aria-label="Manual Setup Instructions">
                <button type="button" class="cc-btn cc-btn--primary cc-btn--compact" id="cc-tab-gdocs" role="tab" aria-selected="true">Google Docs Steps</button>
                <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-tab-word" role="tab" aria-selected="false">Microsoft Word Steps</button>
              </div>
              <ol id="cc-panel-gdocs" class="cc-setup-list">
                <li>Click <strong>Insert &rarr; Page numbers</strong> and pick the top-right corner icon.</li>
                <li>Click directly in front of the auto-number, type your last name, and tap Space once.</li>
                <li>Highlight both, set font to <strong>Times New Roman 12pt</strong>, and confirm header margin is <strong>0.5 in.</strong></li>
              </ol>
              <ol id="cc-panel-word" class="cc-setup-list" hidden>
                <li>Click <strong>Insert &rarr; Page Number &rarr; Top of Page &rarr; Plain Number 3</strong> (right-aligned).</li>
                <li>Type your last name and one space immediately before the highlighted page field.</li>
                <li>Match font size to <strong>12pt</strong> and verify <strong>Header from Top: 0.5&quot;</strong> inside Header &amp; Footer Design.</li>
              </ol>
            </div>
          </div>
        </div>
        <p class="cc-card-privacy" style="margin-top:16px;">${ICONS.lock}<span>Export embeds a genuine OpenXML <code>PAGE</code> field so Word and Google Docs number pages automatically</span></p>
      </div>
    </section>`;
  }

  if (mode === 'mla_heading_example') {
    return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="Annotated MLA 9 Example Inspector">
      <div class="cc-container">
        <div class="cc-preset-bar" role="group" aria-label="Example Presets">
          <button type="button" class="cc-btn cc-btn--primary cc-btn--compact" data-mla-preset="college">College ENG 101</button>
          <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-mla-preset="highschool">High School Essay</button>
          <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-mla-preset="group">Co-Authored Paper</button>
          <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-mla-preset="sections">Level 1 &amp; 2 Headings</button>
          <label class="cc-check-row" style="margin-left:auto;font-size:0.84rem;">
            <input type="checkbox" id="cc-ex-toggle-annot" checked>
            <span>Show Ruler Annotations</span>
          </label>
        </div>

        <div class="cc-paper-wrap" style="margin-top:14px;">
          <div class="cc-paper-toolbar">
            <span id="cc-ex-caption">Preset: College English Essay (ENG 101) — MLA 9th Edition</span>
            <div class="cc-btn-row">
              <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-ex-copy-btn">${ICONS.copy}<span>Copy Example</span></button>
              <button type="button" class="cc-pill-cta" id="cc-ex-dl-docx" style="padding:8px 16px;font-size:0.85rem;">${ICONS.download}<span>Download Example .docx</span></button>
            </div>
          </div>
          <div class="cc-paper-sheet cc-show-annot" id="cc-ex-paper-sheet">
            <div class="cc-paper-running-head"><span id="cc-ex-header">Lin 1</span><span class="cc-annot-badge">0.5&quot; top · Right-aligned</span></div>
            <div class="cc-paper-heading-block" id="cc-ex-block">
              <div>Maya Lin</div>
              <div>Dr. Robert Hayes</div>
              <div>ENG 101: Academic Writing</div>
              <div>20 Dec. 2026</div>
            </div>
            <div class="cc-annot-row"><span class="cc-annot-badge">Double-spaced · Flush left · Day Mon. Year</span></div>
            <div class="cc-paper-title" id="cc-ex-title">Quiet Spaces and Reading Stamina in University Libraries</div>
            <div class="cc-annot-row" style="justify-content:center;"><span class="cc-annot-badge">Centered · Plain Title Case (no bold/underline)</span></div>
            <p class="cc-paper-body" id="cc-ex-body">Sustained reading requires fewer digital interruptions than many first-year students expect. Across three campus study halls observed during finals week, quiet-floor desks produced longer uninterrupted sessions than open lounge seating.</p>
            <div id="cc-ex-sections" hidden>
              <div class="cc-paper-sec-l1">Primary Research Context <span class="cc-annot-badge">Level 1: Bold, Flush Left</span></div>
              <p class="cc-paper-body">Internal section headings remain optional in short papers and organize longer research manuscripts cleanly without numbering.</p>
              <div class="cc-paper-sec-l2">Library Observation Notes <span class="cc-annot-badge">Level 2: Italic, Flush Left</span></div>
              <p class="cc-paper-body">Keep at least two subsections whenever you subdivide a major section so the outline stays balanced.</p>
            </div>
          </div>
        </div>

        <div class="cc-mistake-grid" style="margin-top:22px;">
          <article class="cc-mistake-card cc-mistake-card--bad">
            <strong style="color:#991B1B;">Common Incorrect Formatting</strong>
            <ul class="cc-setup-list" style="margin-top:8px;">
              <li><strong>Bold or underlined title</strong> with all-caps letters</li>
              <li>US comma date: <code>December 20th, 2026</code></li>
              <li>Extra blank lines inserted below the date</li>
              <li>Missing running head on page 1 or typed static <code>1</code></li>
            </ul>
          </article>
          <article class="cc-mistake-card cc-mistake-card--good">
            <strong style="color:#065F46;">Correct 9th Edition Formatting</strong>
            <ul class="cc-setup-list" style="margin-top:8px;">
              <li>Plain centered Title Case with matching 12pt font</li>
              <li>Clean international date: <code>20 Dec. 2026</code></li>
              <li>Uniform double spacing (<code>2.0</code>) from top to bottom</li>
              <li>Dynamic <code>Lin 1</code>, <code>Lin 2</code> header 0.5&quot; from top edge</li>
            </ul>
          </article>
        </div>
      </div>
    </section>`;
  }

  // mla_gdocs_template
  return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="Google Docs and Word MLA 9 Template Configurator">
      <div class="cc-container">
        <div class="cc-mla-grid">
          <div class="cc-minimal-card" style="padding:24px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:10px;">Customize Starter File</span>
            <div class="cc-card-stack" style="gap:12px;">
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-gd-student">Your Full Name</label>
                  <input class="cc-input" type="text" id="cc-gd-student" value="Jordan Alvarez" autocomplete="off">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-gd-instructor">Instructor Name</label>
                  <input class="cc-input" type="text" id="cc-gd-instructor" value="Professor Elena Brooks" autocomplete="off">
                </div>
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-gd-course">Course Name</label>
                  <input class="cc-input" type="text" id="cc-gd-course" value="ENG 101" autocomplete="off">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-gd-date">Due Date</label>
                  <input class="cc-input" type="date" id="cc-gd-date" value="2026-12-20">
                </div>
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-gd-title">Paper Title</label>
                  <input class="cc-input" type="text" id="cc-gd-title" value="Paper Title in Standard Title Case" autocomplete="off">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-gd-font">12pt Font</label>
                  <select class="cc-select" id="cc-gd-font">
                    <option value="Times New Roman">Times New Roman 12pt</option>
                    <option value="Georgia">Georgia 12pt</option>
                    <option value="Arial">Arial 12pt</option>
                  </select>
                </div>
              </div>
              <div class="cc-card-stack" style="gap:6px;">
                <label class="cc-check-row"><input type="checkbox" id="cc-gd-opt-body" checked><span>Include starter opening paragraph (0.5&quot; first-line indent)</span></label>
                <label class="cc-check-row"><input type="checkbox" id="cc-gd-opt-sec"><span>Include sample Level 1 &amp; Level 2 section headings</span></label>
                <label class="cc-check-row"><input type="checkbox" id="cc-gd-opt-wc" checked><span>Include Works Cited page (0.5&quot; hanging indent + 2026 AI sample)</span></label>
              </div>
              <div class="cc-btn-row">
                <button type="button" class="cc-pill-cta" id="cc-gd-dl-docx">${ICONS.download}<span>Download Google Docs–Ready .docx</span></button>
                <button type="button" class="cc-btn cc-btn--secondary" id="cc-gd-copy-block">${ICONS.copy}<span>Copy Heading</span></button>
              </div>
            </div>
          </div>

          <div class="cc-paper-wrap">
            <div class="cc-paper-toolbar">
              <span id="cc-gd-spec-label">Times New Roman 12pt · US Letter · Dynamic Header</span>
              <span class="cc-status-badge cc-status-badge--emerald">Google Docs Ready</span>
            </div>
            <div class="cc-paper-sheet" id="cc-gd-preview">
              <div class="cc-paper-running-head" id="cc-gd-prev-hdr">Alvarez 1</div>
              <div class="cc-paper-heading-block" id="cc-gd-prev-blk">
                <div>Jordan Alvarez</div>
                <div>Professor Elena Brooks</div>
                <div>ENG 101</div>
                <div>20 Dec. 2026</div>
              </div>
              <div class="cc-paper-title" id="cc-gd-prev-title">Paper Title in Standard Title Case</div>
              <p class="cc-paper-body" id="cc-gd-prev-body">Replace this opening paragraph with your thesis introduction. Keep one-inch margins, double spacing, and a 0.5-inch first-line indent.</p>
            </div>
          </div>
        </div>

        <div class="cc-gdocs-steps" style="margin-top:18px;">
          <div class="cc-step-card"><strong>1. Upload .docx</strong><p class="cc-helper-note" style="margin:6px 0 0;">Open Google Docs and click <strong>File &rarr; Open &rarr; Upload</strong> to pick your downloaded file.</p></div>
          <div class="cc-step-card"><strong>2. Verify Header</strong><p class="cc-helper-note" style="margin:6px 0 0;">Check that your top-right surname and auto page number display cleanly on every sheet.</p></div>
          <div class="cc-step-card"><strong>3. Save as Google Docs</strong><p class="cc-helper-note" style="margin:6px 0 0;">Choose <strong>File &rarr; Save as Google Docs</strong> to store your reusable native Drive copy.</p></div>
        </div>
      </div>
    </section>`;
}

/* ==========================================================================
   SK-9: APA 7th Edition Title Page, Levels 1-5 Headings, Running Header & Google Docs Template
   ========================================================================== */
function renderSk9ApaFormatTool(route) {
  const mode = route.toolMode;

  if (mode === 'apa_title_page') {
    return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="APA 7 Title Page Template Builder">
      <div class="cc-container">
        <div class="cc-mla-grid">
          <div class="cc-minimal-card" style="padding:24px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:10px;">Configure APA 7 Title Page</span>
            <div class="cc-card-stack" style="gap:12px;">
              <div class="cc-preset-bar" role="group" aria-label="Paper Format Type">
                <button type="button" class="cc-btn cc-btn--primary cc-btn--compact" data-apa-tp-type="student">Student Paper (Default)</button>
                <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-apa-tp-type="professional">Professional Paper</button>
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-apa-tp-title">Paper Title (Title Case, Bold)</label>
                <input class="cc-input" type="text" id="cc-apa-tp-title" value="Sleep Regularity and Study Retention Among First-Year College Students" autocomplete="off">
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-tp-author">Author Name(s)</label>
                  <input class="cc-input" type="text" id="cc-apa-tp-author" value="Maya Lin" autocomplete="off">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-tp-affil">Department &amp; University</label>
                  <input class="cc-input" type="text" id="cc-apa-tp-affil" value="Department of Psychology, State University" autocomplete="off">
                </div>
              </div>
              <div id="cc-apa-tp-student-fields" class="cc-card-stack" style="gap:12px;">
                <div class="cc-form-grid">
                  <div class="cc-field">
                    <label class="cc-label" for="cc-apa-tp-course">Course Number &amp; Name</label>
                    <input class="cc-input" type="text" id="cc-apa-tp-course" value="PSY 201: Research Methods in Psychology" autocomplete="off">
                  </div>
                  <div class="cc-field">
                    <label class="cc-label" for="cc-apa-tp-instructor">Instructor Name</label>
                    <input class="cc-input" type="text" id="cc-apa-tp-instructor" value="Dr. Elena Brooks" autocomplete="off">
                  </div>
                </div>
                <div class="cc-form-grid">
                  <div class="cc-field">
                    <label class="cc-label" for="cc-apa-tp-date">Due Date</label>
                    <input class="cc-input" type="date" id="cc-apa-tp-date" value="2026-12-28">
                  </div>
                  <div class="cc-field">
                    <label class="cc-label" for="cc-apa-tp-font">APA 7 Approved Font</label>
                    <select class="cc-select" id="cc-apa-tp-font">
                      <option value="Times New Roman">Times New Roman 12pt</option>
                      <option value="Calibri">Calibri 11pt</option>
                      <option value="Arial">Arial 11pt</option>
                      <option value="Georgia">Georgia 11pt</option>
                    </select>
                  </div>
                </div>
              </div>
              <div id="cc-apa-tp-pro-fields" class="cc-card-stack" style="gap:12px;" hidden>
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-tp-rh">Shortened Running Head (ALL CAPS, &le;50 chars)</label>
                  <input class="cc-input" type="text" id="cc-apa-tp-rh" value="SLEEP REGULARITY AND STUDY RETENTION" autocomplete="off">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-tp-note">Author Note (Optional)</label>
                  <input class="cc-input" type="text" id="cc-apa-tp-note" value="Correspondence concerning this manuscript should be addressed to Maya Lin, Department of Psychology, State University." autocomplete="off">
                </div>
              </div>
              <div class="cc-btn-row">
                <button type="button" class="cc-pill-cta" id="cc-apa-tp-dl">${ICONS.download}<span>Download APA 7 Title Page .docx</span></button>
                <button type="button" class="cc-btn cc-btn--secondary" id="cc-apa-tp-copy">${ICONS.copy}<span>Copy Title Block</span></button>
              </div>
            </div>
          </div>

          <div class="cc-paper-wrap">
            <div class="cc-paper-toolbar">
              <span id="cc-apa-tp-spec">Student Paper · Times New Roman 12pt · US Letter</span>
              <label class="cc-check-row" style="font-size:0.8rem;">
                <input type="checkbox" id="cc-apa-tp-annot" checked>
                <span>Show Ruler Annotations</span>
              </label>
            </div>
            <div class="cc-paper-sheet cc-show-annot" id="cc-apa-tp-sheet" style="min-height:430px;">
              <div class="cc-paper-running-head" id="cc-apa-tp-prev-hdr" style="justify-content:flex-end;">
                <span id="cc-apa-tp-prev-rh" hidden style="margin-right:auto;">SLEEP REGULARITY AND STUDY RETENTION</span>
                <span>1</span>
                <span class="cc-annot-badge">0.5&quot; top · Right-aligned</span>
              </div>
              <div style="height:44px;"></div>
              <div class="cc-annot-row" style="justify-content:center;"><span class="cc-annot-badge">3–4 lines down · Bold Centered Title Case</span></div>
              <div class="cc-paper-title" id="cc-apa-tp-prev-title" style="font-weight:700;">Sleep Regularity and Study Retention Among First-Year College Students</div>
              <div style="height:22px;"></div>
              <div id="cc-apa-tp-prev-meta" style="text-align:center;">
                <div>Maya Lin</div>
                <div>Department of Psychology, State University</div>
                <div>PSY 201: Research Methods in Psychology</div>
                <div>Dr. Elena Brooks</div>
                <div>December 28, 2026</div>
              </div>
              <div id="cc-apa-tp-prev-note-wrap" hidden style="margin-top:32px;">
                <div style="text-align:center;font-weight:700;">Author Note</div>
                <p class="cc-paper-body" id="cc-apa-tp-prev-note">Correspondence concerning this manuscript should be addressed to Maya Lin, Department of Psychology, State University.</p>
              </div>
            </div>
          </div>
        </div>
        <p class="cc-card-privacy" style="margin-top:16px;">${ICONS.lock}<span>Export builds a clean 6-file OpenXML .docx locally in browser RAM—0 bytes uploaded</span></p>
      </div>
    </section>`;
  }

  if (mode === 'apa_heading') {
    return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="APA 7 Levels 1 to 5 Heading Builder">
      <div class="cc-container">
        <div class="cc-mla-grid">
          <div class="cc-minimal-card" style="padding:24px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:10px;">Edit Levels 1–5 Headings</span>
            <div class="cc-card-stack" style="gap:10px;">
              <div class="cc-field">
                <label class="cc-label" for="cc-apa-h-l1">Level 1 (Centered, Bold, Title Case)</label>
                <input class="cc-input" type="text" id="cc-apa-h-l1" value="Method" autocomplete="off">
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-apa-h-l2">Level 2 (Flush Left, Bold, Title Case)</label>
                <input class="cc-input" type="text" id="cc-apa-h-l2" value="Participants and Setting" autocomplete="off">
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-apa-h-l3">Level 3 (Flush Left, Bold Italic, Title Case)</label>
                <input class="cc-input" type="text" id="cc-apa-h-l3" value="Sampling Criteria" autocomplete="off">
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-apa-h-l4">Level 4 (Indented 0.5&quot;, Bold, Period, Inline Run-In)</label>
                <input class="cc-input" type="text" id="cc-apa-h-l4" value="Inclusion Thresholds." autocomplete="off">
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-apa-h-l5">Level 5 (Indented 0.5&quot;, Bold Italic, Period, Inline Run-In)</label>
                <input class="cc-input" type="text" id="cc-apa-h-l5" value="Campus Commuter Subgroup." autocomplete="off">
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-apa-h-font">APA 7 Approved Font</label>
                <select class="cc-select" id="cc-apa-h-font">
                  <option value="Times New Roman">Times New Roman 12pt</option>
                  <option value="Calibri">Calibri 11pt</option>
                  <option value="Arial">Arial 11pt</option>
                  <option value="Georgia">Georgia 11pt</option>
                </select>
              </div>
              <div class="cc-btn-row">
                <button type="button" class="cc-pill-cta" id="cc-apa-h-dl">${ICONS.download}<span>Download 5-Level APA 7 .docx</span></button>
                <button type="button" class="cc-btn cc-btn--secondary" id="cc-apa-h-copy">${ICONS.copy}<span>Copy Outline</span></button>
              </div>
            </div>
          </div>

          <div class="cc-paper-wrap">
            <div class="cc-paper-toolbar">
              <span>Live Page 2+ Heading Hierarchy — APA 7th Edition</span>
              <label class="cc-check-row" style="font-size:0.8rem;">
                <input type="checkbox" id="cc-apa-h-annot" checked>
                <span>Show Level Badges</span>
              </label>
            </div>
            <div class="cc-paper-sheet cc-show-annot" id="cc-apa-h-sheet">
              <div class="cc-paper-running-head"><span>2</span></div>
              <div style="text-align:center;font-weight:700;" id="cc-apa-h-prev-l1">Method <span class="cc-annot-badge">L1 · Centered Bold</span></div>
              <p class="cc-paper-body">Text begins on a new line with a standard 0.5-inch first-line indent and uniform double spacing.</p>
              <div style="text-align:left;font-weight:700;" id="cc-apa-h-prev-l2">Participants and Setting <span class="cc-annot-badge">L2 · Left Bold</span></div>
              <p class="cc-paper-body">Subsections beneath a major section sit flush left in bold Title Case.</p>
              <div style="text-align:left;font-weight:700;font-style:italic;" id="cc-apa-h-prev-l3">Sampling Criteria <span class="cc-annot-badge">L3 · Left Bold Italic</span></div>
              <p class="cc-paper-body">Third-level headings sit flush left in bold italic Title Case with body text on the next line.</p>
              <p class="cc-paper-body"><strong id="cc-apa-h-prev-l4">Inclusion Thresholds.</strong> <span class="cc-annot-badge">L4 · Indented Bold + Period</span> Body text starts right after the period on the same line.</p>
              <p class="cc-paper-body"><strong style="font-style:italic;" id="cc-apa-h-prev-l5">Campus Commuter Subgroup.</strong> <span class="cc-annot-badge">L5 · Indented Bold Italic + Period</span> Text continues immediately inline on the same line.</p>
            </div>
          </div>
        </div>

        <div class="cc-mistake-grid" style="margin-top:22px;">
          <article class="cc-mistake-card cc-mistake-card--bad">
            <strong style="color:#991B1B;">Common APA 7 Heading Mistakes</strong>
            <ul class="cc-setup-list" style="margin-top:8px;">
              <li>Adding an <strong>Introduction</strong> heading at the top of page 2</li>
              <li>Numbering sections (<code>1. Method</code>, <code>1.1 Participants</code>)</li>
              <li>Putting Level 4 or Level 5 text on a new line below the heading</li>
              <li>Using larger 14pt/16pt display fonts instead of uniform body size</li>
            </ul>
          </article>
          <article class="cc-mistake-card cc-mistake-card--good">
            <strong style="color:#065F46;">Correct APA 7th Edition Headings</strong>
            <ul class="cc-setup-list" style="margin-top:8px;">
              <li>Repeat the bold, centered paper title on page 2 instead of Introduction</li>
              <li>Use pure bold, italic, and alignment cues across all 5 levels</li>
              <li>End Levels 4 &amp; 5 with a period and run opening prose inline</li>
              <li>Keep double spacing and identical font size top to bottom</li>
            </ul>
          </article>
        </div>
      </div>
    </section>`;
  }

  if (mode === 'apa_header') {
    return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="APA 7 Running Header Builder">
      <div class="cc-container">
        <div class="cc-mla-grid">
          <div class="cc-minimal-card" style="padding:24px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:10px;">Configure APA 7 Header</span>
            <div class="cc-card-stack" style="gap:12px;">
              <div class="cc-preset-bar" role="group" aria-label="Header Paper Mode">
                <button type="button" class="cc-btn cc-btn--primary cc-btn--compact" data-apa-hdr-mode="student">Student (Page # Only)</button>
                <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-apa-hdr-mode="professional">Professional (Running Head)</button>
              </div>
              <div class="cc-field" id="cc-apa-hdr-rh-wrap" hidden>
                <label class="cc-label" for="cc-apa-hdr-rh">Shortened Paper Title (&le;50 chars · Auto ALL CAPS)</label>
                <input class="cc-input" type="text" id="cc-apa-hdr-rh" value="SLEEP REGULARITY AND STUDY RETENTION" autocomplete="off">
                <p class="cc-helper-note" id="cc-apa-hdr-count" style="margin:4px 0 0;">36 / 50 characters (APA 7 compliant)</p>
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-hdr-start">Starting Page</label>
                  <input class="cc-input" type="number" id="cc-apa-hdr-start" value="1" min="1" max="500">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-hdr-font">APA 7 Font</label>
                  <select class="cc-select" id="cc-apa-hdr-font">
                    <option value="Times New Roman">Times New Roman 12pt</option>
                    <option value="Calibri">Calibri 11pt</option>
                    <option value="Arial">Arial 11pt</option>
                    <option value="Georgia">Georgia 11pt</option>
                  </select>
                </div>
              </div>
              <div id="cc-apa-hdr-warn" class="cc-advisor-box" hidden></div>
              <div class="cc-btn-row">
                <button type="button" class="cc-pill-cta" id="cc-apa-hdr-dl">${ICONS.download}<span>Download Auto-Header .docx</span></button>
                <button type="button" class="cc-btn cc-btn--secondary" id="cc-apa-hdr-copy">${ICONS.copy}<span>Copy Running Head</span></button>
              </div>
            </div>
          </div>

          <div class="cc-card-stack" style="gap:14px;">
            <div class="cc-paper-toolbar">
              <span id="cc-apa-hdr-strip-label">Student Paper · Page Number Only (0.5&quot; from top)</span>
              <span class="cc-status-badge cc-status-badge--emerald">Auto Increment</span>
            </div>
            <div class="cc-paper-strip">
              <div class="cc-paper-mini">
                <div class="cc-paper-mini-head" id="cc-apa-hdr-p1" style="display:flex;justify-content:flex-end;gap:6px;"><span>1</span></div>
                <div class="cc-paper-mini-label">Page 1 (Title Page)</div>
                <div class="cc-paper-mini-lines"><span></span><span></span><span></span><span></span></div>
              </div>
              <div class="cc-paper-mini">
                <div class="cc-paper-mini-head" id="cc-apa-hdr-p2" style="display:flex;justify-content:flex-end;gap:6px;"><span>2</span></div>
                <div class="cc-paper-mini-label">Page 2 (Body)</div>
                <div class="cc-paper-mini-lines"><span></span><span></span><span></span><span></span></div>
              </div>
              <div class="cc-paper-mini">
                <div class="cc-paper-mini-head" id="cc-apa-hdr-p3" style="display:flex;justify-content:flex-end;gap:6px;"><span>3</span></div>
                <div class="cc-paper-mini-label">Page 3 (References)</div>
                <div class="cc-paper-mini-lines"><span></span><span></span><span></span><span></span></div>
              </div>
            </div>

            <div class="cc-minimal-card" style="padding:18px;">
              <div class="cc-preset-bar" role="tablist" style="margin-bottom:10px;">
                <button type="button" class="cc-btn cc-btn--primary cc-btn--compact" id="cc-apa-tab-gdocs" role="tab" aria-selected="true">Google Docs Steps</button>
                <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-apa-tab-word" role="tab" aria-selected="false">Microsoft Word Steps</button>
              </div>
              <ol id="cc-apa-panel-gdocs" class="cc-setup-list">
                <li>Click <strong>Insert &rarr; Page numbers</strong> and choose the top-right corner icon (showing <code>1</code> on page 1).</li>
                <li>For <strong>Student papers</strong>, stop here—leave the left side blank and match your body font.</li>
                <li>For <strong>Professional papers</strong>, type your ALL-CAPS title (&le;50 chars) on the left and press <strong>Tab</strong> to align right.</li>
              </ol>
              <ol id="cc-apa-panel-word" class="cc-setup-list" hidden>
                <li>Click <strong>Insert &rarr; Page Number &rarr; Top of Page &rarr; Plain Number 3</strong> (flush right).</li>
                <li>Match the header font to your paper font and verify <strong>Header from Top: 0.5&quot;</strong>.</li>
                <li>For <strong>Professional papers</strong> only, type your ALL-CAPS shortened title before the page number and press <strong>Tab</strong> (omit <code>Running head:</code>).</li>
              </ol>
            </div>
          </div>
        </div>
        <p class="cc-card-privacy" style="margin-top:16px;">${ICONS.lock}<span>Export embeds a genuine OpenXML <code>PAGE</code> field so Word and Google Docs number every page automatically</span></p>
      </div>
    </section>`;
  }

  // apa_gdocs_template
  return `    <section class="cc-minimal-hero" id="cc-workbench" aria-label="Google Docs and Word APA 7 Template Configurator">
      <div class="cc-container">
        <div class="cc-mla-grid">
          <div class="cc-minimal-card" style="padding:24px;">
            <span class="cc-minimal-eyebrow" style="margin-bottom:10px;">Customize Starter File</span>
            <div class="cc-card-stack" style="gap:12px;">
              <div class="cc-preset-bar" role="group" aria-label="APA 7 Paper Mode">
                <button type="button" class="cc-btn cc-btn--primary cc-btn--compact" data-apa-gd-type="student">Student Paper</button>
                <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-apa-gd-type="professional">Professional Paper</button>
              </div>
              <div class="cc-field">
                <label class="cc-label" for="cc-apa-gd-title">Paper Title</label>
                <input class="cc-input" type="text" id="cc-apa-gd-title" value="Sleep Regularity and Study Retention Among First-Year College Students" autocomplete="off">
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-gd-author">Your Full Name</label>
                  <input class="cc-input" type="text" id="cc-apa-gd-author" value="Maya Lin" autocomplete="off">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-gd-affil">Department &amp; University</label>
                  <input class="cc-input" type="text" id="cc-apa-gd-affil" value="Department of Psychology, State University" autocomplete="off">
                </div>
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-gd-course">Course Name</label>
                  <input class="cc-input" type="text" id="cc-apa-gd-course" value="PSY 201: Research Methods" autocomplete="off">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-gd-instructor">Instructor Name</label>
                  <input class="cc-input" type="text" id="cc-apa-gd-instructor" value="Dr. Elena Brooks" autocomplete="off">
                </div>
              </div>
              <div class="cc-form-grid">
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-gd-date">Due Date</label>
                  <input class="cc-input" type="date" id="cc-apa-gd-date" value="2026-12-28">
                </div>
                <div class="cc-field">
                  <label class="cc-label" for="cc-apa-gd-font">APA 7 Approved Font</label>
                  <select class="cc-select" id="cc-apa-gd-font">
                    <option value="Times New Roman">Times New Roman 12pt</option>
                    <option value="Calibri">Calibri 11pt</option>
                    <option value="Arial">Arial 11pt</option>
                    <option value="Georgia">Georgia 11pt</option>
                  </select>
                </div>
              </div>
              <div class="cc-card-stack" style="gap:6px;">
                <label class="cc-check-row"><input type="checkbox" id="cc-apa-gd-opt-tp" checked><span>Include APA 7th edition title page (Page 1)</span></label>
                <label class="cc-check-row"><input type="checkbox" id="cc-apa-gd-opt-sec" checked><span>Include sample Levels 1–5 section headings</span></label>
                <label class="cc-check-row"><input type="checkbox" id="cc-apa-gd-opt-ref" checked><span>Include References page (0.5&quot; hanging indent + 2026 AI sample)</span></label>
              </div>
              <div class="cc-btn-row">
                <button type="button" class="cc-pill-cta" id="cc-apa-gd-dl">${ICONS.download}<span>Download Google Docs–Ready .docx</span></button>
                <button type="button" class="cc-btn cc-btn--secondary" id="cc-apa-gd-copy">${ICONS.copy}<span>Copy Title Block</span></button>
              </div>
            </div>
          </div>

          <div class="cc-paper-wrap">
            <div class="cc-paper-toolbar">
              <span id="cc-apa-gd-spec">Times New Roman 12pt · US Letter · Dynamic Header</span>
              <span class="cc-status-badge cc-status-badge--emerald">Google Docs Ready</span>
            </div>
            <div class="cc-paper-sheet" id="cc-apa-gd-preview">
              <div class="cc-paper-running-head" id="cc-apa-gd-prev-hdr">1</div>
              <div style="height:32px;"></div>
              <div class="cc-paper-title" id="cc-apa-gd-prev-title" style="font-weight:700;">Sleep Regularity and Study Retention Among First-Year College Students</div>
              <div style="height:18px;"></div>
              <div id="cc-apa-gd-prev-meta" style="text-align:center;">
                <div>Maya Lin</div>
                <div>Department of Psychology, State University</div>
                <div>PSY 201: Research Methods</div>
                <div>Dr. Elena Brooks</div>
                <div>December 28, 2026</div>
              </div>
            </div>
          </div>
        </div>

        <div class="cc-gdocs-steps" style="margin-top:18px;">
          <div class="cc-step-card"><strong>1. Upload .docx</strong><p class="cc-helper-note" style="margin:6px 0 0;">Open Google Docs and click <strong>File &rarr; Open &rarr; Upload</strong> to pick your downloaded APA 7 file.</p></div>
          <div class="cc-step-card"><strong>2. Verify Header &amp; Indent</strong><p class="cc-helper-note" style="margin:6px 0 0;">Confirm the dynamic top-right page number and 0.5&quot; References hanging indent load cleanly.</p></div>
          <div class="cc-step-card"><strong>3. Save as Google Docs</strong><p class="cc-helper-note" style="margin:6px 0 0;">Choose <strong>File &rarr; Save as Google Docs</strong> to store your editable Drive copy.</p></div>
        </div>
      </div>
    </section>`;
}

/* ==========================================================================
   Zone 3: Below-the-Fold Frozen SEO / GEO Content Sections
   ========================================================================== */
/* ==========================================================================
   SK-10: MLA 9 In-Text Citation Builder (Author-Page Style, Parenthetical + Narrative)
   ========================================================================== */
function renderSk10InTextBuilder(route) {
  return `    <section class="cc-container" id="cc-workbench" aria-label="MLA 9 In-Text Citation Builder">
      <div class="cc-mla-grid">
        <div class="cc-minimal-card" style="padding:24px;">
          <span class="cc-minimal-eyebrow" style="margin-bottom:10px;">Build an MLA 9 In-Text Citation</span>
          <div class="cc-card-stack" style="gap:12px;">
            <div class="cc-field">
              <label class="cc-label" for="cc-itc-authors">Who Is the Author?</label>
              <select class="cc-select" id="cc-itc-authors">
                <option value="one">One author</option>
                <option value="two">Two authors</option>
                <option value="three">Three or more authors (et al.)</option>
                <option value="corporate">Corporate / group author</option>
                <option value="none">No author (use the title)</option>
              </select>
            </div>
            <div class="cc-field" id="cc-itc-a1-wrap">
              <label class="cc-label" for="cc-itc-a1" id="cc-itc-a1-label">Author&#39;s Last Name</label>
              <input class="cc-input" type="text" id="cc-itc-a1" value="Kowalski" autocomplete="off" spellcheck="false">
            </div>
            <div class="cc-field" id="cc-itc-a2-wrap" hidden>
              <label class="cc-label" for="cc-itc-a2">Second Author&#39;s Last Name</label>
              <input class="cc-input" type="text" id="cc-itc-a2" value="Mensah" autocomplete="off" spellcheck="false">
            </div>
            <div class="cc-field" id="cc-itc-title-wrap" hidden>
              <label class="cc-label" for="cc-itc-title">Title as It Starts Your Works Cited Entry</label>
              <input class="cc-input" type="text" id="cc-itc-title" value="Sleep Regularity and Exam Recall" autocomplete="off">
            </div>
            <div class="cc-form-grid">
              <div class="cc-field">
                <label class="cc-label" for="cc-itc-locator">Locator (Where in the Source?)</label>
                <select class="cc-select" id="cc-itc-locator">
                  <option value="page">Page number</option>
                  <option value="time">Time range (video / audio)</option>
                  <option value="par">Paragraph number (web, no pages)</option>
                  <option value="none">No locator</option>
                </select>
              </div>
              <div class="cc-field" id="cc-itc-loc-wrap">
                <label class="cc-label" for="cc-itc-loc" id="cc-itc-loc-label">Page Number</label>
                <input class="cc-input" type="text" id="cc-itc-loc" value="142" autocomplete="off" spellcheck="false">
              </div>
            </div>
          </div>
        </div>

        <div class="cc-paper-wrap">
          <div class="cc-paper-toolbar">
            <span>MLA 9th Edition &middot; Author-Page Style &middot; Live Output</span>
          </div>
          <div class="cc-paper-sheet" style="min-height:320px;">
            <div class="cc-annot-badge" style="margin-bottom:8px;">Parenthetical citation</div>
            <div class="cc-paper-body" id="cc-itc-out-parenthetical" style="font-size:1.2rem;font-weight:600;">(Kowalski 142)</div>
            <div class="cc-btn-row" style="margin-top:8px;">
              <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-itc-copy-parenthetical">Copy Parenthetical</button>
            </div>
            <hr style="border:none;border-top:1px solid var(--cc-border-subtle);margin:18px 0;">
            <div class="cc-annot-badge" style="margin-bottom:8px;">Narrative citation (author named in your sentence)</div>
            <div class="cc-paper-body" id="cc-itc-out-narrative" style="font-size:1.05rem;">Kowalski explains that &hellip; (142).</div>
            <div class="cc-btn-row" style="margin-top:8px;">
              <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-itc-copy-narrative">Copy Narrative</button>
            </div>
            <p class="cc-helper-note" id="cc-itc-note" style="margin-top:14px;">No comma between the author&#39;s last name and the page number. The period goes after the closing parenthesis.</p>
          </div>
        </div>
      </div>
      <p class="cc-card-privacy" style="margin-top:16px;">${ICONS.lock}<span>Runs 100% in your browser&mdash;nothing you type leaves this page</span></p>
    </section>`;
}

function renderBelowTheFoldSections(route) {
  const parts = [];

  if (route.quickAnswer) {
    parts.push(`    <section class="cc-section">
      <div class="cc-container">
        <div class="cc-formula-card">
          <div class="cc-section-head" style="margin-bottom:10px;">
            <h2>${renderInlineMarkdown(route.quickAnswer.heading)}</h2>
          </div>
          <p style="margin:0;color:var(--cc-text-secondary);">${renderInlineMarkdown(route.quickAnswer.summary)}</p>
          <div class="cc-formula-grid">
            <div class="cc-formula-box">
              <strong>${escapeHtml(route.quickAnswer.box1Label || 'APA 7th Edition Formula')}</strong>
              ${renderInlineMarkdown(route.quickAnswer.box1Formula || route.quickAnswer.apa7Formula || '')}
            </div>
            <div class="cc-formula-box">
              <strong>${escapeHtml(route.quickAnswer.box2Label || 'MLA 9th Edition Formula')}</strong>
              ${renderInlineMarkdown(route.quickAnswer.box2Formula || route.quickAnswer.mla9Formula || '')}
            </div>
          </div>
        </div>
      </div>
    </section>`);
  }

  if (route.workedExamples) {
    const ex = route.workedExamples;
    const apaRef = ex.apa7?.referenceEntry || '';
    const mlaRef = ex.mla9?.worksCitedEntry || ex.mla9?.referenceEntry || '';
    const renderParentheticalCell = (rawText) => {
      const val = rawText || '';
      return val.includes('`') || val.includes('*') ? renderInlineMarkdown(val) : `<code>${escapeHtml(val)}</code>`;
    };
    parts.push(`    <section class="cc-section" id="cc-examples">
      <div class="cc-container">
        <div class="cc-section-head">
          <h2>Worked Examples: APA 7th vs. MLA 9th</h2>
          <p>${renderInlineMarkdown(ex.scenario)}</p>
        </div>
        <div class="cc-examples-grid">
          <article class="cc-example-card">
            <span class="cc-status-badge cc-status-badge--emerald" style="margin-bottom:10px;">APA 7th Edition</span>
            <div class="cc-snippet-box cc-snippet-box--serif" style="padding-left:2rem;text-indent:-2rem;line-height:1.85;">${renderCitationHtml(apaRef)}</div>
            <p class="cc-helper-note"><strong>Parenthetical In-Text:</strong> ${renderParentheticalCell(ex.apa7?.parentheticalInText)}</p>
            <p class="cc-helper-note"><strong>Narrative In-Text:</strong> ${renderInlineMarkdown(ex.apa7?.narrativeInText || '')}</p>
          </article>
          <article class="cc-example-card">
            <span class="cc-status-badge cc-status-badge--slate" style="margin-bottom:10px;">MLA 9th Edition</span>
            <div class="cc-snippet-box cc-snippet-box--serif" style="padding-left:2rem;text-indent:-2rem;line-height:1.85;">${renderCitationHtml(mlaRef)}</div>
            <p class="cc-helper-note"><strong>Parenthetical In-Text:</strong> ${renderParentheticalCell(ex.mla9?.parentheticalInText)}</p>
            <p class="cc-helper-note"><strong>Narrative In-Text:</strong> ${renderInlineMarkdown(ex.mla9?.narrativeInText || '')}</p>
          </article>
        </div>
        ${
          ex.ruleNote
            ? `<p class="cc-helper-note" style="margin-top:10px;"><strong>Style Rule Note:</strong> ${renderInlineMarkdown(ex.ruleNote)}</p>`
            : ''
        }
      </div>
    </section>`);
  }

  if (Array.isArray(route.howItWorks) && route.howItWorks.length > 0) {
    parts.push(`    <section class="cc-section">
      <div class="cc-container">
        <div class="cc-section-head">
          <h2>How It Works in Three Steps</h2>
        </div>
        <div class="cc-steps-grid">
          ${route.howItWorks
            .map(
              (st) => `<article class="cc-step-card">
            <span class="cc-step-num">${escapeHtml(st.step)}</span>
            <h3 style="margin:0 0 6px;font-size:1rem;">${renderInlineMarkdown(st.title)}</h3>
            <p style="margin:0;color:var(--cc-text-secondary);font-size:0.875rem;">${renderInlineMarkdown(st.description)}</p>
          </article>`
            )
            .join('\n          ')}
        </div>
      </div>
    </section>`);
  }

  if (route.path === '/' && ROUTES_MATRIX.globalUi.workflowComparisonSection) {
    const cmp = ROUTES_MATRIX.globalUi.workflowComparisonSection;
    parts.push(`    <section class="cc-section">
      <div class="cc-container">
        <div class="cc-section-head">
          <h2>${escapeHtml(cmp.heading)}</h2>
          <p>${escapeHtml(cmp.subtitle)}</p>
        </div>
        <div class="cc-table-scroll">
          <table class="cc-table">
            <thead>
              <tr>${cmp.columns.map((c) => `<th scope="col">${escapeHtml(c)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${cmp.rows
                .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
                .join('\n              ')}
            </tbody>
          </table>
        </div>
      </div>
    </section>`);
  }

  if (Array.isArray(route.faqs) && route.faqs.length > 0) {
    parts.push(`    <section class="cc-section">
      <div class="cc-container">
        <div class="cc-section-head">
          <h2>Frequently Asked Questions</h2>
        </div>
        <div class="cc-faq-list">
          ${route.faqs
            .map(
              (faq, idx) => `<details class="cc-faq-item"${idx === 0 ? ' open' : ''}>
            <summary>
              <span>${renderInlineMarkdown(faq.question)}</span>
              ${ICONS.chevronDown}
            </summary>
            <div class="cc-faq-answer">${renderInlineMarkdown(faq.answer)}</div>
          </details>`
            )
            .join('\n          ')}
        </div>
      </div>
    </section>`);
  }

  if (Array.isArray(route.relatedRoutes) && route.relatedRoutes.length > 0) {
    parts.push(`    <section class="cc-section">
      <div class="cc-container">
        <div class="cc-section-head">
          <h2>Related Citation &amp; Verification Tools</h2>
        </div>
        <nav class="cc-related-grid" aria-label="Related Citation Tools">
          ${route.relatedRoutes
            .map(
              (rel) =>
                `<a class="cc-related-card" href="${escapeHtml(rel.path)}"><span>${escapeHtml(
                  rel.anchorText
                )}</span><span aria-hidden="true">&rarr;</span></a>`
            )
            .join('\n          ')}
        </nav>
      </div>
    </section>`);
  }

  return parts.join('\n\n');
}

function renderGlobalDrawerAndToast() {
  const drawerCopy = ROUTES_MATRIX.globalUi.workingListDrawer;
  return `  <div class="cc-drawer-backdrop" id="cc-drawer-backdrop" hidden></div>
  <aside class="cc-drawer" id="cc-working-drawer" role="dialog" aria-modal="true" aria-labelledby="cc-drawer-title" hidden>
    <div class="cc-drawer-head">
      <h2 id="cc-drawer-title">${escapeHtml(drawerCopy.heading)}</h2>
      <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-close-drawer-btn" aria-label="Close Working Reference List drawer">${ICONS.close}</button>
    </div>

    <div class="cc-drawer-body">
      <div class="cc-style-toggle" role="group" aria-label="Working List Style" style="width:100%;">
        <button type="button" class="cc-style-btn" id="cc-drawer-style-apa" style="flex:1;" aria-pressed="true">${escapeHtml(
          drawerCopy.styleToggleLabels.apa7
        )}</button>
        <button type="button" class="cc-style-btn" id="cc-drawer-style-mla" style="flex:1;" aria-pressed="false">${escapeHtml(
          drawerCopy.styleToggleLabels.mla9
        )}</button>
      </div>

      <div class="cc-trust-pill" style="border-radius:6px;padding:8px 10px;">
        ${escapeHtml(drawerCopy.storageBadge)}
      </div>

      <div id="cc-drawer-cap-notice" class="cc-guardrail-notice" hidden></div>
      <div id="cc-drawer-items" class="cc-card-stack" hidden></div>

      <div id="cc-drawer-empty" class="cc-audit-card cc-audit-card--slate" style="text-align:center;padding:24px 16px;">
        <strong style="display:block;margin-bottom:6px;">${escapeHtml(drawerCopy.emptyStateTitle)}</strong>
        <p class="cc-helper-note" style="margin:0;">${escapeHtml(drawerCopy.emptyStateBody)}</p>
      </div>
    </div>

    <div class="cc-drawer-foot">
      <button type="button" class="cc-btn cc-btn--primary" id="cc-drawer-export-docx" style="width:100%;">
        ${ICONS.download} ${escapeHtml(drawerCopy.actions.exportDocx)}
      </button>
      <div class="cc-btn-row">
        <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-drawer-sort" style="flex:1;">${escapeHtml(
          drawerCopy.actions.alphabetize
        )}</button>
        <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-drawer-copy-all" style="flex:1;">${escapeHtml(
          drawerCopy.actions.copyRichText
        )}</button>
        <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" id="cc-drawer-export-bib" style="flex:1;">${escapeHtml(
          drawerCopy.actions.exportBibtex
        )}</button>
      </div>
      <button type="button" class="cc-btn cc-btn--danger-outline" data-clear-local-storage="true" style="width:100%;">
        ${ICONS.trash} ${escapeHtml(drawerCopy.actions.clearAll)}
      </button>
    </div>
  </aside>

  <div class="cc-toast" id="cc-global-toast" role="status" aria-live="polite" hidden></div>`;
}

function renderFooter() {
  const f = ROUTES_MATRIX.globalUi.footer;
  const toolMenus = ROUTES_MATRIX.globalUi.navigation.toolMenus || {};
  const toolGroups = [
    { title: 'Citation Checkers & Verifiers', items: toolMenus.checkers || [] },
    { title: 'AI & Digital Media Generators', items: toolMenus.aiAndMedia || [] },
    { title: 'Batch Converters & Formatters', items: toolMenus.batchAndFormat || [] }
  ];
  const directoryHtml = toolGroups
    .map(
      (grp) => `        <div>
          <span class="cc-footer-dir-title">${escapeHtml(grp.title)}</span>
          <ul class="cc-footer-dir-list">
            ${grp.items
              .map((it) => `<li><a href="${escapeHtml(it.path)}">${escapeHtml(it.label)}</a></li>`)
              .join('\n            ')}
          </ul>
        </div>`
    )
    .join('\n');

  const linksHtml = f.trustAndLegalLinks
    .map((lnk) => `<a href="${escapeHtml(lnk.path)}">${escapeHtml(lnk.label)}</a>`)
    .join('\n          ');

  return `  <footer class="cc-footer">
    <div class="cc-container">
      <div class="cc-footer-top">
        <div>
          <strong style="color:var(--cc-text-primary);font-size:0.9rem;">${BRAND_NAME}</strong>
          <span style="margin-left:8px;">${escapeHtml(ROUTES_MATRIX.globalUi.brandTagline)}</span>
        </div>
        <nav class="cc-footer-links" aria-label="Trust and Legal Navigation">
          ${linksHtml}
        </nav>
      </div>

      <nav class="cc-footer-directory" aria-label="All Citation and Verification Tools">
${directoryHtml}
      </nav>

      <div class="cc-footer-disclaimers">
        <p style="margin:0;"><strong>Non-Affiliation Notice:</strong> ${escapeHtml(f.nonAffiliationDisclaimer)}</p>
        <p style="margin:0;"><strong>Academic Verification Reminder:</strong> ${escapeHtml(
          f.rubricReminder
        )} Contact: <a href="mailto:${escapeHtml(f.contactEmail)}">${escapeHtml(f.contactEmail)}</a></p>
        <p style="margin:8px 0 0;"><a href="https://findly.tools/citationcheckup?utm_source=citationcheckup&utm_medium=badge" target="_blank" rel="noopener noreferrer"><img src="https://findly.tools/badges/findly-tools-badge-light.svg" alt="Featured on Findly.tools" width="175" height="55" loading="lazy" /></a></p>
      </div>
    </div>
  </footer>`;
}

function renderRouteHtml(route) {
  const skeleton = getSkeletonForToolMode(route.toolMode);
  const defaultStyle = route.defaultStyle || 'dual';
  const sourcePreset = route.sourcePreset || 'paper_audit';
  const isOptInPrimary = route.toolMode === 'ai_verify';

  let workbenchHtml = '';
  if (skeleton === 'SK-1') workbenchHtml = renderSk1Workbench(route);
  else if (skeleton === 'SK-2') workbenchHtml = renderSk2Verifier(route);
  else if (skeleton === 'SK-3') workbenchHtml = renderSk3Generator(route);
  else if (skeleton === 'SK-4') workbenchHtml = renderSk4Disclosure(route);
  else if (skeleton === 'SK-5') workbenchHtml = renderSk5Batch(route);
  else if (skeleton === 'SK-7') workbenchHtml = renderSk7TemplateHub(route);
  else if (skeleton === 'SK-8') workbenchHtml = renderSk8MlaFormatTool(route);
  else if (skeleton === 'SK-9') workbenchHtml = renderSk9ApaFormatTool(route);
  else if (skeleton === 'SK-10') workbenchHtml = renderSk10InTextBuilder(route);
  else workbenchHtml = renderSk6Reading(route);

  const belowFoldHtml = renderBelowTheFoldSections(route);
  const jsonLdHtml = renderJsonLdScripts(route);

  return `<!-- Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup) -->
<!DOCTYPE html>
<html lang="en">
<head>
  <script src="/assets/js/gtm-init.js?v=${ASSET_VERSIONS.js}"></script>
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-W4P6PBH6"></script>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(route.title)}</title>
  <meta name="description" content="${escapeHtml(route.metaDescription)}">
  <meta name="robots" content="${escapeHtml(route.indexability || 'index, follow')}">
  <link rel="canonical" href="${escapeHtml(route.canonicalUrl)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${BRAND_NAME}">
  <meta property="og:title" content="${escapeHtml(route.title)}">
  <meta property="og:description" content="${escapeHtml(route.metaDescription)}">
  <meta property="og:url" content="${escapeHtml(route.canonicalUrl)}">
  <link rel="icon" type="image/png" sizes="512x512" href="/assets/icon-512.png">
  <link rel="apple-touch-icon" href="/assets/icon-512.png">
  <meta property="og:image" content="${SITE_URL}/assets/og-preview.png">
  <meta property="og:image:width" content="1280">
  <meta property="og:image:height" content="720">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${SITE_URL}/assets/og-preview.png">
  <link rel="stylesheet" href="/assets/styles.css?v=${ASSET_VERSIONS.css}">
${jsonLdHtml}
</head>
<body>
${renderHeader(route.path)}

  <main id="cc-main" data-skeleton="${skeleton}" data-default-style="${escapeHtml(defaultStyle)}" data-source-preset="${escapeHtml(
    sourcePreset
  )}">
${skeleton === 'SK-1' ? '' : renderHero(route, isOptInPrimary)}

${workbenchHtml}

${belowFoldHtml}
  </main>

${renderGlobalDrawerAndToast()}

${renderFooter()}

  <script type="module" src="/assets/js/app.js?v=${ASSET_VERSIONS.js}"></script>
</body>
</html>
`;
}

function render404Html() {
  const nf = ROUTES_MATRIX.globalUi.notFound404;
  return `<!-- Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup) -->
<!DOCTYPE html>
<html lang="en">
<head>
  <script src="/assets/js/gtm-init.js?v=${ASSET_VERSIONS.js}"></script>
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-W4P6PBH6"></script>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(nf.title)}</title>
  <meta name="description" content="${escapeHtml(nf.body)}">
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" type="image/png" sizes="512x512" href="/assets/icon-512.png">
  <link rel="apple-touch-icon" href="/assets/icon-512.png">
  <meta property="og:image" content="${SITE_URL}/assets/og-preview.png">
  <meta property="og:image:width" content="1280">
  <meta property="og:image:height" content="720">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${SITE_URL}/assets/og-preview.png">
  <link rel="stylesheet" href="/assets/styles.css?v=${ASSET_VERSIONS.css}">
</head>
<body>
${renderHeader('/404')}

  <main id="cc-main" data-skeleton="SK-6" data-default-style="dual" data-source-preset="not_found">
    <section class="cc-hero-compact">
      <div class="cc-container">
        <div class="cc-hero-top-row">
          <span class="cc-hero-badge">${ICONS.shield} 404 Recovery Page</span>
        </div>
        <h1>${escapeHtml(nf.h1)}</h1>
        <p class="cc-hero-subtitle">${escapeHtml(nf.body)}</p>
      </div>
    </section>

    <section class="cc-section">
      <div class="cc-container">
        <nav class="cc-related-grid" aria-label="Active Citation Tools">
          ${nf.recoveryLinks
            .map(
              (lnk) =>
                `<a class="cc-related-card" href="${escapeHtml(lnk.path)}"><span>${escapeHtml(
                  lnk.label
                )}</span><span aria-hidden="true">&rarr;</span></a>`
            )
            .join('\n          ')}
        </nav>
      </div>
    </section>
  </main>

${renderGlobalDrawerAndToast()}

${renderFooter()}

  <script type="module" src="/assets/js/app.js?v=${ASSET_VERSIONS.js}"></script>
</body>
</html>
`;
}

function writeDistFile(relPath, content) {
  const fullPath = path.join(DIST_DIR, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

const ASSET_VERSIONS = { css: 'v1', js: 'v1' };

function shortHash(str) {
  return crypto.createHash('sha256').update(str).digest('hex').slice(0, 8);
}

function build() {
  const t0 = performance.now();

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST_DIR, 'assets', 'js'), { recursive: true });

  // 1. Compile CSS & JS assets + compute content hashes for cache-busting
  const tokensCss = fs.readFileSync(path.join(SRC_DIR, 'styles', 'design-tokens.css'), 'utf8');
  const compiledCss = `${tokensCss}\n${SUPPLEMENTARY_CSS}`;
  ASSET_VERSIONS.css = shortHash(compiledCss);
  writeDistFile('assets/styles.css', compiledCss);

  const jsFiles = fs.readdirSync(path.join(SRC_DIR, 'client')).filter((f) => f.endsWith('.js')).sort();
  const jsHasher = crypto.createHash('sha256');
  for (const file of jsFiles) {
    const srcJs = fs.readFileSync(path.join(SRC_DIR, 'client', file), 'utf8');
    jsHasher.update(file).update('\n').update(srcJs).update('\n');
    writeDistFile(path.join('assets', 'js', file), srcJs);
  }
  ASSET_VERSIONS.js = jsHasher.digest('hex').slice(0, 8);

  // 1b. Copy static binary brand assets (favicon & og:image) verbatim
  const assetsSrcDir = path.join(SRC_DIR, 'assets');
  if (fs.existsSync(assetsSrcDir)) {
    for (const file of fs.readdirSync(assetsSrcDir)) {
      const srcFile = path.join(assetsSrcDir, file);
      if (fs.statSync(srcFile).isFile()) {
        fs.copyFileSync(srcFile, path.join(DIST_DIR, 'assets', file));
      }
    }
  }

  // 2. Pre-render all 28 canonical routes
  for (const route of ROUTES_MATRIX.routes) {
    const html = renderRouteHtml(route);
    const outRel = route.path === '/' ? 'index.html' : path.join(route.path.replace(/^\/+/, ''), 'index.html');
    writeDistFile(outRel, html);
  }

  // 3. Render 404 recovery page
  writeDistFile('404.html', render404Html());

  // 4. Generate sitemap.xml (strictly 25 index, follow routes)
  const indexableRoutes = ROUTES_MATRIX.routes.filter(
    (r) => r.inSitemap === true && r.indexability === 'index, follow'
  );
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexableRoutes
  .map(
    (r) => `  <url>
    <loc>${escapeHtml(r.canonicalUrl)}</loc>
    <lastmod>${BUILD_DATE}</lastmod>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  writeDistFile('sitemap.xml', sitemapXml);

  // 5. Generate robots.txt
  writeDistFile(
    'robots.txt',
    `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
  );

  // 6. Generate Cloudflare Pages _redirects (17 canonical 308 rules)
  const redirectsTxt = `# Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend)
/privacy-policy                /privacy                         308
/terms-of-service              /terms                           308
/terms-and-conditions          /terms                           308
/tos                           /terms                           308
/cookie-policy                 /cookies                         308
/apa-generator                 /apa-citation-generator          308
/mla-generator                 /mla-citation-generator          308
/in-text-citation-checker      /citation-checker                308
/mla-works-cited-checker       /mla-citation-checker            308
/apa-reference-checker         /apa-citation-checker            308
/hanging-indent                /apa-hanging-indent-generator    308
/alphabetizer                  /apa-citation-alphabetizer       308
/ai-disclosure                 /ai-disclosure-generator         308
/mla-heading                   /mla-format-heading              308
/mla-header                    /mla-format-header               308
/mla-format-heading-generator  /mla-format-heading              308
/mla-9-paper-template          /mla-format-template-google-docs 308
/apa-7-title-page-template     /apa-title-page-template         308
/apa-title-page                /apa-title-page-template         308
/apa-heading                   /apa-format-heading              308
/apa-header                    /apa-format-header               308
/mla-in-text                    /mla-in-text-citation            308
/in-text-citation-mla           /mla-in-text-citation            308
/mla-in-text-citations          /mla-in-text-citation            308
/works-cited                    /works-cited-format              308
/mla-works-cited                /works-cited-format              308
/mla-works-cited-format         /works-cited-format              308
`;
  writeDistFile('_redirects', redirectsTxt);

  // 7. Generate Cloudflare Pages _headers
  const headersTxt = `# Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend)
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://findly.tools https://www.google-analytics.com https://www.googletagmanager.com; font-src 'self'; connect-src 'self' https://api.crossref.org https://api.openalex.org https://www.googleapis.com https://cloudflareinsights.com https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com https://stats.g.doubleclick.net https://www.googletagmanager.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;
  writeDistFile('_headers', headersTxt);

  const elapsedMs = (performance.now() - t0).toFixed(1);
  console.log(
    `[Made by Gemini] Built ${ROUTES_MATRIX.routes.length} canonical routes + 404.html + ${indexableRoutes.length}-URL sitemap.xml + ${jsFiles.length} JS modules in ${elapsedMs}ms -> dist/`
  );
}

build();
