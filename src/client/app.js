/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Unified Client-Side Interactive Studio Workbench Controller (SK-1 .. SK-6).
 *
 * CSP & Privacy Guarantees:
 * - Zero external scripts or CDNs (`script-src 'self'`).
 * - Zero manuscript uploads: all auditing, .docx reading/writing, BibTeX/RIS parsing, and media URL parsing run in RAM.
 * - Network calls fire strictly on explicit user opt-in clicks for DOI/ISBN/Crossref/OpenAlex lookups.
 */

import { LIMITS, countWords } from './limits.js';
import {
  readDocxFile,
  splitManuscriptParagraphs,
  downloadDocx,
  downloadMlaPaperDocx,
  downloadApaPaperDocx,
  extractPrimarySurname,
  formatMlaDate,
  formatApaDate,
  formatApaRunningHead
} from './docx-io.js';
import {
  AI_PROVIDERS,
  escapeHtml,
  renderCitationHtml,
  stripItalicMarkers,
  truncateWords,
  parseYouTubeUrlLocal,
  parseTikTokUrlLocal,
  parseRedditUrlLocal,
  formatCitationItem,
  generateAiDisclosure,
  mergeWrappedBibliographyLines,
  alphabetizeCitations,
  copyRichCitations,
  buildMlaInTextCitation
} from './citation-engine.js';
import {
  SAMPLE_PAPERS,
  parseBibliographyEntries,
  runCitationAudit
} from './audit-engine.js';
import {
  parseBibtexBatch,
  parseRisBatch,
  extractDoisFromDirtyText
} from './batch-engine.js';
import {
  resolveDoiMetadata,
  smartLookupIdentifier,
  verifySingleReference,
  verifyReferenceBatch
} from './registry-verifier.js';
import {
  initWorkingListUi,
  addWorkingListItem,
  addWorkingListBatch,
  loadWorkingListState,
  getFormattedWorkingListEntries,
  showToast
} from './working-list.js';

const SVG_ICONS = {
  check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
  xCircle: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>',
  alert: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
  info: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>',
  retry: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>'
};

/**
 * Zero-PII aggregate tool telemetry for GA4 / GTM.
 * Strictly sends event name + non-identifying metadata (style, counts, file_type); never essay text or filenames.
 */
function trackToolEvent(eventName, params = {}) {
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params);
    } else if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: eventName, ...params });
    }
  } catch {
    // Non-blocking telemetry
  }
}

function renderPaperPreviewHtml(entries, style) {
  const isMla = style === 'mla9';
  const headingClass = isMla ? 'cc-paper-heading cc-paper-heading--mla' : 'cc-paper-heading cc-paper-heading--apa';
  const headingText = isMla ? 'Works Cited' : 'References';

  if (!entries || entries.length === 0) {
    return `<div class="cc-paper-preview">
      <p class="${headingClass}">${headingText}</p>
      <p class="cc-helper-note" style="text-align:center;font-family:var(--cc-font-sans);margin-top:12px;">
        Add or paste references on the left to preview your 0.5&quot; hanging-indent ${headingText} page.
      </p>
    </div>`;
  }

  const rows = entries
    .map((entry) => `<p class="cc-hanging-entry">${renderCitationHtml(entry)}</p>`)
    .join('\n');

  return `<div class="cc-paper-preview">
    <p class="${headingClass}">${headingText}</p>
    ${rows}
  </div>`;
}

