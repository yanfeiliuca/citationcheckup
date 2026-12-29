/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Comprehensive Unit, Integration, Static HTML/SEO/Link Integrity, and P0 Compliance Test Suite.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildDocxBytes,
  buildMlaPaperDocxBytes,
  buildApaPaperDocxBytes,
  createStoredZip,
  extractDocumentXmlFromZip,
  extractZipEntryText,
  formatMlaDate,
  formatApaDate,
  formatApaRunningHead,
  readDocxBuffer
} from '../src/client/docx-io.js';
import {
  SAMPLE_PAPERS,
  runCitationAudit
} from '../src/client/audit-engine.js';
import {
  alphabetizeCitations,
  buildMlaInTextCitation,
  formatCitationItem,
  truncateWords
} from '../src/client/citation-engine.js';
import {
  extractDoisFromDirtyText,
  parseBibtexBatch,
  parseRisBatch
} from '../src/client/batch-engine.js';
import { LIMITS } from '../src/client/limits.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const ROUTES_MATRIX = JSON.parse(
  fs.readFileSync(path.join(SRC_DIR, 'data', 'routes-copy-matrix.json'), 'utf8')
);

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}\n        ${err.stack || err.message}`);
  }
}

console.log('[Made by Gemini] Running CitationCheckup 07-frontend Test Suite...\n');

/* ==========================================================================
   1. OOXML .docx Reader & Writer Tests (docx-io.js)
   ========================================================================== */
await runTest('docx-io: buildDocxBytes generates valid OOXML with w:hanging="720" and <w:i/> italics', async () => {
  const entries = [
    'Kowalski, T. R., & Mensah, D. A. (2025). Sleep regularity and exam recall. *Journal of Campus Learning*, *19*(2), 142–158.'
  ];
  const bytes = buildDocxBytes(entries, { style: 'apa7' });
  assert.ok(bytes instanceof Uint8Array && bytes.byteLength > 500, 'Expected non-empty .docx bytes');

  const extracted = await extractDocumentXmlFromZip(bytes);
  assert.ok(extracted.entryNames.includes('word/document.xml'), 'Missing word/document.xml');
  assert.ok(extracted.entryNames.includes('word/styles.xml'), 'Missing word/styles.xml');
  assert.ok(extracted.xml.includes('w:hanging="720"'), 'Missing true 0.5" hanging indent w:hanging="720"');
  assert.ok(extracted.xml.includes('w:left="720"'), 'Missing w:left="720"');
  assert.ok(extracted.xml.includes('w:line="480"'), 'Missing double spacing w:line="480"');
  assert.ok(extracted.xml.includes('<w:i/>'), 'Missing italic <w:i/> run');
  assert.ok(extracted.xml.includes('<w:b/>'), 'APA 7 heading "References" should be bold');
});

await runTest('docx-io: buildMlaPaperDocxBytes generates 6-file OOXML with word/header1.xml dynamic PAGE field & optional titlePg', async () => {
  assert.equal(formatMlaDate('2026-12-20'), '20 Dec. 2026');
  assert.equal(formatMlaDate('2026-06-05'), '5 June 2026');
  assert.equal(formatMlaDate('2026-05-01'), '1 May 2026');

  const bytesDefault = buildMlaPaperDocxBytes({
    studentName: 'Maya Lin',
    coAuthors: ['Jordan Alvarez'],
    instructorName: 'Dr. Robert Hayes',
    courseName: 'ENG 101',
    dateText: '2026-12-20',
    paperTitle: 'Quiet Spaces and Reading Stamina',
    fontFamily: 'Georgia',
    includeSectionHeadings: true,
    includeWorksCited: true
  });
  const docDefault = await extractZipEntryText(bytesDefault, 'word/document.xml');
  const hdrDefault = await extractZipEntryText(bytesDefault, 'word/header1.xml');
  assert.equal(docDefault.entryNames.length, 6, `Expected 6 OOXML files, found ${docDefault.entryNames.length}`);
  assert.ok(docDefault.entryNames.includes('word/header1.xml'), 'Missing word/header1.xml');
  assert.ok(hdrDefault.xml.includes(' PAGE '), 'Missing dynamic PAGE field in word/header1.xml');
  assert.ok(hdrDefault.xml.includes('Lin and Alvarez'), 'Expected co-author header "Lin and Alvarez"');
  assert.ok(docDefault.xml.includes('r:id="rId2"'), 'Missing r:id="rId2" headerReference');
  assert.ok(docDefault.xml.includes('w:header="720"'), 'Missing 0.5" header margin w:header="720"');
  assert.ok(docDefault.xml.includes('w:top="1440"'), 'Missing 1" top margin w:top="1440"');
  assert.ok(docDefault.xml.includes('w:line="480"'), 'Missing double spacing w:line="480"');
  assert.ok(docDefault.xml.includes('w:firstLine="720"'), 'Missing 0.5" first-line indent');
  assert.ok(docDefault.xml.includes('w:hanging="720"'), 'Missing 0.5" hanging indent for Works Cited');
  assert.ok(docDefault.xml.includes('20 Dec. 2026'), 'Missing MLA formatted date');
  assert.ok(!docDefault.xml.includes('<w:titlePg/>'), 'Should not emit <w:titlePg/> by default');

  const bytesSuppressed = buildMlaPaperDocxBytes({
    studentName: 'Smith',
    suppressFirstPageHeader: true
  });
  const docSuppressed = await extractZipEntryText(bytesSuppressed, 'word/document.xml');
  assert.ok(docSuppressed.xml.includes('<w:titlePg/>'), 'Expected <w:titlePg/> when suppressFirstPageHeader=true');
});

await runTest('docx-io: buildApaPaperDocxBytes generates 6-file APA 7 OOXML (Student page-only, Pro ALL-CAPS running head <=50, Levels 1–5)', async () => {
  assert.equal(formatApaDate('2026-12-28'), 'December 28, 2026');
  assert.equal(formatApaRunningHead('Running head: Sleep Regularity and Study Retention'), 'SLEEP REGULARITY AND STUDY RETENTION');
  assert.ok(formatApaRunningHead('A'.repeat(80), 50).length <= 50, 'Running head must clamp to <=50 chars');

  const studentBytes = buildApaPaperDocxBytes({
    paperType: 'student',
    paperTitle: 'Sleep Regularity and Study Retention',
    authorName: 'Maya Lin',
    affiliation: 'Department of Psychology, State University',
    courseName: 'PSY 201: Research Methods',
    instructorName: 'Dr. Elena Brooks',
    dateText: '2026-12-28',
    fontFamily: 'Times New Roman',
    includeTitlePage: true,
    includeAllHeadingLevels: true,
    includeReferences: true
  });
  const docStu = await extractZipEntryText(studentBytes, 'word/document.xml');
  const hdrStu = await extractZipEntryText(studentBytes, 'word/header1.xml');
  assert.equal(docStu.entryNames.length, 6, `Expected 6 OOXML files, found ${docStu.entryNames.length}`);
  assert.ok(hdrStu.xml.includes(' PAGE '), 'Missing dynamic PAGE field in APA student header1.xml');
  assert.ok(!hdrStu.xml.includes('SLEEP REGULARITY'), 'Student APA 7 header must NOT contain running head text');
  assert.ok(docStu.xml.includes('December 28, 2026'), 'Missing APA 7 US date format');
  assert.ok(docStu.xml.includes('Inclusion Thresholds.'), 'Missing Level 4 inline run-in heading');
  assert.ok(docStu.xml.includes('Campus Commuter Subgroup.'), 'Missing Level 5 inline bold-italic run-in heading');
  assert.ok(docStu.xml.includes('w:hanging="720"'), 'Missing 0.5" hanging indent on References');

  const proBytes = buildApaPaperDocxBytes({
    paperType: 'professional',
    paperTitle: 'Sleep Regularity and Study Retention',
    runningHead: 'Running head: Sleep Regularity and Study Retention',
    fontFamily: 'Calibri',
    includeTitlePage: true,
    includeReferences: true
  });
  const docPro = await extractZipEntryText(proBytes, 'word/document.xml');
  const hdrPro = await extractZipEntryText(proBytes, 'word/header1.xml');
  assert.ok(hdrPro.xml.includes('SLEEP REGULARITY AND STUDY RETENTION'), 'Expected ALL-CAPS running head in Pro header1.xml');
  assert.ok(!/running\s+head:/i.test(hdrPro.xml), 'Obsolete APA 6 "Running head:" prefix must be stripped');
  assert.ok(hdrPro.xml.includes('w:pos="9360"'), 'Missing right-aligned tab stop for professional running head');
  assert.ok(docPro.xml.includes('w:sz w:val="22"'), 'Expected 11pt (w:val="22") for Calibri APA 7 font');
  assert.ok(docPro.xml.includes('Author Note'), 'Expected Author Note section on Professional title page');
});

await runTest('docx-io: readDocxBuffer skips word/media/* in O(1) and preserves paragraphs + italics losslessly', async () => {
  const bodyPara = 'Students should format titles accurately (Kowalski & Mensah, 2025).';
  const refEntry = 'Kowalski, T. R., & Mensah, D. A. (2025). Sleep regularity. *Journal of Campus Learning*, *19*(2), 142–158.';

  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>${bodyPara}</w:t></w:r></w:p>
    <w:p><w:r><w:t>References</w:t></w:r></w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">Kowalski, T. R., &amp; Mensah, D. A. (2025). Sleep regularity. </w:t></w:r>
      <w:r><w:rPr><w:i/></w:rPr><w:t>Journal of Campus Learning</w:t></w:r>
      <w:r><w:t xml:space="preserve">, </w:t></w:r>
      <w:r><w:rPr><w:i/></w:rPr><w:t>19</w:t></w:r>
      <w:r><w:t xml:space="preserve">(2), 142–158.</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;

  const hugeFakeImage = new Uint8Array(64 * 1024).fill(0x89);
  const zipWithMedia = createStoredZip([
    { name: 'word/media/huge.png', content: hugeFakeImage },
    { name: 'word/document.xml', content: docXml }
  ]);

  const parsed = await readDocxBuffer(zipWithMedia);
  assert.equal(parsed.skippedMediaCount, 1, 'Expected skippedMediaCount === 1');
  assert.equal(parsed.detectedHeading, 'References');
  assert.equal(parsed.detectedStyleHint, 'apa7');
  assert.equal(parsed.bodyText, bodyPara);
  assert.equal(parsed.referencesText, refEntry);
});

await runTest('docx-io: rejects archives exceeding 10 MB safety limit', async () => {
  const oversized = new Uint8Array(LIMITS.maxDocxBytes + 16);
  await assert.rejects(() => readDocxBuffer(oversized), (err) => err.code === 'DOCX_SIZE_CAP');
});

/* ==========================================================================
   2. Bidirectional Citation Audit Tests (audit-engine.js)
   ========================================================================== */
await runTest('audit-engine: APA 7 sample detects Matched, Orphan In-Text, Uncited, Needs Review, and Format Warnings', () => {
  const report = runCitationAudit(SAMPLE_PAPERS.apa7);
  assert.equal(report.blockedByHardCap, false);
  assert.ok(report.matchedPairs.length >= 2, `Expected >=2 matchedPairs, got ${report.matchedPairs.length}`);
  assert.ok(
    report.orphanInText.some((o) => /Patel/i.test(o.inText || o.sentence)),
    'Expected orphan in-text citation (Patel, 2023)'
  );
  assert.ok(
    report.uncitedReferences.some((u) => /Vance/i.test(u.refEntry)),
    'Expected uncited reference (Vance, 2022)'
  );
  assert.ok(
    report.needsReview.some((nr) => /Kowalsky/i.test(nr.highlightedHtml || nr.reason)),
    'Expected Needs Review 1-char typo (Kowalsky)'
  );
  assert.ok(
    report.formatWarnings.length >= 2,
    `Expected >=2 format warnings (& vs and, et al., bare doi), got ${report.formatWarnings.length}`
  );
});

await runTest('audit-engine: MLA 9 sample detects Matched, Orphan In-Text, Uncited, Needs Review, and Format Warnings', () => {
  const report = runCitationAudit(SAMPLE_PAPERS.mla9);
  assert.equal(report.blockedByHardCap, false);
  assert.ok(report.matchedPairs.length >= 2, `Expected >=2 MLA matchedPairs, got ${report.matchedPairs.length}`);
  assert.ok(
    report.orphanInText.some((o) => /Patel/i.test(o.inText || o.sentence)),
    'Expected MLA orphan in-text (Patel 34)'
  );
  assert.ok(
    report.uncitedReferences.some((u) => /Vance/i.test(u.refEntry)),
    'Expected MLA uncited reference (Vance)'
  );
  assert.ok(report.needsReview.length >= 1, 'Expected MLA Needs Review card');
  assert.ok(
    report.formatWarnings.some((fw) => /Kowalski, p\. 149/i.test(fw.original)),
    'Expected MLA format warning for (Kowalski, p. 149)'
  );
});

await runTest('audit-engine: flags prefixless bare DOIs (10.1037/amp0000123) while accepting https://doi.org/...', () => {
  const report = runCitationAudit({
    style: 'apa7',
    bodyText: 'Empirical findings support this approach (Smith, 2024; Doe, 2024).',
    referencesText: [
      'Smith, J. (2024). Bare DOI example. *Journal of Testing*, *12*(1), 1–10. 10.1037/amp0000123',
      'Doe, A. (2024). Standard DOI URL. *Journal of Testing*, *12*(2), 11–20. https://doi.org/10.1037/amp0000456'
    ].join('\n\n')
  });

  const bareWarning = report.formatWarnings.find((fw) => fw.original.includes('10.1037/amp0000123'));
  assert.ok(bareWarning, 'Expected format warning for prefixless bare DOI 10.1037/amp0000123');
  assert.equal(bareWarning.suggestion, 'https://doi.org/10.1037/amp0000123');
  assert.ok(
    !report.formatWarnings.some((fw) => fw.original.includes('10.1037/amp0000456')),
    'Valid https://doi.org/10.1037/amp0000456 must NOT trigger a bare DOI warning'
  );
});

/* ==========================================================================
   3. Citation Formatting & Batch Conversion Tests (citation-engine.js, batch-engine.js)
   ========================================================================== */
await runTest('citation-engine: enforces MLA 9 no-author ChatGPT prompt-first & APA 7 [Generative AI chat]', () => {
  const out = formatCitationItem({
    sourceType: 'ai_chat',
    aiProvider: 'chatgpt',
    company: 'OpenAI',
    platform: 'ChatGPT',
    model: 'GPT-4o',
    date: '2026-02-10',
    prompt: 'Trace three examples of dramatic irony',
    url: 'https://chatgpt.com'
  });

  assert.ok(
    out.apa7.reference.startsWith('OpenAI. (2026, February 10).') &&
      out.apa7.reference.includes('[Generative AI chat]'),
    `Unexpected APA 7 AI format: ${out.apa7.reference}`
  );
  assert.ok(
    out.mla9.reference.startsWith('"Trace three examples of dramatic irony" prompt.') &&
      out.mla9.reference.includes('*ChatGPT*, model GPT-4o, OpenAI, 10 Feb. 2026'),
    `Unexpected MLA 9 AI format: ${out.mla9.reference}`
  );
});

await runTest('citation-engine: truncates TikTok captions cleanly at 20 words', () => {
  const longCaption =
    'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone twentytwo';
  const trunc = truncateWords(longCaption, 20);
  assert.equal(trunc.wordCount, 22);
  assert.equal(trunc.wasTruncated, true);
  assert.equal(trunc.truncated.split(/\s+/).length, 20);

  const tk = formatCitationItem({
    sourceType: 'tiktok',
    displayName: 'Study Lab',
    handle: '@studylab',
    date: '2026-01-19',
    caption: longCaption,
    url: 'https://www.tiktok.com/@studylab/video/123456'
  });
  assert.ok(!tk.apa7.reference.includes('twentyone'), 'TikTok APA 7 title should truncate after 20 words');
});

await runTest('batch-engine: BibTeX parser strips {DNA} braces, decodes TeX accents, and normalizes DOIs', () => {
  const bib = `@article{muller2025,
  author = {M{\\"u}ller, Ren{\\'e} and {World Health Organization}},
  title = {Protection of {DNA} Sequencing in {APA} Labs--A Review},
  journal = {Journal of Campus Science},
  year = {2025},
  volume = {8},
  pages = {10--22},
  doi = {10.5555/jcs.2025.8}
}`;
  const res = parseBibtexBatch(bib, { style: 'apa7' });
  assert.equal(res.totalDetected, 1);
  const entry = res.entries[0];
  assert.ok(!entry.includes('{') && !entry.includes('}'), `Braces leaked into BibTeX output: ${entry}`);
  assert.ok(entry.includes('Müller') && entry.includes('René') || entry.includes('R.'), `TeX accent failed: ${entry}`);
  assert.ok(entry.includes('https://doi.org/10.5555/jcs.2025.8'), `DOI normalization failed: ${entry}`);
});

await runTest('batch-engine: RIS parser & dirty DOI extractor work locally', () => {
  const ris = `TY  - JOUR\nAU  - Alvarez, Maria J.\nTI  - Academic writing in digital seminars\nJO  - Writing Review\nPY  - 2024\nDO  - 10.5555/wr.2024.1\nER  -`;
  const risRes = parseRisBatch(ris, { style: 'apa7' });
  assert.equal(risRes.totalDetected, 1);
  assert.ok(risRes.entries[0].includes('Alvarez, M. J. (2024).'));

  const dirty = extractDoisFromDirtyText(
    'See https://doi.org/10.1038/s41586-020-2649-2, also 10.1126/science.abf1046 and duplicate 10.1038/s41586-020-2649-2.'
  );
  assert.equal(dirty.totalDetected, 2);
});

await runTest('citation-engine: alphabetizeCitations ignores A/An/The & adds 2025a/2025b disambiguation', () => {
  const sorted = alphabetizeCitations(
    [
      'Zeller, A. (2024). *Zebra notes*. Press.',
      'The Atlantic Group. (2025). *Beta report*. Press.',
      'Alvarez, M. (2025). *Second study*. Press.',
      'Alvarez, M. (2025). *First study*. Press.'
    ],
    'apa7'
  );
  assert.ok(sorted.entries[0].startsWith('Alvarez, M. (2025a).'), `Expected 2025a first, got ${sorted.entries[0]}`);
  assert.ok(sorted.entries[1].startsWith('Alvarez, M. (2025b).'), `Expected 2025b second, got ${sorted.entries[1]}`);
  assert.ok(sorted.entries[2].startsWith('The Atlantic Group.'), `Expected "The Atlantic" before Zeller, got ${sorted.entries[2]}`);
  assert.ok(sorted.entries[3].startsWith('Zeller, A.'), `Expected Zeller last, got ${sorted.entries[3]}`);
});

await runTest('MLA 9 in-text citation builder: author variants, locators and edge cases', () => {
  const one = buildMlaInTextCitation({ authors: 'one', author1: 'Kowalski', locatorType: 'page', locator: '142' });
  assert.equal(one.parenthetical, '(Kowalski 142)');
  assert.equal(one.narrative, 'Kowalski explains that … (142).');

  const two = buildMlaInTextCitation({ authors: 'two', author1: 'Kowalski', author2: 'Mensah', locatorType: 'page', locator: '142-145' });
  assert.equal(two.parenthetical, '(Kowalski and Mensah 142–145)', 'page ranges should use an en dash');
  assert.equal(two.narrative, 'Kowalski and Mensah explain that … (142–145).');

  const three = buildMlaInTextCitation({ authors: 'three', author1: 'Kowalski', author2: 'Mensah', locatorType: 'page', locator: '198' });
  assert.equal(three.parenthetical, '(Kowalski et al. 198)');

  const corp = buildMlaInTextCitation({ authors: 'corporate', author1: 'American Dental Association', locatorType: 'none', locator: '42' });
  assert.equal(corp.parenthetical, '(American Dental Association)', 'locatorType none must drop the page');

  const noAuthor = buildMlaInTextCitation({ authors: 'none', title: 'Sleep Regularity and Exam Recall', locatorType: 'par', locator: '4' });
  assert.equal(noAuthor.parenthetical, '("Sleep Regularity and Exam Recall" par. 4)');

  const time = buildMlaInTextCitation({ authors: 'two', author1: 'Kowalski', author2: 'Mensah', locatorType: 'time', locator: '00:01:15–00:01:30' });
  assert.equal(time.parenthetical, '(Kowalski and Mensah 00:01:15–00:01:30)');

  const empty = buildMlaInTextCitation({ authors: 'one', author1: '', locatorType: 'page', locator: '12' });
  assert.equal(empty.complete, false);
  assert.equal(empty.parenthetical, '');
});

/* ==========================================================================
   4. Compiled dist/ Artifact Verification (28 Routes + 404 + SEO + Links + Compliance)
   ========================================================================== */
await runTest('dist/: CSS, 9 JS modules, 28 canonical routes, 404.html, sitemap.xml, robots.txt, _redirects, _headers exist', () => {
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'assets', 'styles.css')), 'Missing dist/assets/styles.css');
  const jsDir = path.join(DIST_DIR, 'assets', 'js');
  const jsFiles = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js'));
  assert.equal(jsFiles.length, 9, `Expected 9 JS modules in dist/assets/js, found ${jsFiles.length}`);

  for (const r of ROUTES_MATRIX.routes) {
    const htmlFile = r.path === '/' ? path.join(DIST_DIR, 'index.html') : path.join(DIST_DIR, r.path.slice(1), 'index.html');
    assert.ok(fs.existsSync(htmlFile), `Missing compiled route HTML: ${htmlFile}`);
  }
  assert.ok(fs.existsSync(path.join(DIST_DIR, '404.html')), 'Missing dist/404.html');
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'sitemap.xml')), 'Missing dist/sitemap.xml');
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'robots.txt')), 'Missing dist/robots.txt');
  assert.ok(fs.existsSync(path.join(DIST_DIR, '_redirects')), 'Missing dist/_redirects');
  assert.ok(fs.existsSync(path.join(DIST_DIR, '_headers')), 'Missing dist/_headers');
});

await runTest('dist/: all 28 routes + 404 pass <h1> count=1, JSON-LD parse, internal link integrity, and footer/drawer checks', () => {
  const validRoutes = new Set(ROUTES_MATRIX.routes.map((r) => r.path));
  const seenTitles = new Set();

  const filesToCheck = ROUTES_MATRIX.routes.map((r) => ({
    route: r,
    file: r.path === '/' ? path.join(DIST_DIR, 'index.html') : path.join(DIST_DIR, r.path.slice(1), 'index.html')
  }));
  filesToCheck.push({
    route: { path: '/404', indexability: 'noindex, nofollow', canonicalUrl: null, toolMode: '404' },
    file: path.join(DIST_DIR, '404.html')
  });

  for (const { route, file } of filesToCheck) {
    const html = fs.readFileSync(file, 'utf8');

    // 1. Strictly 1 <h1>
    const h1Matches = html.match(/<h1\b[^>]*>/gi) || [];
    assert.equal(h1Matches.length, 1, `Route ${route.path} has ${h1Matches.length} <h1> elements (expected 1)`);

    // 2. Unique <title>
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    assert.ok(titleMatch && titleMatch[1].trim().length > 0, `Missing <title> on ${route.path}`);
    assert.ok(!seenTitles.has(titleMatch[1]), `Duplicate <title> "${titleMatch[1]}" on ${route.path}`);
    seenTitles.add(titleMatch[1]);

    // 3. Robots meta & canonical
    assert.ok(
      html.includes(`<meta name="robots" content="${route.indexability}">`),
      `Robots meta mismatch on ${route.path}`
    );
    if (route.canonicalUrl) {
      assert.ok(
        html.includes(`<link rel="canonical" href="${route.canonicalUrl}">`),
        `Canonical URL mismatch on ${route.path}`
      );
    }

    // 4. Valid JSON-LD
    const ldRegex = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi;
    let ldMatch;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      const parsed = JSON.parse(ldMatch[1]);
      assert.ok(parsed['@context'] === 'https://schema.org', `Invalid @context in JSON-LD on ${route.path}`);
      if (parsed['@type'] === 'WebApplication') {
        assert.equal(parsed.offers?.price, '0', `WebApplication price must be "0" on ${route.path}`);
        assert.equal(parsed.offers?.priceCurrency, 'USD');
      }
    }

    // 5. Internal link integrity (every href="/..." must exist in 28 canonical routes)
    const hrefRegex = /href="(\/[^"#?]*)(?:[#?][^"]*)?"/g;
    let hrefMatch;
    while ((hrefMatch = hrefRegex.exec(html)) !== null) {
      const target = hrefMatch[1];
      if (target.startsWith('/assets/')) {
        const assetPath = path.join(DIST_DIR, target.slice(1));
        assert.ok(fs.existsSync(assetPath), `Dead asset link ${target} on ${route.path}`);
      } else {
        assert.ok(validRoutes.has(target), `Dead internal route link "${target}" found on ${route.path}`);
      }
    }

    // 6. Global Drawer, Toast, and 5 Footer Links
    assert.ok(html.includes('id="cc-working-drawer"'), `Missing Working List drawer on ${route.path}`);
    assert.ok(html.includes('id="cc-open-drawer-btn"'), `Missing drawer button on ${route.path}`);
    assert.ok(html.includes('id="cc-global-toast"'), `Missing global toast on ${route.path}`);
    assert.ok(html.includes('mailto:support@citationcheckup.com'), `Missing contact mailto on ${route.path}`);
    for (const reqFooter of ['/methodology', '/about', '/privacy', '/terms', '/cookies']) {
      assert.ok(html.includes(`href="${reqFooter}"`), `Missing footer link ${reqFooter} on ${route.path}`);
    }

    // 7. Route-specific interactive hooks
    if (route.path === '/cookies') {
      assert.ok(html.includes('data-clear-local-storage="true"'), 'Missing 1-click clear button on /cookies');
      assert.ok(html.includes('id="cc-cookies-wl-count"'), 'Missing #cc-cookies-wl-count on /cookies');
      assert.ok(html.includes('id="cc-cookies-clear-status"'), 'Missing #cc-cookies-clear-status on /cookies');
    }
    if (route.toolMode === 'ai_verify') {
      assert.ok(html.includes('id="cc-verify-input"') && html.includes('id="cc-run-verify-btn"'));
    }
    if (route.toolMode === 'disclosure') {
      assert.ok(html.includes('id="cc-disclosure-form"') && html.includes('id="cc-disclosure-output"'));
    }
  }
});

await runTest('dist/sitemap.xml, robots.txt, _redirects, _headers match route-contract.md', () => {
  const sitemap = fs.readFileSync(path.join(DIST_DIR, 'sitemap.xml'), 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, 36, `sitemap.xml must contain strictly 36 URLs, got ${locs.length}`);
  for (const excluded of ['/privacy', '/terms', '/cookies', '/404']) {
    assert.ok(!locs.some((u) => u.endsWith(excluded)), `sitemap.xml must NOT include ${excluded}`);
  }

  const redirects = fs.readFileSync(path.join(DIST_DIR, '_redirects'), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  assert.equal(redirects.length, 27, `Expected 27 308 redirect rules in _redirects, got ${redirects.length}`);
  for (const line of redirects) {
    assert.ok(/\s308$/.test(line), `Redirect rule must end with 308: ${line}`);
  }

  const headers = fs.readFileSync(path.join(DIST_DIR, '_headers'), 'utf8');
  assert.ok(
    headers.includes("script-src 'self' https://static.cloudflareinsights.com"),
    'Missing CSP script-src self + static.cloudflareinsights.com in _headers'
  );
  assert.ok(
    headers.includes('https://cloudflareinsights.com'),
    'Missing CSP connect-src cloudflareinsights.com in _headers'
  );
  assert.ok(headers.includes('X-Content-Type-Options: nosniff'), 'Missing nosniff header');
  assert.equal(locs[0], 'https://citationcheckup.com/', `Expected root sitemap URL https://citationcheckup.com/, got ${locs[0]}`);
});

