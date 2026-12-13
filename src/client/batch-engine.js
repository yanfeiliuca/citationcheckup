/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Client-Side Batch Parsers: BibTeX (.bib), RIS (.ris), BibTeX Exporter, and Dirty-Text DOI Extractor.
 * 100% browser-local execution (0 external network calls for BibTeX / RIS parsing).
 */

import { LIMITS } from './limits.js';
import { formatCitationItem, alphabetizeCitations, parseAuthorsInput } from './citation-engine.js';

const TEX_ACCENTS = [
  [/\\['`^"~=.uvHcdb]\{?([A-Za-z])\}?/g, (_, ch, offset, full) => {
    // Map common TeX diacritics cleanly
    return ch;
  }]
];

const SPECIFIC_TEX_MAP = [
  [/\\'\{?a\}?/g, 'á'], [/\\'\{?e\}?/g, 'é'], [/\\'\{?i\}?/g, 'í'], [/\\'\{?o\}?/g, 'ó'], [/\\'\{?u\}?/g, 'ú'],
  [/\\'\{?A\}?/g, 'Á'], [/\\'\{?E\}?/g, 'É'], [/\\'\{?I\}?/g, 'Í'], [/\\'\{?O\}?/g, 'Ó'], [/\\'\{?U\}?/g, 'Ú'],
  [/\\`\{?a\}?/g, 'à'], [/\\`\{?e\}?/g, 'è'], [/\\`\{?o\}?/g, 'ò'], [/\\`\{?u\}?/g, 'ù'],
  [/\\"\{?a\}?/g, 'ä'], [/\\"\{?e\}?/g, 'ë'], [/\\"\{?i\}?/g, 'ï'], [/\\"\{?o\}?/g, 'ö'], [/\\"\{?u\}?/g, 'ü'],
  [/\\"\{?A\}?/g, 'Ä'], [/\\"\{?O\}?/g, 'Ö'], [/\\"\{?U\}?/g, 'Ü'],
  [/\\\^\{?a\}?/g, 'â'], [/\\\^\{?e\}?/g, 'ê'], [/\\\^\{?i\}?/g, 'î'], [/\\\^\{?o\}?/g, 'ô'], [/\\\^\{?u\}?/g, 'û'],
  [/\\~\{?n\}?/g, 'ñ'], [/\\~\{?N\}?/g, 'Ñ'], [/\\~\{?a\}?/g, 'ã'], [/\\~\{?o\}?/g, 'õ'],
  [/\\c\{c\}/g, 'ç'], [/\\c\{C\}/g, 'Ç'],
  [/\\ss\b\{\}?/g, 'ß'], [/\\ae\b\{\}?/g, 'æ'], [/\\AE\b\{\}?/g, 'Æ'],
  [/\\o\b\{\}?/g, 'ø'], [/\\O\b\{\}?/g, 'Ø'], [/\\aa\b\{\}?/g, 'å'], [/\\AA\b\{\}?/g, 'Å'],
  [/\\&/g, '&'], /\\%/g ? [/\\%/g, '%'] : null,
  [/---/g, '—'], [/--/g, '–'], [/~/g, ' ']
].filter(Boolean);

export function cleanLatexString(str) {
  if (!str) return '';
  let out = String(str).trim();
  for (const [pattern, replacement] of SPECIFIC_TEX_MAP) {
    out = out.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of TEX_ACCENTS) {
    out = out.replace(pattern, replacement);
  }
  // Remove TeX formatting commands like \emph{...}, \textit{...}, \textbf{...}, \url{...}
  out = out.replace(/\\(?:emph|textit|textbf|textrm|url|href)\{([^{}]*)\}/g, '$1');
  // Strip protective curly braces `{DNA}` -> `DNA` iteratively
  let prev = '';
  while (out !== prev && out.includes('{')) {
    prev = out;
    out = out.replace(/\{([^{}]*)\}/g, '$1');
  }
  return out.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

const BIB_MONTH_MAP = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
};

function splitBibtexEntries(rawBib) {
  const entries = [];
  const text = String(rawBib ?? '');
  let i = 0;

  while (i < text.length) {
    const atIdx = text.indexOf('@', i);
    if (atIdx < 0) break;

    const openBrace = text.indexOf('{', atIdx);
    const openParen = text.indexOf('(', atIdx);
    let openIdx = -1;
    let closeChar = '}';
    if (openBrace >= 0 && (openParen < 0 || openBrace < openParen)) {
      openIdx = openBrace;
      closeChar = '}';
    } else if (openParen >= 0) {
      openIdx = openParen;
      closeChar = ')';
    }
    if (openIdx < 0) break;

    const entryType = text.slice(atIdx + 1, openIdx).trim().toLowerCase();
    if (entryType === 'comment' || entryType === 'preamble' || entryType === 'string') {
      i = openIdx + 1;
      continue;
    }

    let depth = 1;
    let cursor = openIdx + 1;
    let inQuotes = false;
    while (cursor < text.length && depth > 0) {
      const ch = text[cursor];
      const prevCh = text[cursor - 1];
      if (ch === '"' && prevCh !== '\\') {
        inQuotes = !inQuotes;
      } else if (!inQuotes) {
        if (ch === '{' || (closeChar === ')' && ch === '(')) depth++;
        else if (ch === '}' || (closeChar === ')' && ch === ')')) depth--;
      }
      cursor++;
    }

    const body = text.slice(openIdx + 1, cursor - 1);
    entries.push({ entryType, body });
    i = cursor;
  }

  return entries;
}

function parseBibtexFields(body) {
  const firstComma = body.indexOf(',');
  if (firstComma < 0) return { citeKey: body.trim(), fields: {} };
  const citeKey = body.slice(0, firstComma).trim();
  const rest = body.slice(firstComma + 1);
  const fields = {};

  let idx = 0;
  while (idx < rest.length) {
    while (idx < rest.length && /[\s,]/.test(rest[idx])) idx++;
    if (idx >= rest.length) break;

    const eqIdx = rest.indexOf('=', idx);
    if (eqIdx < 0) break;
    const key = rest.slice(idx, eqIdx).trim().toLowerCase();
    idx = eqIdx + 1;
    while (idx < rest.length && /\s/.test(rest[idx])) idx++;
    if (idx >= rest.length) break;

    let value = '';
    if (rest[idx] === '{') {
      let depth = 1;
      idx++;
      const start = idx;
      while (idx < rest.length && depth > 0) {
        if (rest[idx] === '{') depth++;
        else if (rest[idx] === '}') depth--;
        idx++;
      }
      value = rest.slice(start, idx - 1);
    } else if (rest[idx] === '"') {
      idx++;
      const start = idx;
      while (idx < rest.length) {
        if (rest[idx] === '"' && rest[idx - 1] !== '\\') break;
        idx++;
      }
      value = rest.slice(start, idx);
      idx++;
    } else {
      const start = idx;
      while (idx < rest.length && rest[idx] !== ',') idx++;
      value = rest.slice(start, idx).trim();
    }

    if (key) fields[key] = value;
  }

  return { citeKey, fields };
}

function parseBibtexAuthors(rawAuthorField) {
  if (!rawAuthorField) return [];
  // Preserve institutional authors enclosed in double/outer braces `{{World Health Organization}}`
  const parts = String(rawAuthorField).split(/\s+and\s+/i);
  return parts
    .map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return null;
      if (/^\{[^{}]+\}$/.test(trimmed) && !trimmed.includes(',')) {
        const org = cleanLatexString(trimmed);
        return { literal: org, family: org, given: '' };
      }
      const cleaned = cleanLatexString(trimmed);
      if (cleaned.includes(',')) {
        const cIdx = cleaned.indexOf(',');
        return {
          family: cleaned.slice(0, cIdx).trim(),
          given: cleaned.slice(cIdx + 1).trim(),
          literal: ''
        };
      }
      const words = cleaned.split(/\s+/);
      if (words.length === 1) return { literal: words[0], family: words[0], given: '' };
      return {
        family: words[words.length - 1],
        given: words.slice(0, -1).join(' '),
        literal: ''
      };
    })
    .filter(Boolean);
}

/**
 * Parses BibTeX text into normalized `CitationItem[]` and formatted APA 7 / MLA 9 strings.
 */
export function parseBibtexBatch(rawBibText, options = {}) {
  const rawBlocks = splitBibtexEntries(rawBibText);
  const totalDetected = rawBlocks.length;
  const cappedBlocks = rawBlocks.slice(0, LIMITS.maxAuditRefs);

  const items = cappedBlocks.map(({ entryType, body }, index) => {
    const { citeKey, fields } = parseBibtexFields(body);
    let sourceType = 'journal';
    if (entryType === 'book' || entryType === 'inbook' || entryType === 'incollection') {
      sourceType = 'book';
    } else if (entryType === 'techreport' || entryType === 'phdthesis' || entryType === 'mastersthesis') {
      sourceType = 'report';
    } else if (entryType === 'misc' || entryType === 'online' || entryType === 'electronic' || entryType === 'webpage') {
      sourceType = fields.journal || fields.journaltitle ? 'journal' : 'website';
    }

    const authors = parseBibtexAuthors(fields.author || fields.editor || '');
    const monthStr = cleanLatexString(fields.month || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const monthNum = BIB_MONTH_MAP[monthStr] || (parseInt(monthStr, 10) >= 1 && parseInt(monthStr, 10) <= 12 ? parseInt(monthStr, 10) : null);

    let year = cleanLatexString(fields.year || '');
    let day = cleanLatexString(fields.day || '');
    if (!year && fields.date) {
      const dParts = cleanLatexString(fields.date).split('-');
      year = dParts[0] || '';
      day = dParts[2] || day;
    }

    const doi = cleanLatexString(fields.doi || '');
    let url = cleanLatexString(fields.url || '');
    // Strip campus ezproxy URLs when a permanent DOI exists
    if (doi && /ezproxy|libproxy|idm\.oclc\.org/i.test(url)) {
      url = '';
    }

    const item = {
      id: `bib-${index}-${citeKey || Date.now()}`,
      citeKey,
      sourceType,
      authors,
      issued: {
        year: year || 'n.d.',
        month: monthNum,
        day: day ? parseInt(day, 10) : null,
        isND: !year
      },
      title: cleanLatexString(fields.title || 'Untitled'),
      containerTitle: cleanLatexString(fields.journal || fields.journaltitle || fields.booktitle || fields.howpublished || ''),
      volume: cleanLatexString(fields.volume || ''),
      issue: cleanLatexString(fields.number || fields.issue || ''),
      page: cleanLatexString(fields.pages || ''),
      publisher: cleanLatexString(fields.publisher || fields.institution || fields.school || fields.organization || ''),
      edition: cleanLatexString(fields.edition || ''),
      reportNumber: cleanLatexString(fields.number && sourceType === 'report' ? fields.number : ''),
      doi,
      url
    };

    const formatted = formatCitationItem(item);
    return { ...item, formatted };
  });

  const style = options.style === 'mla9' ? 'mla9' : 'apa7';
  const rawFormatted = items.map((it) => it.formatted[style].reference);
  const sorted = options.alphabetize !== false
    ? alphabetizeCitations(rawFormatted, style)
    : { entries: rawFormatted, disambiguationNotes: [] };

  return {
    items,
    entries: sorted.entries,
    disambiguationNotes: sorted.disambiguationNotes,
    totalDetected,
    wasCapped: totalDetected > LIMITS.maxAuditRefs
  };
}

/**
 * Parses RIS (.ris) tagged blocks (`TY  - ... ER  -`) into normalized `CitationItem[]`.
 */
export function parseRisBatch(rawRisText, options = {}) {
  const lines = String(rawRisText ?? '').replace(/\r\n/g, '\n').split('\n');
  const records = [];
  let current = null;

  for (const line of lines) {
    const match = line.match(/^([A-Z0-9]{2})\s+-\s?(.*)$/);
    if (!match) continue;
    const tag = match[1];
    const val = match[2].trim();

    if (tag === 'TY') {
      if (current) records.push(current);
      current = { TY: val, AU: [], TI: '', JO: '', PY: '', VL: '', IS: '', SP: '', EP: '', DO: '', UR: '', PB: '', ET: '' };
      continue;
    }
    if (!current) continue;

    if (tag === 'ER') {
      records.push(current);
      current = null;
      continue;
    }

    if (tag === 'AU' || tag === 'A1' || tag === 'A2') {
      if (val) current.AU.push(val);
    } else if (tag === 'TI' || tag === 'T1') {
      current.TI = current.TI || val;
    } else if (tag === 'JO' || tag === 'JF' || tag === 'T2' || tag === 'J2') {
      current.JO = current.JO || val;
    } else if (tag === 'PY' || tag === 'Y1' || tag === 'DA') {
      current.PY = current.PY || val;
    } else if (tag === 'VL') {
      current.VL = val;
    } else if (tag === 'IS') {
      current.IS = val;
    } else if (tag === 'SP') {
      current.SP = val;
    } else if (tag === 'EP') {
      current.EP = val;
    } else if (tag === 'DO') {
      current.DO = val;
    } else if (tag === 'UR' || tag === 'L2') {
      current.UR = current.UR || val;
    } else if (tag === 'PB') {
      current.PB = val;
    } else if (tag === 'ET') {
      current.ET = val;
    }
  }
  if (current) records.push(current);

  const totalDetected = records.length;
  const capped = records.slice(0, LIMITS.maxAuditRefs);

  const items = capped.map((rec, index) => {
    const ty = (rec.TY || 'JOUR').toUpperCase();
    let sourceType = 'journal';
    if (ty === 'BOOK' || ty === 'CHAP' || ty === 'EDBOOK') sourceType = 'book';
    else if (ty === 'RPRT' || ty === 'THES' || ty === 'GOVDOC') sourceType = 'report';
    else if (ty === 'ELEC' || ty === 'WEB' || ty === 'BLOG') sourceType = 'website';

    const dateParts = (rec.PY || '').split(/[/-]/);
    const yearMatch = (rec.PY || '').match(/\b(19\d{2}|20\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : '';
    const month = dateParts[1] ? parseInt(dateParts[1], 10) : null;
    const day = dateParts[2] ? parseInt(dateParts[2], 10) : null;

    // Strip private campus ezproxy URLs when a permanent DOI exists
    let cleanUrl = rec.UR || '';
    if (rec.DO && cleanUrl) {
      cleanUrl = '';
    } else if (/ezproxy|libproxy|idm\.oclc\.org/i.test(cleanUrl) && rec.DO) {
      cleanUrl = '';
    }

    const page = rec.SP && rec.EP ? `${rec.SP}–${rec.EP}` : (rec.SP || '');
    const item = {
      id: `ris-${index}-${Date.now()}`,
      sourceType,
      authors: parseAuthorsInput(rec.AU),
      issued: {
        year: year || 'n.d.',
        month: month >= 1 && month <= 12 ? month : null,
        day: day >= 1 && day <= 31 ? day : null,
        isND: !year
      },
      title: rec.TI || 'Untitled',
      containerTitle: rec.JO || '',
      volume: rec.VL || '',
      issue: rec.IS || '',
      page,
      publisher: rec.PB || '',
      edition: rec.ET || '',
      doi: rec.DO || '',
      url: cleanUrl
    };

    return { ...item, formatted: formatCitationItem(item) };
  });

  const style = options.style === 'mla9' ? 'mla9' : 'apa7';
  const rawFormatted = items.map((it) => it.formatted[style].reference);
  const sorted = options.alphabetize !== false
    ? alphabetizeCitations(rawFormatted, style)
    : { entries: rawFormatted, disambiguationNotes: [] };

  return {
    items,
    entries: sorted.entries,
    disambiguationNotes: sorted.disambiguationNotes,
    totalDetected,
    wasCapped: totalDetected > LIMITS.maxAuditRefs
  };
}

/**
 * Extracts and deduplicates DOIs from messy pasted text / URLs (capped at 50 per batch).
 */
export function extractDoisFromDirtyText(rawText) {
  const input = String(rawText ?? '');
  const regex = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/g;
  const seen = new Set();
  const all = [];
  let match;

  while ((match = regex.exec(input)) !== null) {
    const cleaned = match[1].replace(/[.,;)\]]+$/, '');
    const lower = cleaned.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      all.push(cleaned);
    }
  }

  return {
    dois: all.slice(0, LIMITS.maxApiBatch),
    totalDetected: all.length,
    wasCapped: all.length > LIMITS.maxApiBatch,
    softNotice: all.length >= LIMITS.softApiBatch
  };
}

/**
 * Exports Working List items as a clean `.bib` BibTeX backup string.
 */
export function exportItemsToBibtex(items = []) {
  return items
    .map((item, idx) => {
      const lead = (item.authors?.[0]?.family || item.company || 'source')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      const year = item.issued?.year && item.issued.year !== 'n.d.' ? item.issued.year : '2026';
      const key = `${lead || 'ref'}${year}_${idx + 1}`;
      const bibType = item.sourceType === 'book' ? 'book' : (item.sourceType === 'journal' ? 'article' : 'misc');
      const authorStr = (item.authors || [])
        .map((a) => (a.literal ? `{${a.literal}}` : (a.given ? `${a.family}, ${a.given}` : a.family)))
        .join(' and ');

      const lines = [`@${bibType}{${key},`];
      if (authorStr) lines.push(`  author = {${authorStr}},`);
      if (item.title) lines.push(`  title = {{${item.title}}},`);
      if (item.containerTitle) {
        lines.push(`  ${bibType === 'article' ? 'journal' : 'howpublished'} = {${item.containerTitle}},`);
      }
      if (year) lines.push(`  year = {${year}},`);
      if (item.volume) lines.push(`  volume = {${item.volume}},`);
      if (item.issue) lines.push(`  number = {${item.issue}},`);
      if (item.page) lines.push(`  pages = {${item.page}},`);
      if (item.publisher) lines.push(`  publisher = {${item.publisher}},`);
      if (item.doi) lines.push(`  doi = {${item.doi}},`);
      if (item.url) lines.push(`  url = {${item.url}},`);
      lines.push('}');
      return lines.join('\n');
    })
    .join('\n\n');
}