function renderRegistryCardHtml(row, rowIdx) {
  if (row.status === 'verified') {
    const reg = row.registeredWork;
    const regAuthor = reg?.authors?.[0]?.family || reg?.authors?.[0]?.literal || 'Author';
    const regYear = reg?.issued?.year || '';
    const failoverBadge = row.failoverUsed
      ? `<span class="cc-sub-tag">Source: ${escapeHtml(row.provider)}</span>`
      : `<span class="cc-sub-tag">${row.fromCache ? 'Instant Local Cache Hit' : escapeHtml(row.provider || 'Crossref Polite Pool')}</span>`;

    return `<article class="cc-audit-card cc-audit-card--emerald" data-reg-row="${rowIdx}">
      <div class="cc-audit-card-head">
        <span class="cc-status-badge cc-status-badge--emerald">${SVG_ICONS.check} Verified in Crossref/OpenAlex (Metadata Match)</span>
        ${failoverBadge}
      </div>
      <div class="cc-compare-split">
        <div class="cc-compare-col">
          <strong>Cited in Your Bibliography</strong>
          <span style="font-family:var(--cc-font-serif);">${renderCitationHtml(row.citedRaw)}</span>
        </div>
        <div class="cc-compare-col">
          <strong>Registered Catalog Record</strong>
          <span>${escapeHtml(regAuthor)} (${escapeHtml(regYear)}) &middot; &ldquo;${escapeHtml(reg?.title || '')}&rdquo;${reg?.containerTitle ? ` &middot; <em>${escapeHtml(reg.containerTitle)}</em>` : ''}${reg?.doi ? ` &middot; <a href="https://doi.org/${encodeURIComponent(reg.doi)}" target="_blank" rel="noopener noreferrer">https://doi.org/${escapeHtml(reg.doi)}</a>` : ''}</span>
        </div>
      </div>
    </article>`;
  }

  if (row.status === 'mismatch') {
    const reg = row.registeredWork;
    const regSummary = reg
      ? `${escapeHtml(reg.authors?.[0]?.family || 'Unknown')} (${escapeHtml(reg.issued?.year || 'n.d.')}) — &ldquo;${escapeHtml(reg.title)}&rdquo;${reg.containerTitle ? ` (<em>${escapeHtml(reg.containerTitle)}</em>)` : ''}`
      : escapeHtml(row.note || 'Cited DOI did not resolve to an active Crossref or OpenAlex record.');

    return `<article class="cc-audit-card cc-audit-card--crimson" data-reg-row="${rowIdx}">
      <div class="cc-audit-card-head">
        <span class="cc-status-badge cc-status-badge--crimson">${SVG_ICONS.xCircle} DOI Mismatch Warning — Cited details differ from the Crossref/OpenAlex record. Verify source manually.</span>
      </div>
      <div class="cc-compare-split">
        <div class="cc-compare-col">
          <strong>Cited in Your Draft</strong>
          <span style="font-family:var(--cc-font-serif);">${renderCitationHtml(row.citedRaw)}</span>
        </div>
        <div class="cc-compare-col">
          <strong>Registered Metadata for ${escapeHtml(row.citedDoi || 'DOI')}</strong>
          <span>${regSummary}</span>
        </div>
      </div>
      <p class="cc-helper-note">The cited DOI resolves to a different paper title, author, or year in Crossref/OpenAlex—a common sign of AI-hallucinated references or a neighbor-DOI copy typo.</p>
    </article>`;
  }

  if (row.status === 'unavailable') {
    return `<article class="cc-audit-card cc-audit-card--amber" data-reg-row="${rowIdx}">
      <div class="cc-audit-card-head">
        <span class="cc-status-badge cc-status-badge--amber">${SVG_ICONS.alert} Lookup Unavailable / Rate Limited</span>
        <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-retry-reg-idx="${rowIdx}">
          ${SVG_ICONS.retry} <span>Retry Row</span>
        </button>
      </div>
      <div class="cc-snippet-box cc-snippet-box--serif">${renderCitationHtml(row.citedRaw)}</div>
      <p class="cc-helper-note">Request timed out (8s) or encountered temporary campus network rate limiting (HTTP 429). Click Retry Row after 15 seconds or edit manually below:</p>
      <div class="cc-manual-fallback-form">
        <div>
          <label class="cc-label">Pre-Filled DOI / Identifier</label>
          <input class="cc-input" type="text" value="${escapeHtml(row.citedDoi || '')}" placeholder="10.xxxx/...">
        </div>
        <div>
          <label class="cc-label">Manual Verification Entry</label>
          <input class="cc-input" type="text" value="${escapeHtml(stripItalicMarkers(row.citedRaw))}">
        </div>
      </div>
    </article>`;
  }

  // Neutral non-accusatory `not_indexed`
  return `<article class="cc-audit-card cc-audit-card--slate" data-reg-row="${rowIdx}">
    <div class="cc-audit-card-head">
      <span class="cc-status-badge cc-status-badge--slate">${SVG_ICONS.info} Not indexed in academic DOI registries — verify source manually</span>
      <span class="cc-sub-tag">Non-DOI / Unindexed Source</span>
    </div>
    <div class="cc-snippet-box cc-snippet-box--serif">${renderCitationHtml(row.citedRaw)}</div>
    <p class="cc-helper-note">Normal for websites, news articles, books without DOIs, government reports, social media, and AI chats. Absence from Crossref/OpenAlex does not mean a source is invalid.</p>
  </article>`;
}

/* ==========================================================================
   1. SK-1 Controller: Full Manuscript Bidirectional Checker (/, /citation-checker, /apa-citation-checker, /mla-citation-checker)
   ========================================================================== */
function initSk1Checker(mainEl) {
  const defaultStyleAttr = mainEl.getAttribute('data-default-style') || 'apa7';
  let activeStyle = defaultStyleAttr === 'mla9' ? 'mla9' : 'apa7';
  let activeFilter = 'all';
  let activeRightView = 'audit'; // 'audit' | 'paper' | 'registry'
  let loadedDocxParagraphs = null;
  let lastAuditReport = null;
  let lastRegistryRows = [];
  let activeVerifyAbort = null;
  const manualReviewDecisions = new Map(); // id -> 'confirmed' | 'flagged'

  const grid = document.getElementById('cc-workbench-grid');
  const styleApaBtn = document.getElementById('cc-style-apa');
  const styleMlaBtn = document.getElementById('cc-style-mla');
  const bodyInput = document.getElementById('cc-body-input');
  const refInput = document.getElementById('cc-ref-input');
  const refLabel = document.getElementById('cc-ref-label');
  const wordCounter = document.getElementById('cc-word-counter');
  const refCounter = document.getElementById('cc-ref-counter');
  const docxFileInput = document.getElementById('cc-docx-file');
  const dropzone = document.getElementById('cc-docx-dropzone');
  const docxMetaNote = document.getElementById('cc-docx-meta-note');
  const splitBox = document.getElementById('cc-split-box');
  const splitSlider = document.getElementById('cc-split-slider');
  const splitStatus = document.getElementById('cc-split-status');
  const autoSplitBtn = document.getElementById('cc-auto-split-btn');
  const guardrailBox = document.getElementById('cc-checker-guardrail');
  const runAuditBtn = document.getElementById('cc-run-audit-btn');
  const loadSampleBtn = document.getElementById('cc-load-sample-btn');
  const loadSampleApaBtn = document.getElementById('cc-load-sample-apa');
  const loadSampleMlaBtn = document.getElementById('cc-load-sample-mla');
  const toggleRefsBtn = document.getElementById('cc-toggle-refs-btn');
  const refDrawer = document.getElementById('cc-ref-drawer');
  const clearDraftBtn = document.getElementById('cc-clear-draft-btn');
  const exportPreviewBtn = document.getElementById('cc-export-preview-btn');
  const resultsContainer = document.getElementById('cc-checker-output');
  const privacyPill = document.getElementById('cc-active-privacy-pill');

  // Homepage Suite Mode Tabs (`Check Paper Citations` | `Quick Cite` | `Batch Convert & .docx`)
  const suiteModeTabs = document.querySelectorAll('[data-suite-mode]');
  const quickCiteDrawerInline = document.getElementById('cc-suite-quickcite-panel');
  const checkerPaneWrap = document.getElementById('cc-suite-checker-panel');

  suiteModeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const mode = tab.getAttribute('data-suite-mode');
      suiteModeTabs.forEach((t) => t.setAttribute('aria-selected', t === tab ? 'true' : 'false'));
      if (mode === 'quickcite' && quickCiteDrawerInline && checkerPaneWrap) {
        checkerPaneWrap.hidden = true;
        quickCiteDrawerInline.hidden = false;
      } else {
        if (quickCiteDrawerInline) quickCiteDrawerInline.hidden = true;
        if (checkerPaneWrap) checkerPaneWrap.hidden = false;
        if (mode === 'batch') {
          activeRightView = 'paper';
          executeAudit(false);
          setMobilePane('paper');
        } else {
          activeRightView = 'audit';
          renderCheckerRightPane();
        }
      }
    });
  });

  if (quickCiteDrawerInline) {
    initInlineQuickCite(quickCiteDrawerInline);
  }

  function setMobilePane(pane) {
    if (!grid) return;
    grid.setAttribute('data-mobile-pane', pane);
    document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
      btn.setAttribute('aria-selected', btn.getAttribute('data-mobile-tab') === pane ? 'true' : 'false');
    });
  }

  document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-mobile-tab');
      if (target === 'paper') {
        activeRightView = 'paper';
      } else if (target === 'results' && activeRightView === 'paper') {
        activeRightView = 'audit';
      }
      renderCheckerRightPane();
      setMobilePane(target);
    });
  });

  function updateCountersAndGuardrails() {
    const wc = countWords(bodyInput?.value || '');
    const rc = mergeWrappedBibliographyLines(refInput?.value || '').length;
    if (wordCounter) wordCounter.textContent = `${wc.toLocaleString('en-US')} / 20,000 words`;
    if (refCounter) refCounter.textContent = `${rc} / 200 entries`;
    if (clearDraftBtn) {
      clearDraftBtn.hidden = !((bodyInput?.value || '').trim() || (refInput?.value || '').trim());
    }

    if (!guardrailBox) return;
    if (wc > LIMITS.maxAuditWords) {
      guardrailBox.hidden = false;
      guardrailBox.className = 'cc-guardrail-notice';
      guardrailBox.innerHTML = `${SVG_ICONS.alert}<div>To keep browser-local auditing fast and prevent tab memory crashes, each check supports up to <strong>20,000 words</strong> (your text has ${wc.toLocaleString('en-US')} words). <strong>Quick workaround:</strong> Paste 1–2 chapters of body text at a time alongside your full References / Works Cited list.</div>`;
    } else if (rc > LIMITS.maxAuditRefs) {
      guardrailBox.hidden = false;
      guardrailBox.className = 'cc-guardrail-notice';
      guardrailBox.innerHTML = `${SVG_ICONS.alert}<div>Each local run supports up to <strong>200 reference entries</strong> (detected ${rc}). For book-length bibliographies, split entries into batches of up to 200, then merge the exported .docx sections.</div>`;
    } else if (wc >= LIMITS.softAuditWords) {
      guardrailBox.hidden = false;
      guardrailBox.className = 'cc-guardrail-notice cc-guardrail-notice--soft';
      guardrailBox.innerHTML = `${SVG_ICONS.info}<div>Large draft detected (${wc.toLocaleString('en-US')} words) — browser-local audit may take 2–3 seconds.</div>`;
    } else if (rc >= LIMITS.softAuditRefs) {
      guardrailBox.hidden = false;
      guardrailBox.className = 'cc-guardrail-notice cc-guardrail-notice--soft';
      guardrailBox.innerHTML = `${SVG_ICONS.info}<div>Large bibliography detected (${rc} entries) — running surname tolerance checks in local memory.</div>`;
    } else {
      guardrailBox.hidden = true;
    }
  }

  function applyStyleSelection(nextStyle, rerunIfPopulated = true) {
    activeStyle = nextStyle === 'mla9' ? 'mla9' : 'apa7';
    styleApaBtn?.setAttribute('aria-pressed', activeStyle === 'apa7' ? 'true' : 'false');
    styleMlaBtn?.setAttribute('aria-pressed', activeStyle === 'mla9' ? 'true' : 'false');
    if (refLabel) {
      refLabel.textContent = activeStyle === 'mla9' ? '2. MLA 9th Works Cited List' : '2. APA 7th References List';
    }
    if (rerunIfPopulated && ((bodyInput?.value || '').trim() || (refInput?.value || '').trim())) {
      executeAudit(false);
    } else {
      renderCheckerRightPane();
    }
  }

  styleApaBtn?.addEventListener('click', () => applyStyleSelection('apa7'));
  styleMlaBtn?.addEventListener('click', () => applyStyleSelection('mla9'));

  bodyInput?.addEventListener('input', updateCountersAndGuardrails);
  refInput?.addEventListener('input', updateCountersAndGuardrails);

  autoSplitBtn?.addEventListener('click', () => {
    const raw = (bodyInput?.value || '').trim();
    if (!raw) {
      showToast('Paste your full paper into Box 1 first to auto-split the bibliography.');
      return;
    }
    const paras = raw.split(/\n\s*\n+/).map((p) => ({ plain: stripItalicMarkers(p).trim(), formatted: p.trim() }));
    const split = splitManuscriptParagraphs(paras);
    if (split.splitIndex >= 0 && split.referencesText) {
      bodyInput.value = split.bodyText;
      refInput.value = split.referencesText;
      if (split.detectedStyleHint) applyStyleSelection(split.detectedStyleHint, false);
      updateCountersAndGuardrails();
      executeAudit(true);
      showToast(`Detected "${split.detectedHeading}" heading and split bibliography cleanly.`);
    } else {
      showToast('No standalone "References" or "Works Cited" heading found — paste your bibliography into Box 2.');
    }
  });

  async function handleFileSelection(file) {
    if (!file) return;
    if (file.size > LIMITS.maxDocxBytes) {
      if (guardrailBox) {
        guardrailBox.hidden = false;
        guardrailBox.className = 'cc-guardrail-notice';
        guardrailBox.innerHTML = `${SVG_ICONS.alert}<div>This file is larger than the <strong>10 MB</strong> browser-local safety limit (often caused by high-resolution images embedded in Word). Copy and paste your text directly into the boxes below—no file upload needed.</div>`;
      }
      return;
    }

    try {
      if (file.name.toLowerCase().endsWith('.txt')) {
        const txt = await file.text();
        const paras = txt.split(/\n\s*\n+/).map((p) => ({ plain: p.trim(), formatted: p.trim() })).filter((p) => p.plain);
        loadedDocxParagraphs = paras;
        const split = splitManuscriptParagraphs(paras);
        bodyInput.value = split.bodyText;
        refInput.value = split.referencesText;
        trackToolEvent('cc_docx_upload', { file_type: 'txt', style: activeStyle });
        updateCountersAndGuardrails();
        executeAudit(true);
        return;
      }

      const parsed = await readDocxFile(file);
      trackToolEvent('cc_docx_upload', { file_type: 'docx', style: activeStyle });
      loadedDocxParagraphs = parsed.paragraphs;
      bodyInput.value = parsed.bodyText;
      refInput.value = parsed.referencesText;

      if (parsed.detectedStyleHint && defaultStyleAttr === 'dual') {
        applyStyleSelection(parsed.detectedStyleHint, false);
      }
      if (docxMetaNote) {
        const mediaNote = parsed.skippedMediaCount > 0 ? ` · Skipped ${parsed.skippedMediaCount} image(s)` : '';
        const splitNote = parsed.detectedHeading ? ` · Split at "${parsed.detectedHeading}"` : '';
        docxMetaNote.hidden = false;
        docxMetaNote.textContent = `Parsed "${file.name}" locally (${parsed.paragraphs.length} paragraphs${mediaNote}${splitNote}).`;
      }
      if (refDrawer && parsed.referencesText) {
        refDrawer.hidden = false;
        if (toggleRefsBtn) toggleRefsBtn.textContent = 'Hide References box';
      }

      if (splitBox && splitSlider && parsed.paragraphs.length > 2) {
        splitBox.hidden = false;
        splitSlider.min = '1';
        splitSlider.max = String(parsed.paragraphs.length - 1);
        splitSlider.value = String(parsed.splitIndex >= 1 ? parsed.splitIndex : Math.max(1, parsed.paragraphs.length - 4));
        if (splitStatus) {
          const idx = parseInt(splitSlider.value, 10);
          splitStatus.textContent = `Split at paragraph #${idx + 1}: "${parsed.paragraphs[idx]?.plain.slice(0, 48) || ''}..."`;
        }
      }

      updateCountersAndGuardrails();
      executeAudit(true);
    } catch (err) {
      if (guardrailBox) {
        guardrailBox.hidden = false;
        guardrailBox.className = 'cc-guardrail-notice';
        guardrailBox.innerHTML = `${SVG_ICONS.alert}<div>${escapeHtml(err.message || 'Could not parse local .docx file.')}</div>`;
      }
    }
  }

  docxFileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelection(file);
  });

  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('is-dragover');
    });
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) handleFileSelection(file);
    });
  }

  splitSlider?.addEventListener('input', () => {
    if (!loadedDocxParagraphs) return;
    const idx = parseInt(splitSlider.value, 10);
    const resplit = splitManuscriptParagraphs(loadedDocxParagraphs, idx);
    bodyInput.value = resplit.bodyText;
    refInput.value = resplit.referencesText;
    if (splitStatus) {
      splitStatus.textContent = `Split at paragraph #${idx + 1}: "${loadedDocxParagraphs[idx]?.plain.slice(0, 48) || ''}..."`;
    }
    updateCountersAndGuardrails();
    executeAudit(false);
  });

  function executeAudit(switchMobileToResults = true) {
    manualReviewDecisions.clear();
    if (privacyPill) {
      if (privacyPill.classList.contains('cc-card-privacy')) {
        privacyPill.textContent = 'Privacy Guarantee · 100% browser-local RAM · 0 bytes uploaded';
      } else {
        privacyPill.className = 'cc-trust-pill';
        privacyPill.textContent = '100% Browser-Local Check — 0 bytes of your essay text or .docx file ever leave your device.';
      }
    }
    lastAuditReport = runCitationAudit({
      bodyText: bodyInput?.value || '',
      referencesText: refInput?.value || '',
      style: activeStyle
    });
    trackToolEvent('cc_audit_run', { style: activeStyle });
    if (activeRightView === 'registry') activeRightView = 'audit';
    renderCheckerRightPane();
    const mobileTabBtn = document.querySelector('[data-mobile-tab="results"]');
    if (mobileTabBtn && lastAuditReport) {
      const issueTotal =
        lastAuditReport.orphanInText.length +
        lastAuditReport.uncitedReferences.length +
        lastAuditReport.needsReview.length +
        lastAuditReport.formatWarnings.length;
      mobileTabBtn.textContent = `2. Audit Report (${issueTotal})`;
    }
    if (switchMobileToResults) setMobilePane('results');
  }

  toggleRefsBtn?.addEventListener('click', () => {
    if (!refDrawer) return;
    refDrawer.hidden = !refDrawer.hidden;
    toggleRefsBtn.textContent = refDrawer.hidden ? '+ Separate References box' : 'Hide References box';
    if (!refDrawer.hidden) refInput?.focus();
  });

  function loadSampleByStyle(targetStyle) {
    applyStyleSelection(targetStyle, false);
    const sample = targetStyle === 'mla9' ? SAMPLE_PAPERS.mla9 : SAMPLE_PAPERS.apa7;
    if (bodyInput) bodyInput.value = sample.bodyText;
    if (refInput) refInput.value = sample.referencesText;
    if (refDrawer) {
      refDrawer.hidden = false;
      if (toggleRefsBtn) toggleRefsBtn.textContent = 'Hide References box';
    }
    updateCountersAndGuardrails();
    activeRightView = 'audit';
    activeFilter = 'all';
    executeAudit(true);
    resultsContainer?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    showToast(`Loaded ${targetStyle === 'mla9' ? 'MLA 9th' : 'APA 7th'} sample manuscript.`);
  }

  runAuditBtn?.addEventListener('click', () => {
    const rawBody = (bodyInput?.value || '').trim();
    const rawRef = (refInput?.value || '').trim();
    if (!rawBody && !rawRef) {
      showToast('Paste your paper, upload a .docx file, or click an Example pill first.');
      bodyInput?.focus();
      return;
    }
    // Smart auto-split: if user pasted a full manuscript into the single box, separate References/Works Cited automatically
    if (rawBody && !rawRef) {
      const paras = rawBody.split(/\n\s*\n+/).map((p) => ({ plain: stripItalicMarkers(p).trim(), formatted: p.trim() }));
      const split = splitManuscriptParagraphs(paras);
      if (split.splitIndex >= 0 && split.referencesText) {
        bodyInput.value = split.bodyText;
        refInput.value = split.referencesText;
        if (split.detectedStyleHint) applyStyleSelection(split.detectedStyleHint, false);
        if (refDrawer) {
          refDrawer.hidden = false;
          if (toggleRefsBtn) toggleRefsBtn.textContent = 'Hide References box';
        }
        updateCountersAndGuardrails();
      }
    }
    executeAudit(true);
    resultsContainer?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  exportPreviewBtn?.addEventListener('click', () => {
    const hasRefs = Boolean((refInput?.value || '').trim());
    if (!hasRefs) {
      showToast('Upload a .docx file, paste your References list, or click an Example pill first.');
      refInput?.focus();
      return;
    }
    activeRightView = 'paper';
    renderCheckerRightPane();
    resultsContainer?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  clearDraftBtn?.addEventListener('click', () => {
    if (bodyInput) bodyInput.value = '';
    if (refInput) refInput.value = '';
    loadedDocxParagraphs = null;
    lastAuditReport = null;
    lastRegistryRows = [];
    manualReviewDecisions.clear();
    activeRightView = 'audit';
    activeFilter = 'all';
    if (splitBox) splitBox.hidden = true;
    if (refDrawer) refDrawer.hidden = true;
    if (toggleRefsBtn) toggleRefsBtn.textContent = '+ Separate References box';
    if (docxFileInput) docxFileInput.value = '';
    if (docxMetaNote) {
      docxMetaNote.hidden = true;
      docxMetaNote.textContent = '';
    }
    updateCountersAndGuardrails();
    renderCheckerRightPane();
    showToast('Draft cleared.');
  });

  loadSampleBtn?.addEventListener('click', () => loadSampleByStyle(activeStyle));
  loadSampleApaBtn?.addEventListener('click', () => loadSampleByStyle('apa7'));
  loadSampleMlaBtn?.addEventListener('click', () => loadSampleByStyle('mla9'));

  async function runOptInRegistryVerify() {
    const rawRefs = (refInput?.value || '').trim();
    if (!rawRefs) {
      showToast('Paste your References or Works Cited entries first before verifying against Crossref.');
      return;
    }
    if (activeVerifyAbort) activeVerifyAbort.abort();
    activeVerifyAbort = new AbortController();
    activeRightView = 'registry';

    if (privacyPill) {
      privacyPill.className = 'cc-trust-pill cc-trust-pill--optin';
      privacyPill.textContent =
        'Opt-In Registry Lookup Only — sends ONLY extracted DOIs or title strings (never your essay body) directly to Crossref & OpenAlex.';
    }

    const lines = mergeWrappedBibliographyLines(rawRefs);
    const total = Math.min(lines.length, LIMITS.maxApiBatch);
    trackToolEvent('cc_doi_verify', { style: activeStyle, entry_count: total });
    resultsContainer.hidden = false;
    resultsContainer.innerHTML = `<div class="cc-queue-card">
      <div class="cc-queue-top">
        <span id="cc-reg-progress-label">Checking 0 / ${total} &middot; Local 7-day Cache Hit (0 instant)</span>
        <span>Polite Queue: DOI &le;3&times;220ms &middot; Title &le;2&times;380ms</span>
      </div>
      <div class="cc-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="0">
        <div class="cc-progress-fill" id="cc-reg-progress-fill" style="width:4%;"></div>
      </div>
    </div>`;

    try {
      const batch = await verifyReferenceBatch(lines, {
        style: activeStyle,
        signal: activeVerifyAbort.signal,
        onProgress({ completed, total: tot, cacheHits }) {
          const lbl = document.getElementById('cc-reg-progress-label');
          const fill = document.getElementById('cc-reg-progress-fill');
          if (lbl) lbl.textContent = `Checking ${completed} / ${tot} · Local 7-day Cache Hit (${cacheHits} instant)`;
          if (fill) fill.style.width = `${Math.round((completed / Math.max(1, tot)) * 100)}%`;
        }
      });
      lastRegistryRows = batch.results;
      renderRegistryView(batch);
    } catch (err) {
      if (err.name !== 'AbortError') {
        showToast('Registry lookup interrupted — you can retry individual rows anytime.');
      }
    }
  }

  function renderRegistryView(batchInfo) {
    const rows = lastRegistryRows;
    const capBanner = batchInfo?.wasCapped
      ? `<div class="cc-guardrail-notice cc-guardrail-notice--soft" style="margin-bottom:12px;">${SVG_ICONS.info}<div>To respect public Crossref and OpenAlex rate limits for everyone on shared campus networks, batch verification processes up to <strong>50 references per run</strong>. Your first 50 items were checked—run remaining items in a second batch.</div></div>`
      : '';
    const rateBanner = batchInfo?.sawRateLimit
      ? `<div class="cc-guardrail-notice" style="margin-bottom:12px;">${SVG_ICONS.alert}<div>Public registry lookup is temporarily rate-limited on your network (HTTP 429). Cached and completed results are preserved—wait 15 seconds and click <strong>Retry Row</strong>, or edit the pre-filled citation fields manually.</div></div>`
      : '';

    resultsContainer.innerHTML = `
      <div class="cc-output-header" style="margin-bottom:12px;">
        <strong>Crossref + OpenAlex Registry Check (${rows.length} checked &middot; ${batchInfo?.cacheHits || 0} cache hits)</strong>
        <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-view-switch="audit">Back to In-Text Audit</button>
      </div>
      ${capBanner}
      ${rateBanner}
      <div class="cc-card-stack">
        ${rows.map((r, i) => renderRegistryCardHtml(r, i)).join('')}
      </div>
    `;
  }

  function renderCheckerRightPane() {
    if (!resultsContainer) return;
    const bodyVal = (bodyInput?.value || '').trim();
    const refVal = (refInput?.value || '').trim();

    if (activeRightView === 'paper') {
      resultsContainer.hidden = false;
      const sorted = alphabetizeCitations(refVal, activeStyle);
      const disambigHtml = sorted.disambiguationNotes.length
        ? `<div class="cc-guardrail-notice cc-guardrail-notice--soft" style="margin-bottom:10px;">${SVG_ICONS.info}<div>${escapeHtml(sorted.disambiguationNotes.join(' '))}</div></div>`
        : '';

      resultsContainer.innerHTML = `
        <div class="cc-paper-toolbar" style="margin-bottom:12px;">
          <span>US Letter Preview &middot; Times New Roman 12pt &middot; Double-Spaced &middot; True 0.5&quot; Hanging Indent</span>
          <div class="cc-btn-row">
            <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-view-switch="audit">Back to Audit Cards</button>
            <button type="button" class="cc-btn cc-btn--primary cc-btn--compact" data-paper-export-docx="true">Export .docx</button>
            <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-paper-copy="true">Copy Rich Text</button>
            <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-paper-save-wl="true">+ Working List</button>
          </div>
        </div>
        ${disambigHtml}
        ${renderPaperPreviewHtml(sorted.entries, activeStyle)}
      `;
      return;
    }

    if (!lastAuditReport && !bodyVal && !refVal) {
      resultsContainer.hidden = true;
      resultsContainer.innerHTML = '';
      return;
    }

    resultsContainer.hidden = false;

    const report = lastAuditReport || runCitationAudit({ bodyText: bodyVal, referencesText: refVal, style: activeStyle });
    lastAuditReport = report;

    if (report.blockedByHardCap) {
      resultsContainer.innerHTML = `<div class="cc-guardrail-notice">${SVG_ICONS.alert}<div>Draft exceeds single-run local memory safety limits (20,000 words / 200 references). Split body text into 1–2 chapters per check.</div></div>`;
      return;
    }

    // Tally interactive manual review overrides
    let confirmedDelta = 0;
    let flaggedDelta = 0;
    report.needsReview.forEach((nr) => {
      const dec = manualReviewDecisions.get(nr.id);
      if (dec === 'confirmed') confirmedDelta++;
      else if (dec === 'flagged') flaggedDelta++;
    });

    const matchedCount = report.matchedPairs.length + confirmedDelta;
    const missingCount = report.orphanInText.length + report.uncitedReferences.length + flaggedDelta;
    const pendingReviewCount = Math.max(0, report.needsReview.length - confirmedDelta - flaggedDelta);
    const formatCount = report.formatWarnings.length;

    const cards = [];

    // 1. Missing (Orphan In-Text & Uncited References)
    if (activeFilter === 'all' || activeFilter === 'missing') {
      report.orphanInText.forEach((orph) => {
        cards.push(`<article class="cc-audit-card cc-audit-card--crimson">
          <div class="cc-audit-card-head">
            <span class="cc-status-badge cc-status-badge--crimson">${SVG_ICONS.xCircle} Action Needed: Missing</span>
            <span class="cc-sub-tag">Orphan In-Text Citation (Missing from List)</span>
          </div>
          <div class="cc-snippet-box"><strong>Paragraph ${orph.paragraph}:</strong> &ldquo;${escapeHtml(orph.sentence)}&rdquo;</div>
          <p class="cc-helper-note">${escapeHtml(orph.reason)}</p>
        </article>`);
      });

      report.uncitedReferences.forEach((unc) => {
        const subNote = unc.hasNeedsReviewCandidate
          ? 'Has a possible ambiguous match in Needs Review below — confirm or remove leftover entry.'
          : 'Listed in your bibliography, but never cited in the body paragraphs.';
        cards.push(`<article class="cc-audit-card cc-audit-card--crimson">
          <div class="cc-audit-card-head">
            <span class="cc-status-badge cc-status-badge--crimson">${SVG_ICONS.xCircle} Action Needed: Missing</span>
            <span class="cc-sub-tag">Uncited Reference Entry (Never Cited in Body)</span>
          </div>
          <div class="cc-snippet-box cc-snippet-box--serif">${renderCitationHtml(unc.refEntry)}</div>
          <p class="cc-helper-note">${escapeHtml(subNote)}</p>
        </article>`);
      });
    }

    // 2. Needs Review (Amber — Zero Silent Edits + Confirm Match / Flag as Missing toggles)
    if (activeFilter === 'all' || activeFilter === 'review') {
      report.needsReview.forEach((nr) => {
        const decision = manualReviewDecisions.get(nr.id) || '';
        const feedbackText =
          decision === 'confirmed'
            ? 'Confirmed as intentional match by author (original manuscript text untouched).'
            : decision === 'flagged'
              ? 'Flagged as missing source to fix before submission (original manuscript text untouched).'
              : 'Awaiting your manual confirmation (0 silent edits).';

        cards.push(`<article class="cc-audit-card cc-audit-card--amber" data-nr-id="${nr.id}">
          <div class="cc-audit-card-head">
            <span class="cc-status-badge cc-status-badge--amber">${SVG_ICONS.alert} Needs Review — Possible match found; confirm manually</span>
            <span class="cc-sub-tag">${escapeHtml(nr.subTag)}</span>
          </div>
          <div class="cc-snippet-box"><strong>Highlighted Sentence (Paragraph ${nr.paragraph}):</strong> &ldquo;${nr.highlightedHtml}&rdquo;</div>
          ${nr.candidateRef ? `<div class="cc-snippet-box cc-snippet-box--serif"><strong>Closest Bibliography Candidate:</strong> ${renderCitationHtml(nr.candidateRef)}</div>` : ''}
          <p class="cc-helper-note">${escapeHtml(nr.reason)}</p>
          <div class="cc-review-actions">
            <button type="button" class="cc-toggle-btn cc-toggle-btn--confirm" data-nr-action="confirm" data-nr-target="${nr.id}" aria-pressed="${decision === 'confirmed' ? 'true' : 'false'}">
              ${SVG_ICONS.check} Confirm Match
            </button>
            <button type="button" class="cc-toggle-btn cc-toggle-btn--flag" data-nr-action="flag" data-nr-target="${nr.id}" aria-pressed="${decision === 'flagged' ? 'true' : 'false'}">
              ${SVG_ICONS.xCircle} Flag as Missing
            </button>
            <span class="cc-helper-note" style="margin:0;">${escapeHtml(feedbackText)}</span>
          </div>
        </article>`);
      });
    }

    // 3. Format Check (Slate)
    if (activeFilter === 'all' || activeFilter === 'format') {
      report.formatWarnings.forEach((fw) => {
        cards.push(`<article class="cc-audit-card cc-audit-card--slate">
          <div class="cc-audit-card-head">
            <span class="cc-status-badge cc-status-badge--slate">${SVG_ICONS.info} Format Check</span>
            <span class="cc-sub-tag">${escapeHtml(fw.subTag)} &middot; ${escapeHtml(fw.location)}</span>
          </div>
          <div class="cc-snippet-box">
            <strong>Detected:</strong> <code>${escapeHtml(fw.original)}</code> &rarr; <strong>Recommended:</strong> <code>${escapeHtml(fw.suggestion)}</code>
          </div>
          <p class="cc-helper-note">${escapeHtml(fw.ruleExplanation)}</p>
        </article>`);
      });
    }

    // 4. Matched Pairs (Emerald)
    if (activeFilter === 'all' || activeFilter === 'matched') {
      report.matchedPairs.forEach((mp) => {
        cards.push(`<article class="cc-audit-card cc-audit-card--emerald">
          <div class="cc-audit-card-head">
            <span class="cc-status-badge cc-status-badge--emerald">${SVG_ICONS.check} Matched</span>
            <span class="cc-sub-tag">Paragraph ${mp.paragraph} &harr; Entry #${mp.refIndex + 1}</span>
          </div>
          <div class="cc-snippet-box cc-snippet-box--serif">
            <code>${escapeHtml(mp.inText)}</code> &harr; ${renderCitationHtml(mp.refEntry)}
          </div>
        </article>`);
      });
    }

    if (cards.length === 0) {
      cards.push(`<div class="cc-audit-card cc-audit-card--emerald">
        <strong>No items in this filter view.</strong> Switch filter tabs above or inspect your 0.5&quot; Hanging-Indent Paper Preview.
      </div>`);
    }

    resultsContainer.innerHTML = `
      <div class="cc-output-header" style="margin-bottom:10px;">
        <strong style="font-size:0.95rem;">Bidirectional Audit Summary (${activeStyle === 'mla9' ? 'MLA 9th' : 'APA 7th'})</strong>
        <div class="cc-btn-row">
          <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-view-switch="paper">
            Preview 0.5&quot; Hanging-Indent Page &amp; .docx
          </button>
        </div>
      </div>

      <div class="cc-summary-strip" style="margin-bottom:10px;">
        <div class="cc-summary-pill cc-summary-pill--emerald">
          <span class="cc-summary-count">${matchedCount}</span>
          <span class="cc-summary-label">Matched</span>
        </div>
        <div class="cc-summary-pill cc-summary-pill--crimson">
          <span class="cc-summary-count">${missingCount}</span>
          <span class="cc-summary-label">Action Needed: Missing</span>
        </div>
        <div class="cc-summary-pill cc-summary-pill--amber">
          <span class="cc-summary-count">${pendingReviewCount}</span>
          <span class="cc-summary-label">Needs Review</span>
        </div>
        <div class="cc-summary-pill cc-summary-pill--slate">
          <span class="cc-summary-count">${formatCount}</span>
          <span class="cc-summary-label">Format Check</span>
        </div>
      </div>

      <div class="cc-filter-bar" role="group" aria-label="Filter Audit Diagnostic Cards">
        <button type="button" class="cc-filter-chip" data-audit-filter="all" aria-pressed="${activeFilter === 'all'}">All (${cards.length})</button>
        <button type="button" class="cc-filter-chip" data-audit-filter="missing" aria-pressed="${activeFilter === 'missing'}">Missing (${report.orphanInText.length + report.uncitedReferences.length})</button>
        <button type="button" class="cc-filter-chip" data-audit-filter="review" aria-pressed="${activeFilter === 'review'}">Needs Review (${report.needsReview.length})</button>
        <button type="button" class="cc-filter-chip" data-audit-filter="format" aria-pressed="${activeFilter === 'format'}">Format Check (${report.formatWarnings.length})</button>
        <button type="button" class="cc-filter-chip" data-audit-filter="matched" aria-pressed="${activeFilter === 'matched'}">Matched (${report.matchedPairs.length})</button>
      </div>

      <div class="cc-card-stack">
        ${cards.join('')}
      </div>

      <div class="cc-optin-strip" style="margin-top:14px;">
        <div class="cc-optin-copy">
          <strong style="color:var(--cc-brand-hover);">Opt-In Registry Lookup Only:</strong> Clicking &ldquo;Verify DOIs via Crossref&rdquo; sends ONLY extracted DOIs or citation titles (never your essay body) directly from your browser to public Crossref and OpenAlex APIs (max 50/run).
        </div>
        <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-run-optin-verify="true">
          Verify DOIs via Crossref
        </button>
      </div>
    `;
  }

  resultsContainer?.addEventListener('click', async (e) => {
    const sampleTrigger = e.target.closest('[data-empty-load-sample]');
    if (sampleTrigger) {
      loadSampleBtn?.click();
      return;
    }

    const filterBtn = e.target.closest('[data-audit-filter]');
    if (filterBtn) {
      activeFilter = filterBtn.getAttribute('data-audit-filter');
      renderCheckerRightPane();
      return;
    }

    const viewBtn = e.target.closest('[data-view-switch]');
    if (viewBtn) {
      activeRightView = viewBtn.getAttribute('data-view-switch');
      renderCheckerRightPane();
      return;
    }

    const nrBtn = e.target.closest('[data-nr-action]');
    if (nrBtn) {
      const action = nrBtn.getAttribute('data-nr-action');
      const targetId = nrBtn.getAttribute('data-nr-target');
      const current = manualReviewDecisions.get(targetId);
      if (action === 'confirm') {
        manualReviewDecisions.set(targetId, current === 'confirmed' ? '' : 'confirmed');
      } else {
        manualReviewDecisions.set(targetId, current === 'flagged' ? '' : 'flagged');
      }
      renderCheckerRightPane();
      return;
    }

    if (e.target.closest('[data-run-optin-verify]')) {
      runOptInRegistryVerify();
      return;
    }

    const retryBtn = e.target.closest('[data-retry-reg-idx]');
    if (retryBtn) {
      const idx = parseInt(retryBtn.getAttribute('data-retry-reg-idx'), 10);
      const parsed = parseBibliographyEntries(refInput?.value || '', activeStyle);
      if (parsed[idx]) {
        retryBtn.disabled = true;
        retryBtn.textContent = 'Retrying...';
        const updated = await verifySingleReference(parsed[idx]);
        lastRegistryRows[idx] = updated;
        renderRegistryView({ wasCapped: false, cacheHits: 0, sawRateLimit: updated.status === 'unavailable' });
      }
      return;
    }

    if (e.target.closest('[data-paper-export-docx]')) {
      const sorted = alphabetizeCitations(refInput?.value || '', activeStyle);
      if (sorted.entries.length === 0) {
        showToast('Paste or load references first before exporting .docx.');
        return;
      }
      downloadDocx(sorted.entries, { style: activeStyle });
      trackToolEvent('cc_docx_export', { style: activeStyle, entry_count: sorted.entries.length, source: 'checker' });
      showToast(`Downloaded ${sorted.entries.length}-entry ${activeStyle === 'mla9' ? 'Works Cited' : 'References'} .docx with 0.5" hanging indents.`);
      return;
    }

    if (e.target.closest('[data-paper-copy]')) {
      const sorted = alphabetizeCitations(refInput?.value || '', activeStyle);
      if (sorted.entries.length > 0) {
        await copyRichCitations(sorted.entries, activeStyle);
        showToast('Copied sorted bibliography with 0.5" hanging indent and preserved italics.');
      }
      return;
    }

    if (e.target.closest('[data-paper-save-wl]')) {
      const sorted = alphabetizeCitations(refInput?.value || '', activeStyle);
      if (sorted.entries.length > 0) {
        const res = addWorkingListBatch(sorted.entries);
        showToast(`Added ${res.added} entries to your local Working List.`);
      }
    }
  });

  // Load initial pre-populated sample audit so workbench is immediately rich and inspectable above the fold
  updateCountersAndGuardrails();
  if ((bodyInput?.value || '').trim()) {
    executeAudit(false);
  } else {
    renderCheckerRightPane();
  }
}

function initInlineQuickCite(panelEl) {
  const doiInput = panelEl.querySelector('#cc-qc-lookup');
  const lookupBtn = panelEl.querySelector('#cc-qc-lookup-btn');
  const titleInput = panelEl.querySelector('#cc-qc-title');
  const authorInput = panelEl.querySelector('#cc-qc-author');
  const yearInput = panelEl.querySelector('#cc-qc-year');
  const containerInput = panelEl.querySelector('#cc-qc-container');
  const previewApa = panelEl.querySelector('#cc-qc-out-apa');
  const previewMla = panelEl.querySelector('#cc-qc-out-mla');
  const addBtn = panelEl.querySelector('#cc-qc-add-wl');

  let currentFormatted = null;

  function recompute() {
    currentFormatted = formatCitationItem({
      sourceType: 'journal',
      authors: authorInput?.value || 'Kowalski, T. R.; Mensah, D. A.',
      year: yearInput?.value || '2025',
      title: titleInput?.value || 'Sleep regularity and exam recall among commuter undergraduates',
      containerTitle: containerInput?.value || 'Journal of Campus Learning Research',
      doi: doiInput?.value || ''
    });
    if (previewApa) previewApa.innerHTML = renderCitationHtml(currentFormatted.apa7.reference);
    if (previewMla) previewMla.innerHTML = renderCitationHtml(currentFormatted.mla9.reference);
  }

  [titleInput, authorInput, yearInput, containerInput, doiInput].forEach((el) => {
    el?.addEventListener('input', recompute);
  });

  lookupBtn?.addEventListener('click', async () => {
    const q = (doiInput?.value || '').trim();
    if (!q) {
      showToast('Enter a DOI, ISBN, or paper title to autofill.');
      return;
    }
    lookupBtn.disabled = true;
    lookupBtn.textContent = 'Looking up...';
    try {
      const res = await smartLookupIdentifier(q);
      if (res.ok && res.work) {
        if (titleInput) titleInput.value = res.work.title || '';
        if (authorInput) {
          authorInput.value = (res.work.authors || [])
            .map((a) => (a.literal || (a.given ? `${a.family}, ${a.given}` : a.family)))
            .join('; ');
        }
        if (yearInput) yearInput.value = res.work.issued?.year || '';
        if (containerInput) containerInput.value = res.work.containerTitle || res.work.publisher || '';
        recompute();
        showToast(`Autofilled from ${res.work.provider}${res.fromCache ? ' (7-day cache hit)' : ''}.`);
      } else {
        showToast('Not indexed or rate-limited — complete the fields manually below.');
      }
    } finally {
      lookupBtn.disabled = false;
      lookupBtn.textContent = 'Autofill DOI / ISBN';
    }
  });

  addBtn?.addEventListener('click', () => {
    if (!currentFormatted) recompute();
    const res = addWorkingListItem({
      rawApa7: currentFormatted.apa7.reference,
      rawMla9: currentFormatted.mla9.reference,
      title: titleInput?.value || 'Quick Citation'
    });
    if (res.ok) showToast('Added citation to your local Working Reference List.');
  });

  recompute();
}

/* ==========================================================================
   2. SK-2 Controller: Registry DOI & Hallucination Verifier (/ai-reference-checker)
   ========================================================================== */
function initSk2Verifier() {
  const input = document.getElementById('cc-verify-input');
  const counter = document.getElementById('cc-verify-counter');
  const runBtn = document.getElementById('cc-run-verify-btn');
  const sampleBtn = document.getElementById('cc-verify-sample-btn');
  const stopBtn = document.getElementById('cc-stop-verify-btn');
  const output = document.getElementById('cc-verify-output');

  let abortCtrl = null;
  let lastRows = [];

  function updateCount() {
    const count = mergeWrappedBibliographyLines(input?.value || '').length;
    if (counter) counter.textContent = `${count} / 50 entries per batch`;
  }

  input?.addEventListener('input', updateCount);

  sampleBtn?.addEventListener('click', () => {
    if (!input) return;
    input.value = `Kowalski, T. R., & Mensah, D. A. (2025). Sleep regularity and exam recall among commuter undergraduates. *Journal of Campus Learning Research*, *19*(2), 142–158.

OpenAI. (2026, February 10). *Study schedule outline prompt* [Generative AI chat]. ChatGPT. https://chatgpt.com

"Fall 2026 Undergraduate Academic Calendar." *State University Registrar*, 15 Aug. 2026, https://registrar.stateu.edu/fall-2026.`;
    updateCount();
    showToast('Loaded sample bibliography entries. Click "Verify References Against Crossref" to query live registries.');
  });

  async function executeBatch() {
    const lines = mergeWrappedBibliographyLines(input?.value || '');
    if (lines.length === 0) {
      showToast('Paste 1 to 50 bibliography entries or DOIs first.');
      return;
    }
    if (abortCtrl) abortCtrl.abort();
    abortCtrl = new AbortController();
    if (stopBtn) stopBtn.hidden = false;

    const total = Math.min(lines.length, LIMITS.maxApiBatch);
    output.innerHTML = `<div class="cc-queue-card">
      <div class="cc-queue-top">
        <span id="cc-sk2-prog-text">Checking 0 / ${total} &middot; Local 7-day Cache Hit (0 instant)</span>
        <span>Polite Queue: DOI &le;3&times;220ms &middot; Title &le;2&times;380ms</span>
      </div>
      <div class="cc-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="0">
        <div class="cc-progress-fill" id="cc-sk2-prog-fill" style="width:5%;"></div>
      </div>
    </div>`;

    try {
      const batch = await verifyReferenceBatch(lines, {
        signal: abortCtrl.signal,
        onProgress({ completed, total: tot, cacheHits }) {
          const txt = document.getElementById('cc-sk2-prog-text');
          const fill = document.getElementById('cc-sk2-prog-fill');
          if (txt) txt.textContent = `Checking ${completed} / ${tot} · Local 7-day Cache Hit (${cacheHits} instant)`;
          if (fill) fill.style.width = `${Math.round((completed / Math.max(1, tot)) * 100)}%`;
        }
      });
      lastRows = batch.results;
      renderSk2Results(batch);
    } catch (err) {
      if (err.name === 'AbortError') {
        showToast('Verification queue paused.');
      }
    } finally {
      if (stopBtn) stopBtn.hidden = true;
    }
  }

  function renderSk2Results(batch) {
    const capHtml = batch.wasCapped
      ? `<div class="cc-guardrail-notice cc-guardrail-notice--soft" style="margin-bottom:12px;">${SVG_ICONS.info}<div>To respect public Crossref and OpenAlex rate limits for everyone on shared campus networks, batch verification processes up to <strong>50 references per run</strong>. Your first 50 items were checked—run the remaining items in a second batch.</div></div>`
      : '';
    const rateHtml = batch.sawRateLimit
      ? `<div class="cc-guardrail-notice" style="margin-bottom:12px;">${SVG_ICONS.alert}<div>Public registry lookup is temporarily rate-limited on your network (HTTP 429). Cached and completed results are preserved—wait 15 seconds and click <strong>Retry Row</strong>, or edit the pre-filled citation fields manually.</div></div>`
      : '';

    const vCount = lastRows.filter((r) => r.status === 'verified').length;
    const mCount = lastRows.filter((r) => r.status === 'mismatch').length;
    const nCount = lastRows.filter((r) => r.status === 'not_indexed').length;
    const uCount = lastRows.filter((r) => r.status === 'unavailable').length;

    output.innerHTML = `
      <div class="cc-summary-strip" style="margin-bottom:12px;">
        <div class="cc-summary-pill cc-summary-pill--emerald"><span class="cc-summary-count">${vCount}</span><span class="cc-summary-label">Verified Match</span></div>
        <div class="cc-summary-pill cc-summary-pill--crimson"><span class="cc-summary-count">${mCount}</span><span class="cc-summary-label">DOI Mismatch</span></div>
        <div class="cc-summary-pill cc-summary-pill--slate"><span class="cc-summary-count">${nCount}</span><span class="cc-summary-label">Not Indexed</span></div>
        <div class="cc-summary-pill cc-summary-pill--amber"><span class="cc-summary-count">${uCount}</span><span class="cc-summary-label">Rate Limited</span></div>
      </div>
      <p class="cc-helper-note" style="margin:0 0 12px;">Checked ${lastRows.length} entries (${batch.cacheHits || 0} served from local 7-day metadata cache).</p>
      ${capHtml}
      ${rateHtml}
      <div class="cc-card-stack">
        ${lastRows.map((r, i) => renderRegistryCardHtml(r, i)).join('')}
      </div>
    `;
  }

  runBtn?.addEventListener('click', executeBatch);
  stopBtn?.addEventListener('click', () => abortCtrl?.abort());

  output?.addEventListener('click', async (e) => {
    const retryBtn = e.target.closest('[data-retry-reg-idx]');
    if (!retryBtn) return;
    const idx = parseInt(retryBtn.getAttribute('data-retry-reg-idx'), 10);
    const parsed = parseBibliographyEntries(input?.value || '', 'apa7');
    if (parsed[idx]) {
      retryBtn.disabled = true;
      retryBtn.textContent = 'Retrying...';
      lastRows[idx] = await verifySingleReference(parsed[idx]);
      renderSk2Results({ wasCapped: false, cacheHits: 0, sawRateLimit: lastRows[idx].status === 'unavailable' });
    }
  });

  updateCount();
}

/* ==========================================================================
   3. SK-3 Controller: Generator Hubs, 6 AI Builders & 4 Digital Media Builders (12 Routes)
   ========================================================================== */
function initSk3Generator(mainEl) {
  const defaultStyleAttr = mainEl.getAttribute('data-default-style') || 'apa7';
  const preset = mainEl.getAttribute('data-source-preset') || 'journal';
  let activeStyle = defaultStyleAttr === 'mla9' ? 'mla9' : 'apa7';

  // Determine initial sourceType from route preset
  const presetToSourceType = {
    journal: 'journal',
    website: 'website',
    book: 'book',
    report: 'report',
    ai_unified: 'ai_chat',
    chatgpt: 'ai_chat',
    claude: 'ai_chat',
    gemini: 'ai_chat',
    perplexity: 'ai_chat',
    youtube: 'youtube',
    tiktok: 'tiktok',
    podcast: 'podcast',
    reddit: 'reddit'
  };
  let activeSourceType = presetToSourceType[preset] || 'journal';

  const form = document.getElementById('cc-gen-form');
  const styleApaBtn = document.getElementById('cc-gen-style-apa');
  const styleMlaBtn = document.getElementById('cc-gen-style-mla');
  const lookupInput = document.getElementById('cc-gen-lookup-input');
  const lookupBtn = document.getElementById('cc-gen-lookup-btn');
  const lookupStatus = document.getElementById('cc-gen-lookup-status');

  const outReference = document.getElementById('cc-gen-out-ref');
  const outSecondaryRefBox = document.getElementById('cc-gen-out-secondary-box');
  const outSecondaryRef = document.getElementById('cc-gen-out-secondary-ref');
  const outParen = document.getElementById('cc-gen-out-paren');
  const outNarr = document.getElementById('cc-gen-out-narr');
  const outHeading = document.getElementById('cc-gen-paper-heading');

  const copyMainBtn = document.getElementById('cc-gen-copy-btn');
  const copyParenBtn = document.getElementById('cc-gen-copy-paren');
  const copyNarrBtn = document.getElementById('cc-gen-copy-narr');
  const addWlBtn = document.getElementById('cc-gen-add-wl-btn');
  const exportDocxBtn = document.getElementById('cc-gen-docx-btn');

  let currentItem = null;
  let currentFormatted = null;

  function syncVisibleFieldGroups() {
    document.querySelectorAll('[data-source-tab]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-source-tab') === activeSourceType ? 'true' : 'false');
    });
    document.querySelectorAll('[data-field-for]').forEach((group) => {
      const allowed = group.getAttribute('data-field-for').split(',');
      group.hidden = !allowed.includes(activeSourceType) && !allowed.includes('all');
    });

    // Hide Author field when MLA 9 + AI Chat is active (Strict MLA 9 No-Author Rule!)
    const mlaNoAuthorNote = document.getElementById('cc-mla-noauthor-banner');
    const aiCompanyGroup = document.getElementById('cc-field-ai-company-wrap');
    if (mlaNoAuthorNote) {
      mlaNoAuthorNote.hidden = !(activeSourceType === 'ai_chat' && activeStyle === 'mla9');
    }
    if (aiCompanyGroup) {
      const lbl = aiCompanyGroup.querySelector('label');
      if (lbl) {
        lbl.textContent = activeStyle === 'mla9'
          ? 'Publisher Organization (MLA 9 omits Author slot)'
          : 'Corporate Author (APA 7th Creator Organization)';
      }
    }
  }

  document.querySelectorAll('[data-source-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSourceType = btn.getAttribute('data-source-tab');
      syncVisibleFieldGroups();
      recomputePreview();
    });
  });

  // Claude Preset Mode Pills (`Standard Chat` | `Public Artifact` | `Claude Code`)
  document.querySelectorAll('[data-ai-preset-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-ai-preset-mode]').forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const modeVal = btn.getAttribute('data-ai-preset-mode');
      const aiModeSelect = document.getElementById('cc-f-aimode');
      if (aiModeSelect) aiModeSelect.value = modeVal;
      recomputePreview();
    });
  });

  // AI Provider selector updates Company, Platform, Model, and Default URL automatically
  const aiProviderSelect = document.getElementById('cc-f-aiprovider');
  aiProviderSelect?.addEventListener('change', () => {
    const info = AI_PROVIDERS[aiProviderSelect.value];
    if (info) {
      const compEl = document.getElementById('cc-f-aicompany');
      const platEl = document.getElementById('cc-f-aiplatform');
      const modEl = document.getElementById('cc-f-aimodel');
      const urlEl = document.getElementById('cc-f-url');
      if (compEl) compEl.value = info.company;
      if (platEl) platEl.value = info.platform;
      if (modEl) modEl.value = info.defaultModel;
      if (urlEl && (!urlEl.value || /chatgpt\.com|claude\.ai|gemini\.google|perplexity\.ai|copilot\.microsoft|notebooklm/i.test(urlEl.value))) {
        urlEl.value = info.defaultUrl;
      }
      recomputePreview();
    }
  });

  // Option A Local Media URL Auto-Parsers (ZERO third-party oEmbed requests!)
  const urlField = document.getElementById('cc-f-url');
  const urlParseHelper = document.getElementById('cc-local-url-parsed-badge');
  urlField?.addEventListener('input', () => {
    const val = urlField.value.trim();
    if (activeSourceType === 'youtube' && val) {
      const yt = parseYouTubeUrlLocal(val);
      const tsInput = document.getElementById('cc-f-timestamp');
      if (yt.apaTimestamp && tsInput) tsInput.value = yt.apaTimestamp;
      if (urlParseHelper) {
        urlParseHelper.hidden = !yt.videoId;
        urlParseHelper.textContent = yt.videoId
          ? `Local Regex Parsed: Video ID "${yt.videoId}"${yt.apaTimestamp ? ` · Timestamp ${yt.apaTimestamp} (MLA ${yt.mlaTimestamp})` : ''} · 0 external requests sent.`
          : '';
      }
    } else if (activeSourceType === 'tiktok' && val) {
      const tk = parseTikTokUrlLocal(val);
      const handleInput = document.getElementById('cc-f-handle');
      if (tk.handle && handleInput) handleInput.value = tk.handle;
      if (urlParseHelper) {
        urlParseHelper.hidden = !tk.handle;
        urlParseHelper.textContent = tk.handle
          ? `Local Regex Parsed: Creator handle "${tk.handle}"${tk.videoId ? ` · Video #${tk.videoId}` : ''} · 0 external requests.`
          : '';
      }
    } else if (activeSourceType === 'reddit' && val) {
      const rd = parseRedditUrlLocal(val);
      const titleInput = document.getElementById('cc-f-title');
      if (rd.titleHint && titleInput && !titleInput.dataset.userEdited) {
        titleInput.value = rd.titleHint;
      }
      if (urlParseHelper) {
        urlParseHelper.hidden = !rd.subreddit;
        urlParseHelper.textContent = rd.subreddit
          ? `Local Regex Parsed: Subreddit "${rd.subreddit}"${rd.postId ? ` · Thread ${rd.postId}` : ''} · 0 external requests.`
          : '';
      }
    }
    recomputePreview();
  });

  document.getElementById('cc-f-title')?.addEventListener('input', (e) => {
    e.target.dataset.userEdited = 'true';
  });

  // Live 20-Word Counter & 1-Click Truncate Helper for TikTok & Reddit
  const truncate20Btn = document.getElementById('cc-truncate-20-btn');
  const word20Badge = document.getElementById('cc-20word-counter');

  function update20WordCounter() {
    if (!word20Badge) return;
    const targetInput = activeSourceType === 'tiktok'
      ? document.getElementById('cc-f-caption')
      : document.getElementById('cc-f-title');
    const info = truncateWords(targetInput?.value || '', 20);
    word20Badge.textContent = `${info.wordCount} / 20 words${info.wasTruncated ? ' (auto-truncated to first 20 words in preview)' : ''}`;
  }

  truncate20Btn?.addEventListener('click', () => {
    const targetInput = activeSourceType === 'tiktok'
      ? document.getElementById('cc-f-caption')
      : document.getElementById('cc-f-title');
    if (!targetInput) return;
    const info = truncateWords(targetInput.value, 20);
    targetInput.value = info.truncated;
    recomputePreview();
    showToast('Truncated caption cleanly to the first 20 words per APA 7 social media rules.');
  });

  function readFormItem() {
    const val = (id) => (document.getElementById(id)?.value || '').trim();
    return {
      sourceType: activeSourceType,
      authors: val('cc-f-authors'),
      date: val('cc-f-date'),
      year: val('cc-f-year'),
      title: val('cc-f-title'),
      containerTitle: val('cc-f-container'),
      volume: val('cc-f-volume'),
      issue: val('cc-f-issue'),
      page: val('cc-f-page'),
      publisher: val('cc-f-publisher'),
      edition: val('cc-f-edition'),
      reportNumber: val('cc-f-reportno'),
      doi: val('cc-f-doi'),
      url: val('cc-f-url'),
      locator: val('cc-f-locator'),
      // AI specific
      aiProvider: val('cc-f-aiprovider') || (preset in AI_PROVIDERS ? preset : 'chatgpt'),
      company: val('cc-f-aicompany'),
      platform: val('cc-f-aiplatform'),
      model: val('cc-f-aimodel'),
      aiMode: val('cc-f-aimode') || 'specific_chat',
      prompt: val('cc-f-prompt') || val('cc-f-title'),
      // Media specific
      channelName: val('cc-f-channel'),
      timestamp: val('cc-f-timestamp'),
      handle: val('cc-f-handle'),
      displayName: val('cc-f-displayname'),
      caption: val('cc-f-caption'),
      podcastScope: val('cc-f-podcastscope') || 'episode',
      host: val('cc-f-host'),
      episodeNumber: val('cc-f-episodeno'),
      username: val('cc-f-username'),
      redditType: val('cc-f-reddittype') || 'post',
      parentPostTitle: val('cc-f-parentpost')
    };
  }

  function recomputePreview() {
    update20WordCounter();
    currentItem = readFormItem();
    currentFormatted = formatCitationItem(currentItem);

    const primary = currentFormatted[activeStyle];
    const secondaryStyle = activeStyle === 'apa7' ? 'mla9' : 'apa7';
    const secondary = currentFormatted[secondaryStyle];

    if (outHeading) {
      outHeading.textContent = activeStyle === 'mla9' ? 'Works Cited' : 'References';
      outHeading.className = activeStyle === 'mla9'
        ? 'cc-paper-heading cc-paper-heading--mla'
        : 'cc-paper-heading cc-paper-heading--apa';
    }
    if (outReference) outReference.innerHTML = renderCitationHtml(primary.reference);
    if (outParen) outParen.textContent = primary.parenthetical;
    if (outNarr) outNarr.innerHTML = renderCitationHtml(primary.narrative);

    if (outSecondaryRefBox && outSecondaryRef) {
      outSecondaryRef.innerHTML = renderCitationHtml(secondary.reference);
      const secLabel = document.getElementById('cc-gen-secondary-style-label');
      if (secLabel) secLabel.textContent = secondaryStyle === 'mla9' ? 'Simultaneous MLA 9th Works Cited' : 'Simultaneous APA 7th Reference';
    }
  }

  styleApaBtn?.addEventListener('click', () => {
    activeStyle = 'apa7';
    styleApaBtn.setAttribute('aria-pressed', 'true');
    styleMlaBtn?.setAttribute('aria-pressed', 'false');
    syncVisibleFieldGroups();
    recomputePreview();
  });

  styleMlaBtn?.addEventListener('click', () => {
    activeStyle = 'mla9';
    styleMlaBtn.setAttribute('aria-pressed', 'true');
    styleApaBtn?.setAttribute('aria-pressed', 'false');
    syncVisibleFieldGroups();
    recomputePreview();
  });

  form?.addEventListener('input', recomputePreview);
  form?.addEventListener('change', recomputePreview);

  // Smart Opt-In DOI / ISBN / Title Lookup with <=3s Manual Fallback Guarantee
  lookupBtn?.addEventListener('click', async () => {
    const q = (lookupInput?.value || '').trim();
    if (!q) {
      showToast('Paste a DOI (10.xxxx/...), ISBN-13, or paper title first.');
      return;
    }

    lookupBtn.disabled = true;
    lookupBtn.textContent = 'Searching...';
    if (lookupStatus) {
      lookupStatus.hidden = false;
      lookupStatus.className = 'cc-helper-note';
      lookupStatus.textContent = 'Querying public Crossref / OpenAlex / Google Books catalog...';
    }

    // <=3s non-blocking fallback notice timer
    const slowTimer = setTimeout(() => {
      const doiEl = document.getElementById('cc-f-doi');
      if (/10\.\d{4,9}\//.test(q) && doiEl && !doiEl.value) doiEl.value = q;
      if (lookupStatus) {
        lookupStatus.textContent =
          'Campus network lookup is taking >3s — identifier pre-filled below so you can edit manually immediately while lookup finishes.';
      }
    }, LIMITS.manualFallbackMs);

    try {
      const res = await smartLookupIdentifier(q);
      clearTimeout(slowTimer);
      if (res.ok && res.work) {
        const w = res.work;
        activeSourceType = w.sourceType === 'book' ? 'book' : 'journal';
        syncVisibleFieldGroups();

        const setVal = (id, v) => {
          const el = document.getElementById(id);
          if (el && v !== undefined && v !== null) el.value = String(v);
        };
        setVal('cc-f-title', w.title);
        setVal(
          'cc-f-authors',
          (w.authors || [])
            .map((a) => (a.literal || (a.given ? `${a.family}, ${a.given}` : a.family)))
            .join('; ')
        );
        setVal('cc-f-year', w.issued?.year && w.issued.year !== 'n.d.' ? w.issued.year : '');
        setVal('cc-f-container', w.containerTitle || '');
        setVal('cc-f-volume', w.volume || '');
        setVal('cc-f-issue', w.issue || '');
        setVal('cc-f-page', w.page || '');
        setVal('cc-f-publisher', w.publisher || '');
        setVal('cc-f-doi', w.doi || '');
        setVal('cc-f-url', w.url || '');

        recomputePreview();
        if (lookupStatus) {
          lookupStatus.textContent = `Autofilled from ${w.provider}${res.fromCache ? ' (instant 7-day local cache hit)' : ''}. Please glance over proper-noun capitalization.`;
        }
      } else {
        // Pre-fill DOI/title into manual fields cleanly
        if (res.detectedType === 'doi') {
          const doiEl = document.getElementById('cc-f-doi');
          if (doiEl) doiEl.value = res.identifier;
        } else if (res.detectedType === 'isbn') {
          activeSourceType = 'book';
          syncVisibleFieldGroups();
        } else {
          const titleEl = document.getElementById('cc-f-title');
          if (titleEl) titleEl.value = res.identifier;
        }
        recomputePreview();
        if (lookupStatus) {
          lookupStatus.textContent = res.rateLimited
            ? 'Public registry lookup is temporarily rate-limited on your network (HTTP 429). Your identifier is pre-filled in the manual form below so you can finish formatting without delay.'
            : 'Source not indexed in public DOI/ISBN registries — identifier pre-filled in the manual form below.';
        }
      }
    } finally {
      clearTimeout(slowTimer);
      lookupBtn.disabled = false;
      lookupBtn.textContent = 'Autofill';
    }
  });

  copyMainBtn?.addEventListener('click', async () => {
    if (!currentFormatted) recomputePreview();
    await copyRichCitations([currentFormatted[activeStyle].reference], activeStyle);
    showToast(`Copied ${activeStyle === 'mla9' ? 'MLA 9th' : 'APA 7th'} citation with 0.5" hanging indent and italics.`);
  });

  copyParenBtn?.addEventListener('click', async () => {
    if (!currentFormatted) recomputePreview();
    await navigator.clipboard?.writeText(currentFormatted[activeStyle].parenthetical);
    showToast(`Copied parenthetical citation: ${currentFormatted[activeStyle].parenthetical}`);
  });

  copyNarrBtn?.addEventListener('click', async () => {
    if (!currentFormatted) recomputePreview();
    await navigator.clipboard?.writeText(stripItalicMarkers(currentFormatted[activeStyle].narrative));
    showToast('Copied narrative in-text citation.');
  });

  addWlBtn?.addEventListener('click', () => {
    if (!currentFormatted) recomputePreview();
    const res = addWorkingListItem({
      ...currentItem,
      rawApa7: currentFormatted.apa7.reference,
      rawMla9: currentFormatted.mla9.reference
    });
    if (res.ok) {
      showToast(`Saved to Working Reference List (${res.state.items.length} / 250).`);
    } else {
      showToast('Working List has reached its 250-item local cap — export a .docx backup first.');
    }
  });

  exportDocxBtn?.addEventListener('click', () => {
    if (!currentFormatted) recomputePreview();
    downloadDocx([currentFormatted[activeStyle].reference], { style: activeStyle });
    showToast(`Downloaded formatted ${activeStyle === 'mla9' ? 'MLA 9 Works Cited' : 'APA 7 References'} .docx.`);
  });

  syncVisibleFieldGroups();
  recomputePreview();
}

