/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Deterministic APA 7th Edition & MLA 9th Edition Citation Formatting, Media URL Regex Parser,
 * AI Disclosure Statement Builder, Rule-Accurate A-Z Alphabetizer, and Rich-Text Clipboard Engine.
 *
 * Compliance Guarantees:
 * - Option A Pure Local URL Parsing for YouTube / TikTok / Reddit (0 requests to noembed.com or third parties).
 * - Strict APA 7 corporate author + [Generative AI chat] / [Large language model] rules.
 * - Strict MLA 9 no-author prompt-first ("..." prompt. *Tool*, model..., Date, URL.) rules.
 */

import { LIMITS, countWords } from './limits.js';

const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const MONTHS_MLA = [
  'Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June',
  'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'
];

const MINOR_TITLE_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'if',
  'in', 'into', 'nor', 'of', 'on', 'onto', 'or', 'over', 'per',
  'so', 'the', 'to', 'up', 'via', 'with', 'yet'
]);

const PRESERVED_ACRONYMS = new Set([
  'AI', 'APA', 'MLA', 'US', 'U.S.', 'UK', 'U.K.', 'EU', 'UN', 'WHO', 'CDC', 'NIH',
  'DNA', 'RNA', 'CRISPR', 'COVID-19', 'STEM', 'LLM', 'LLMs', 'NLP', 'API', 'DOI',
  'URL', 'HTML', 'CSS', 'JSON', 'SQL', 'ADHD', 'PTSD', 'LGBTQ+', 'SNHU', 'WGU'
]);

export const AI_PROVIDERS = Object.freeze({
  chatgpt: {
    id: 'chatgpt',
    label: 'ChatGPT (OpenAI)',
    company: 'OpenAI',
    platform: 'ChatGPT',
    defaultModel: 'GPT-4o',
    defaultUrl: 'https://chatgpt.com'
  },
  claude: {
    id: 'claude',
    label: 'Claude (Anthropic)',
    company: 'Anthropic',
    platform: 'Claude',
    defaultModel: 'Claude 3.7 Sonnet',
    defaultUrl: 'https://claude.ai'
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini (Google)',
    company: 'Google',
    platform: 'Gemini',
    defaultModel: 'Gemini 2.5 Pro',
    defaultUrl: 'https://gemini.google.com'
  },
  perplexity: {
    id: 'perplexity',
    label: 'Perplexity AI',
    company: 'Perplexity AI',
    platform: 'Perplexity',
    defaultModel: 'Perplexity Pro',
    defaultUrl: 'https://www.perplexity.ai'
  },
  copilot: {
    id: 'copilot',
    label: 'Microsoft Copilot',
    company: 'Microsoft',
    platform: 'Copilot',
    defaultModel: 'Microsoft Copilot',
    defaultUrl: 'https://copilot.microsoft.com'
  },
  notebooklm: {
    id: 'notebooklm',
    label: 'Google NotebookLM',
    company: 'Google',
    platform: 'NotebookLM',
    defaultModel: 'NotebookLM',
    defaultUrl: 'https://notebooklm.google.com'
  }
});

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safely converts `*italic*` markers into real `<em>italic</em>` HTML tags after HTML escaping.
 */
export function renderCitationHtml(citationWithAsterisks) {
  const escaped = escapeHtml(citationWithAsterisks);
  return escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

export function stripItalicMarkers(citationWithAsterisks) {
  return String(citationWithAsterisks ?? '')
    .replace(/<\/?(?:em|i)>/gi, '')
    .replace(/\*([^*]+)\*/g, '$1');
}

export function normalizeDoiUrl(rawDoiOrUrl) {
  if (!rawDoiOrUrl) return '';
  const trimmed = String(rawDoiOrUrl).trim().replace(/\.+$/, '');
  if (!trimmed) return '';
  const doiMatch = trimmed.match(/(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/);
  if (doiMatch) {
    return `https://doi.org/${doiMatch[1].replace(/\.+$/, '')}`;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function toSentenceCase(title) {
  if (!title) return '';
  const cleaned = String(title).trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const tokens = cleaned.split(' ');
  let capitalizeNext = true;

  return tokens
    .map((word) => {
      const bare = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9+.]+$/g, '');
      const hasColonEnd = /[:?!]$/.test(word);
      let out = word;

      if (PRESERVED_ACRONYMS.has(bare) || (bare.length >= 2 && bare === bare.toUpperCase() && /[A-Z]/.test(bare))) {
        out = word;
      } else if (capitalizeNext) {
        out = word.replace(/[A-Za-z]/, (ch) => ch.toUpperCase());
        const firstAlphaIdx = out.search(/[A-Za-z]/);
        if (firstAlphaIdx >= 0) {
          out = out.slice(0, firstAlphaIdx + 1) + out.slice(firstAlphaIdx + 1).toLowerCase();
        }
      } else {
        out = word.toLowerCase();
      }

      capitalizeNext = hasColonEnd;
      return out;
    })
    .join(' ');
}

export function toTitleCase(title) {
  if (!title) return '';
  const cleaned = String(title).trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const tokens = cleaned.split(' ');
  let forceCap = true;

  return tokens
    .map((word, idx) => {
      const bare = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9+.]+$/g, '');
      const lowerBare = bare.toLowerCase();
      const isLast = idx === tokens.length - 1;
      const endsWithStop = /[:?!—–]$/.test(word);
      let out = word;

      if (PRESERVED_ACRONYMS.has(bare) || (bare.length >= 2 && bare === bare.toUpperCase() && /[A-Z]/.test(bare))) {
        out = word;
      } else if (!forceCap && !isLast && MINOR_TITLE_WORDS.has(lowerBare)) {
        out = word.toLowerCase();
      } else {
        out = word
          .split('-')
          .map((seg) => (seg ? seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase() : seg))
          .join('-');
      }

      forceCap = endsWithStop;
      return out;
    })
    .join(' ');
}