await runTest('dist/: SEO/Compliance remediation checks (0 orphan routes, root slash, clean <code>, cc_meta_cache_v1)', () => {
  const routes = ROUTES_MATRIX.routes.map((r) => r.path);
  const inbound = new Map(routes.map((r) => [r, new Set()]));

  for (const r of ROUTES_MATRIX.routes) {
    const file = r.path === '/' ? path.join(DIST_DIR, 'index.html') : path.join(DIST_DIR, r.path.slice(1), 'index.html');
    const html = fs.readFileSync(file, 'utf8');

    // No raw backticks inside <code> tags or rendered body text
    const codeTags = [...html.matchAll(/<code>([\s\S]*?)<\/code>/gi)].map((m) => m[1]);
    for (const c of codeTags) {
      assert.ok(!c.includes('`'), `Residual backtick inside <code> on ${r.path}: ${c}`);
    }

    const hrefRegex = /href="(\/[^"#?]*)(?:[#?][^"]*)?"/g;
    let hm;
    while ((hm = hrefRegex.exec(html)) !== null) {
      const target = hm[1];
      if (inbound.has(target) && target !== r.path) {
        inbound.get(target).add(r.path);
      }
    }
  }

  for (const [routePath, sources] of inbound.entries()) {
    assert.ok(sources.size >= 2, `Route ${routePath} has only ${sources.size} inbound links (expected >= 2)`);
  }

  // Root / trailing-slash consistency
  const homeHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  assert.ok(homeHtml.includes('<link rel="canonical" href="https://citationcheckup.com/">'));
  assert.ok(homeHtml.includes('<meta property="og:url" content="https://citationcheckup.com/">'));
  assert.ok(homeHtml.includes('"url":"https://citationcheckup.com/"'));

  // Compliance: cc_meta_cache_v1 disclosed on /privacy & /cookies, no broken *<em><code> on /cookies
  const privacyHtml = fs.readFileSync(path.join(DIST_DIR, 'privacy', 'index.html'), 'utf8');
  const cookiesHtml = fs.readFileSync(path.join(DIST_DIR, 'cookies', 'index.html'), 'utf8');
  assert.ok(privacyHtml.includes('cc_meta_cache_v1'), '/privacy must disclose cc_meta_cache_v1');
  assert.ok(cookiesHtml.includes('cc_meta_cache_v1'), '/cookies must disclose cc_meta_cache_v1');
  assert.ok(
    cookiesHtml.includes('<strong><code>cc_lookup_cache_*</code></strong>'),
    '/cookies must render clean <strong><code>cc_lookup_cache_*</code></strong>'
  );
  assert.ok(!cookiesHtml.includes('*<em>'), '/cookies must not contain broken *<em> markup');
});