/* ==========================================================================
   4. SK-4 Controller: Academic AI Disclosure Statement Builder (/ai-disclosure-generator)
   ========================================================================== */
function initSk4Disclosure() {
  const form = document.getElementById('cc-disclosure-form');
  const outBox = document.getElementById('cc-disclosure-output');
  const toneBadge = document.getElementById('cc-disclosure-tone-label');
  const wordBadge = document.getElementById('cc-disclosure-wordcount');
  const copyBtn = document.getElementById('cc-disclosure-copy-btn');

  let latestText = '';

  function updateDisclosure() {
    if (!form) return;
    const tools = Array.from(form.querySelectorAll('input[name="ai_tool"]:checked')).map((el) => el.value);
    const purposes = Array.from(form.querySelectorAll('input[name="ai_purpose"]:checked')).map((el) => el.value);
    const tone = form.querySelector('input[name="ai_tone"]:checked')?.value || 'apa_method';
    const verifiedByHuman = form.querySelector('#cc-disc-human-verify')?.checked !== false;
    const dateUsed = form.querySelector('#cc-disc-date')?.value || 'Spring 2026';

    const result = generateAiDisclosure({ tools, purposes, tone, verifiedByHuman, dateUsed });
    latestText = result.text;
    if (outBox) outBox.textContent = result.text;
    if (toneBadge) toneBadge.textContent = result.toneLabel;
    if (wordBadge) wordBadge.textContent = `${result.wordCount} words`;
  }

  form?.addEventListener('change', updateDisclosure);
  form?.addEventListener('input', updateDisclosure);

  copyBtn?.addEventListener('click', async () => {
    if (!latestText) updateDisclosure();
    await navigator.clipboard?.writeText(latestText);
    showToast('Copied Academic AI Disclosure Statement to clipboard.');
  });

  updateDisclosure();
}