export function truncateWords(text, maxWords = 20) {
  const cleaned = String(text ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return { truncated: '', wordCount: 0, wasTruncated: false };
  const words = cleaned.split(' ');
  const wasTruncated = words.length > maxWords;
  const truncated = wasTruncated ? words.slice(0, maxWords).join(' ') : cleaned;
  return {
    truncated,
    wordCount: words.length,
    keptCount: Math.min(words.length, maxWords),
    wasTruncated
  };
}

export function parseDateParts(input = {}) {
  if (input.isND || String(input.year || '').toLowerCase() === 'n.d.') {
    return { year: 'n.d.', month: null, day: null, isND: true };
  }
  if (input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    const [y, m, d] = input.date.split('-').map((n) => parseInt(n, 10));
    return { year: String(y), month: m, day: d, isND: false };
  }
  const year = input.year ? String(input.year).trim() : '';
  const month = input.month ? parseInt(input.month, 10) : null;
  const day = input.day ? parseInt(input.day, 10) : null;
  if (!year) return { year: 'n.d.', month: null, day: null, isND: true };
  return {
    year,
    month: month >= 1 && month <= 12 ? month : null,
    day: day >= 1 && day <= 31 ? day : null,
    isND: false
  };
}

export function formatApaFullDate(dateParts) {
  if (dateParts.isND || !dateParts.year || dateParts.year === 'n.d.') return 'n.d.';
  if (dateParts.month && dateParts.day) {
    return `${dateParts.year}, ${MONTHS_FULL[dateParts.month - 1]} ${dateParts.day}`;
  }
  if (dateParts.month) {
    return `${dateParts.year}, ${MONTHS_FULL[dateParts.month - 1]}`;
  }
  return String(dateParts.year);
}

export function formatMlaDate(dateParts) {
  if (dateParts.isND || !dateParts.year || dateParts.year === 'n.d.') return '';
  if (dateParts.month && dateParts.day) {
    return `${dateParts.day} ${MONTHS_MLA[dateParts.month - 1]} ${dateParts.year}`;
  }
  if (dateParts.month) {
    return `${MONTHS_MLA[dateParts.month - 1]} ${dateParts.year}`;
  }
  return String(dateParts.year);
}

/**
 * Parses human or semicolon/newline/and-separated author strings into `{ family, given, literal }`.
 */
export function parseAuthorsInput(authorsInput) {
  if (Array.isArray(authorsInput)) {
    return authorsInput
      .map((a) => {
        if (!a) return null;
        if (typeof a === 'string') return parseSingleAuthor(a);
        if (a.literal) return { literal: String(a.literal).trim(), family: String(a.literal).trim(), given: '' };
        return {
          family: String(a.family || '').trim(),
          given: String(a.given || '').trim(),
          literal: ''
        };
      })
      .filter((a) => a && (a.family || a.literal));
  }

  const raw = String(authorsInput ?? '').trim();
  if (!raw) return [];

  // Split by semicolon or newline first; if none, split by " and " or " & " carefully
  let chunks = raw.includes(';') || raw.includes('\n')
    ? raw.split(/[;\n]+/)
    : raw.split(/\s+(?:&|and)\s+/i);

  // Handle "Last, First, & Last2, First2" pattern when user pasted APA format
  if (chunks.length === 2 && raw.includes(',') && (chunks[0].match(/,/g) || []).length >= 2) {
    const parts = raw.replace(/\s*&\s*/g, ', ').split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 4 && parts.length % 2 === 0) {
      const rebuilt = [];
      for (let i = 0; i < parts.length; i += 2) {
        rebuilt.push(`${parts[i]}, ${parts[i + 1]}`);
      }
      chunks = rebuilt;
    }
  }

  return chunks.map(parseSingleAuthor).filter((a) => a && (a.family || a.literal));
}

function parseSingleAuthor(str) {
  const s = String(str ?? '').trim().replace(/^and\s+/i, '');
  if (!s) return null;

  // Group / Organization author enclosed in braces or containing org keywords without comma
  if (/^\{.+\}$/.test(s)) {
    const lit = s.slice(1, -1).trim();
    return { literal: lit, family: lit, given: '' };
  }
  if (!s.includes(',') && /\b(Association|Organization|University|Institute|Department|Center|Committee|Agency|Ministry|OpenAI|Anthropic|Google|Microsoft|Perplexity|CDC|WHO|NIH|UNESCO)\b/i.test(s)) {
    return { literal: s, family: s, given: '' };
  }

  if (s.includes(',')) {
    const idx = s.indexOf(',');
    const family = s.slice(0, idx).trim();
    const given = s.slice(idx + 1).trim();
    return { family, given, literal: '' };
  }

  const words = s.split(/\s+/);
  if (words.length === 1) {
    return { literal: words[0], family: words[0], given: '' };
  }
  const family = words[words.length - 1];
  const given = words.slice(0, -1).join(' ');
  return { family, given, literal: '' };
}

function toApaInitials(given) {
  if (!given) return '';
  return given
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((part) => {
      if (part.includes('-')) {
        return part
          .split('-')
          .filter(Boolean)
          .map((sub) => `${sub.charAt(0).toUpperCase()}.`)
          .join('-');
      }
      return `${part.charAt(0).toUpperCase()}.`;
    })
    .join(' ');
}

function formatApaAuthorSingle(a) {
  if (a.literal) return a.literal.replace(/\.+$/, '');
  const initials = toApaInitials(a.given);
  return initials ? `${a.family}, ${initials}` : a.family;
}

export function formatApaAuthorsBibliography(authors) {
  if (!authors || authors.length === 0) return '';
  if (authors.length === 1) {
    const one = formatApaAuthorSingle(authors[0]);
    return one.endsWith('.') ? one : `${one}.`;
  }
  if (authors.length <= 20) {
    const allButLast = authors.slice(0, -1).map(formatApaAuthorSingle).join(', ');
    const last = formatApaAuthorSingle(authors[authors.length - 1]);
    const joined = `${allButLast}, & ${last}`;
    return joined.endsWith('.') ? joined : `${joined}.`;
  }
  const first19 = authors.slice(0, 19).map(formatApaAuthorSingle).join(', ');
  const finalAuthor = formatApaAuthorSingle(authors[authors.length - 1]);
  const joined = `${first19}, ... ${finalAuthor}`;
  return joined.endsWith('.') ? joined : `${joined}.`;
}

export function formatMlaAuthorsBibliography(authors) {
  if (!authors || authors.length === 0) return '';
  const first = authors[0];
  const firstInverted = first.literal
    ? first.literal.replace(/\.+$/, '')
    : (first.given ? `${first.family}, ${first.given.replace(/\.+$/, '')}` : first.family);

  if (authors.length === 1) {
    return `${firstInverted}.`;
  }
  if (authors.length === 2) {
    const second = authors[1];
    const secondNormal = second.literal
      ? second.literal.replace(/\.+$/, '')
      : (second.given ? `${second.given} ${second.family}` : second.family);
    return `${firstInverted}, and ${secondNormal.replace(/\.+$/, '')}.`;
  }
  return `${firstInverted}, et al.`;
}

