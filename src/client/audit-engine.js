/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Deterministic Bidirectional Manuscript Auditor (APA 7th Edition & MLA 9th Edition).
 *
 * Output Buckets (Colorblind-Safe 4-State Schema):
 * 1. `matchedPairs` (Emerald): Verified In-Text <-> Bibliography pairings.
 * 2. `missing` (Crimson): `orphanInText` (cited in body, missing in list) & `uncitedReferences` (in list, never cited).
 * 3. `needsReview` (Amber): 1-char surname variance (Levenshtein=1), MLA page-only continuations, same-author collisions — ZERO silent prose edits.
 * 4. `formatWarnings` (Slate): APA `&` vs `and`, 3+ authors not shortened to `et al.`, bare `doi:`, MLA `(Smith, 45)` comma or `p./pp.`.
 */

import { LIMITS, countWords } from './limits.js';
import { mergeWrappedBibliographyLines, stripItalicMarkers, escapeHtml } from './citation-engine.js';

export const SAMPLE_PAPERS = Object.freeze({
  apa7: Object.freeze({
    style: 'apa7',
    bodyText: `Commuter undergraduates maintaining consistent sleep onset demonstrated stronger delayed exam recall (Kowalski & Mensah, 2025, p. 147). Subsequent campus health guidance from the World Health Organization (WHO, 2023) emphasized circadian stability during high-workload terms, and student wellness coaches adopted these protocols (WHO, 2023).

Earlier multi-campus surveys by Navarro et al. (2024) linked late-night shift schedules to elevated course withdrawal rates. However, an unverified draft note cited (Patel, 2023) without adding a corresponding bibliography entry. When students used generative chat prompts for study schedules (OpenAI, 2026), instructors requested explicit attribution.

Later in the discussion, Kowalsky (2025) appears with a one-letter surname typo, while a parenthetical note wrote (Kowalski and Mensah, 2025) and (Navarro, Okafor, & Lindholm, 2024) instead of standard APA 7 parenthetical syntax.`,
    referencesText: `Kowalski, T. R., & Mensah, D. A. (2025). Sleep regularity and exam recall among commuter undergraduates. *Journal of Campus Learning Research*, *19*(2), 142–158. https://doi.org/10.5555/jclr.2025.1902

Navarro, L. M., Okafor, C. E., & Lindholm, S. P. (2024). Micro-break timing and shift-work fatigue in online seminars. *Contemporary Educational Psychology Quarterly*, *40*(4), 215–231. https://doi.org/10.5555/cepq.2024.4004

OpenAI. (2026, February 10). *Study schedule outline prompt* [Generative AI chat]. ChatGPT. https://chatgpt.com

Vance, H. L. (2022). Library quiet zones and finals week retention. *Academic Space Quarterly*, *11*(4), 88–102. doi:10.5555/asq.2022.1104

World Health Organization. (2023). *Campus sleep hygiene and student mental health framework*. https://www.who.int/publications/campus-sleep`
  }),

  mla9: Object.freeze({
    style: 'mla9',
    bodyText: `In modern commuter composition seminars, structured peer workshops measurably improve revision depth (Kowalski and Mensah 147). Multi-cohort classroom observations further confirm that five-minute micro-breaks sustain reader attention across evening sessions (Navarro et al. 219). When students analyzed dramatic irony using the "Trace three examples" prompt, instructors asked them to document the exact model in Works Cited ("Trace three examples").

By contrast, one background paragraph quoted an unindexed lecture handout (Patel 34) that was accidentally omitted from Works Cited. Earlier humanities surveys reached a parallel conclusion regarding late-night library study habits (152), and one draft sentence misspelled Kowalsky in prose before citing (Kowalski, p. 149).`,
    referencesText: `Kowalski, Thomas R., and David A. Mensah. "Sleep Regularity and Exam Recall among Commuter Undergraduates." *Journal of Campus Learning Research*, vol. 19, no. 2, 2025, pp. 142–58, https://doi.org/10.5555/jclr.2025.1902.

Navarro, Lucia M., et al. "Micro-Break Timing and Sustained Attention in Asynchronous Online Seminars." *Contemporary Educational Psychology Quarterly*, vol. 40, no. 4, 2024, pp. 215–31, https://doi.org/10.5555/cepq.2024.4004.

"Trace three examples of dramatic irony in Sophocles' Oedipus Rex" prompt. *ChatGPT*, model GPT-4o, OpenAI, 28 Jan. 2026, https://chatgpt.com/share/6799b114-lit202.

Vance, Hannah L. "Library Quiet Zones and Finals Week Retention." *Academic Space Quarterly*, vol. 11, no. 4, 2022, pp. 88–102, https://doi.org/10.5555/asq.2022.1104.`
  })
});