/* ==========================================================================
   5. SK-5 Controller: Batch BibTeX / DOI / RIS / Hanging Indent / Alphabetizer (5 Routes)
   ========================================================================== */
function initSk5Batch(mainEl) {
  const preset = mainEl.getAttribute('data-source-preset') || 'bibtex';
  let activeStyle = (mainEl.getAttribute('data-default-style') || 'apa7') === 'mla9' ? 'mla9' : 'apa7';

  const input = document.getElementById('cc-batch-input');
  const fileInput = document.getElementById('cc-batch-file');
  const counter = document.getElementById('cc-batch-counter');
  const styleApaBtn = document.getElementById('cc-batch-style-apa');
  const styleMlaBtn = document.getElementById('cc-batch-style-mla');
  const sortCheck = document.getElementById('cc-batch-sort-toggle');
  const runBtn = document.getElementById('cc-batch-run-btn');
  const loadWlBtn = document.getElementById('cc-batch-load-wl-btn');
  const exportDocxBtn = document.getElementById('cc-batch-export-docx');
  const copyBtn = document.getElementById('cc-batch-copy-btn');
  const addWlBtn = document.getElementById('cc-batch-add-wl-btn');
  const paperSlot = document.getElementById('cc-batch-paper-slot');
  const statusBanner = document.getElementById('cc-batch-status');

  let resolvedDoiItems = [];
  let currentEntries = [];

  function setStatus(msg, isAlert = false) {
    if (!statusBanner) return;
    if (!msg) {
      statusBanner.hidden = true;
      return;
    }
    statusBanner.hidden = false;
    statusBanner.className = isAlert ? 'cc-guardrail-notice' : 'cc-guardrail-notice cc-guardrail-notice--soft';
    statusBanner.innerHTML = `${isAlert ? SVG_ICONS.alert : SVG_ICONS.info}<div>${escapeHtml(msg)}</div>`;
  }

  function processLocalBatch() {
    const raw = (input?.value || '').trim();
    const shouldSort = sortCheck ? sortCheck.checked : true;

    if (preset === 'doi_batch') {
      const ext = extractDoisFromDirtyText(raw);
      if (counter) counter.textContent = `${ext.totalDetected} / 50 DOIs detected`;
      if (resolvedDoiItems.length > 0) {
        const rawFormatted = resolvedDoiItems.map((w) => formatCitationItem(w)[activeStyle].reference);
        currentEntries = shouldSort ? alphabetizeCitations(rawFormatted, activeStyle).entries : rawFormatted;
      } else {
        currentEntries = [];
      }
      if (paperSlot) paperSlot.innerHTML = renderPaperPreviewHtml(currentEntries, activeStyle);
      return;
    }

    if (preset === 'bibtex') {
      const parsed = parseBibtexBatch(raw, { style: activeStyle, alphabetize: shouldSort });
      currentEntries = parsed.entries;
      if (counter) counter.textContent = `${parsed.totalDetected} / 200 BibTeX records`;
      if (parsed.wasCapped) {
        setStatus(`Each local run supports up to 200 reference entries (detected ${parsed.totalDetected}). Split larger .bib files into batches of 200.`, true);
      } else if (parsed.disambiguationNotes.length) {
        setStatus(parsed.disambiguationNotes.join(' '), false);
      } else {
        setStatus('', false);
      }
    } else if (preset === 'ris') {
      const parsed = parseRisBatch(raw, { style: activeStyle, alphabetize: shouldSort });
      currentEntries = parsed.entries;
      if (counter) counter.textContent = `${parsed.totalDetected} / 200 RIS records`;
      if (parsed.wasCapped) {
        setStatus(`Each local run supports up to 200 reference entries (detected ${parsed.totalDetected}).`, true);
      } else {
        setStatus('', false);
      }
    } else {
      // `hanging_indent` or `alphabetizer`
      const lines = mergeWrappedBibliographyLines(raw);
      if (counter) counter.textContent = `${lines.length} / 200 entries`;
      if (lines.length > LIMITS.maxAuditRefs) {
        setStatus(`Each local run supports up to 200 reference entries (detected ${lines.length}). Showing first 200 entries.`, true);
      } else {
        setStatus('', false);
      }
      const sliced = lines.slice(0, LIMITS.maxAuditRefs);
      if (shouldSort || preset === 'alphabetizer') {
        const sorted = alphabetizeCitations(sliced, activeStyle);
        currentEntries = sorted.entries;
        if (sorted.disambiguationNotes.length) setStatus(sorted.disambiguationNotes.join(' '), false);
      } else {
        currentEntries = sliced;
      }
    }

    if (paperSlot) {
      paperSlot.innerHTML = renderPaperPreviewHtml(currentEntries, activeStyle);
    }
  }

  async function resolveBatchDois() {
    const ext = extractDoisFromDirtyText(input?.value || '');
    if (ext.dois.length === 0) {
      showToast('Paste at least one valid DOI (10.xxxx/...) first.');
      return;
    }

    if (ext.wasCapped) {
      setStatus(
        'To respect public Crossref and OpenAlex rate limits for everyone on shared campus networks, batch verification processes up to 50 references per run. Resolving your first 50 DOIs now.',
        true
      );
    }

    runBtn.disabled = true;
    resolvedDoiItems = [];
    let completed = 0;
    let cacheHits = 0;
    let failedCount = 0;

    if (paperSlot) {
      paperSlot.innerHTML = `<div class="cc-queue-card">
        <div class="cc-queue-top">
          <span id="cc-doi-prog-txt">Resolving 0 / ${ext.dois.length} DOIs &middot; Cache Hits: 0</span>
          <span>Polite Queue: &le;3 concurrent &times; 220ms</span>
        </div>
        <div class="cc-progress-track"><div class="cc-progress-fill" id="cc-doi-prog-fill" style="width:5%;"></div></div>
      </div>`;
    }

    try {
      const results = await Promise.all(
        ext.dois.map(async (doi) => {
          const res = await resolveDoiMetadata(doi);
          completed++;
          if (res.fromCache) cacheHits++;
          if (!res.ok) failedCount++;
          const txt = document.getElementById('cc-doi-prog-txt');
          const fill = document.getElementById('cc-doi-prog-fill');
          if (txt) txt.textContent = `Resolving ${completed} / ${ext.dois.length} DOIs · Cache Hits: ${cacheHits}`;
          if (fill) fill.style.width = `${Math.round((completed / ext.dois.length) * 100)}%`;
          return res;
        })
      );

      resolvedDoiItems = results.filter((r) => r.ok && r.work).map((r) => r.work);
      processLocalBatch();
      if (failedCount > 0) {
        setStatus(`Resolved ${resolvedDoiItems.length} of ${ext.dois.length} DOIs (${cacheHits} instant cache hits; ${failedCount} unindexed or rate-limited).`, true);
      } else {
        setStatus(`Resolved ${resolvedDoiItems.length} DOIs via Crossref Polite Pool / OpenAlex (${cacheHits} instant 7-day cache hits).`, false);
      }
    } finally {
      runBtn.disabled = false;
    }
  }

  input?.addEventListener('input', () => {
    if (preset !== 'doi_batch') processLocalBatch();
    else {
      const ext = extractDoisFromDirtyText(input.value);
      if (counter) counter.textContent = `${ext.totalDetected} / 50 DOIs detected`;
    }
  });

  sortCheck?.addEventListener('change', processLocalBatch);

  styleApaBtn?.addEventListener('click', () => {
    activeStyle = 'apa7';
    styleApaBtn.setAttribute('aria-pressed', 'true');
    styleMlaBtn?.setAttribute('aria-pressed', 'false');
    processLocalBatch();
  });

  styleMlaBtn?.addEventListener('click', () => {
    activeStyle = 'mla9';
    styleMlaBtn.setAttribute('aria-pressed', 'true');
    styleApaBtn?.setAttribute('aria-pressed', 'false');
    processLocalBatch();
  });

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > LIMITS.maxDocxBytes) {
      setStatus('This file is larger than the 10 MB browser-local safety limit. Paste your entries directly below.', true);
      return;
    }
    const text = await file.text();
    if (input) input.value = text;
    processLocalBatch();
    showToast(`Loaded "${file.name}" locally in browser memory (0 bytes uploaded).`);
  });

  loadWlBtn?.addEventListener('click', () => {
    const wl = loadWorkingListState();
    const entries = getFormattedWorkingListEntries({ ...wl, activeStyle });
    if (entries.length === 0) {
      showToast('Your Working List is empty — add citations on any builder or paste entries directly.');
      return;
    }
    if (input) input.value = entries.join('\n\n');
    processLocalBatch();
    showToast(`Loaded ${entries.length} entries from your Working Reference List.`);
  });

  runBtn?.addEventListener('click', () => {
    if (preset === 'doi_batch') {
      resolveBatchDois();
    } else {
      processLocalBatch();
      if (preset !== 'alphabetizer' && currentEntries.length > 0) {
        downloadDocx(currentEntries, { style: activeStyle });
        showToast(`Exported ${currentEntries.length} formatted entries to .docx.`);
      } else if (currentEntries.length > 0) {
        showToast(`Alphabetized ${currentEntries.length} entries by ${activeStyle === 'mla9' ? 'MLA 9th' : 'APA 7th'} rules.`);
      }
    }
  });

  exportDocxBtn?.addEventListener('click', () => {
    if (currentEntries.length === 0) processLocalBatch();
    if (currentEntries.length === 0) {
      showToast('No formatted entries available to export yet.');
      return;
    }
    downloadDocx(currentEntries, { style: activeStyle });
    showToast(`Downloaded ${currentEntries.length}-entry 0.5" hanging-indent .docx.`);
  });

  copyBtn?.addEventListener('click', async () => {
    if (currentEntries.length === 0) processLocalBatch();
    if (currentEntries.length === 0) {
      showToast('No formatted entries available to copy yet.');
      return;
    }
    await copyRichCitations(currentEntries, activeStyle);
    showToast(`Copied ${currentEntries.length} formatted entries with 0.5" hanging indent and italics.`);
  });

  addWlBtn?.addEventListener('click', () => {
    if (currentEntries.length === 0) processLocalBatch();
    if (currentEntries.length === 0) {
      showToast('No formatted entries to add yet.');
      return;
    }
    const res = addWorkingListBatch(currentEntries);
    showToast(`Added ${res.added} entries to your local Working Reference List.`);
  });

  processLocalBatch();
}