await runTest('P0 Compliance Gate (04-compliance/prohibited-claims.md §5.2): 0 prohibited hits across dist/ & src/', () => {
  const prohibitedPatterns = [
    /\b(bypass\s+turnitin|turnitin\s+safe|beat\s+turnitin|undetectable\s+ai|ai\s+humanizer|plagiarism\s+remover|essay\s+writer|fake\s+citation\s+generator|fake\s+source\s+generator|fake\s+citation\s+checker)\b/gi,
    /\b(quillbot|quillbot\.com)\b/gi,
    /\b(confirmed\s+fake|fraudulent\s+citation|100%\s+error-?free|guaranteed\s+a\+|zero\s+errors\s+guaranteed)\b/gi,
    /\b(free\s+forever|unlimited\s+(words|checks|citations|lookups)|official\s+(apa|mla)\s+(checker|generator)|apa[- ]certified|mla[- ]certified|upgrade\s+to\s+pro|3-day\s+pass)\b/gi,
    /\b(zero\s+network\s+requests\s+ever|never\s+contacts\s+any\s+server|ferpa\s+certified|gdpr\s+certified)\b/gi,
    /(\{\{BRAND_NAME\}\}|\{\{SITE_DOMAIN\}\}|@gmail\.com|@example\.com)/gi
  ];

  const hits = [];
  function scanDir(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) scanDir(full);
      else if (/\.(html|js|json|css|xml|txt)$/.test(entry.name)) {
        const content = fs.readFileSync(full, 'utf8');
        for (const re of prohibitedPatterns) {
          re.lastIndex = 0;
          const m = content.match(re);
          if (m) {
            hits.push({ file: path.relative(ROOT_DIR, full), matches: m });
          }
        }
      }
    }
  }

  scanDir(DIST_DIR);
  scanDir(SRC_DIR);
  assert.equal(hits.length, 0, `Prohibited compliance strings detected: ${JSON.stringify(hits)}`);
});