function normalizeKey(str) {
  return String(str ?? '')
    .toLowerCase()
    .replace(/[’‘']/g, "'")
    .replace(/[^a-z0-9@/'-]+/g, ' ')
    .trim();
}

function normalizeSurname(str) {
  return String(str ?? '')
    .trim()
    .replace(/^["'“”‘’*()[\]]+|["'“”‘’*()[\].,;:]+$/g, '')
    .toLowerCase();
}

/**
 * Computes bounded Levenshtein edit distance (early-exits if > 2 for O(N) performance).
 */
export function levenshteinWithin(a, b, maxDist = 1) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la < 4 || lb < 4) return maxDist + 1; // Avoid fuzzy-matching tiny 2-3 char tokens

  const prev = new Array(lb + 1);
  const curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lb; j++) prev[j] = curr[j];
  }
  return prev[lb];
}

function buildAcronymFromOrg(orgName) {
  const words = String(orgName || '')
    .split(/\s+/)
    .filter((w) => w.length > 0 && /^[A-Z]/.test(w) && !/^(Of|The|And|For|In|On|To)$/.test(w));
  if (words.length >= 2) {
    return words.map((w) => w[0]).join('').toLowerCase();
  }
  return '';
}

/**
 * Parses bibliography lines into structured match targets for APA 7th and MLA 9th.
 */
export function parseBibliographyEntries(rawRefsText, style = 'apa7') {
  const lines = mergeWrappedBibliographyLines(rawRefsText);
  return lines.map((raw, index) => {
    const plain = stripItalicMarkers(raw).trim();
    const startsQuoted = /^["“‘']/.test(raw.trim());
    const startsStar = /^\*/.test(raw.trim());

    let year = '';
    let baseYear = '';
    const apaYearMatch = plain.match(/\((n\.d\.|(?:19|20)\d{2}[a-z]?)(?:,\s*[^)]+)?\)/i);
    if (apaYearMatch) {
      year = apaYearMatch[1].toLowerCase();
      baseYear = year === 'n.d.' ? 'n.d.' : year.slice(0, 4);
    } else {
      const mlaYearMatch = plain.match(/\b((?:19|20)\d{2}[a-z]?)\b/);
      if (mlaYearMatch) {
        year = mlaYearMatch[1].toLowerCase();
        baseYear = year.slice(0, 4);
      }
    }

    let isTitleFirst = startsQuoted || startsStar;
    let primaryDisplay = '';
    let primarySurname = '';
    let secondSurname = '';
    let authorCount = 1;
    let orgAcronym = '';
    let openingTitle = '';

    if (startsQuoted) {
      const qMatch = plain.match(/^["“]([^"”]+)["”]/);
      openingTitle = qMatch ? qMatch[1].trim() : plain.split('.')[0];
      primaryDisplay = `"${openingTitle.split(/\s+/).slice(0, 4).join(' ')}"`;
      primarySurname = normalizeKey(openingTitle);
      authorCount = 0;
    } else if (startsStar) {
      const sMatch = raw.trim().match(/^\*([^*]+)\*/);
      openingTitle = sMatch ? sMatch[1].trim() : plain.split('.')[0];
      primaryDisplay = `*${openingTitle.split(/\s+/).slice(0, 4).join(' ')}*`;
      primarySurname = normalizeKey(openingTitle);
      authorCount = 0;
    } else {
      const authorEndIdx = apaYearMatch
        ? apaYearMatch.index
        : (plain.indexOf('.') > 0 ? plain.indexOf('.') : plain.length);
      const authorChunk = plain.slice(0, authorEndIdx).trim().replace(/\.+$/, '');

      // Check handle / reddit username
      const handleMatch = authorChunk.match(/(@[A-Za-z0-9._-]+|u\/[A-Za-z0-9_-]+)/);
      const hasEtAl = /\bet\s+al\.?/i.test(authorChunk);

      if (authorChunk.includes(',')) {
        const firstComma = authorChunk.indexOf(',');
        const firstLead = authorChunk.slice(0, firstComma).replace(/\s*\(Host.*\)$/i, '').trim();
        primaryDisplay = firstLead;
        primarySurname = normalizeSurname(firstLead);

        // Count authors in APA ("Last, F., & Last2, G.") or MLA ("Last, First, and First2 Last2")
        if (hasEtAl) {
          authorCount = 3;
        } else if (/,\s*&\s*/.test(authorChunk)) {
          const beforeAmp = authorChunk.split(/,\s*&\s*/)[0];
          const commaCount = (beforeAmp.match(/,/g) || []).length;
          authorCount = commaCount >= 3 ? 3 : 2;
          const afterAmp = authorChunk.split(/,\s*&\s*/)[1] || '';
          secondSurname = normalizeSurname(afterAmp.split(',')[0]);
        } else if (/,\s+and\s+/i.test(authorChunk)) {
          authorCount = 2;
          const afterAnd = authorChunk.split(/,\s+and\s+/i)[1] || '';
          const parts = afterAnd.trim().split(/\s+/);
          secondSurname = normalizeSurname(parts[parts.length - 1]);
        } else {
          authorCount = 1;
        }
      } else {
        // Corporate / platform / handle author (e.g. "OpenAI", "World Health Organization", "u/username")
        const cleanOrg = authorChunk.replace(/\s*\[[^\]]+\]/g, '').replace(/\s*\(Host.*\)$/i, '').trim();
        primaryDisplay = cleanOrg || (handleMatch ? handleMatch[1] : authorChunk);
        primarySurname = normalizeSurname(primaryDisplay);
        orgAcronym = buildAcronymFromOrg(cleanOrg);
        authorCount = 1;
      }

      // Extract title after year or after first period
      const afterAuthor = apaYearMatch
        ? plain.slice(apaYearMatch.index + apaYearMatch[0].length).replace(/^[.\s]+/, '')
        : plain.slice(authorEndIdx + 1).trim();
      const qTitle = afterAuthor.match(/^["“]([^"”]+)["”]/);
      openingTitle = qTitle ? qTitle[1] : afterAuthor.split('.')[0];
    }

    const doiMatch = plain.match(/(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/);
    const doi = doiMatch ? doiMatch[1].replace(/[.,;)]+$/, '') : '';

    return {
      index,
      raw,
      plain,
      style,
      isTitleFirst,
      primaryDisplay,
      primarySurname,
      secondSurname,
      orgAcronym,
      authorCount,
      year,
      baseYear,
      openingTitle: openingTitle.trim(),
      openingTitleKey: normalizeKey(openingTitle),
      doi
    };
  });
}

function splitIntoSentences(bodyText) {
  const paragraphs = String(bodyText ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const sentences = [];
  paragraphs.forEach((para, pIdx) => {
    // Split on sentence boundaries while avoiding abbreviations like "p.", "pp.", "et al.", "Fig.", "U.S.", "e.g."
    const parts = para
      .replace(/\b(et al|p|pp|vol|no|fig|ed|dr|prof|e\.g|i\.e|vs)\.\s+/gi, '$1{{DOT}} ')
      .split(/(?<=[.!?])\s+(?=[A-Z"“‘(])/)
      .map((s) => s.replace(/\{\{DOT\}\}/g, '.').trim())
      .filter(Boolean);

    parts.forEach((text) => {
      sentences.push({ paragraph: pIdx + 1, text });
    });
  });
  return sentences;
}

function highlightTokenInSentence(sentenceText, tokenText) {
  const escSentence = escapeHtml(sentenceText);
  const escToken = escapeHtml(tokenText);
  if (!escToken || !escSentence.includes(escToken)) return escSentence;
  return escSentence.replace(escToken, `<mark class="cc-highlight-amber">${escToken}</mark>`);
}

function inspectReferenceFormatWarnings(refEntries, rawRefsText, style) {
  const warnings = [];

  // Check bibliography heading if user included one in single-box paste
  const firstLine = String(rawRefsText || '').trim().split(/\r?\n/)[0]?.trim() || '';
  if (style === 'mla9' && /^references\s*:?$/i.test(firstLine.replace(/^\*+|\*+$/g, ''))) {
    warnings.push({
      id: `fmt-head-mla`,
      subTag: 'MLA 9 Heading Name',
      location: 'Bibliography Heading',
      original: firstLine,
      suggestion: 'Works Cited (centered, unbolded)',
      ruleExplanation: 'MLA 9th Edition titles the end-of-paper bibliography "Works Cited" in regular (unbolded) centered font rather than "References".'
    });
  } else if (style === 'apa7' && /^works\s+cited\s*:?$/i.test(firstLine.replace(/^\*+|\*+$/g, ''))) {
    warnings.push({
      id: `fmt-head-apa`,
      subTag: 'APA 7 Heading Name',
      location: 'Bibliography Heading',
      original: firstLine,
      suggestion: 'References (centered, bold)',
      ruleExplanation: 'APA 7th Edition titles the bibliography "References" in centered bold font rather than "Works Cited".'
    });
  }

  refEntries.forEach((ref) => {
    // Bare DOI check (both APA 7 and MLA 9 require https://doi.org/...)
    const bareDoiMatch = ref.plain.match(/\b(?:doi:\s*|https?:\/\/dx\.doi\.org\/)(10\.\d{4,9}\/[^\s]+)/i);
    if (bareDoiMatch) {
      const cleanDoi = bareDoiMatch[1].replace(/[.,;)]+$/, '');
      warnings.push({
        id: `fmt-doi-${ref.index}`,
        subTag: style === 'apa7' ? 'APA 7 Active DOI URL Syntax' : 'MLA 9 DOI URL Syntax',
        location: `Reference Entry #${ref.index + 1} (${ref.primaryDisplay})`,
        original: bareDoiMatch[0],
        suggestion: style === 'apa7' ? `https://doi.org/${cleanDoi}` : `https://doi.org/${cleanDoi}.`,
        ruleExplanation: 'Replace legacy "doi:" or "dx.doi.org" prefixes with the active HTTPS resolver URL "https://doi.org/...".'
      });
    } else {
      // Prefixless bare DOI check (e.g. `10.1037/amp0000123` without `https://doi.org/`, `http://doi.org/`, `doi:`, or `dx.doi.org/`)
      const rawDoiRegex = /\b(10\.\d{4,9}\/\S+)/g;
      let rawMatch;
      while ((rawMatch = rawDoiRegex.exec(ref.plain)) !== null) {
        const before = ref.plain.slice(0, rawMatch.index);
        if (/(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)$/i.test(before)) continue;
        if (before.length > 0 && !/[\s(,;]$/.test(before)) continue;
        const cleanDoi = rawMatch[1].replace(/[.,;)]+$/, '');
        warnings.push({
          id: `fmt-bare-doi-${ref.index}`,
          subTag: style === 'apa7' ? 'APA 7 Active DOI URL Syntax' : 'MLA 9 DOI URL Syntax',
          location: `Reference Entry #${ref.index + 1} (${ref.primaryDisplay})`,
          original: rawMatch[1].replace(/\.+$/, ''),
          suggestion: style === 'apa7' ? `https://doi.org/${cleanDoi}` : `https://doi.org/${cleanDoi}.`,
          ruleExplanation: 'Format bare DOIs as active HTTPS resolver hyperlinks ("https://doi.org/10....") rather than plain "10.xxxx/..." identifiers.'
        });
        break;
      }
    }

    if (style === 'apa7' && /https:\/\/doi\.org\/[^\s]+\.$/.test(ref.plain)) {
      warnings.push({
        id: `fmt-doi-period-${ref.index}`,
        subTag: 'APA 7 Trailing Period on DOI',
        location: `Reference Entry #${ref.index + 1} (${ref.primaryDisplay})`,
        original: ref.plain.slice(-36),
        suggestion: 'Remove trailing period after https://doi.org/... URL',
        ruleExplanation: 'APA 7th Edition omits a period after a DOI or URL so readers do not accidentally include punctuation in hyperlinks.'
      });
    }

    if (style === 'apa7' && /\bRetrieved\s+from\s+https?:\/\//i.test(ref.plain)) {
      warnings.push({
        id: `fmt-retrieved-${ref.index}`,
        subTag: 'APA 7 "Retrieved from" Phrasing',
        location: `Reference Entry #${ref.index + 1} (${ref.primaryDisplay})`,
        original: 'Retrieved from https://...',
        suggestion: 'Provide direct https://... URL without "Retrieved from"',
        ruleExplanation: 'APA 7th Edition dropped "Retrieved from" before standard URLs unless a retrieval date is required for an unarchived dynamic page.'
      });
    }
  });

  return warnings;
}

function extractApaInTextMentions(sentences, acronymMap) {
  const mentions = [];
  const formatWarnings = [];
  let counter = 0;

  for (const sent of sentences) {
    const text = sent.text;

    // 1. Narrative citations: e.g., "Smith (2023)", "Kowalski and Mensah (2025)", "Navarro et al. (2024)", "World Health Organization (WHO, 2023)"
    const narrativeRegex = /\b([A-Z][A-Za-z'’-]+(?:\s+(?:and|&)\s+[A-Z][A-Za-z'’-]+|\s+et\s+al\.|(?:\s+(?:of|the|for|and|Health|World|American|National|United|Centers|Department|Institute|Association|Organization|[A-Z][a-z]+)){1,5})?)\s*\((?:([A-Z]{2,8}),\s*)?(n\.d\.|(?:19|20)\d{2}[a-z]?)(?:,\s*pp?\.\s*[\d–-]+)?\)/g;
    const consumedParenOffsets = new Set();
    let nMatch;

    while ((nMatch = narrativeRegex.exec(text)) !== null) {
      const fullToken = nMatch[0];
      const authorRaw = nMatch[1].trim();
      const definedAcronym = nMatch[2] ? nMatch[2].toLowerCase() : '';
      const year = nMatch[3].toLowerCase();
      const parenStart = text.indexOf('(', nMatch.index);
      if (parenStart >= 0) consumedParenOffsets.add(parenStart);

      if (definedAcronym) {
        acronymMap.set(definedAcronym, normalizeSurname(authorRaw));
      }

      if (/\s+&\s+/.test(authorRaw)) {
        formatWarnings.push({
          id: `fmt-apa-narr-amp-${++counter}`,
          subTag: 'APA 7 Narrative "and" Rule',
          location: `Paragraph ${sent.paragraph}`,
          original: fullToken,
          suggestion: fullToken.replace(/\s+&\s+/, ' and '),
          ruleExplanation: 'APA 7th Edition spells out "and" in running narrative prose and reserves "&" for parenthetical citations.'
        });
      }

      const hasEtAl = /\bet\s+al\.?/i.test(authorRaw);
      const parts = authorRaw.replace(/\s+et\s+al\.?$/i, '').split(/\s+(?:and|&)\s+/i);
      const leadAuthor = normalizeSurname(parts[0]);
      const secondAuthor = parts[1] ? normalizeSurname(parts[1]) : '';

      mentions.push({
        id: `apa-m-${++counter}`,
        mode: 'narrative',
        raw: fullToken,
        leadAuthor,
        leadDisplay: parts[0].trim(),
        secondAuthor,
        hasEtAl,
        authorCountHint: hasEtAl ? 3 : parts.length,
        year,
        baseYear: year === 'n.d.' ? 'n.d.' : year.slice(0, 4),
        isQuotedTitle: false,
        paragraph: sent.paragraph,
        sentence: text
      });
    }

    // 2. Parenthetical citations: e.g., `(Kowalski & Mensah, 2025, p. 147)`, `(Smith, 2021; Lee, 2022)`, `("Short Title", 2025)`, `(WHO, 2023)`
    const parenRegex = /\(([^()]{3,160})\)/g;
    let pMatch;
    while ((pMatch = parenRegex.exec(text)) !== null) {
      if (consumedParenOffsets.has(pMatch.index)) continue;
      const inner = pMatch[1].trim();
      if (!/(?:n\.d\.|(?:19|20)\d{2}[a-z]?)/i.test(inner)) continue;

      const segments = inner.split(/\s*;\s*/);
      for (const seg of segments) {
        const yearMatch = seg.match(/\b(n\.d\.|(?:19|20)\d{2}[a-z]?)\b/i);
        if (!yearMatch) continue;
        const year = yearMatch[1].toLowerCase();

        // Handle "as cited in Author, Year"
        let beforeYear = seg.slice(0, yearMatch.index).replace(/,\s*$/, '').trim();
        beforeYear = beforeYear.replace(/^(?:see|e\.g\.,?|cf\.|as\s+cited\s+in)\s+/i, '').trim();
        if (!beforeYear) continue;

        // Corporate acronym definition inside parentheses: `World Health Organization [WHO]`
        const bracketAcronym = beforeYear.match(/^(.+?)\s*\[([A-Z]{2,8})\]$/);
        if (bracketAcronym) {
          beforeYear = bracketAcronym[1].trim();
          acronymMap.set(bracketAcronym[2].toLowerCase(), normalizeSurname(beforeYear));
        }

        // Format check: `and` inside APA 7 parentheses instead of `&`
        if (!/^["“*]/.test(beforeYear) && /\s+and\s+/i.test(beforeYear)) {
          formatWarnings.push({
            id: `fmt-apa-paren-and-${++counter}`,
            subTag: 'APA 7 Parenthetical Ampersand (&)',
            location: `Paragraph ${sent.paragraph}`,
            original: `(${seg})`,
            suggestion: `(${seg.replace(/\s+and\s+/i, ' & ')})`,
            ruleExplanation: 'Use an ampersand (&) rather than "and" between two authors inside APA 7th parenthetical citations.'
          });
        }

        // Format check: 3+ authors listed out instead of `et al.` (`Navarro, Okafor, & Lindholm, 2024`)
        const authorCommas = (beforeYear.match(/,/g) || []).length;
        if (!/^["“*]/.test(beforeYear) && authorCommas >= 2 && !/\bet\s+al\./i.test(beforeYear)) {
          const firstSurname = beforeYear.split(',')[0].trim();
          formatWarnings.push({
            id: `fmt-apa-etal-${++counter}`,
            subTag: 'APA 7 Three-or-More Authors (et al.)',
            location: `Paragraph ${sent.paragraph}`,
            original: `(${seg})`,
            suggestion: `(${firstSurname} et al., ${year})`,
            ruleExplanation: 'APA 7th Edition shortens works with three or more authors to the first author plus "et al." from the very first in-text citation.'
          });
        }

        const isQuotedTitle = /^["“'*]/.test(beforeYear);
        const hasEtAl = /\bet\s+al\.?/i.test(beforeYear);
        let leadAuthor = '';
        let leadDisplay = beforeYear;
        let secondAuthor = '';

        if (isQuotedTitle) {
          leadAuthor = normalizeKey(beforeYear.replace(/^["“'*]+|["”'*]+$/g, ''));
        } else {
          const cleanAuthors = beforeYear.replace(/\s+et\s+al\.?$/i, '');
          const splitAuthors = authorCommas >= 2
            ? cleanAuthors.split(',').map((s) => s.replace(/^&\s*/, '').trim()).filter(Boolean)
            : cleanAuthors.split(/\s*(?:&|\band\b)\s*/i);
          leadDisplay = splitAuthors[0] || cleanAuthors;
          leadAuthor = normalizeSurname(leadDisplay);
          secondAuthor = splitAuthors[1] ? normalizeSurname(splitAuthors[1]) : '';
        }

        mentions.push({
          id: `apa-m-${++counter}`,
          mode: 'parenthetical',
          raw: segments.length > 1 ? `(${seg})` : pMatch[0],
          leadAuthor,
          leadDisplay,
          secondAuthor,
          hasEtAl,
          authorCountHint: hasEtAl || authorCommas >= 2 ? 3 : (secondAuthor ? 2 : 1),
          year,
          baseYear: year === 'n.d.' ? 'n.d.' : year.slice(0, 4),
          isQuotedTitle,
          paragraph: sent.paragraph,
          sentence: text
        });
      }
    }
  }

  return { mentions, formatWarnings };
}

function extractMlaInTextMentions(sentences, refEntries) {
  const mentions = [];
  const formatWarnings = [];
  let counter = 0;

  const knownSurnames = refEntries
    .filter((r) => !r.isTitleFirst && r.primarySurname)
    .map((r) => ({ surname: r.primarySurname, display: r.primaryDisplay, refIndex: r.index }));

  for (const sent of sentences) {
    const text = sent.text;
    const parenRegex = /\(([^()]{1,120})\)/g;
    let pMatch;

    while ((pMatch = parenRegex.exec(text)) !== null) {
      const fullParen = pMatch[0];
      const inner = pMatch[1].trim();

      // Skip obvious non-citations like `(e.g., ...)` or `(see Fig. 1)` or pure years `(2025)` when > 1900?
      // Wait: in MLA, `(152)` is a page-only continuation! Only skip 4-digit years 1990-2035 if preceded by year context, otherwise page <= 9999.
      if (/^(?:e\.g\.|i\.e\.|see\s+fig|fig\.|table\s+\d)/i.test(inner)) continue;

      // Case A: Page-only continuation `(45)` or `(142-158)` or `(p. 45)`
      const pageOnlyMatch = inner.match(/^(?:(pp?\.)\s*)?(\d{1,4}(?:[–-]\d{1,4})?)$/i);
      if (pageOnlyMatch) {
        const numVal = parseInt(pageOnlyMatch[2], 10);
        if (numVal >= 1980 && numVal <= 2035 && !pageOnlyMatch[1]) {
          // Likely a parenthetical year in prose rather than an MLA page number unless preceded by author
        }
        if (pageOnlyMatch[1]) {
          formatWarnings.push({
            id: `fmt-mla-p-${++counter}`,
            subTag: 'MLA 9 Omit "p." / "pp." in Parentheses',
            location: `Paragraph ${sent.paragraph}`,
            original: fullParen,
            suggestion: `(${pageOnlyMatch[2]})`,
            ruleExplanation: 'MLA 9th Edition uses bare page numbers without "p." or "pp." inside parenthetical citations.'
          });
        }

        // Check if a known Works Cited surname appears earlier in this exact sentence
        const beforeText = text.slice(0, pMatch.index);
        const matchedAuthorsInSentence = knownSurnames.filter((k) => {
          const re = new RegExp(`\\b${k.display.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
          return re.test(beforeText);
        });

        mentions.push({
          id: `mla-m-${++counter}`,
          mode: 'page_only',
          raw: fullParen,
          page: pageOnlyMatch[2],
          sentenceAuthorCandidates: matchedAuthorsInSentence,
          paragraph: sent.paragraph,
          sentence: text
        });
        continue;
      }

      // Split semicolon multi-citations inside MLA parentheses
      const segments = inner.split(/\s*;\s*/);
      for (const seg of segments) {
        // Case B: Quoted or italicized short title `("Trace three examples")` or `("Trace three examples" 12)`
        const quotedMatch = seg.match(/^["“']([^"”']+)["”'](?:\s*,?\s*(?:pp?\.\s*)?(\d[\d–-]*))?$/);
        if (quotedMatch) {
          if (/,\s*(?:pp?\.\s*)?\d/.test(seg) || /\bpp?\.\s*\d/i.test(seg)) {
            formatWarnings.push({
              id: `fmt-mla-qcomma-${++counter}`,
              subTag: 'MLA 9 Title-Page Punctuation',
              location: `Paragraph ${sent.paragraph}`,
              original: `(${seg})`,
              suggestion: `("${quotedMatch[1]}"${quotedMatch[2] ? ` ${quotedMatch[2]}` : ''})`,
              ruleExplanation: 'MLA 9th Edition places no comma and no "p." between a shortened title and page number.'
            });
          }
          mentions.push({
            id: `mla-m-${++counter}`,
            mode: 'quoted_title',
            raw: segments.length > 1 ? `(${seg})` : fullParen,
            leadAuthor: normalizeKey(quotedMatch[1]),
            leadDisplay: `"${quotedMatch[1]}"`,
            isQuotedTitle: true,
            paragraph: sent.paragraph,
            sentence: text
          });
          continue;
        }

        // Case C: Author-Page or Author-Title-Page or Author-Only:
        // e.g. `Kowalski and Mensah 147`, `Navarro et al. 219`, `Kowalski, p. 149`, `Patel 34`, `Kowalski, *Sleep* 147`, `@creator`, `u/user`
        const authorPageMatch = seg.match(
          /^(@[A-Za-z0-9._-]+|u\/[A-Za-z0-9_-]+|[A-Z][A-Za-z'’-]+(?:\s+(?:and|&)\s+[A-Z][A-Za-z'’-]+|\s+et\s+al\.)?)(?:,\s*(?:(["“*][^"”*]+["”*])\s*)?(?:(pp?\.)\s*)?(\d[\d–:-]*)|\s+(?:(pp?\.)\s*)?(\d[\d–:-]*))?$/
        );
        if (authorPageMatch) {
          const authorPart = authorPageMatch[1].trim();
          const disambigTitle = authorPageMatch[2] || '';
          const badComma = seg.includes(',') && !disambigTitle;
          const badP = Boolean(authorPageMatch[3] || authorPageMatch[5]);
          const badAmp = /\s+&\s+/.test(authorPart);
          const pageNum = authorPageMatch[4] || authorPageMatch[6] || '';

          if (badComma || badP || badAmp) {
            const cleanAuthor = authorPart.replace(/\s+&\s+/, ' and ');
            const cleanSuggestion = `(${cleanAuthor}${pageNum ? ` ${pageNum}` : ''})`;
            formatWarnings.push({
              id: `fmt-mla-syntax-${++counter}`,
              subTag: 'MLA 9 Author-Page Parenthetical Syntax',
              location: `Paragraph ${sent.paragraph}`,
              original: `(${seg})`,
              suggestion: cleanSuggestion,
              ruleExplanation: 'MLA 9th Edition uses "and" (never "&") and places a single space—no comma and no "p." or "pp."—between the author surname and page number.'
            });
          }

          const hasEtAl = /\bet\s+al\.?/i.test(authorPart);
          const splitAuthors = authorPart.replace(/\s+et\s+al\.?$/i, '').split(/\s+(?:and|&)\s+/i);
          mentions.push({
            id: `mla-m-${++counter}`,
            mode: 'author_page',
            raw: segments.length > 1 ? `(${seg})` : fullParen,
            leadAuthor: normalizeSurname(splitAuthors[0]),
            leadDisplay: splitAuthors[0].trim(),
            secondAuthor: splitAuthors[1] ? normalizeSurname(splitAuthors[1]) : '',
            hasEtAl,
            disambigTitle: disambigTitle ? normalizeKey(disambigTitle.replace(/^["“*]+|["”*]+$/g, '')) : '',
            page: pageNum,
            isQuotedTitle: false,
            paragraph: sent.paragraph,
            sentence: text
          });
        }
      }
    }

    // Scan prose for 1-character surname typos of Works Cited authors (e.g. "Kowalsky" when "Kowalski" is in Works Cited)
    const proseWords = text.match(/\b[A-Z][a-z'’-]{4,}\b/g) || [];
    for (const word of proseWords) {
      const normWord = normalizeSurname(word);
      if (knownSurnames.some((k) => k.surname === normWord)) continue;
      const near = knownSurnames.find((k) => levenshteinWithin(normWord, k.surname, 1) === 1);
      if (near) {
        mentions.push({
          id: `mla-typo-${++counter}`,
          mode: 'prose_typo',
          raw: word,
          leadAuthor: normWord,
          leadDisplay: word,
          nearCandidate: near,
          paragraph: sent.paragraph,
          sentence: text
        });
      }
    }
  }

  return { mentions, formatWarnings };
}

/**
 * Main Bidirectional Consistency & Style Format Auditor (`APA 7th` & `MLA 9th`).
 */
export function runCitationAudit({ bodyText = '', referencesText = '', style = 'apa7' } = {}) {
  const activeStyle = style === 'mla9' ? 'mla9' : 'apa7';
  const wordCount = countWords(bodyText);
  const refEntries = parseBibliographyEntries(referencesText, activeStyle);
  const refCount = refEntries.length;

  const guardrails = {
    softWordNotice: wordCount >= LIMITS.softAuditWords && wordCount <= LIMITS.maxAuditWords,
    hardWordCapExceeded: wordCount > LIMITS.maxAuditWords,
    softRefNotice: refCount >= LIMITS.softAuditRefs && refCount <= LIMITS.maxAuditRefs,
    hardRefCapExceeded: refCount > LIMITS.maxAuditRefs
  };

  if (guardrails.hardWordCapExceeded || guardrails.hardRefCapExceeded) {
    return {
      style: activeStyle,
      wordCount,
      refCount,
      guardrails,
      blockedByHardCap: true,
      matchedPairs: [],
      orphanInText: [],
      uncitedReferences: [],
      needsReview: [],
      formatWarnings: [],
      refEntries
    };
  }

  const sentences = splitIntoSentences(bodyText);
  const acronymMap = new Map();
  // Pre-seed known org acronyms from reference list (e.g. World Health Organization -> who)
  for (const r of refEntries) {
    if (r.orgAcronym) acronymMap.set(r.orgAcronym, r.primarySurname);
  }

  const refFormatWarnings = inspectReferenceFormatWarnings(refEntries, referencesText, activeStyle);
  const extracted = activeStyle === 'apa7'
    ? extractApaInTextMentions(sentences, acronymMap)
    : extractMlaInTextMentions(sentences, refEntries);

  const matchedPairs = [];
  const orphanInText = [];
  const needsReview = [];
  const formatWarnings = [...extracted.formatWarnings, ...refFormatWarnings];
  const citedRefIndices = new Set();
  const candidateRefIndices = new Set();

  for (const m of extracted.mentions) {
    // MLA 9 prose surname typo check
    if (m.mode === 'prose_typo' && m.nearCandidate) {
      const cand = refEntries[m.nearCandidate.refIndex];
      candidateRefIndices.add(cand.index);
      needsReview.push({
        id: `nr-${m.id}`,
        subTag: '1-Char Surname Variance',
        inText: m.raw,
        paragraph: m.paragraph,
        sentence: m.sentence,
        highlightedHtml: highlightTokenInSentence(m.sentence, m.raw),
        candidateRef: cand.raw,
        candidateRefIndex: cand.index,
        reason: `"${m.raw}" differs by 1 letter from Works Cited author "${cand.primaryDisplay}". Confirm whether this is a spelling typo—CitationCheckup never edits your prose automatically.`
      });
      continue;
    }

    // MLA 9 page-only continuation `(152)`
    if (m.mode === 'page_only') {
      if (m.sentenceAuthorCandidates && m.sentenceAuthorCandidates.length === 1) {
        const cand = refEntries[m.sentenceAuthorCandidates[0].refIndex];
        citedRefIndices.add(cand.index);
        matchedPairs.push({
          id: `mp-${m.id}`,
          inText: `${m.sentenceAuthorCandidates[0].display} ... ${m.raw}`,
          paragraph: m.paragraph,
          sentence: m.sentence,
          refIndex: cand.index,
          refEntry: cand.raw,
          matchNote: 'Narrative MLA 9 author-in-sentence paired with page parenthetical.'
        });
      } else {
        const fallbackCand = m.sentenceAuthorCandidates?.[0]
          ? refEntries[m.sentenceAuthorCandidates[0].refIndex]
          : refEntries[0] || null;
        if (fallbackCand) candidateRefIndices.add(fallbackCand.index);
        needsReview.push({
          id: `nr-${m.id}`,
          subTag: 'MLA 9 Page-Only Continuation',
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          highlightedHtml: highlightTokenInSentence(m.sentence, m.raw),
          candidateRef: fallbackCand ? fallbackCand.raw : '',
          candidateRefIndex: fallbackCand ? fallbackCand.index : -1,
          reason: `Standalone page citation ${m.raw} relies on narrative context from an earlier clause or sentence. Confirm which Works Cited entry this page number belongs to.`
        });
      }
      continue;
    }

    // Standard APA 7 & MLA 9 matching
    const resolvedLead = acronymMap.get(m.leadAuthor) || m.leadAuthor;

    if (m.isQuotedTitle) {
      const titleMatches = refEntries.filter(
        (r) =>
          r.openingTitleKey.startsWith(resolvedLead) ||
          resolvedLead.startsWith(r.openingTitleKey.slice(0, Math.min(18, r.openingTitleKey.length)))
      );
      if (titleMatches.length === 1) {
        citedRefIndices.add(titleMatches[0].index);
        matchedPairs.push({
          id: `mp-${m.id}`,
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          refIndex: titleMatches[0].index,
          refEntry: titleMatches[0].raw,
          matchNote: 'Matched shortened title/prompt in-text citation to title-first bibliography entry.'
        });
      } else if (titleMatches.length > 1) {
        titleMatches.forEach((t) => candidateRefIndices.add(t.index));
        needsReview.push({
          id: `nr-${m.id}`,
          subTag: 'Ambiguous Shortened Title',
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          highlightedHtml: highlightTokenInSentence(m.sentence, m.raw),
          candidateRef: titleMatches[0].raw,
          candidateRefIndex: titleMatches[0].index,
          reason: `Multiple bibliography titles start with "${m.leadDisplay}". Include an extra distinguishing word in your in-text citation.`
        });
      } else {
        orphanInText.push({
          id: `orph-${m.id}`,
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          reason: `Quoted title citation ${m.raw} has no matching title-first entry in your bibliography.`
        });
      }
      continue;
    }

    // Surname / Organization match
    const surnameCandidates = refEntries.filter(
      (r) => r.primarySurname === resolvedLead || (r.orgAcronym && r.orgAcronym === m.leadAuthor)
    );

    if (activeStyle === 'apa7') {
      // Exact surname + year match
      const exactYearMatches = surnameCandidates.filter(
        (r) => r.year === m.year || r.baseYear === m.baseYear
      );

      if (exactYearMatches.length === 1) {
        const target = exactYearMatches[0];
        citedRefIndices.add(target.index);

        // Check author count mismatch (e.g., 3-author ref cited without et al., or 1-author ref cited with et al.)
        if (target.authorCount >= 3 && !m.hasEtAl && m.authorCountHint < 3) {
          formatWarnings.push({
            id: `fmt-authorcount-${m.id}`,
            subTag: 'APA 7 Missing "et al."',
            location: `Paragraph ${m.paragraph}`,
            original: m.raw,
            suggestion: `(${target.primaryDisplay} et al., ${target.year})`,
            ruleExplanation: `Reference entry has 3+ authors, so APA 7 requires "${target.primaryDisplay} et al." in text.`
          });
        }

        matchedPairs.push({
          id: `mp-${m.id}`,
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          refIndex: target.index,
          refEntry: target.raw,
          matchNote: 'Matched primary author and publication year.'
        });
        continue;
      }

      if (exactYearMatches.length > 1) {
        // Disambiguate by second author if 2-author citation
        const bySecond = m.secondAuthor
          ? exactYearMatches.filter((r) => r.secondSurname === m.secondAuthor)
          : [];
        if (bySecond.length === 1) {
          citedRefIndices.add(bySecond[0].index);
          matchedPairs.push({
            id: `mp-${m.id}`,
            inText: m.raw,
            paragraph: m.paragraph,
            sentence: m.sentence,
            refIndex: bySecond[0].index,
            refEntry: bySecond[0].raw,
            matchNote: 'Matched co-authors and publication year.'
          });
        } else {
          exactYearMatches.forEach((r) => candidateRefIndices.add(r.index));
          needsReview.push({
            id: `nr-${m.id}`,
            subTag: 'Same-Author Same-Year Disambiguation',
            inText: m.raw,
            paragraph: m.paragraph,
            sentence: m.sentence,
            highlightedHtml: highlightTokenInSentence(m.sentence, m.raw),
            candidateRef: exactYearMatches[0].raw,
            candidateRefIndex: exactYearMatches[0].index,
            reason: `Found ${exactYearMatches.length} works by "${m.leadDisplay}" in ${m.baseYear} without lowercase a/b year suffixes (e.g., ${m.baseYear}a, ${m.baseYear}b).`
          });
        }
        continue;
      }

      // Same surname exists in References, but year differs -> Needs Review!
      if (surnameCandidates.length > 0) {
        const cand = surnameCandidates[0];
        candidateRefIndices.add(cand.index);
        needsReview.push({
          id: `nr-${m.id}`,
          subTag: 'Publication Year Discrepancy',
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          highlightedHtml: highlightTokenInSentence(m.sentence, m.raw),
          candidateRef: cand.raw,
          candidateRefIndex: cand.index,
          reason: `In-text citation gives year "${m.year}", whereas your bibliography lists "${cand.primaryDisplay}" with year "${cand.year || 'unspecified'}".`
        });
        continue;
      }

      // Fuzzy 1-char surname typo check (e.g. Kowalsky (2025) vs Kowalski (2025))
      const fuzzyRef = refEntries.find(
        (r) =>
          !r.isTitleFirst &&
          levenshteinWithin(resolvedLead, r.primarySurname, 1) === 1
      );
      if (fuzzyRef) {
        candidateRefIndices.add(fuzzyRef.index);
        needsReview.push({
          id: `nr-${m.id}`,
          subTag: '1-Char Surname Variance',
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          highlightedHtml: highlightTokenInSentence(m.sentence, m.raw),
          candidateRef: fuzzyRef.raw,
          candidateRefIndex: fuzzyRef.index,
          reason: `In-text surname "${m.leadDisplay}" differs by 1 character from your reference entry "${fuzzyRef.primaryDisplay} (${fuzzyRef.year})". Confirm manually (0 silent edits).`
        });
        continue;
      }

      // Otherwise true Orphan In-Text Citation
      orphanInText.push({
        id: `orph-${m.id}`,
        inText: m.raw,
        paragraph: m.paragraph,
        sentence: m.sentence,
        reason: `Cited in Paragraph ${m.paragraph} as ${m.raw}, but no matching entry was found in your APA 7 References list.`
      });
    } else {
      // MLA 9 surname matching
      if (surnameCandidates.length === 1) {
        const target = surnameCandidates[0];
        citedRefIndices.add(target.index);
        matchedPairs.push({
          id: `mp-${m.id}`,
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          refIndex: target.index,
          refEntry: target.raw,
          matchNote: 'Matched MLA 9 author-page citation to Works Cited entry.'
        });
        continue;
      }

      if (surnameCandidates.length > 1) {
        const byTitle = m.disambigTitle
          ? surnameCandidates.filter((r) => r.openingTitleKey.includes(m.disambigTitle))
          : [];
        if (byTitle.length === 1) {
          citedRefIndices.add(byTitle[0].index);
          matchedPairs.push({
            id: `mp-${m.id}`,
            inText: m.raw,
            paragraph: m.paragraph,
            sentence: m.sentence,
            refIndex: byTitle[0].index,
            refEntry: byTitle[0].raw,
            matchNote: 'Matched MLA 9 multi-work citation via shortened title.'
          });
        } else {
          surnameCandidates.forEach((r) => candidateRefIndices.add(r.index));
          needsReview.push({
            id: `nr-${m.id}`,
            subTag: 'MLA 9 Multi-Work Same Author',
            inText: m.raw,
            paragraph: m.paragraph,
            sentence: m.sentence,
            highlightedHtml: highlightTokenInSentence(m.sentence, m.raw),
            candidateRef: surnameCandidates[0].raw,
            candidateRefIndex: surnameCandidates[0].index,
            reason: `Works Cited includes ${surnameCandidates.length} entries by "${m.leadDisplay}". MLA 9 requires adding a shortened title in parentheses—e.g., (${m.leadDisplay}, *Short Title* ${m.page || '45'}).`
          });
        }
        continue;
      }

      const fuzzyRef = refEntries.find(
        (r) => !r.isTitleFirst && levenshteinWithin(resolvedLead, r.primarySurname, 1) === 1
      );
      if (fuzzyRef) {
        candidateRefIndices.add(fuzzyRef.index);
        needsReview.push({
          id: `nr-${m.id}`,
          subTag: '1-Char Surname Variance',
          inText: m.raw,
          paragraph: m.paragraph,
          sentence: m.sentence,
          highlightedHtml: highlightTokenInSentence(m.sentence, m.raw),
          candidateRef: fuzzyRef.raw,
          candidateRefIndex: fuzzyRef.index,
          reason: `In-text surname "${m.leadDisplay}" differs by 1 character from Works Cited author "${fuzzyRef.primaryDisplay}". Confirm manually (0 silent edits).`
        });
        continue;
      }

      orphanInText.push({
        id: `orph-${m.id}`,
        inText: m.raw,
        paragraph: m.paragraph,
        sentence: m.sentence,
        reason: `Cited in Paragraph ${m.paragraph} as ${m.raw}, but no matching entry was found in your MLA 9 Works Cited list.`
      });
    }
  }

  // Uncited references: entries in References/Works Cited that were never matched in body text
  const uncitedReferences = refEntries
    .filter((r) => !citedRefIndices.has(r.index))
    .map((r) => ({
      id: `uncited-${r.index}`,
      refIndex: r.index,
      refEntry: r.raw,
      primaryDisplay: r.primaryDisplay,
      year: r.year,
      hasNeedsReviewCandidate: candidateRefIndices.has(r.index)
    }));

  return {
    style: activeStyle,
    wordCount,
    refCount,
    guardrails,
    blockedByHardCap: false,
    matchedPairs,
    orphanInText,
    uncitedReferences,
    needsReview,
    formatWarnings,
    refEntries
  };
}