function formatShortInTextTitle(title, quoted = true) {
  const words = String(title || 'Untitled').trim().replace(/^["'*]+|["'*]+$/g, '').split(/\s+/);
  let slice = words.slice(0, 4);
  if (slice.length > 1 && /^(a|an|the)$/i.test(slice[0])) {
    slice = words.slice(0, 5);
  }
  const core = slice.join(' ').replace(/[,:;!?]+$/, '');
  return quoted ? `"${core}"` : `*${core}*`;
}

function buildInTextForms(authors, yearStr, fallbackTitle, style, locator = '', titleQuotedInText = true) {
  if (style === 'apa7') {
    let leadParen = '';
    let leadNarr = '';
    if (!authors || authors.length === 0) {
      const shortT = formatShortInTextTitle(toTitleCase(fallbackTitle), titleQuotedInText);
      leadParen = shortT;
      leadNarr = shortT;
    } else if (authors.length === 1) {
      leadParen = authors[0].literal || authors[0].family;
      leadNarr = leadParen;
    } else if (authors.length === 2) {
      const a1 = authors[0].literal || authors[0].family;
      const a2 = authors[1].literal || authors[1].family;
      leadParen = `${a1} & ${a2}`;
      leadNarr = `${a1} and ${a2}`;
    } else {
      const a1 = authors[0].literal || authors[0].family;
      leadParen = `${a1} et al.`;
      leadNarr = `${a1} et al.`;
    }
    const locPart = locator ? `, ${locator}` : '';
    return {
      parenthetical: `(${leadParen}, ${yearStr}${locPart})`,
      narrative: `${leadNarr} (${yearStr}${locPart})`
    };
  }

  // MLA 9
  let leadMla = '';
  if (!authors || authors.length === 0) {
    leadMla = formatShortInTextTitle(toTitleCase(fallbackTitle), titleQuotedInText);
  } else if (authors.length === 1) {
    leadMla = authors[0].literal || authors[0].family;
  } else if (authors.length === 2) {
    const a1 = authors[0].literal || authors[0].family;
    const a2 = authors[1].literal || authors[1].family;
    leadMla = `${a1} and ${a2}`;
  } else {
    leadMla = `${authors[0].literal || authors[0].family} et al.`;
  }
  const cleanPage = String(locator || '').replace(/^(?:pp?\.\s*)/i, '').trim();
  return {
    parenthetical: cleanPage ? `(${leadMla} ${cleanPage})` : `(${leadMla})`,
    narrative: cleanPage ? `${leadMla} (${cleanPage})` : `${leadMla}`
  };
}

/**
 * Option A Pure Local YouTube URL Regex Parser (ZERO external noembed.com calls!).
 */
export function parseYouTubeUrlLocal(rawUrl) {
  const input = String(rawUrl ?? '').trim();
  if (!input) return { videoId: '', timestampSec: 0, apaTimestamp: '', mlaTimestamp: '', canonicalUrl: '' };

  let videoId = '';
  const shortMatch = input.match(/youtu\.be\/([A-Za-z0-9_-]{6,15})/);
  const watchMatch = input.match(/[?&]v=([A-Za-z0-9_-]{6,15})/);
  const pathMatch = input.match(/youtube\.com\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{6,15})/);

  if (shortMatch) videoId = shortMatch[1];
  else if (watchMatch) videoId = watchMatch[1];
  else if (pathMatch) videoId = pathMatch[1];

  let timestampSec = 0;
  const tMatch = input.match(/[?&](?:t|start)=([0-9hms]+)/i);
  if (tMatch) {
    const rawT = tMatch[1].toLowerCase();
    if (/^\d+$/.test(rawT)) {
      timestampSec = parseInt(rawT, 10);
    } else {
      const h = parseInt((rawT.match(/(\d+)h/) || [0, 0])[1], 10);
      const m = parseInt((rawT.match(/(\d+)m/) || [0, 0])[1], 10);
      const s = parseInt((rawT.match(/(\d+)s/) || [0, 0])[1], 10);
      timestampSec = h * 3600 + m * 60 + s;
    }
  }

  let apaTimestamp = '';
  let mlaTimestamp = '';
  if (timestampSec > 0) {
    const hrs = Math.floor(timestampSec / 3600);
    const mins = Math.floor((timestampSec % 3600) / 60);
    const secs = timestampSec % 60;
    const pad2 = (n) => String(n).padStart(2, '0');
    apaTimestamp = hrs > 0 ? `${hrs}:${pad2(mins)}:${pad2(secs)}` : `${mins}:${pad2(secs)}`;
    mlaTimestamp = `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
  }

  const canonicalUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : input;
  return { videoId, timestampSec, apaTimestamp, mlaTimestamp, canonicalUrl };
}

/**
 * Option A Pure Local TikTok URL Regex Parser.
 */
export function parseTikTokUrlLocal(rawUrl) {
  const input = String(rawUrl ?? '').trim();
  const handleMatch = input.match(/tiktok\.com\/(@[A-Za-z0-9._-]+)/i);
  const videoMatch = input.match(/\/video\/(\d+)/);
  return {
    handle: handleMatch ? handleMatch[1] : '',
    videoId: videoMatch ? videoMatch[1] : '',
    cleanUrl: input.split('?')[0] || input
  };
}

/**
 * Option A Pure Local Reddit URL Regex Parser.
 */
export function parseRedditUrlLocal(rawUrl) {
  const input = String(rawUrl ?? '').trim();
  const subMatch = input.match(/reddit\.com\/(r\/[A-Za-z0-9_]+)/i);
  const slugMatch = input.match(/\/comments\/([A-Za-z0-9]+)(?:\/([A-Za-z0-9_-]+))?/i);
  let titleHint = '';
  if (slugMatch && slugMatch[2]) {
    titleHint = slugMatch[2].replace(/_/g, ' ').trim();
    if (titleHint) {
      titleHint = titleHint.charAt(0).toUpperCase() + titleHint.slice(1);
    }
  }
  return {
    subreddit: subMatch ? subMatch[1] : '',
    postId: slugMatch ? slugMatch[1] : '',
    titleHint,
    cleanUrl: input.split('?')[0] || input
  };
}

/**
 * Primary Deterministic Citation Formatter for both APA 7th and MLA 9th.
 * Returns `{ apa7: { reference, parenthetical, narrative }, mla9: { reference, parenthetical, narrative } }`.
 */
export function formatCitationItem(item = {}) {
  const sourceType = item.sourceType || 'journal';
  const authors = parseAuthorsInput(item.authors);
  const dateParts = parseDateParts(item.issued || item);
  const yearStr = dateParts.year || 'n.d.';
  const apaFullDate = formatApaFullDate(dateParts);
  const mlaDateStr = formatMlaDate(dateParts);
  const rawTitle = String(item.title || 'Untitled source').trim();
  const container = String(item.containerTitle || '').trim();
  const publisher = String(item.publisher || '').trim();
  const volume = String(item.volume || '').trim();
  const issue = String(item.issue || '').trim();
  const page = String(item.page || '').trim().replace(/--/g, '–').replace(/-/g, '–');
  const doiOrUrl = normalizeDoiUrl(item.doi || item.url || '');

  // 1. Generative AI Source (Strict APA 7 corporate author + [Generative AI chat] & MLA 9 No-Author Prompt-First)
  if (sourceType === 'ai_chat') {
    const providerKey = String(item.aiProvider || 'chatgpt').toLowerCase();
    const preset = AI_PROVIDERS[providerKey] || AI_PROVIDERS.chatgpt;
    const company = String(item.company || preset.company).trim();
    const platform = String(item.platform || preset.platform).trim();
    const model = String(item.model ?? preset.defaultModel).trim();
    const shareUrl = normalizeDoiUrl(item.url || preset.defaultUrl);
    const aiMode = item.aiMode || 'specific_chat'; // 'specific_chat' | 'general_model' | 'artifact' | 'image' | 'code'
    const promptText = String(item.prompt || item.title || 'Research topic inquiry').trim().replace(/^["']+|["']+$/g, '');

    let bracketTag = 'Generative AI chat';
    if (aiMode === 'general_model') bracketTag = 'Large language model';
    else if (aiMode === 'artifact') bracketTag = 'AI-generated artifact';
    else if (aiMode === 'image') bracketTag = 'AI-generated image';
    else if (aiMode === 'code') bracketTag = 'AI coding assistant';
    if (item.bracketTag) bracketTag = String(item.bracketTag).replace(/^\[|\]$/g, '');

    let apaRef = '';
    if (aiMode === 'general_model') {
      const verPart = model ? ` (${model})` : '';
      apaRef = `${company}. (${yearStr}). *${platform}*${verPart} [${bracketTag}]. ${shareUrl}`;
    } else {
      const sentenceTopic = toSentenceCase(promptText);
      const platformModel = model && model.toLowerCase() !== platform.toLowerCase()
        ? `${platform} (${model})`
        : platform;
      apaRef = `${company}. (${apaFullDate}). *${sentenceTopic}* [${bracketTag}]. ${platformModel}. ${shareUrl}`;
    }

    // Strict MLA 9 No-Author Prompt-First Rule
    const mlaVerPart = model ? `, model ${model}` : '';
    const mlaDatePart = mlaDateStr ? `, ${mlaDateStr}` : '';
    const mlaDescriptor = aiMode === 'image' ? 'image prompt' : 'prompt';
    const mlaRef = `"${promptText}" ${mlaDescriptor}. *${platform}*${mlaVerPart}, ${company}${mlaDatePart}, ${shareUrl}.`;

    const shortPrompt = truncateWords(promptText, 4).truncated.replace(/[,:;!?]+$/, '');
    return {
      apa7: {
        reference: apaRef,
        parenthetical: `(${company}, ${yearStr})`,
        narrative: `${company} (${yearStr})`
      },
      mla9: {
        reference: mlaRef,
        parenthetical: `("${shortPrompt}")`,
        narrative: `In response to the "${shortPrompt}" ${mlaDescriptor}, *${platform}*`
      }
    };
  }

  // 2. YouTube Video (Option A local parse)
  if (sourceType === 'youtube') {
    const yt = parseYouTubeUrlLocal(item.url || '');
    const channel = String(item.channelName || container || (authors[0] ? (authors[0].literal || authors[0].family) : 'Channel Name')).trim();
    const realAuthor = authors.length > 0 && item.channelName ? formatApaAuthorSingle(authors[0]).replace(/\.+$/, '') : '';
    const apaAuthor = realAuthor ? `${realAuthor} [${channel}].` : `${channel}.`;
    const cleanUrl = yt.canonicalUrl || doiOrUrl || 'https://www.youtube.com';
    const tsApa = item.timestamp || yt.apaTimestamp;
    const tsMla = item.timestampMla || yt.mlaTimestamp;

    const apaRef = `${apaAuthor} (${apaFullDate}). *${toSentenceCase(rawTitle)}* [Video]. YouTube. ${cleanUrl}`;
    const mlaUploadPart = channel ? `, uploaded by ${channel}` : '';
    const mlaDatePart = mlaDateStr ? `, ${mlaDateStr}` : '';
    const mlaRef = `"${toTitleCase(rawTitle)}." *YouTube*${mlaUploadPart}${mlaDatePart}, ${cleanUrl}.`;

    const apaInTextAuthor = realAuthor ? authors[0].family : channel;
    const shortTitle = formatShortInTextTitle(toTitleCase(rawTitle), true);
    return {
      apa7: {
        reference: apaRef,
        parenthetical: `(${apaInTextAuthor}, ${yearStr}${tsApa ? `, ${tsApa}` : ''})`,
        narrative: `${apaInTextAuthor} (${yearStr}${tsApa ? `, ${tsApa}` : ''})`
      },
      mla9: {
        reference: mlaRef,
        parenthetical: tsMla ? `(${shortTitle} ${tsMla})` : `(${shortTitle})`,
        narrative: tsMla ? `${channel} (${tsMla})` : `${channel}`
      }
    };
  }

  // 3. TikTok Video (20-word caption counter & [@handle])
  if (sourceType === 'tiktok') {
    const tk = parseTikTokUrlLocal(item.url || '');
    const rawHandle = String(item.handle || tk.handle || '@creator').trim();
    const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
    const displayName = String(item.displayName || (authors[0] ? (authors[0].literal || authors[0].family) : '')).trim();
    const caption20 = truncateWords(item.caption || rawTitle, LIMITS.tiktokMaxCaptionWords).truncated || 'TikTok video';
    const cleanUrl = tk.cleanUrl || doiOrUrl || 'https://www.tiktok.com';

    const apaAuthor = displayName ? `${displayName} [${handle}].` : `${handle}.`;
    const apaRef = `${apaAuthor} (${apaFullDate}). *${caption20}* [Video]. TikTok. ${cleanUrl}`;

    const mlaAuthor = displayName ? `${handle} (${displayName}).` : `${handle}.`;
    const mlaDatePart = mlaDateStr ? `, ${mlaDateStr}` : '';
    const mlaRef = `${mlaAuthor} "${caption20}." *TikTok*${mlaDatePart}, ${cleanUrl}.`;

    const inTextLead = displayName || handle;
    return {
      apa7: {
        reference: apaRef,
        parenthetical: `(${inTextLead}, ${yearStr})`,
        narrative: `${inTextLead} (${yearStr})`
      },
      mla9: {
        reference: mlaRef,
        parenthetical: `(${handle})`,
        narrative: `${handle}`
      }
    };
  }

  // 4. Podcast (Single Episode vs Whole Series)
  if (sourceType === 'podcast') {
    const isSeries = item.podcastScope === 'series';
    const hostList = authors.length > 0 ? authors : parseAuthorsInput(item.host || 'Host, A.');
    const showName = container || 'Podcast Title';
    const epNum = String(item.episodeNumber || '').trim();
    const prodCo = publisher ? `${publisher}.` : '';
    const urlPart = doiOrUrl ? ` ${doiOrUrl}` : '';

    const hostApaBase = hostList.map(formatApaAuthorSingle).join(', & ').replace(/\.+$/, '');
    const hostRole = hostList.length > 1 ? '(Hosts)' : '(Host)';
    const hostPlain = hostList.map((h) => (h.literal || (h.given ? `${h.given} ${h.family}` : h.family))).join(' and ');

    let apaRef = '';
    let mlaRef = '';
    if (isSeries) {
      const rangeStr = item.yearRange || `${yearStr}–present`;
      apaRef = `${hostApaBase} ${hostRole}. (${rangeStr}). *${toTitleCase(showName)}* [Audio podcast].${prodCo ? ` ${prodCo}` : ''}${urlPart}`.trim();
      const mlaLead = formatMlaAuthorsBibliography(hostList).replace(/\.+$/, '');
      mlaRef = `${mlaLead}, host${hostList.length > 1 ? 's' : ''}. *${toTitleCase(showName)}*.${publisher ? ` ${publisher},` : ''} ${rangeStr}${doiOrUrl ? `, ${doiOrUrl}` : ''}.`;
    } else {
      const epNumPart = epNum ? ` (No. ${epNum})` : '';
      apaRef = `${hostApaBase} ${hostRole}. (${apaFullDate}). ${toSentenceCase(rawTitle)}${epNumPart} [Audio podcast episode]. In *${toTitleCase(showName)}*.${prodCo ? ` ${prodCo}` : ''}${urlPart}`.trim();
      const mlaEpPart = epNum ? `, episode ${epNum}` : '';
      const mlaPubPart = publisher ? `, ${publisher}` : '';
      const mlaDatePart = mlaDateStr ? `, ${mlaDateStr}` : '';
      mlaRef = `"${toTitleCase(rawTitle)}." *${toTitleCase(showName)}*, hosted by ${hostPlain}${mlaEpPart}${mlaPubPart}${mlaDatePart}${doiOrUrl ? `, ${doiOrUrl}` : ''}.`;
    }

    const apaInText = buildInTextForms(hostList, yearStr, rawTitle, 'apa7');
    const mlaInText = isSeries
      ? buildInTextForms(hostList, yearStr, showName, 'mla9', '', false)
      : { parenthetical: `(${formatShortInTextTitle(toTitleCase(rawTitle), true)})`, narrative: `${hostPlain}` };

    return {
      apa7: { reference: apaRef, ...apaInText },
      mla9: { reference: mlaRef, ...mlaInText }
    };
  }

  // 5. Reddit Post or Comment
  if (sourceType === 'reddit') {
    const rd = parseRedditUrlLocal(item.url || '');
    const rawUser = String(item.username || (authors[0] ? (authors[0].literal || authors[0].family) : 'u/redditor')).trim();
    const username = rawUser.startsWith('u/') ? rawUser : `u/${rawUser}`;
    const isComment = item.redditType === 'comment';
    const postSnippet = truncateWords(rawTitle || rd.titleHint || 'Online forum discussion', LIMITS.redditMaxTitleWords).truncated;
    const cleanUrl = rd.cleanUrl || doiOrUrl || 'https://www.reddit.com';
    const bracket = isComment
      ? `[Comment on the online forum post "${item.parentPostTitle || 'Thread discussion'}"]`
      : '[Online forum post]';

    const apaRef = `${username}. (${apaFullDate}). *${postSnippet}* ${bracket}. Reddit. ${cleanUrl}`;
    const subPart = rd.subreddit ? `, ${rd.subreddit}` : '';
    const mlaDatePart = mlaDateStr ? `, ${mlaDateStr}` : '';
    const mlaRef = `${username}. "${postSnippet}." *Reddit*${subPart}${mlaDatePart}, ${cleanUrl}.`;

    return {
      apa7: {
        reference: apaRef,
        parenthetical: `(${username}, ${yearStr})`,
        narrative: `${username} (${yearStr})`
      },
      mla9: {
        reference: mlaRef,
        parenthetical: `(${username})`,
        narrative: `${username}`
      }
    };
  }

  // 6. Book / Anthology
  if (sourceType === 'book') {
    const apaAuthors = formatApaAuthorsBibliography(authors);
    const mlaAuthors = formatMlaAuthorsBibliography(authors);
    const edition = String(item.edition || item.version || '').trim();
    const apaEd = edition ? ` (${edition})` : '';
    const mlaEd = edition ? ` ${edition},` : '';
    const pubClean = publisher || 'Academic Press';

    const apaRef = apaAuthors
      ? `${apaAuthors} (${yearStr}). *${toSentenceCase(rawTitle)}*${apaEd}. ${pubClean}.${doiOrUrl ? ` ${doiOrUrl}` : ''}`
      : `*${toSentenceCase(rawTitle)}*${apaEd}. (${yearStr}). ${pubClean}.${doiOrUrl ? ` ${doiOrUrl}` : ''}`;

    const mlaRef = `${mlaAuthors ? `${mlaAuthors} ` : ''}*${toTitleCase(rawTitle)}*.${mlaEd} ${pubClean}, ${yearStr}${doiOrUrl ? `, ${doiOrUrl}` : ''}.`;

    return {
      apa7: { reference: apaRef, ...buildInTextForms(authors, yearStr, rawTitle, 'apa7', item.locator || '', false) },
      mla9: { reference: mlaRef, ...buildInTextForms(authors, yearStr, rawTitle, 'mla9', item.locator || page, false) }
    };
  }

  // 7. Report / Government Document
  if (sourceType === 'report') {
    const apaAuthors = formatApaAuthorsBibliography(authors);
    const mlaAuthors = formatMlaAuthorsBibliography(authors);
    const reportNo = String(item.reportNumber || item.number || '').trim();
    const apaNo = reportNo ? ` (Report No. ${reportNo})` : '';
    const authorNamePlain = authors[0] ? (authors[0].literal || authors[0].family) : '';
    const omitDupPub = publisher && authorNamePlain && publisher.toLowerCase() === authorNamePlain.toLowerCase();

    const apaRef = `${apaAuthors ? `${apaAuthors} ` : ''}(${apaFullDate}). *${toSentenceCase(rawTitle)}*${apaNo}.${!omitDupPub && publisher ? ` ${publisher}.` : ''}${doiOrUrl ? ` ${doiOrUrl}` : ''}`.trim();
    const mlaRef = `${mlaAuthors ? `${mlaAuthors} ` : ''}*${toTitleCase(rawTitle)}*.${reportNo ? ` Report no. ${reportNo},` : ''}${publisher ? ` ${publisher},` : ''} ${mlaDateStr || yearStr}${doiOrUrl ? `, ${doiOrUrl}` : ''}.`;

    return {
      apa7: { reference: apaRef, ...buildInTextForms(authors, yearStr, rawTitle, 'apa7', item.locator || '', false) },
      mla9: { reference: mlaRef, ...buildInTextForms(authors, yearStr, rawTitle, 'mla9', item.locator || page, false) }
    };
  }

  // 8. Website / Online Article
  if (sourceType === 'website') {
    const apaAuthors = formatApaAuthorsBibliography(authors);
    const mlaAuthors = formatMlaAuthorsBibliography(authors);
    const siteName = container || publisher || 'Website';
    const authorLiteral = authors[0]?.literal || '';
    const sameOrg = authorLiteral && siteName && authorLiteral.toLowerCase() === siteName.toLowerCase();

    const apaRef = apaAuthors
      ? `${apaAuthors} (${apaFullDate}). *${toSentenceCase(rawTitle)}*.${!sameOrg && siteName ? ` ${siteName}.` : ''}${doiOrUrl ? ` ${doiOrUrl}` : ''}`
      : `*${toSentenceCase(rawTitle)}*. (${apaFullDate}). ${siteName}.${doiOrUrl ? ` ${doiOrUrl}` : ''}`;

    const mlaDatePart = mlaDateStr ? `, ${mlaDateStr}` : '';
    const mlaUrlPart = doiOrUrl ? `, ${doiOrUrl}` : '';
    const mlaRef = `${mlaAuthors ? `${mlaAuthors} ` : ''}"${toTitleCase(rawTitle)}." *${toTitleCase(siteName)}*${mlaDatePart}${mlaUrlPart}.`;

    return {
      apa7: { reference: apaRef.trim(), ...buildInTextForms(authors, yearStr, rawTitle, 'apa7', item.locator || '', true) },
      mla9: { reference: mlaRef.trim(), ...buildInTextForms(authors, yearStr, rawTitle, 'mla9', item.locator || '', true) }
    };
  }

  // 9. Default: Scholarly Journal Article
  const apaAuthors = formatApaAuthorsBibliography(authors);
  const mlaAuthors = formatMlaAuthorsBibliography(authors);
  const journalTitle = toTitleCase(container || 'Academic Journal');

  let apaVolIssuePage = '';
  if (volume && issue) apaVolIssuePage = `, *${volume}*(${issue})`;
  else if (volume) apaVolIssuePage = `, *${volume}*`;
  if (page) apaVolIssuePage += `, ${page}`;

  const apaRef = apaAuthors
    ? `${apaAuthors} (${yearStr}). ${toSentenceCase(rawTitle)}. *${journalTitle}*${apaVolIssuePage}.${doiOrUrl ? ` ${doiOrUrl}` : ''}`
    : `${toSentenceCase(rawTitle)}. (${yearStr}). *${journalTitle}*${apaVolIssuePage}.${doiOrUrl ? ` ${doiOrUrl}` : ''}`;

  const mlaParts = [`*${journalTitle}*`];
  if (volume) mlaParts.push(`vol. ${volume}`);
  if (issue) mlaParts.push(`no. ${issue}`);
  if (yearStr && yearStr !== 'n.d.') mlaParts.push(yearStr);
  if (page) mlaParts.push(`${page.includes('–') || page.includes('-') ? 'pp.' : 'p.'} ${page}`);
  if (doiOrUrl) mlaParts.push(doiOrUrl);

  const mlaRef = `${mlaAuthors ? `${mlaAuthors} ` : ''}"${toTitleCase(rawTitle)}." ${mlaParts.join(', ')}.`;

  return {
    apa7: { reference: apaRef.trim(), ...buildInTextForms(authors, yearStr, rawTitle, 'apa7', item.locator || '', true) },
    mla9: { reference: mlaRef.trim(), ...buildInTextForms(authors, yearStr, rawTitle, 'mla9', item.locator || (page ? page.split('–')[0] : ''), true) }
  };
}

/**
 * Generates an academic first-person AI Transparency & Method Disclosure paragraph.
 */
export function generateAiDisclosure(config = {}) {
  const tools = Array.isArray(config.tools) && config.tools.length > 0
    ? config.tools
    : ['ChatGPT (OpenAI)'];
  const purposes = Array.isArray(config.purposes) && config.purposes.length > 0
    ? config.purposes
    : ['Topic brainstorming & research question scoping', 'Grammar, clarity & conciseness editing on author-written prose'];
  const tone = config.tone || 'apa_method'; // 'apa_method' | 'mla_prose' | 'syllabus_general'
  const verifiedByHuman = config.verifiedByHuman !== false;
  const dateUsed = String(config.dateUsed || 'February 2026').trim();

  const joinList = (arr) => {
    if (arr.length === 1) return arr[0];
    if (arr.length === 2) return `${arr[0]} and ${arr[1]}`;
    return `${arr.slice(0, -1).join(', ')}, and ${arr[arr.length - 1]}`;
  };

  const toolsStr = joinList(tools);
  const purposesClean = purposes.map((p) => p.toLowerCase().replace(/\.+$/, ''));
  const purposesStr = joinList(purposesClean);

  const verifySentence = verifiedByHuman
    ? ' All substantive arguments, empirical claims, quotations, and bibliographic references were independently verified, revised, and approved by the human author, who assumes full academic responsibility for the final manuscript.'
    : '';

  if (tone === 'mla_prose') {
    const text = `Note on Generative AI Assistance: While preparing this essay (${dateUsed}), I used ${toolsStr} exclusively for ${purposesStr}. No unattributed AI-generated analytical claims or unverified secondary citations were inserted into the text.${verifySentence}`;
    return { text, wordCount: countWords(text), toneLabel: 'MLA 9th Prose / Endnote Acknowledgement' };
  }

  if (tone === 'syllabus_general') {
    const text = `Academic Transparency Declaration: In accordance with course syllabus guidelines, I disclose that ${toolsStr} was consulted during ${dateUsed} to assist with ${purposesStr}. All final prose, reasoning, and cited sources reflect my own coursework verification.${verifySentence}`;
    return { text, wordCount: countWords(text), toneLabel: 'General Course Syllabus Declaration' };
  }

  // Default: APA 7th Method / Author Note
  const text = `Disclosure of Generative AI Use: During the preparation of this manuscript (${dateUsed}), the author utilized ${toolsStr} to support ${purposesStr}. Specific AI-generated outputs cited in the text are documented in the References list in accordance with APA 7th Edition guidelines.${verifySentence}`;
  return { text, wordCount: countWords(text), toneLabel: 'APA 7th Method / Author Note' };
}

/**
 * Smart multi-line merger for pasted bibliographies: joins wrapped URLs/DOIs/indented lines into whole entries.
 */
export function mergeWrappedBibliographyLines(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Strip standalone top heading like "References" or "Works Cited"
  const lines = normalized.split('\n');
  while (lines.length > 0 && /^(references|reference list|works cited|bibliography)\s*:?$/i.test(lines[0].trim().replace(/^\*+|\*+$/g, ''))) {
    lines.shift();
  }

  // If user separated entries by blank lines, merge within each blank-line block
  if (/\n\s*\n/.test(lines.join('\n'))) {
    return lines
      .join('\n')
      .split(/\n\s*\n+/)
      .map((block) =>
        block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .join(' ')
          .replace(/^\s*(?:\[\d+\]|\d+\.|•|-)\s+/, '')
          .trim()
      )
      .filter(Boolean);
  }

  // Otherwise inspect line-by-line for indentation or continuation markers (wrapped URLs, pages, lowercase starts)
  const merged = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const isIndented = /^[ \t]{2,}/.test(rawLine);
    const isContinuation =
      isIndented ||
      /^(https?:\/\/|doi:|10\.\d{4,9}\/|pp?\.\s*\d|vol\.\s*\d|no\.\s*\d|\d+[–-]\d+)/i.test(trimmed) ||
      (/^[a-z]/.test(trimmed) && !/^u\/[A-Za-z0-9_-]+/.test(trimmed));

    if (merged.length > 0 && isContinuation) {
      const prev = merged[merged.length - 1];
      const glue = prev.endsWith('-') || prev.endsWith('/') ? '' : ' ';
      merged[merged.length - 1] = `${prev}${glue}${trimmed}`;
    } else {
      merged.push(trimmed.replace(/^\s*(?:\[\d+\]|\d+\.|•)\s+/, ''));
    }
  }
  return merged.filter(Boolean);
}

const NUMBER_WORDS = {
  '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four',
  '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine',
  '10': 'ten', '11': 'eleven', '12': 'twelve', '19': 'nineteen',
  '20': 'twenty', '21': 'twentyone', '21st': 'twentyfirst', '100': 'onehundred'
};

function extractSortMetadata(entry, style = 'apa7') {
  const plain = stripItalicMarkers(entry).trim();

  // Detect APA year `(2025)` or `(2025, February 10)` or `(n.d.)` or MLA year `, 2025,`
  let yearNum = 9999;
  let yearRaw = '';
  const apaYearMatch = plain.match(/\((n\.d\.|\d{4}[a-z]?)(?:,\s*[^)]+)?\)/i);
  if (apaYearMatch) {
    yearRaw = apaYearMatch[1].toLowerCase();
    yearNum = yearRaw === 'n.d.' ? 0 : parseInt(yearRaw, 10) || 9999;
  } else {
    const mlaYearMatch = plain.match(/\b(19\d{2}|20\d{2})[a-z]?\b/);
    if (mlaYearMatch) {
      yearRaw = mlaYearMatch[0].toLowerCase();
      yearNum = parseInt(mlaYearMatch[1], 10) || 9999;
    }
  }

  // Detect whether entry begins with a quoted/italicized title or has an author block before `(Year)` / `. "`
  const startsWithQuoteOrStar = /^["'“‘*]/.test(entry.trim());
  const beforeYear = apaYearMatch ? plain.slice(0, apaYearMatch.index).trim() : '';

  let hasAuthor = !startsWithQuoteOrStar;
  if ( /\bprompt\.\s/i.test(plain) && startsWithQuoteOrStar) {
    hasAuthor = false; // MLA 9 AI prompt
  }

  let isMultiAuthor = false;
  let leadSurnameKey = '';
  let fullAuthorKey = '';
  let titleSortKey = '';

  const stripLeadingArticle = (s) => {
    let cleaned = s.replace(/^["'“‘*()[\]]+/, '').trim();
    cleaned = cleaned.replace(/^(?:a|an|the)\s+/i, '').trim();
    const firstToken = (cleaned.split(/[\s-]+/)[0] || '').toLowerCase();
    if (NUMBER_WORDS[firstToken]) {
      cleaned = NUMBER_WORDS[firstToken] + cleaned.slice(firstToken.length);
    }
    return cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
  };

  if (hasAuthor && beforeYear) {
    isMultiAuthor = /,\s*&|\band\b|et\s+al\./i.test(beforeYear) || (beforeYear.match(/,/g) || []).length >= 2;
    const firstComma = beforeYear.indexOf(',');
    const rawLead = firstComma > 0 ? beforeYear.slice(0, firstComma) : beforeYear.replace(/\.+$/, '');
    // Ignore leading A/An/The on group authors too
    leadSurnameKey = rawLead.replace(/^(?:a|an|the)\s+/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    fullAuthorKey = beforeYear.replace(/^(?:a|an|the)\s+/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const afterYear = plain.slice((apaYearMatch?.index || 0) + (apaYearMatch?.[0]?.length || 0)).replace(/^[.\s]+/, '');
    titleSortKey = stripLeadingArticle(afterYear);
  } else if (hasAuthor) {
    const dotIdx = plain.indexOf('.');
    const authorBlock = dotIdx > 0 ? plain.slice(0, dotIdx) : plain;
    isMultiAuthor = /,\s+and\s+|et\s+al\./i.test(authorBlock);
    const firstComma = authorBlock.indexOf(',');
    const rawLead = firstComma > 0 ? authorBlock.slice(0, firstComma) : authorBlock;
    leadSurnameKey = rawLead.replace(/^(?:a|an|the)\s+/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    fullAuthorKey = authorBlock.replace(/^(?:a|an|the)\s+/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const rest = dotIdx > 0 ? plain.slice(dotIdx + 1).trim() : plain;
    titleSortKey = stripLeadingArticle(rest);
  } else {
    leadSurnameKey = stripLeadingArticle(plain);
    fullAuthorKey = leadSurnameKey;
    titleSortKey = leadSurnameKey;
  }

  return {
    entry,
    style,
    hasAuthor,
    isMultiAuthor,
    leadSurnameKey,
    fullAuthorKey,
    titleSortKey,
    yearNum,
    yearRaw
  };
}

/**
 * Rule-Accurate APA 7th & MLA 9th Reference List Alphabetizer.
 * - Letter-by-letter ("nothing precedes something")
 * - Ignores leading `A `, `An `, `The ` on title-first and group-author entries
 * - APA 7: single-author precedes multi-author with same lead surname; chronological year tie-breaker + 2024a/2024b disambiguation
 * - MLA 9: same-author works sorted alphabetically by title
 */
export function alphabetizeCitations(rawTextOrArray, style = 'apa7') {
  const rawList = Array.isArray(rawTextOrArray)
    ? rawTextOrArray.map((s) => String(s ?? '').trim()).filter(Boolean)
    : mergeWrappedBibliographyLines(String(rawTextOrArray ?? ''));

  const parsed = rawList.map((entry) => extractSortMetadata(entry, style));

  parsed.sort((a, b) => {
    if (a.leadSurnameKey !== b.leadSurnameKey) {
      return a.leadSurnameKey < b.leadSurnameKey ? -1 : 1;
    }
    if (style === 'apa7' && a.hasAuthor && b.hasAuthor && a.isMultiAuthor !== b.isMultiAuthor) {
      return a.isMultiAuthor ? 1 : -1; // Solo author precedes co-authored works!
    }
    if (a.fullAuthorKey !== b.fullAuthorKey) {
      return a.fullAuthorKey < b.fullAuthorKey ? -1 : 1;
    }
    if (style === 'apa7') {
      if (a.yearNum !== b.yearNum) return a.yearNum - b.yearNum;
    }
    if (a.titleSortKey !== b.titleSortKey) {
      return a.titleSortKey < b.titleSortKey ? -1 : 1;
    }
    return a.yearNum - b.yearNum;
  });

  // Detect APA 7 same-author same-year collisions lacking 2025a/2025b suffixes
  const disambiguationNotes = [];
  const entries = parsed.map((item) => item.entry);

  if (style === 'apa7') {
    const groups = new Map();
    parsed.forEach((item, idx) => {
      if (!item.hasAuthor || !/^\d{4}$/.test(item.yearRaw)) return;
      const key = `${item.fullAuthorKey}::${item.yearRaw}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(idx);
    });

    for (const [, indices] of groups.entries()) {
      if (indices.length > 1) {
        indices.forEach((entryIdx, pos) => {
          const letter = String.fromCharCode(97 + pos); // a, b, c...
          entries[entryIdx] = entries[entryIdx].replace(
            /\((\d{4})((?:,\s*[^)]+)?)\)/,
            `($1${letter}$2)`
          );
        });
        disambiguationNotes.push(
          `Applied APA 7th lowercase year suffixes (${parsed[indices[0]].yearRaw}a, ${parsed[indices[0]].yearRaw}b) to ${indices.length} same-author works published in ${parsed[indices[0]].yearRaw}.`
        );
      }
    }
  }

  return {
    entries,
    disambiguationNotes,
    count: entries.length
  };
}

/**
 * Copies citations to the clipboard with true 0.5" hanging-indent rich-text HTML + plain text fallback.
 */
export async function copyRichCitations(entriesOrSingle, style = 'apa7') {
  const list = Array.isArray(entriesOrSingle) ? entriesOrSingle : [entriesOrSingle];
  const cleanList = list.map((e) => String(e ?? '').trim()).filter(Boolean);
  if (cleanList.length === 0) return false;

  const heading = style === 'mla9'
    ? '<p style="margin:0;text-align:center;line-height:2;font-family:\'Times New Roman\',Times,serif;font-size:12pt;font-weight:normal;">Works Cited</p>'
    : '<p style="margin:0;text-align:center;line-height:2;font-family:\'Times New Roman\',Times,serif;font-size:12pt;font-weight:bold;">References</p>';

  const htmlParagraphs = cleanList.map(
    (entry) =>
      `<p style="margin:0;margin-left:0.5in;text-indent:-0.5in;line-height:2;font-family:'Times New Roman',Times,serif;font-size:12pt;">${renderCitationHtml(entry)}</p>`
  );

  const fullHtml = cleanList.length > 1
    ? `<div>${heading}${htmlParagraphs.join('')}</div>`
    : htmlParagraphs[0];
  const plainText = cleanList.map(stripItalicMarkers).join('\n\n');

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
      try {
        const htmlBlob = new Blob([fullHtml], { type: 'text/html' });
        const textBlob = new Blob([plainText], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({ 'text/html': htmlBlob, 'text/plain': textBlob })
        ]);
        return true;
      } catch {
        // Fallback to writeText below
      }
    }
    if (navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(plainText);
      return true;
    }
  }
  return false;
}

/**
 * Builds MLA 9th edition in-text citations (parenthetical and narrative) from a small
 * structured input. Pure function so the build, the browser workbench and the test suite
 * share one source of truth.
 *
 * @param {object} cfg
 * @param {'one'|'two'|'three'|'corporate'|'none'} cfg.authors
 * @param {string} [cfg.author1]  First (or only) author's last name, or the corporate author
 * @param {string} [cfg.author2]  Second author's last name (only used when authors === 'two')
 * @param {string} [cfg.title]    Title of the work (only used when authors === 'none')
 * @param {'page'|'time'|'par'|'none'} [cfg.locatorType]
 * @param {string} [cfg.locator]
 * @returns {{ parenthetical: string, narrative: string, name: string, locator: string, complete: boolean }}
 */
export function buildMlaInTextCitation(cfg = {}) {
  const kind = ['one', 'two', 'three', 'corporate', 'none'].includes(cfg.authors) ? cfg.authors : 'one';
  const a1 = String(cfg.author1 ?? '').trim();
  const a2 = String(cfg.author2 ?? '').trim();
  const title = String(cfg.title ?? '').trim();
  const locType = ['page', 'time', 'par', 'none'].includes(cfg.locatorType) ? cfg.locatorType : 'page';
  let rawLoc = String(cfg.locator ?? '').trim();
  // Normalize typed hyphens between digits into an en dash (142-145 -> 142–145).
  rawLoc = rawLoc.replace(/(\d)\s*[-–—]\s*(\d)/g, '$1–$2');

  let name = '';
  if (kind === 'one') name = a1;
  else if (kind === 'two') name = a2 ? `${a1} and ${a2}` : a1;
  else if (kind === 'three') name = a1 ? `${a1} et al.` : '';
  else if (kind === 'corporate') name = a1;
  else if (kind === 'none') name = title ? `"${title}"` : '';

  let locator = '';
  if (rawLoc && locType === 'page') locator = rawLoc;
  else if (rawLoc && locType === 'time') locator = rawLoc;
  else if (rawLoc && locType === 'par') {
    const digits = rawLoc.replace(/^(par|para)\.?\s*/i, '');
    locator = digits ? `par. ${digits}` : '';
  }

  const complete = Boolean(name);
  if (!complete) return { parenthetical: '', narrative: '', name: '', locator, complete: false };

  const parenthetical = locator ? `(${name} ${locator})` : `(${name})`;
  const plural = kind === 'three' || (kind === 'two' && Boolean(a2));
  const verb = plural ? 'explain' : 'explains';
  const narrative = locator ? `${name} ${verb} that … (${locator}).` : `${name} ${verb} that …`;
  return { parenthetical, narrative, name, locator, complete: true };
}