/* ==========================================================================
   6. SK-7 Controller: Free APA 7 & MLA 9 Word Templates + 2026 Cheat Sheet
   ========================================================================== */
function initSk7TemplateHub() {
  const apaBtn = document.getElementById('cc-dl-apa-template');
  const mlaBtn = document.getElementById('cc-dl-mla-template');
  const copyHtmlBtn = document.getElementById('cc-copy-resource-html');
  const embedCodeEl = document.getElementById('cc-resource-embed-code');

  const apaTemplateEntries = [
    'Kowalski, T. R., & Mensah, D. A. (2025). Sleep regularity and exam recall among commuter undergraduates. *Journal of Campus Learning Research*, *19*(2), 142–158. https://doi.org/10.5555/jclr.2025.1902',
    'OpenAI. (2026, February 10). *Study schedule outline prompt* [Generative AI chat]. ChatGPT. https://chatgpt.com',
    'World Health Organization. (2025, October 14). *Campus sleep hygiene and student mental health framework*. https://www.who.int/publications/campus-sleep'
  ];

  const mlaTemplateEntries = [
    'Kowalski, Thomas R., and David A. Mensah. "Sleep Regularity and Exam Recall among Commuter Undergraduates." *Journal of Campus Learning Research*, vol. 19, no. 2, 2025, pp. 142–158, https://doi.org/10.5555/jclr.2025.1902.',
    '"Summarize three spaced-repetition study schedules for commuter undergraduates" prompt. *ChatGPT*, model GPT-4o, OpenAI, 10 Feb. 2026, chatgpt.com.',
    'World Health Organization. *Campus Sleep Hygiene and Student Mental Health Framework*. 14 Oct. 2025, www.who.int/publications/campus-sleep.'
  ];

  apaBtn?.addEventListener('click', () => {
    downloadDocx(apaTemplateEntries, { style: 'apa7', filename: 'APA-7-References-Template-CitationCheckup.docx' });
    trackToolEvent('cc_docx_export', { style: 'apa7', entry_count: apaTemplateEntries.length, source: 'template_hub' });
    showToast('Downloaded APA 7th Edition References .docx template (true 0.5" hanging indent).');
  });

  mlaBtn?.addEventListener('click', () => {
    downloadDocx(mlaTemplateEntries, { style: 'mla9', filename: 'MLA-9-Works-Cited-Template-CitationCheckup.docx' });
    trackToolEvent('cc_docx_export', { style: 'mla9', entry_count: mlaTemplateEntries.length, source: 'template_hub' });
    showToast('Downloaded MLA 9th Edition Works Cited .docx template (true 0.5" hanging indent).');
  });

  copyHtmlBtn?.addEventListener('click', async () => {
    const snippet = embedCodeEl?.textContent?.trim() || '';
    if (!snippet) return;
    try {
      await navigator.clipboard.writeText(snippet);
      showToast('Copied HTML resource link for LibGuides or syllabi.');
    } catch {
      showToast('Select and copy the HTML link code on the left.');
    }
  });
}