await runTest('SEO Keyword Density Gate (1.0%–3.0% strict) across 10 MLA 9 & APA 7 standalone tool pages', () => {
  const densityTargets = [
    { path: '/mla-format-heading', keyword: 'mla format heading' },
    { path: '/mla-format-header', keyword: 'mla format header' },
    { path: '/mla-format-heading-example', keyword: 'mla format heading example' },
    { path: '/mla-format-template-google-docs', keyword: 'mla format template google docs' },
    { path: '/apa-title-page-template', keyword: 'apa title page template' },
    { path: '/apa-format-heading', keyword: 'apa format heading' },
    { path: '/apa-format-header', keyword: 'apa format header' },
    { path: '/apa-format-template-google-docs', keyword: 'apa format template google docs' },
    { path: '/mla-in-text-citation', keyword: 'mla in text citation' },
    { path: '/works-cited-format', keyword: 'works cited page' }
  ];

  const decodeEntities = (s) =>
    s
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&rarr;|&larr;|&middot;|&times;|&ldquo;|&rdquo;|&lsquo;|&rsquo;/gi, ' ');

  for (const { path: routePath, keyword } of densityTargets) {
    const htmlFile = path.join(DIST_DIR, routePath.slice(1), 'index.html');
    const html = fs.readFileSync(htmlFile, 'utf8');
    const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    assert.ok(mainMatch, `Missing <main> on ${routePath}`);

    const text = decodeEntities(
      mainMatch[1]
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
    )
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

    const words = text.split(/\s+/).filter(Boolean);
    const kwWords = keyword.toLowerCase().trim().split(/\s+/);
    const kwJoined = kwWords.join(' ');
    let matches = 0;
    for (let i = 0; i <= words.length - kwWords.length; i++) {
      if (words.slice(i, i + kwWords.length).join(' ') === kwJoined) {
        matches++;
      }
    }
    const densityPct = ((matches * kwWords.length) / words.length) * 100;
    console.log(
      `        [Density] ${routePath} | kw="${keyword}" (${kwWords.length}w) | matches=${matches} | totalWords=${words.length} | density=${densityPct.toFixed(2)}%`
    );
    assert.ok(
      densityPct >= 1.0 && densityPct <= 3.0,
      `Keyword density out of 1.0%–3.0% range on ${routePath}: ${densityPct.toFixed(2)}% (matches=${matches}, totalWords=${words.length})`
    );
  }
});

console.log(`\n[Made by Gemini] Test Summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