/* ==========================================================================
   7. SK-8 Controller: MLA 9 Heading, Running Header, Examples & Google Docs Template
   ========================================================================== */
function initSk8MlaFormatTool(mainEl) {
  const preset = mainEl.getAttribute('data-source-preset') || '';

  if (preset === 'mla_heading_builder') {
    const studentEl = document.getElementById('cc-mla-student');
    const coWrap = document.getElementById('cc-mla-coauthors-wrap');
    const addCoBtn = document.getElementById('cc-mla-add-coauthor');
    const instrEl = document.getElementById('cc-mla-instructor');
    const courseEl = document.getElementById('cc-mla-course');
    const dateEl = document.getElementById('cc-mla-date');
    const datePrev = document.getElementById('cc-mla-date-preview');
    const titleEl = document.getElementById('cc-mla-title');
    const titleWarn = document.getElementById('cc-mla-title-warn');
    const wcEl = document.getElementById('cc-mla-include-wc');
    const prevHdr = document.getElementById('cc-prev-header');
    const prevBlk = document.getElementById('cc-prev-block');
    const prevTitle = document.getElementById('cc-prev-title');
    const dlBtn = document.getElementById('cc-mla-dl-docx');
    const copyBtn = document.getElementById('cc-mla-copy-text');

    const getCoAuthors = () =>
      [...coWrap.querySelectorAll('input[data-coauthor="true"]')]
        .map((i) => i.value.trim())
        .filter(Boolean);

    const buildHeaderText = (primary, extras) => {
      const p = extractPrimarySurname(primary);
      if (extras.length === 1) return `${p} and ${extractPrimarySurname(extras[0])} 1`;
      if (extras.length >= 2) return `${p} et al. 1`;
      return `${p} 1`;
    };

    const sync = () => {
      const student = studentEl?.value.trim() || 'Jordan Alvarez';
      const extras = getCoAuthors();
      const instr = instrEl?.value.trim() || 'Professor Elena Brooks';
      const course = courseEl?.value.trim() || 'ENG 101: College Composition';
      const mlaDate = formatMlaDate(dateEl?.value || '2026-12-20') || '20 Dec. 2026';
      const title = titleEl?.value.trim() || 'Digital Reading Habits Among First-Year College Students';

      if (datePrev) datePrev.textContent = mlaDate;
      if (prevHdr) prevHdr.textContent = buildHeaderText(student, extras);
      if (prevBlk) {
        prevBlk.innerHTML = [student, ...extras, instr, course, mlaDate]
          .map((line) => `<div>${escapeHtml(line)}</div>`)
          .join('');
      }
      if (prevTitle) prevTitle.textContent = title;

      if (titleWarn) {
        const warnings = [];
        if (title.length >= 6 && title === title.toUpperCase() && /[A-Z]/.test(title)) {
          warnings.push('Avoid ALL CAPS in MLA 9 titles—use standard Title Case.');
        }
        if (/\.$/.test(title)) {
          warnings.push('Do not put a trailing period at the end of a paper title.');
        }
        if (warnings.length > 0) {
          titleWarn.textContent = warnings.join(' ');
          titleWarn.hidden = false;
        } else {
          titleWarn.hidden = true;
        }
      }
    };

    addCoBtn?.addEventListener('click', () => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;align-items:center;';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'cc-input';
      input.setAttribute('data-coauthor', 'true');
      input.placeholder = 'Co-author full name';
      input.addEventListener('input', sync);
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'cc-btn cc-btn--secondary cc-btn--compact';
      rm.textContent = 'Remove';
      rm.addEventListener('click', () => {
        row.remove();
        sync();
      });
      row.append(input, rm);
      coWrap.appendChild(row);
      input.focus();
    });

    [studentEl, instrEl, courseEl, dateEl, titleEl].forEach((el) => el?.addEventListener('input', sync));
    dlBtn?.addEventListener('click', () => {
      downloadMlaPaperDocx({
        studentName: studentEl?.value,
        coAuthors: getCoAuthors(),
        instructorName: instrEl?.value,
        courseName: courseEl?.value,
        dateText: dateEl?.value,
        paperTitle: titleEl?.value,
        includeWorksCited: wcEl?.checked !== false,
        filename: 'MLA-9-Format-Heading-CitationCheckup.docx'
      });
      trackToolEvent('cc_docx_export', { style: 'mla9', source: 'mla_heading_builder' });
      showToast('Downloaded MLA 9 starter .docx with automatic dynamic page header.');
    });

    copyBtn?.addEventListener('click', async () => {
      const lines = [
        studentEl?.value.trim() || 'Jordan Alvarez',
        ...getCoAuthors(),
        instrEl?.value.trim() || 'Professor Elena Brooks',
        courseEl?.value.trim() || 'ENG 101: College Composition',
        formatMlaDate(dateEl?.value || '2026-12-20') || '20 Dec. 2026'
      ];
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
        showToast('Copied MLA 9 first-page heading block.');
      } catch {
        showToast('Select and copy the heading lines from the preview card.');
      }
    });
    sync();
    return;
  }

  if (preset === 'mla_running_header') {
    const modeEl = document.getElementById('cc-hdr-mode');
    const s1El = document.getElementById('cc-hdr-s1');
    const s2Wrap = document.getElementById('cc-hdr-s2-wrap');
    const s2El = document.getElementById('cc-hdr-s2');
    const startEl = document.getElementById('cc-hdr-start');
    const fontEl = document.getElementById('cc-hdr-font');
    const suppressEl = document.getElementById('cc-hdr-suppress-p1');
    const badgeEl = document.getElementById('cc-hdr-badge');
    const p1El = document.getElementById('cc-hdr-p1');
    const p2El = document.getElementById('cc-hdr-p2');
    const p3El = document.getElementById('cc-hdr-p3');
    const tabGdocs = document.getElementById('cc-tab-gdocs');
    const tabWord = document.getElementById('cc-tab-word');
    const panelGdocs = document.getElementById('cc-panel-gdocs');
    const panelWord = document.getElementById('cc-panel-word');
    const dlBtn = document.getElementById('cc-hdr-dl-docx');
    const copyBtn = document.getElementById('cc-hdr-copy-text');

    const getLabel = () => {
      const a = (s1El?.value.trim() || 'Smith');
      const b = (s2El?.value.trim() || 'Patel');
      if (modeEl?.value === 'two') return `${a} and ${b}`;
      if (modeEl?.value === 'three') return `${a} et al.`;
      return a;
    };

    const sync = () => {
      if (s2Wrap) s2Wrap.hidden = modeEl?.value !== 'two';
      const label = getLabel();
      const start = Math.max(1, parseInt(startEl?.value || '1', 10) || 1);
      const suppress = Boolean(suppressEl?.checked);
      const fontMap = {
        'Times New Roman': '"Times New Roman", Times, serif',
        Georgia: 'Georgia, serif',
        Arial: 'Arial, sans-serif'
      };
      const cssFont = fontMap[fontEl?.value] || fontMap['Times New Roman'];
      [p1El, p2El, p3El].forEach((el) => {
        if (el) el.style.fontFamily = cssFont;
      });
      if (p1El) p1El.textContent = suppress ? '(hidden on cover)' : `${label} ${start}`;
      if (p2El) p2El.textContent = `${label} ${start + 1}`;
      if (p3El) p3El.textContent = `${label} ${start + 2}`;
      if (badgeEl) badgeEl.textContent = suppress ? 'Pages 2+ Only' : 'Every Page';
    };

    tabGdocs?.addEventListener('click', () => {
      tabGdocs.className = 'cc-btn cc-btn--primary cc-btn--compact';
      tabWord.className = 'cc-btn cc-btn--secondary cc-btn--compact';
      tabGdocs.setAttribute('aria-selected', 'true');
      tabWord.setAttribute('aria-selected', 'false');
      panelGdocs.hidden = false;
      panelWord.hidden = true;
    });
    tabWord?.addEventListener('click', () => {
      tabWord.className = 'cc-btn cc-btn--primary cc-btn--compact';
      tabGdocs.className = 'cc-btn cc-btn--secondary cc-btn--compact';
      tabWord.setAttribute('aria-selected', 'true');
      tabGdocs.setAttribute('aria-selected', 'false');
      panelWord.hidden = false;
      panelGdocs.hidden = true;
    });

    [modeEl, s1El, s2El, startEl, fontEl, suppressEl].forEach((el) => el?.addEventListener('input', sync));
    modeEl?.addEventListener('change', sync);
    fontEl?.addEventListener('change', sync);
    suppressEl?.addEventListener('change', sync);

    dlBtn?.addEventListener('click', () => {
      downloadMlaPaperDocx({
        studentName: s1El?.value.trim() || 'Smith',
        headerSurname: getLabel(),
        fontFamily: fontEl?.value || 'Times New Roman',
        suppressFirstPageHeader: Boolean(suppressEl?.checked),
        includeWorksCited: true,
        filename: 'MLA-9-Auto-Header-CitationCheckup.docx'
      });
      trackToolEvent('cc_docx_export', { style: 'mla9', source: 'mla_running_header' });
      showToast('Downloaded .docx with dynamic OpenXML PAGE running header.');
    });

    copyBtn?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(`${getLabel()} ${Math.max(1, parseInt(startEl?.value || '1', 10) || 1)}`);
        showToast('Copied MLA running header text.');
      } catch {
        showToast('Select and copy the header label from the strip.');
      }
    });
    sync();
    return;
  }

  if (preset === 'mla_example_inspector') {
    const presets = {
      college: {
        caption: 'Preset: College English Essay (ENG 101) — MLA 9th Edition',
        header: 'Lin 1',
        studentName: 'Maya Lin',
        coAuthors: [],
        instructorName: 'Dr. Robert Hayes',
        courseName: 'ENG 101: Academic Writing',
        dateText: '2026-12-20',
        paperTitle: 'Quiet Spaces and Reading Stamina in University Libraries',
        body: 'Sustained reading requires fewer digital interruptions than many first-year students expect. Across three campus study halls observed during finals week, quiet-floor desks produced longer uninterrupted sessions than open lounge seating.',
        sections: false
      },
      highschool: {
        caption: 'Preset: High School Literature Essay — MLA 9th Edition',
        header: 'Carter 1',
        studentName: 'Ethan Carter',
        coAuthors: [],
        instructorName: 'Ms. Hannah Park',
        courseName: 'AP English Literature, Period 3',
        dateText: '2026-10-14',
        paperTitle: 'Color Symbolism and Memory in Contemporary Short Fiction',
        body: 'Authors often rely on recurring visual motifs to anchor fragmented memories across generations. By tracking how blue light reappears in domestic scenes, readers notice an unspoken shift from nostalgia to acceptance.',
        sections: false
      },
      group: {
        caption: 'Preset: Co-Authored Group Paper — MLA 9th Edition',
        header: 'Alvarez and Patel 1',
        studentName: 'Jordan Alvarez',
        coAuthors: ['Priya Patel'],
        instructorName: 'Professor Elena Brooks',
        courseName: 'HIST 204: Urban Studies Seminar',
        dateText: '2026-11-08',
        paperTitle: 'Transit Corridors and Neighborhood Library Access After 2010',
        body: 'Municipal bus-route adjustments strongly shape which residents visit neighborhood branches during evening hours. Comparing ridership maps with branch checkout logs clarifies where transit gaps restrict student research time.',
        sections: false
      },
      sections: {
        caption: 'Preset: Multi-Section Research Paper (Level 1 & Level 2 Headings)',
        header: 'Kim 1',
        studentName: 'Daniel Kim',
        coAuthors: [],
        instructorName: 'Dr. Sofia Morales',
        courseName: 'SOC 312: Research Methods',
        dateText: '2026-12-02',
        paperTitle: 'Evaluating Note-Taking Workflows Among Undergraduate Commuters',
        body: 'Longer MLA papers may include optional flush-left section headings to clarify structure across literature review, method notes, and discussion sections.',
        sections: true
      }
    };

    let activeKey = 'college';
    const sheetEl = document.getElementById('cc-ex-paper-sheet');
    const toggleEl = document.getElementById('cc-ex-toggle-annot');
    const capEl = document.getElementById('cc-ex-caption');
    const hdrEl = document.getElementById('cc-ex-header');
    const blkEl = document.getElementById('cc-ex-block');
    const ttlEl = document.getElementById('cc-ex-title');
    const bodyEl = document.getElementById('cc-ex-body');
    const secEl = document.getElementById('cc-ex-sections');
    const dlBtn = document.getElementById('cc-ex-dl-docx');
    const copyBtn = document.getElementById('cc-ex-copy-btn');

    const renderPreset = (key) => {
      activeKey = key;
      const p = presets[key] || presets.college;
      document.querySelectorAll('[data-mla-preset]').forEach((btn) => {
        const isCurrent = btn.getAttribute('data-mla-preset') === key;
        btn.className = `cc-btn ${isCurrent ? 'cc-btn--primary' : 'cc-btn--secondary'} cc-btn--compact`;
      });
      if (capEl) capEl.textContent = p.caption;
      if (hdrEl) hdrEl.textContent = p.header;
      if (blkEl) {
        blkEl.innerHTML = [p.studentName, ...p.coAuthors, p.instructorName, p.courseName, formatMlaDate(p.dateText)]
          .map((line) => `<div>${escapeHtml(line)}</div>`)
          .join('');
      }
      if (ttlEl) ttlEl.textContent = p.paperTitle;
      if (bodyEl) bodyEl.textContent = p.body;
      if (secEl) secEl.hidden = !p.sections;
    };

    document.querySelectorAll('[data-mla-preset]').forEach((btn) => {
      btn.addEventListener('click', () => renderPreset(btn.getAttribute('data-mla-preset')));
    });
    toggleEl?.addEventListener('change', () => {
      sheetEl?.classList.toggle('cc-show-annot', Boolean(toggleEl.checked));
    });
    dlBtn?.addEventListener('click', () => {
      const p = presets[activeKey];
      downloadMlaPaperDocx({
        studentName: p.studentName,
        coAuthors: p.coAuthors,
        instructorName: p.instructorName,
        courseName: p.courseName,
        dateText: p.dateText,
        paperTitle: p.paperTitle,
        bodyParagraph: p.body,
        includeSectionHeadings: p.sections,
        includeWorksCited: true,
        filename: `MLA-9-Example-${activeKey}-CitationCheckup.docx`
      });
      trackToolEvent('cc_docx_export', { style: 'mla9', source: `mla_example_${activeKey}` });
      showToast(`Downloaded ${p.caption.replace('Preset: ', '')} (.docx).`);
    });
    copyBtn?.addEventListener('click', async () => {
      const p = presets[activeKey];
      const txt = [p.studentName, ...p.coAuthors, p.instructorName, p.courseName, formatMlaDate(p.dateText), '', p.paperTitle].join('\n');
      try {
        await navigator.clipboard.writeText(txt);
        showToast('Copied selected MLA 9 example heading & title.');
      } catch {
        showToast('Select and copy the example lines inside the paper sheet.');
      }
    });
    renderPreset('college');
    return;
  }

  if (preset === 'mla_google_docs_template') {
    const sEl = document.getElementById('cc-gd-student');
    const iEl = document.getElementById('cc-gd-instructor');
    const cEl = document.getElementById('cc-gd-course');
    const dEl = document.getElementById('cc-gd-date');
    const tEl = document.getElementById('cc-gd-title');
    const fEl = document.getElementById('cc-gd-font');
    const optBody = document.getElementById('cc-gd-opt-body');
    const optSec = document.getElementById('cc-gd-opt-sec');
    const optWc = document.getElementById('cc-gd-opt-wc');
    const specEl = document.getElementById('cc-gd-spec-label');
    const prevEl = document.getElementById('cc-gd-preview');
    const hdrEl = document.getElementById('cc-gd-prev-hdr');
    const blkEl = document.getElementById('cc-gd-prev-blk');
    const ttlEl = document.getElementById('cc-gd-prev-title');
    const bodyEl = document.getElementById('cc-gd-prev-body');
    const dlBtn = document.getElementById('cc-gd-dl-docx');
    const copyBtn = document.getElementById('cc-gd-copy-block');

    const sync = () => {
      const s = sEl?.value.trim() || 'Jordan Alvarez';
      const ins = iEl?.value.trim() || 'Professor Elena Brooks';
      const crs = cEl?.value.trim() || 'ENG 101';
      const mlaDate = formatMlaDate(dEl?.value || '2026-12-20') || '20 Dec. 2026';
      const ttl = tEl?.value.trim() || 'Paper Title in Standard Title Case';
      const font = fEl?.value || 'Times New Roman';
      const fontMap = {
        'Times New Roman': '"Times New Roman", Times, serif',
        Georgia: 'Georgia, serif',
        Arial: 'Arial, sans-serif'
      };
      if (specEl) specEl.textContent = `${font} 12pt · US Letter · Dynamic Header`;
      if (prevEl) prevEl.style.fontFamily = fontMap[font] || fontMap['Times New Roman'];
      if (hdrEl) hdrEl.textContent = `${extractPrimarySurname(s)} 1`;
      if (blkEl) blkEl.innerHTML = [s, ins, crs, mlaDate].map((l) => `<div>${escapeHtml(l)}</div>`).join('');
      if (ttlEl) ttlEl.textContent = ttl;
      if (bodyEl) bodyEl.hidden = optBody?.checked === false;
    };

    [sEl, iEl, cEl, dEl, tEl, fEl, optBody, optSec, optWc].forEach((el) => {
      el?.addEventListener('input', sync);
      el?.addEventListener('change', sync);
    });
    dlBtn?.addEventListener('click', () => {
      downloadMlaPaperDocx({
        studentName: sEl?.value,
        instructorName: iEl?.value,
        courseName: cEl?.value,
        dateText: dEl?.value,
        paperTitle: tEl?.value,
        fontFamily: fEl?.value || 'Times New Roman',
        includeBodyParagraph: optBody?.checked !== false,
        includeSectionHeadings: Boolean(optSec?.checked),
        includeWorksCited: optWc?.checked !== false,
        filename: 'MLA-9-Google-Docs-Template-CitationCheckup.docx'
      });
      trackToolEvent('cc_docx_export', { style: 'mla9', source: 'mla_google_docs_template' });
      showToast('Downloaded Google Docs–ready MLA 9 .docx template.');
    });
    copyBtn?.addEventListener('click', async () => {
      const txt = [
        sEl?.value.trim() || 'Jordan Alvarez',
        iEl?.value.trim() || 'Professor Elena Brooks',
        cEl?.value.trim() || 'ENG 101',
        formatMlaDate(dEl?.value || '2026-12-20') || '20 Dec. 2026'
      ].join('\n');
      try {
        await navigator.clipboard.writeText(txt);
        showToast('Copied MLA 9 heading block.');
      } catch {
        showToast('Select and copy the heading lines from the preview card.');
      }
    });
    sync();
  }
}

/* ==========================================================================
   SK-9: APA 7th Edition Title Page, Levels 1-5 Headings, Running Header & Google Docs Template
   ========================================================================== */
function initSk9ApaFormatTool(mainEl) {
  const preset = mainEl.getAttribute('data-source-preset');
  const fontCssMap = {
    'Times New Roman': '"Times New Roman", Times, serif',
    Calibri: 'Calibri, "Segoe UI", Arial, sans-serif',
    Arial: 'Arial, Helvetica, sans-serif',
    Georgia: 'Georgia, serif'
  };
  const fontLabelMap = {
    'Times New Roman': 'Times New Roman 12pt',
    Calibri: 'Calibri 11pt',
    Arial: 'Arial 11pt',
    Georgia: 'Georgia 11pt'
  };

  if (preset === 'apa_title_page_builder') {
    let paperType = 'student';
    const titleEl = document.getElementById('cc-apa-tp-title');
    const authorEl = document.getElementById('cc-apa-tp-author');
    const affilEl = document.getElementById('cc-apa-tp-affil');
    const courseEl = document.getElementById('cc-apa-tp-course');
    const instEl = document.getElementById('cc-apa-tp-instructor');
    const dateEl = document.getElementById('cc-apa-tp-date');
    const fontEl = document.getElementById('cc-apa-tp-font');
    const rhEl = document.getElementById('cc-apa-tp-rh');
    const noteEl = document.getElementById('cc-apa-tp-note');
    const studentWrap = document.getElementById('cc-apa-tp-student-fields');
    const proWrap = document.getElementById('cc-apa-tp-pro-fields');
    const annotEl = document.getElementById('cc-apa-tp-annot');
    const sheetEl = document.getElementById('cc-apa-tp-sheet');
    const specEl = document.getElementById('cc-apa-tp-spec');
    const prevRhEl = document.getElementById('cc-apa-tp-prev-rh');
    const prevTitleEl = document.getElementById('cc-apa-tp-prev-title');
    const prevMetaEl = document.getElementById('cc-apa-tp-prev-meta');
    const prevNoteWrap = document.getElementById('cc-apa-tp-prev-note-wrap');
    const prevNoteEl = document.getElementById('cc-apa-tp-prev-note');
    const dlBtn = document.getElementById('cc-apa-tp-dl');
    const copyBtn = document.getElementById('cc-apa-tp-copy');

    const sync = () => {
      const ttl = titleEl?.value.trim() || 'Sleep Regularity and Study Retention Among First-Year College Students';
      const author = authorEl?.value.trim() || 'Maya Lin';
      const affil = affilEl?.value.trim() || 'Department of Psychology, State University';
      const crs = courseEl?.value.trim() || 'PSY 201: Research Methods in Psychology';
      const inst = instEl?.value.trim() || 'Dr. Elena Brooks';
      const dt = formatApaDate(dateEl?.value || '2026-12-28') || 'December 28, 2026';
      const font = fontEl?.value || 'Times New Roman';
      const rh = formatApaRunningHead(rhEl?.value || ttl, 50);
      const note = noteEl?.value.trim() || '';

      if (studentWrap) studentWrap.hidden = paperType !== 'student';
      if (proWrap) proWrap.hidden = paperType !== 'professional';
      if (prevRhEl) {
        prevRhEl.hidden = paperType !== 'professional';
        prevRhEl.textContent = rh;
      }
      if (specEl) {
        specEl.textContent = `${paperType === 'professional' ? 'Professional Paper' : 'Student Paper'} · ${fontLabelMap[font] || 'Times New Roman 12pt'} · US Letter`;
      }
      if (sheetEl) sheetEl.style.fontFamily = fontCssMap[font] || fontCssMap['Times New Roman'];
      if (prevTitleEl) prevTitleEl.textContent = ttl;
      if (prevMetaEl) {
        const lines = paperType === 'student' ? [author, affil, crs, inst, dt] : [author, affil];
        prevMetaEl.innerHTML = lines.map((l) => `<div>${escapeHtml(l)}</div>`).join('');
      }
      if (prevNoteWrap && prevNoteEl) {
        prevNoteWrap.hidden = paperType !== 'professional' || !note;
        prevNoteEl.textContent = note;
      }
    };

    document.querySelectorAll('[data-apa-tp-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        paperType = btn.getAttribute('data-apa-tp-type') === 'professional' ? 'professional' : 'student';
        document.querySelectorAll('[data-apa-tp-type]').forEach((b) => {
          const active = b.getAttribute('data-apa-tp-type') === paperType;
          b.className = `cc-btn ${active ? 'cc-btn--primary' : 'cc-btn--secondary'} cc-btn--compact`;
        });
        sync();
      });
    });

    annotEl?.addEventListener('change', () => {
      sheetEl?.classList.toggle('cc-show-annot', Boolean(annotEl.checked));
    });

    [titleEl, authorEl, affilEl, courseEl, instEl, dateEl, fontEl, rhEl, noteEl].forEach((el) => {
      el?.addEventListener('input', sync);
      el?.addEventListener('change', sync);
    });

    dlBtn?.addEventListener('click', () => {
      downloadApaPaperDocx({
        paperType,
        paperTitle: titleEl?.value,
        authorName: authorEl?.value,
        affiliation: affilEl?.value,
        courseName: courseEl?.value,
        instructorName: instEl?.value,
        dateText: dateEl?.value,
        runningHead: rhEl?.value || titleEl?.value,
        authorNote: noteEl?.value,
        fontFamily: fontEl?.value || 'Times New Roman',
        includeTitlePage: true,
        includeReferences: true,
        filename: `APA-7-Title-Page-${paperType}-CitationCheckup.docx`
      });
      trackToolEvent('cc_docx_export', { style: 'apa7', source: `apa_title_page_${paperType}` });
      showToast('Downloaded APA 7th edition title page template (.docx).');
    });

    copyBtn?.addEventListener('click', async () => {
      const ttl = titleEl?.value.trim() || 'Paper Title';
      const author = authorEl?.value.trim() || 'Maya Lin';
      const affil = affilEl?.value.trim() || 'Department of Psychology, State University';
      const lines =
        paperType === 'student'
          ? [ttl, '', author, affil, courseEl?.value.trim() || '', instEl?.value.trim() || '', formatApaDate(dateEl?.value || '2026-12-28')]
          : [formatApaRunningHead(rhEl?.value || ttl, 50), '', ttl, '', author, affil, '', 'Author Note', noteEl?.value.trim() || ''];
      try {
        await navigator.clipboard.writeText(lines.filter((v, i) => v !== '' || i === 1).join('\n'));
        showToast('Copied APA 7 title page block.');
      } catch {
        showToast('Select and copy the title block from the preview card.');
      }
    });

    sync();
    return;
  }

  if (preset === 'apa_heading_builder') {
    const l1El = document.getElementById('cc-apa-h-l1');
    const l2El = document.getElementById('cc-apa-h-l2');
    const l3El = document.getElementById('cc-apa-h-l3');
    const l4El = document.getElementById('cc-apa-h-l4');
    const l5El = document.getElementById('cc-apa-h-l5');
    const fontEl = document.getElementById('cc-apa-h-font');
    const annotEl = document.getElementById('cc-apa-h-annot');
    const sheetEl = document.getElementById('cc-apa-h-sheet');
    const p1 = document.getElementById('cc-apa-h-prev-l1');
    const p2 = document.getElementById('cc-apa-h-prev-l2');
    const p3 = document.getElementById('cc-apa-h-prev-l3');
    const p4 = document.getElementById('cc-apa-h-prev-l4');
    const p5 = document.getElementById('cc-apa-h-prev-l5');
    const dlBtn = document.getElementById('cc-apa-h-dl');
    const copyBtn = document.getElementById('cc-apa-h-copy');

    const ensureDot = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);

    const sync = () => {
      const v1 = l1El?.value.trim() || 'Method';
      const v2 = l2El?.value.trim() || 'Participants and Setting';
      const v3 = l3El?.value.trim() || 'Sampling Criteria';
      const v4 = ensureDot(l4El?.value.trim() || 'Inclusion Thresholds.');
      const v5 = ensureDot(l5El?.value.trim() || 'Campus Commuter Subgroup.');
      const font = fontEl?.value || 'Times New Roman';

      if (sheetEl) sheetEl.style.fontFamily = fontCssMap[font] || fontCssMap['Times New Roman'];
      if (p1) p1.innerHTML = `${escapeHtml(v1)} <span class="cc-annot-badge">L1 · Centered Bold</span>`;
      if (p2) p2.innerHTML = `${escapeHtml(v2)} <span class="cc-annot-badge">L2 · Left Bold</span>`;
      if (p3) p3.innerHTML = `${escapeHtml(v3)} <span class="cc-annot-badge">L3 · Left Bold Italic</span>`;
      if (p4) p4.textContent = v4;
      if (p5) p5.textContent = v5;
    };

    annotEl?.addEventListener('change', () => {
      sheetEl?.classList.toggle('cc-show-annot', Boolean(annotEl.checked));
    });
    [l1El, l2El, l3El, l4El, l5El, fontEl].forEach((el) => {
      el?.addEventListener('input', sync);
      el?.addEventListener('change', sync);
    });
    dlBtn?.addEventListener('click', () => {
      downloadApaPaperDocx({
        paperType: 'student',
        fontFamily: fontEl?.value || 'Times New Roman',
        level1: l1El?.value,
        level2: l2El?.value,
        level3: l3El?.value,
        level4: l4El?.value,
        level5: l5El?.value,
        includeTitlePage: true,
        includeAllHeadingLevels: true,
        includeReferences: true,
        filename: 'APA-7-Headings-Levels-1-5-CitationCheckup.docx'
      });
      trackToolEvent('cc_docx_export', { style: 'apa7', source: 'apa_heading_levels' });
      showToast('Downloaded APA 7th edition 5-level headings template (.docx).');
    });
    copyBtn?.addEventListener('click', async () => {
      const outline = [
        `Level 1 (Centered, Bold): ${l1El?.value.trim() || 'Method'}`,
        `Level 2 (Flush Left, Bold): ${l2El?.value.trim() || 'Participants and Setting'}`,
        `Level 3 (Flush Left, Bold Italic): ${l3El?.value.trim() || 'Sampling Criteria'}`,
        `Level 4 (Indented 0.5", Bold, Run-In): ${ensureDot(l4El?.value.trim() || 'Inclusion Thresholds.')}`,
        `Level 5 (Indented 0.5", Bold Italic, Run-In): ${ensureDot(l5El?.value.trim() || 'Campus Commuter Subgroup.')}`
      ].join('\n');
      try {
        await navigator.clipboard.writeText(outline);
        showToast('Copied APA 7 Levels 1–5 heading outline.');
      } catch {
        showToast('Select and copy the heading outline from the preview sheet.');
      }
    });
    sync();
    return;
  }

  if (preset === 'apa_running_header') {
    let hdrMode = 'student';
    const rhWrap = document.getElementById('cc-apa-hdr-rh-wrap');
    const rhEl = document.getElementById('cc-apa-hdr-rh');
    const countEl = document.getElementById('cc-apa-hdr-count');
    const startEl = document.getElementById('cc-apa-hdr-start');
    const fontEl = document.getElementById('cc-apa-hdr-font');
    const warnEl = document.getElementById('cc-apa-hdr-warn');
    const stripLabel = document.getElementById('cc-apa-hdr-strip-label');
    const p1 = document.getElementById('cc-apa-hdr-p1');
    const p2 = document.getElementById('cc-apa-hdr-p2');
    const p3 = document.getElementById('cc-apa-hdr-p3');
    const tabGdocs = document.getElementById('cc-apa-tab-gdocs');
    const tabWord = document.getElementById('cc-apa-tab-word');
    const panelGdocs = document.getElementById('cc-apa-panel-gdocs');
    const panelWord = document.getElementById('cc-apa-panel-word');
    const dlBtn = document.getElementById('cc-apa-hdr-dl');
    const copyBtn = document.getElementById('cc-apa-hdr-copy');

    const sync = () => {
      const start = Math.max(1, parseInt(startEl?.value || '1', 10) || 1);
      const rawRh = rhEl?.value || '';
      const hasOldPrefix = /^running\s+head\s*:/i.test(rawRh.trim());
      const cleanRaw = rawRh.trim().replace(/^running\s+head\s*:\s*/i, '').replace(/\s+/g, ' ').toUpperCase();
      const clamped = formatApaRunningHead(rawRh, 50);
      const font = fontEl?.value || 'Times New Roman';

      if (rhWrap) rhWrap.hidden = hdrMode !== 'professional';
      if (countEl) {
        const len = cleanRaw.length;
        countEl.textContent =
          len > 50
            ? `${len} / 50 characters — exceeds APA 7 limit (export clamps to 50 chars)`
            : `${len} / 50 characters (APA 7 compliant)`;
      }
      if (warnEl) {
        if (hdrMode === 'professional' && (hasOldPrefix || cleanRaw.length > 50)) {
          const notes = [];
          if (hasOldPrefix) notes.push('APA 7th edition removed the "Running head:" prefix—our export strips it automatically.');
          if (cleanRaw.length > 50) notes.push('Shorten your running head to 50 characters or fewer (including spaces).');
          warnEl.textContent = notes.join(' ');
          warnEl.hidden = false;
        } else {
          warnEl.hidden = true;
        }
      }
      if (stripLabel) {
        stripLabel.textContent =
          hdrMode === 'professional'
            ? `Professional Paper · ALL-CAPS Running Head + Page # (${fontLabelMap[font] || 'Times New Roman 12pt'})`
            : `Student Paper · Page Number Only (${fontLabelMap[font] || 'Times New Roman 12pt'})`;
      }
      const renderMini = (el, num) => {
        if (!el) return;
        el.style.fontFamily = fontCssMap[font] || fontCssMap['Times New Roman'];
        if (hdrMode === 'professional') {
          el.style.justifyContent = 'space-between';
          el.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(clamped)}</span><span>${num}</span>`;
        } else {
          el.style.justifyContent = 'flex-end';
          el.innerHTML = `<span>${num}</span>`;
        }
      };
      renderMini(p1, start);
      renderMini(p2, start + 1);
      renderMini(p3, start + 2);
    };

    document.querySelectorAll('[data-apa-hdr-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hdrMode = btn.getAttribute('data-apa-hdr-mode') === 'professional' ? 'professional' : 'student';
        document.querySelectorAll('[data-apa-hdr-mode]').forEach((b) => {
          const active = b.getAttribute('data-apa-hdr-mode') === hdrMode;
          b.className = `cc-btn ${active ? 'cc-btn--primary' : 'cc-btn--secondary'} cc-btn--compact`;
        });
        sync();
      });
    });

    tabGdocs?.addEventListener('click', () => {
      tabGdocs.className = 'cc-btn cc-btn--primary cc-btn--compact';
      tabWord.className = 'cc-btn cc-btn--secondary cc-btn--compact';
      tabGdocs.setAttribute('aria-selected', 'true');
      tabWord.setAttribute('aria-selected', 'false');
      panelGdocs.hidden = false;
      panelWord.hidden = true;
    });
    tabWord?.addEventListener('click', () => {
      tabWord.className = 'cc-btn cc-btn--primary cc-btn--compact';
      tabGdocs.className = 'cc-btn cc-btn--secondary cc-btn--compact';
      tabWord.setAttribute('aria-selected', 'true');
      tabGdocs.setAttribute('aria-selected', 'false');
      panelWord.hidden = false;
      panelGdocs.hidden = true;
    });

    [rhEl, startEl, fontEl].forEach((el) => {
      el?.addEventListener('input', sync);
      el?.addEventListener('change', sync);
    });

    dlBtn?.addEventListener('click', () => {
      downloadApaPaperDocx({
        paperType: hdrMode,
        runningHead: rhEl?.value,
        fontFamily: fontEl?.value || 'Times New Roman',
        includeTitlePage: true,
        includeReferences: true,
        filename: `APA-7-Auto-Header-${hdrMode}-CitationCheckup.docx`
      });
      trackToolEvent('cc_docx_export', { style: 'apa7', source: `apa_header_${hdrMode}` });
      showToast('Downloaded APA 7 .docx with dynamic OpenXML PAGE header.');
    });

    copyBtn?.addEventListener('click', async () => {
      const start = Math.max(1, parseInt(startEl?.value || '1', 10) || 1);
      const txt = hdrMode === 'professional' ? `${formatApaRunningHead(rhEl?.value, 50)}\t${start}` : `${start}`;
      try {
        await navigator.clipboard.writeText(txt);
        showToast(hdrMode === 'professional' ? 'Copied ALL-CAPS APA 7 running head.' : 'Copied page number label.');
      } catch {
        showToast('Select and copy the header text from the preview strip.');
      }
    });
    sync();
    return;
  }

  if (preset === 'apa_google_docs_template') {
    let paperType = 'student';
    const titleEl = document.getElementById('cc-apa-gd-title');
    const authorEl = document.getElementById('cc-apa-gd-author');
    const affilEl = document.getElementById('cc-apa-gd-affil');
    const courseEl = document.getElementById('cc-apa-gd-course');
    const instEl = document.getElementById('cc-apa-gd-instructor');
    const dateEl = document.getElementById('cc-apa-gd-date');
    const fontEl = document.getElementById('cc-apa-gd-font');
    const optTp = document.getElementById('cc-apa-gd-opt-tp');
    const optSec = document.getElementById('cc-apa-gd-opt-sec');
    const optRef = document.getElementById('cc-apa-gd-opt-ref');
    const specEl = document.getElementById('cc-apa-gd-spec');
    const prevEl = document.getElementById('cc-apa-gd-preview');
    const hdrEl = document.getElementById('cc-apa-gd-prev-hdr');
    const ttlEl = document.getElementById('cc-apa-gd-prev-title');
    const metaEl = document.getElementById('cc-apa-gd-prev-meta');
    const dlBtn = document.getElementById('cc-apa-gd-dl');
    const copyBtn = document.getElementById('cc-apa-gd-copy');

    const sync = () => {
      const ttl = titleEl?.value.trim() || 'Sleep Regularity and Study Retention Among First-Year College Students';
      const author = authorEl?.value.trim() || 'Maya Lin';
      const affil = affilEl?.value.trim() || 'Department of Psychology, State University';
      const crs = courseEl?.value.trim() || 'PSY 201: Research Methods';
      const inst = instEl?.value.trim() || 'Dr. Elena Brooks';
      const dt = formatApaDate(dateEl?.value || '2026-12-28') || 'December 28, 2026';
      const font = fontEl?.value || 'Times New Roman';

      if (specEl) specEl.textContent = `${fontLabelMap[font] || 'Times New Roman 12pt'} · US Letter · Dynamic Header`;
      if (prevEl) prevEl.style.fontFamily = fontCssMap[font] || fontCssMap['Times New Roman'];
      if (hdrEl) {
        if (paperType === 'professional') {
          hdrEl.style.justifyContent = 'space-between';
          hdrEl.innerHTML = `<span>${escapeHtml(formatApaRunningHead(ttl, 50))}</span><span>1</span>`;
        } else {
          hdrEl.style.justifyContent = 'flex-end';
          hdrEl.textContent = '1';
        }
      }
      if (ttlEl) ttlEl.textContent = ttl;
      if (metaEl) {
        const lines = paperType === 'student' ? [author, affil, crs, inst, dt] : [author, affil];
        metaEl.innerHTML = lines.map((l) => `<div>${escapeHtml(l)}</div>`).join('');
      }
    };

    document.querySelectorAll('[data-apa-gd-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        paperType = btn.getAttribute('data-apa-gd-type') === 'professional' ? 'professional' : 'student';
        document.querySelectorAll('[data-apa-gd-type]').forEach((b) => {
          const active = b.getAttribute('data-apa-gd-type') === paperType;
          b.className = `cc-btn ${active ? 'cc-btn--primary' : 'cc-btn--secondary'} cc-btn--compact`;
        });
        sync();
      });
    });

    [titleEl, authorEl, affilEl, courseEl, instEl, dateEl, fontEl, optTp, optSec, optRef].forEach((el) => {
      el?.addEventListener('input', sync);
      el?.addEventListener('change', sync);
    });

    dlBtn?.addEventListener('click', () => {
      downloadApaPaperDocx({
        paperType,
        paperTitle: titleEl?.value,
        authorName: authorEl?.value,
        affiliation: affilEl?.value,
        courseName: courseEl?.value,
        instructorName: instEl?.value,
        dateText: dateEl?.value,
        fontFamily: fontEl?.value || 'Times New Roman',
        includeTitlePage: optTp?.checked !== false,
        includeAllHeadingLevels: Boolean(optSec?.checked),
        includeReferences: optRef?.checked !== false,
        filename: 'APA-7-Google-Docs-Template-CitationCheckup.docx'
      });
      trackToolEvent('cc_docx_export', { style: 'apa7', source: 'apa_google_docs_template' });
      showToast('Downloaded Google Docs–ready APA 7 .docx template.');
    });

    copyBtn?.addEventListener('click', async () => {
      const lines = [
        titleEl?.value.trim() || 'Paper Title',
        '',
        authorEl?.value.trim() || 'Maya Lin',
        affilEl?.value.trim() || 'Department of Psychology, State University',
        courseEl?.value.trim() || 'PSY 201: Research Methods',
        instEl?.value.trim() || 'Dr. Elena Brooks',
        formatApaDate(dateEl?.value || '2026-12-28') || 'December 28, 2026'
      ];
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
        showToast('Copied APA 7 title block.');
      } catch {
        showToast('Select and copy the title block from the preview card.');
      }
    });
    sync();
  }
}

/* ==========================================================================
   SK-10: MLA 9 In-Text Citation Builder (SK-10)
   ========================================================================== */
function initSk10InTextBuilder(mainEl) {
  const kindEl = document.getElementById('cc-itc-authors');
  if (!kindEl) return;
  const a1Wrap = document.getElementById('cc-itc-a1-wrap');
  const a1Label = document.getElementById('cc-itc-a1-label');
  const a1El = document.getElementById('cc-itc-a1');
  const a2Wrap = document.getElementById('cc-itc-a2-wrap');
  const a2El = document.getElementById('cc-itc-a2');
  const titleWrap = document.getElementById('cc-itc-title-wrap');
  const titleEl = document.getElementById('cc-itc-title');
  const locTypeEl = document.getElementById('cc-itc-locator');
  const locWrap = document.getElementById('cc-itc-loc-wrap');
  const locLabel = document.getElementById('cc-itc-loc-label');
  const locEl = document.getElementById('cc-itc-loc');
  const outP = document.getElementById('cc-itc-out-parenthetical');
  const outN = document.getElementById('cc-itc-out-narrative');
  const noteEl = document.getElementById('cc-itc-note');
  const copyP = document.getElementById('cc-itc-copy-parenthetical');
  const copyN = document.getElementById('cc-itc-copy-narrative');

  const locatorUi = {
    page: { label: 'Page Number (e.g., 142 or 142–145)', placeholder: '142', note: 'No comma between the author\u2019s last name and the page number. The period goes after the closing parenthesis.' },
    time: { label: 'Time Range (e.g., 00:01:15–00:01:30)', placeholder: '00:01:15–00:01:30', note: 'Copy the time range exactly as the media player shows it. MLA uses no comma before a time stamp.' },
    par: { label: 'Paragraph Number (e.g., 4)', placeholder: '4', note: 'When a web source has no page numbers, cite the paragraph with par. Never invent page numbers for a web page.' },
    none: { label: 'Locator', placeholder: '', note: 'If the source has no page, paragraph, or time markers, cite the author\u2019s last name alone.' }
  };

  const sync = () => {
    const kind = kindEl.value;
    const lt = locTypeEl?.value || 'page';
    if (a1Wrap) a1Wrap.hidden = kind === 'none';
    if (a2Wrap) a2Wrap.hidden = kind !== 'two';
    if (titleWrap) titleWrap.hidden = kind !== 'none';
    if (a1Label) {
      a1Label.textContent = kind === 'corporate'
        ? 'Corporate / Group Author (e.g., American Dental Association)'
        : kind === 'three'
          ? 'First Author\u2019s Last Name (followed by et al.)'
          : 'Author\u2019s Last Name';
    }
    const ui = locatorUi[lt] || locatorUi.page;
    if (locWrap) locWrap.hidden = lt === 'none';
    if (locLabel) locLabel.textContent = ui.label;
    if (locEl) locEl.placeholder = ui.placeholder;
    if (noteEl) noteEl.textContent = ui.note;

    const res = buildMlaInTextCitation({
      authors: kind,
      author1: a1El?.value || '',
      author2: a2El?.value || '',
      title: titleEl?.value || '',
      locatorType: lt,
      locator: locEl?.value || ''
    });
    if (outP) outP.textContent = res.complete ? res.parenthetical : 'Enter an author or title to build the citation';
    if (outN) outN.textContent = res.complete ? res.narrative : '\u2014';
    return res;
  };

  const copy = async (getText) => {
    const text = getText();
    if (!text || text === '\u2014' || text.startsWith('Enter an author')) {
      showToast('Fill in the author or title first.');
      return;
    }
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast(`Copied: ${text}`);
      trackToolEvent('copy_in_text_citation', { style: 'mla9' });
    } catch {
      showToast('Copy blocked by browser. Select the text manually.');
    }
  };

  copyP?.addEventListener('click', () => copy(() => (outP?.textContent || '').trim()));
  copyN?.addEventListener('click', () => copy(() => (outN?.textContent || '').trim()));
  [kindEl, a1El, a2El, titleEl, locTypeEl, locEl].forEach((el) => {
    el?.addEventListener('input', sync);
    el?.addEventListener('change', sync);
  });
  sync();
}

/* ==========================================================================
   Bootstrap All Active Page Modules
   ========================================================================== */
function bootstrapApp() {
  initWorkingListUi();

  const mainEl = document.getElementById('cc-main');
  if (!mainEl) return;
  const skeleton = mainEl.getAttribute('data-skeleton');

  if (skeleton === 'SK-1') initSk1Checker(mainEl);
  else if (skeleton === 'SK-2') initSk2Verifier(mainEl);
  else if (skeleton === 'SK-3') initSk3Generator(mainEl);
  else if (skeleton === 'SK-4') initSk4Disclosure(mainEl);
  else if (skeleton === 'SK-5') initSk5Batch(mainEl);
  else if (skeleton === 'SK-7') initSk7TemplateHub();
  else if (skeleton === 'SK-8') initSk8MlaFormatTool(mainEl);
  else if (skeleton === 'SK-9') initSk9ApaFormatTool(mainEl);
  else if (skeleton === 'SK-10') initSk10InTextBuilder(mainEl);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapApp);
  } else {
    bootstrapApp();
  }
}
