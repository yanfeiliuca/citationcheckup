/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Zero-Dependency Pure Browser & Node ESM OOXML (.docx) Reader and Hanging-Indent Exporter.
 *
 * Security & Memory Architecture:
 * 1. Reader inspects ZIP End of Central Directory (0x06054b50) & Central Directory (0x02014b50)
 *    and seeks ONLY `word/document.xml` — skipping `word/media/*` image binaries in O(1).
 * 2. Supports Stored (method 0) and Deflate-Raw (method 8 via browser DecompressionStream or node:zlib).
 * 3. Writer builds a compliant 5-file OOXML .docx (US Letter, 1" margins 1440 dxa, Times New Roman 12pt,
 *    double spacing w:line="480", true 0.5" hanging indent w:left="720" w:hanging="720", and <w:i/> runs).
 */

import { LIMITS, countWords } from './limits.js';

const ZIP_LOCAL_FILE_SIG = 0x04034b50;
const ZIP_CENTRAL_DIR_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function decodeXmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

async function inflateRawBytes(compressedBytes) {
  if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    const zlib = await import('node:zlib');
    const out = zlib.inflateRawSync(compressedBytes);
    return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
  }
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const reader = ds.readable.getReader();
    const chunks = [];
    let totalLen = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      totalLen += value.byteLength;
    }
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }
  throw new Error('This browser does not support native Deflate decompression. Please paste your text directly.');
}

function findEocdOffset(view) {
  const byteLength = view.byteLength;
  const minPos = Math.max(0, byteLength - 65557);
  for (let pos = byteLength - 22; pos >= minPos; pos--) {
    if (view.getUint32(pos, true) === ZIP_EOCD_SIG) {
      return pos;
    }
  }
  return -1;
}

/**
 * Extracts any named text entry (e.g. `word/document.xml` or `word/header1.xml`) from a .docx ZIP buffer.
 */
export async function extractZipEntryText(bufferOrBytes, targetEntryName) {
  const bytes = bufferOrBytes instanceof Uint8Array
    ? bufferOrBytes
    : new Uint8Array(bufferOrBytes);

  if (bytes.byteLength > LIMITS.maxDocxBytes) {
    const err = new Error(
      'This file is larger than the 10 MB browser-local safety limit (often caused by high-resolution images embedded in Word). Copy and paste your text directly into the boxes below—no file upload needed.'
    );
    err.code = 'DOCX_SIZE_CAP';
    throw err;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdPos = findEocdOffset(view);
  if (eocdPos < 0) {
    throw new Error('Invalid .docx archive: ZIP End of Central Directory signature not found.');
  }

  const totalEntries = view.getUint16(eocdPos + 10, true);
  const centralDirOffset = view.getUint32(eocdPos + 16, true);
  const decoder = new TextDecoder('utf-8');

  let ptr = centralDirOffset;
  let targetEntry = null;
  let skippedMediaCount = 0;
  const entryNames = [];

  for (let i = 0; i < totalEntries && ptr + 46 <= bytes.byteLength; i++) {
    const sig = view.getUint32(ptr, true);
    if (sig !== ZIP_CENTRAL_DIR_SIG) break;

    const method = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const uncompressedSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + nameLen);
    const fileName = decoder.decode(nameBytes);
    entryNames.push(fileName);

    if (fileName.startsWith('word/media/')) {
      skippedMediaCount++;
    } else if (fileName === targetEntryName) {
      targetEntry = { method, compressedSize, uncompressedSize, localHeaderOffset };
    }

    ptr += 46 + nameLen + extraLen + commentLen;
  }

  if (!targetEntry) {
    throw new Error(`Could not locate ${targetEntryName} inside this .docx file.`);
  }

  const localPos = targetEntry.localHeaderOffset;
  if (localPos + 30 > bytes.byteLength || view.getUint32(localPos, true) !== ZIP_LOCAL_FILE_SIG) {
    throw new Error(`Corrupted .docx local file header for ${targetEntryName}.`);
  }

  const localNameLen = view.getUint16(localPos + 26, true);
  const localExtraLen = view.getUint16(localPos + 28, true);
  const dataStart = localPos + 30 + localNameLen + localExtraLen;
  const dataEnd = dataStart + targetEntry.compressedSize;

  if (dataEnd > bytes.byteLength) {
    throw new Error(`Truncated .docx compressed stream for ${targetEntryName}.`);
  }

  const compressedSlice = bytes.subarray(dataStart, dataEnd);
  let xmlBytes;
  if (targetEntry.method === 0) {
    xmlBytes = compressedSlice;
  } else if (targetEntry.method === 8) {
    xmlBytes = await inflateRawBytes(compressedSlice);
  } else {
    throw new Error(`Unsupported .docx compression method (${targetEntry.method}).`);
  }

  return {
    xml: decoder.decode(xmlBytes),
    skippedMediaCount,
    entryNames
  };
}

/**
 * Extracts `word/document.xml` from a .docx ArrayBuffer/Uint8Array while skipping all `word/media/*` entries.
 */
export async function extractDocumentXmlFromZip(bufferOrBytes) {
  return extractZipEntryText(bufferOrBytes, 'word/document.xml');
}

/**
 * Parses OOXML `word/document.xml` paragraphs and preserves `<w:i>` italics as `*...*` markers.
 */
export function parseDocumentXmlParagraphs(xml) {
  const paragraphs = [];
  const pRegex = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let pMatch;

  while ((pMatch = pRegex.exec(xml)) !== null) {
    const pInner = pMatch[1];
    const styleMatch = pInner.match(/<w:pStyle\s+w:val="([^"]+)"/);
    const pStyle = styleMatch ? styleMatch[1] : '';

    // Parse runs <w:r> inside paragraph (including those nested inside <w:hyperlink>)
    const runs = [];
    const rRegex = /<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g;
    let rMatch;

    while ((rMatch = rRegex.exec(pInner)) !== null) {
      const rInner = rMatch[1];
      const rPrMatch = rInner.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/);
      const rPr = rPrMatch ? rPrMatch[1] : '';

      const hasItalicTag = /<w:i(?:\s+w:val="(?:true|1|on)")?\s*\/>|<w:i>\s*<\/w:i>/i.test(rPr);
      const explicitItalicOff = /<w:i\s+w:val="(?:false|0|off)"\s*\/>/i.test(rPr);
      const isItalic = hasItalicTag && !explicitItalicOff;

      let runText = '';
      const tokenRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br(?:\s[^>]*)?\/>/g;
      let tMatch;
      while ((tMatch = tokenRegex.exec(rInner)) !== null) {
        if (tMatch[0].startsWith('<w:tab')) {
          runText += '\t';
        } else if (tMatch[0].startsWith('<w:br')) {
          runText += '\n';
        } else {
          runText += decodeXmlEntities(tMatch[1]);
        }
      }

      if (!runText) continue;
      if (runs.length > 0 && runs[runs.length - 1].italic === isItalic) {
        runs[runs.length - 1].text += runText;
      } else {
        runs.push({ text: runText, italic: isItalic });
      }
    }

    let formatted = '';
    let plain = '';
    for (const run of runs) {
      plain += run.text;
      if (run.italic && run.text.trim()) {
        // Keep leading/trailing whitespace outside *...* markers for clean markdown italics
        const lead = (run.text.match(/^\s+/) || [''])[0];
        const trail = (run.text.match(/\s+$/) || [''])[0];
        const core = run.text.trim();
        formatted += `${lead}*${core}*${trail}`;
      } else {
        formatted += run.text;
      }
    }

    const cleanPlain = plain.replace(/\s+/g, ' ').trim();
    const cleanFormatted = formatted.replace(/[ \t]+/g, ' ').trim();
    if (cleanPlain) {
      paragraphs.push({
        plain: cleanPlain,
        formatted: cleanFormatted,
        style: pStyle
      });
    }
  }

  return paragraphs;
}

const BIB_HEADING_REGEX = /^(references|reference list|works cited|work cited|bibliography|literature cited)\s*:?$/i;

export function splitManuscriptParagraphs(paragraphs, overrideIndex = null) {
  if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
    return {
      paragraphs: [],
      splitIndex: -1,
      detectedHeading: null,
      detectedStyleHint: null,
      bodyText: '',
      referencesText: ''
    };
  }

  let splitIndex = -1;
  let detectedHeading = null;

  if (typeof overrideIndex === 'number' && overrideIndex >= 0 && overrideIndex < paragraphs.length) {
    splitIndex = overrideIndex;
    detectedHeading = paragraphs[overrideIndex]?.plain || 'Manual Split';
  } else {
    // Prefer the last matching bibliography heading so TOC lines near top do not split early
    for (let i = 0; i < paragraphs.length; i++) {
      const plain = paragraphs[i].plain.replace(/^\*+|\*+$/g, '').trim();
      if (BIB_HEADING_REGEX.test(plain)) {
        splitIndex = i;
        detectedHeading = plain;
      }
    }
  }

  let detectedStyleHint = null;
  if (detectedHeading) {
    if (/^works?\s+cited/i.test(detectedHeading)) detectedStyleHint = 'mla9';
    else if (/^references/i.test(detectedHeading)) detectedStyleHint = 'apa7';
  }

  if (splitIndex >= 0) {
    const bodyParas = paragraphs.slice(0, splitIndex).map((p) => p.formatted);
    const headingLine = paragraphs[splitIndex].plain;
    const isActualHeading = BIB_HEADING_REGEX.test(headingLine.replace(/^\*+|\*+$/g, '').trim());
    const refParas = paragraphs
      .slice(isActualHeading ? splitIndex + 1 : splitIndex)
      .map((p) => p.formatted);

    return {
      paragraphs,
      splitIndex,
      detectedHeading,
      detectedStyleHint,
      bodyText: bodyParas.join('\n\n'),
      referencesText: refParas.join('\n\n')
    };
  }

  return {
    paragraphs,
    splitIndex: -1,
    detectedHeading: null,
    detectedStyleHint: null,
    bodyText: paragraphs.map((p) => p.formatted).join('\n\n'),
    referencesText: ''
  };
}

export async function readDocxBuffer(bufferOrBytes) {
  const { xml, skippedMediaCount, entryNames } = await extractDocumentXmlFromZip(bufferOrBytes);
  const paragraphs = parseDocumentXmlParagraphs(xml);
  const split = splitManuscriptParagraphs(paragraphs);
  return {
    ...split,
    skippedMediaCount,
    entryNames,
    wordCount: countWords(split.bodyText)
  };
}

export async function readDocxFile(file) {
  if (!file) throw new Error('No file selected.');
  if (file.size > LIMITS.maxDocxBytes) {
    const err = new Error(
      'This file is larger than the 10 MB browser-local safety limit (often caused by high-resolution images embedded in Word). Copy and paste your text directly into the boxes below—no file upload needed.'
    );
    err.code = 'DOCX_SIZE_CAP';
    throw err;
  }
  const buffer = await file.arrayBuffer();
  return readDocxBuffer(buffer);
}

/**
 * Splits a formatted citation string containing `*italics*` or `<em>italics</em>` into typed runs.
 */
export function parseCitationRuns(entryText) {
  const normalized = String(entryText ?? '')
    .replace(/<\/?(?:em|i)>/gi, '*')
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, '');

  const runs = [];
  const regex = /\*([^*]+)\*/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      runs.push({ text: normalized.slice(lastIndex, match.index), italic: false });
    }
    runs.push({ text: match[1], italic: true });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < normalized.length) {
    runs.push({ text: normalized.slice(lastIndex), italic: false });
  }
  return runs.filter((r) => r.text.length > 0);
}

function buildOoxmlFiles(entries, options = {}) {
  const style = options.style === 'mla9' ? 'mla9' : 'apa7';
  const headingText = options.heading || (style === 'mla9' ? 'Works Cited' : 'References');
  const boldHeading = style === 'apa7';

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="24"/>
        <w:szCs w:val="24"/>
        <w:lang w:val="en-US"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="BibliographyEntry">
    <w:name w:val="Bibliography Entry"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      <w:ind w:left="720" w:hanging="720"/>
      <w:jc w:val="left"/>
    </w:pPr>
  </w:style>
</w:styles>`;

  const headingParagraphXml = `    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
          ${boldHeading ? '<w:b/>' : ''}
          <w:sz w:val="24"/>
          <w:szCs w:val="24"/>
        </w:rPr>
        <w:t>${escapeXml(headingText)}</w:t>
      </w:r>
    </w:p>`;

  const entryParagraphsXml = entries
    .map((entry) => String(entry ?? '').trim())
    .filter(Boolean)
    .map((entry) => {
      const runs = parseCitationRuns(entry);
      const runsXml = runs
        .map(
          (run) => `      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
          ${run.italic ? '<w:i/>' : ''}
          <w:sz w:val="24"/>
          <w:szCs w:val="24"/>
        </w:rPr>
        <w:t xml:space="preserve">${escapeXml(run.text)}</w:t>
      </w:r>`
        )
        .join('\n');

      return `    <w:p>
      <w:pPr>
        <w:pStyle w:val="BibliographyEntry"/>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
        <w:ind w:left="720" w:hanging="720"/>
        <w:jc w:val="left"/>
      </w:pPr>
${runsXml}
    </w:p>`;
    })
    .join('\n');

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
${headingParagraphXml}
${entryParagraphsXml}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return [
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'word/_rels/document.xml.rels', content: docRelsXml },
    { name: 'word/styles.xml', content: stylesXml },
    { name: 'word/document.xml', content: documentXml }
  ];
}

/**
 * Packs an array of `{ name, content (string | Uint8Array), method?: 0 }` into a valid ZIP Uint8Array.
 */
export function createStoredZip(files) {
  const encoder = new TextEncoder();
  const prepared = files.map((file) => {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = file.content instanceof Uint8Array
      ? file.content
      : encoder.encode(file.content);
    const crc = crc32(dataBytes);
    const method = file.method ?? 0;
    const rawLen = file.uncompressedSize ?? dataBytes.byteLength;
    return { nameBytes, dataBytes, crc, method, rawLen };
  });

  let localTotal = 0;
  let centralTotal = 0;
  for (const item of prepared) {
    item.localOffset = localTotal;
    localTotal += 30 + item.nameBytes.byteLength + item.dataBytes.byteLength;
    centralTotal += 46 + item.nameBytes.byteLength;
  }

  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);
  let offset = 0;

  // DOS timestamp (2026-12-12 12:00:00)
  const dosTime = (12 << 11) | (0 << 5) | 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 12;

  for (const item of prepared) {
    view.setUint32(offset, ZIP_LOCAL_FILE_SIG, true);
    view.setUint16(offset + 4, 20, true); // version needed 2.0
    view.setUint16(offset + 6, 0x0800, true); // UTF-8 flag
    view.setUint16(offset + 8, item.method, true);
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, item.crc, true);
    view.setUint32(offset + 18, item.dataBytes.byteLength, true);
    view.setUint32(offset + 22, item.rawLen, true);
    view.setUint16(offset + 26, item.nameBytes.byteLength, true);
    view.setUint16(offset + 28, 0, true);
    offset += 30;

    out.set(item.nameBytes, offset);
    offset += item.nameBytes.byteLength;
    out.set(item.dataBytes, offset);
    offset += item.dataBytes.byteLength;
  }

  const centralStart = offset;
  for (const item of prepared) {
    view.setUint32(offset, ZIP_CENTRAL_DIR_SIG, true);
    view.setUint16(offset + 4, 20, true); // version made by
    view.setUint16(offset + 6, 20, true); // version needed
    view.setUint16(offset + 8, 0x0800, true); // UTF-8 flag
    view.setUint16(offset + 10, item.method, true);
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, item.crc, true);
    view.setUint32(offset + 20, item.dataBytes.byteLength, true);
    view.setUint32(offset + 24, item.rawLen, true);
    view.setUint16(offset + 28, item.nameBytes.byteLength, true);
    view.setUint16(offset + 30, 0, true);
    view.setUint16(offset + 32, 0, true);
    view.setUint16(offset + 34, 0, true);
    view.setUint16(offset + 36, 0, true);
    view.setUint32(offset + 38, 0, true);
    view.setUint32(offset + 42, item.localOffset, true);
    offset += 46;

    out.set(item.nameBytes, offset);
    offset += item.nameBytes.byteLength;
  }

  const centralSize = offset - centralStart;
  view.setUint32(offset, ZIP_EOCD_SIG, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, prepared.length, true);
  view.setUint16(offset + 10, prepared.length, true);
  view.setUint32(offset + 12, centralSize, true);
  view.setUint32(offset + 16, centralStart, true);
  view.setUint16(offset + 20, 0, true);

  return out;
}

/**
 * Generates a complete OOXML .docx Uint8Array with true 0.5" hanging indents and double spacing.
 */
export function buildDocxBytes(entries, options = {}) {
  const ooxmlFiles = buildOoxmlFiles(entries, options);
  return createStoredZip(ooxmlFiles);
}

/**
 * Triggers a browser download of the generated .docx Blob.
 */
export function downloadDocx(entries, options = {}) {
  if (typeof document === 'undefined') return null;
  const style = options.style === 'mla9' ? 'mla9' : 'apa7';
  const filename = options.filename || (style === 'mla9' ? 'citationcheckup-works-cited-mla9.docx' : 'citationcheckup-references-apa7.docx');
  const bytes = buildDocxBytes(entries, options);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return bytes;
}

/* ==========================================================================
   MLA 9th Edition Paper & Dynamic Running Header OOXML Exporter (6-file ZIP)
   ========================================================================== */
const MLA_MONTH_ABBR = [
  'Jan.',
  'Feb.',
  'Mar.',
  'Apr.',
  'May',
  'June',
  'July',
  'Aug.',
  'Sept.',
  'Oct.',
  'Nov.',
  'Dec.'
];

/**
 * Formats a YYYY-MM-DD string, Date object, or freeform date into MLA 9 Day Mon. Year (e.g. `20 Dec. 2026`, `5 June 2026`).
 */
export function formatMlaDate(input) {
  if (!input) return '';
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return `${input.getUTCDate()} ${MLA_MONTH_ABBR[input.getUTCMonth()]} ${input.getUTCFullYear()}`;
  }
  const str = String(input).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${day} ${MLA_MONTH_ABBR[month - 1]} ${year}`;
    }
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime()) && /\d{4}/.test(str)) {
    return `${parsed.getDate()} ${MLA_MONTH_ABBR[parsed.getMonth()]} ${parsed.getFullYear()}`;
  }
  return str;
}

/**
 * Extracts primary surname token for an MLA running header (`"Maya Lin"` -> `"Lin"`, `"Elena Morales-Vega"` -> `"Morales-Vega"`).
 */
export function extractPrimarySurname(studentName) {
  const clean = String(studentName ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.,;]+$/, '');
  if (!clean) return 'LastName';
  const parts = clean.split(' ');
  const last = parts[parts.length - 1];
  return last || 'LastName';
}

function resolveMlaHeaderLabel(studentName, coAuthors = [], explicitHeaderSurname = '') {
  const custom = String(explicitHeaderSurname ?? '').trim();
  if (custom) return custom;
  const primary = extractPrimarySurname(studentName);
  const extras = Array.isArray(coAuthors)
    ? coAuthors.map((n) => String(n ?? '').trim()).filter(Boolean)
    : [];
  if (extras.length === 1) {
    return `${primary} and ${extractPrimarySurname(extras[0])}`;
  }
  if (extras.length >= 2) {
    return `${primary} et al.`;
  }
  return primary;
}

const DEFAULT_MLA_WORKS_CITED = [
  'Kowalski, Thomas R., and David A. Mensah. "Sleep Regularity and Exam Recall among Commuter Undergraduates." *Journal of Campus Learning Research*, vol. 19, no. 2, 2025, pp. 142–158, https://doi.org/10.5555/jclr.2025.1902.',
  '"Summarize three spaced-repetition study schedules for undergraduate writing courses" prompt. *ChatGPT*, model GPT-4o, OpenAI, 10 Feb. 2026, chatgpt.com.'
];

function buildMlaPaperOoxmlFiles(config = {}) {
  const studentName = String(config.studentName ?? '').trim() || 'Jordan Alvarez';
  const coAuthors = Array.isArray(config.coAuthors)
    ? config.coAuthors.map((n) => String(n ?? '').trim()).filter(Boolean)
    : [];
  const headerSurname = resolveMlaHeaderLabel(studentName, coAuthors, config.headerSurname);
  const instructorName = String(config.instructorName ?? '').trim() || 'Professor Elena Brooks';
  const courseName = String(config.courseName ?? '').trim() || 'ENG 101: College Composition';
  const dateText = formatMlaDate(config.dateText || '2026-12-20') || '20 Dec. 2026';
  const paperTitle = String(config.paperTitle ?? '').trim() || 'Digital Reading Habits Among First-Year College Students';
  const allowedFonts = new Set(['Times New Roman', 'Georgia', 'Arial']);
  const fontFamily = allowedFonts.has(config.fontFamily) ? config.fontFamily : 'Times New Roman';
  const suppressFirstPageHeader = Boolean(config.suppressFirstPageHeader);
  const includeBodyParagraph = config.includeBodyParagraph !== false;
  const includeSectionHeadings = Boolean(config.includeSectionHeadings);
  const includeWorksCited = config.includeWorksCited !== false;
  const worksCitedEntries = Array.isArray(config.worksCitedEntries) && config.worksCitedEntries.length > 0
    ? config.worksCitedEntries
    : DEFAULT_MLA_WORKS_CITED;
  const bodyParagraph = String(config.bodyParagraph ?? '').trim() ||
    'Replace this opening paragraph with your thesis introduction. Keep one-inch margins, double spacing throughout the entire document, and a 0.5-inch first-line indent for every body paragraph. Remove any extra blank lines between your heading block, paper title, and body paragraphs.';

  const rPrRun = (extra = '') => `<w:rPr>
          <w:rFonts w:ascii="${escapeXml(fontFamily)}" w:hAnsi="${escapeXml(fontFamily)}" w:cs="${escapeXml(fontFamily)}"/>
          ${extra}
          <w:sz w:val="24"/>
          <w:szCs w:val="24"/>
        </w:rPr>`;

  const plainParagraph = (text, { align = 'left', firstLine = false, bold = false, italic = false } = {}) => `    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
        ${firstLine ? '<w:ind w:firstLine="720"/>' : ''}
        <w:jc w:val="${align}"/>
      </w:pPr>
      <w:r>
        ${rPrRun(`${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}`)}
        <w:t xml:space="preserve">${escapeXml(text)}</w:t>
      </w:r>
    </w:p>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="${escapeXml(fontFamily)}" w:hAnsi="${escapeXml(fontFamily)}" w:cs="${escapeXml(fontFamily)}"/>
        <w:sz w:val="24"/>
        <w:szCs w:val="24"/>
        <w:lang w:val="en-US"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="BibliographyEntry">
    <w:name w:val="Bibliography Entry"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      <w:ind w:left="720" w:hanging="720"/>
      <w:jc w:val="left"/>
    </w:pPr>
  </w:style>
</w:styles>`;

  const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
      <w:jc w:val="right"/>
    </w:pPr>
    <w:r>
      ${rPrRun()}
      <w:t xml:space="preserve">${escapeXml(headerSurname)} </w:t>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:fldChar w:fldCharType="begin"/>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:instrText xml:space="preserve"> PAGE </w:instrText>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:fldChar w:fldCharType="separate"/>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:t>1</w:t>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:fldChar w:fldCharType="end"/>
    </w:r>
  </w:p>
</w:hdr>`;

  const bodyBlocks = [
    plainParagraph(studentName),
    ...coAuthors.map((name) => plainParagraph(name)),
    plainParagraph(instructorName),
    plainParagraph(courseName),
    plainParagraph(dateText),
    plainParagraph(paperTitle, { align: 'center' })
  ];

  if (includeBodyParagraph) {
    bodyBlocks.push(plainParagraph(bodyParagraph, { firstLine: true }));
  }

  if (includeSectionHeadings) {
    bodyBlocks.push(
      plainParagraph('Primary Research Context', { bold: true }),
      plainParagraph('Use optional flush-left bold headings for major Level 1 sections in longer MLA 9th edition research papers. Keep capitalization in title case and avoid adding numbers unless your instructor requests them.', { firstLine: true }),
      plainParagraph('Method and Evidence Notes', { italic: true }),
      plainParagraph('Use flush-left italic headings for Level 2 subsections inside a section. Include at least two subsections whenever you subdivide a Level 1 section.', { firstLine: true })
    );
  }

  if (includeWorksCited) {
    bodyBlocks.push(`    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      </w:pPr>
      <w:r><w:br w:type="page"/></w:r>
    </w:p>`);
    bodyBlocks.push(plainParagraph('Works Cited', { align: 'center' }));
    for (const entry of worksCitedEntries) {
      const runs = parseCitationRuns(entry);
      const runsXml = runs
        .map(
          (run) => `      <w:r>
        ${rPrRun(run.italic ? '<w:i/>' : '')}
        <w:t xml:space="preserve">${escapeXml(run.text)}</w:t>
      </w:r>`
        )
        .join('\n');
      bodyBlocks.push(`    <w:p>
      <w:pPr>
        <w:pStyle w:val="BibliographyEntry"/>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
        <w:ind w:left="720" w:hanging="720"/>
        <w:jc w:val="left"/>
      </w:pPr>
${runsXml}
    </w:p>`);
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
${bodyBlocks.join('\n')}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rId2"/>
      ${suppressFirstPageHeader ? '<w:titlePg/>' : ''}
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return [
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'word/_rels/document.xml.rels', content: docRelsXml },
    { name: 'word/styles.xml', content: stylesXml },
    { name: 'word/header1.xml', content: headerXml },
    { name: 'word/document.xml', content: documentXml }
  ];
}

/**
 * Generates a compliant 6-file OOXML .docx MLA 9 starter paper with dynamic `word/header1.xml` PAGE field.
 */
export function buildMlaPaperDocxBytes(config = {}) {
  return createStoredZip(buildMlaPaperOoxmlFiles(config));
}

/**
 * Triggers a browser download of a custom MLA 9 starter .docx document.
 */
export function downloadMlaPaperDocx(config = {}) {
  if (typeof document === 'undefined') return null;
  const filename = config.filename || 'MLA-9-Paper-Template-CitationCheckup.docx';
  const bytes = buildMlaPaperDocxBytes(config);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return bytes;
}

/* ==========================================================================
   APA 7th Edition Paper, Title Page, 5-Level Headings & Header OOXML Exporter
   ========================================================================== */
const APA_MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

/**
 * Formats a YYYY-MM-DD string, Date object, or freeform date into APA 7 US style (e.g. `December 28, 2026`).
 */
export function formatApaDate(input) {
  if (!input) return '';
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return `${APA_MONTH_FULL[input.getUTCMonth()]} ${input.getUTCDate()}, ${input.getUTCFullYear()}`;
  }
  const str = String(input).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${APA_MONTH_FULL[month - 1]} ${day}, ${year}`;
    }
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime()) && /\d{4}/.test(str)) {
    return `${APA_MONTH_FULL[parsed.getMonth()]} ${parsed.getDate()}, ${parsed.getFullYear()}`;
  }
  return str;
}

/**
 * Normalizes an APA 7th Edition professional running head:
 * strips obsolete APA 6 "Running head:" prefix, uppercases, and clamps to <= 50 characters.
 */
export function formatApaRunningHead(raw, maxLen = 50) {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^running\s+head\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .toUpperCase();
  if (!cleaned) return 'SHORTENED PAPER TITLE';
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen).trim() : cleaned;
}

const APA_APPROVED_FONTS = {
  'Times New Roman': { family: 'Times New Roman', szHalfPt: '24', ptLabel: '12pt' },
  Calibri: { family: 'Calibri', szHalfPt: '22', ptLabel: '11pt' },
  Arial: { family: 'Arial', szHalfPt: '22', ptLabel: '11pt' },
  Georgia: { family: 'Georgia', szHalfPt: '22', ptLabel: '11pt' }
};

const DEFAULT_APA_REFERENCES = [
  'Kowalski, T. R., & Mensah, D. A. (2025). Sleep regularity and exam recall among commuter undergraduates. *Journal of Campus Learning Research*, *19*(2), 142–158. https://doi.org/10.5555/jclr.2025.1902',
  'OpenAI. (2026, February 10). *ChatGPT* (GPT-4o) [Generative AI chat]. https://chatgpt.com'
];

function buildApaPaperOoxmlFiles(config = {}) {
  const paperType = config.paperType === 'professional' ? 'professional' : 'student';
  const paperTitle = String(config.paperTitle ?? '').trim() || 'Sleep Regularity and Study Retention Among First-Year College Students';
  const authorName = String(config.authorName ?? '').trim() || 'Maya Lin';
  const affiliation = String(config.affiliation ?? '').trim() || 'Department of Psychology, State University';
  const courseName = String(config.courseName ?? '').trim() || 'PSY 201: Research Methods in Psychology';
  const instructorName = String(config.instructorName ?? '').trim() || 'Dr. Elena Brooks';
  const dateText = formatApaDate(config.dateText || '2026-12-28') || 'December 28, 2026';
  const authorNote = String(config.authorNote ?? '').trim() || 'Correspondence concerning this manuscript should be addressed to Maya Lin, Department of Psychology, State University.';
  const runningHead = formatApaRunningHead(config.runningHead || paperTitle, 50);
  const fontSpec = APA_APPROVED_FONTS[config.fontFamily] || APA_APPROVED_FONTS['Times New Roman'];
  const suppressFirstPageHeader = Boolean(config.suppressFirstPageHeader);
  const includeTitlePage = config.includeTitlePage !== false;
  const includeBodyParagraph = config.includeBodyParagraph !== false;
  const includeAllHeadingLevels = Boolean(config.includeAllHeadingLevels);
  const includeReferences = config.includeReferences !== false;
  const headings = {
    level1: String(config.level1 ?? '').trim() || 'Method',
    level2: String(config.level2 ?? '').trim() || 'Participants and Setting',
    level3: String(config.level3 ?? '').trim() || 'Sampling Criteria',
    level4: String(config.level4 ?? '').trim() || 'Inclusion Thresholds.',
    level5: String(config.level5 ?? '').trim() || 'Campus Commuter Subgroup.'
  };
  const ensurePeriod = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);
  const bodyParagraph = String(config.bodyParagraph ?? '').trim() ||
    'Replace this opening paragraph with your introduction. APA 7th edition does not use an "Introduction" heading—repeat your bold, centered paper title at the top of page 2 and begin your first paragraph immediately below with a 0.5-inch first-line indent.';
  const referencesEntries = Array.isArray(config.referencesEntries) && config.referencesEntries.length > 0
    ? config.referencesEntries
    : DEFAULT_APA_REFERENCES;

  const rPrRun = (extra = '') => `<w:rPr>
          <w:rFonts w:ascii="${escapeXml(fontSpec.family)}" w:hAnsi="${escapeXml(fontSpec.family)}" w:cs="${escapeXml(fontSpec.family)}"/>
          ${extra}
          <w:sz w:val="${fontSpec.szHalfPt}"/>
          <w:szCs w:val="${fontSpec.szHalfPt}"/>
        </w:rPr>`;

  const plainParagraph = (text, { align = 'left', firstLine = false, bold = false, italic = false } = {}) => `    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
        ${firstLine ? '<w:ind w:firstLine="720"/>' : ''}
        <w:jc w:val="${align}"/>
      </w:pPr>
      <w:r>
        ${rPrRun(`${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}`)}
        <w:t xml:space="preserve">${escapeXml(text)}</w:t>
      </w:r>
    </w:p>`;

  const emptyLine = () => `    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      </w:pPr>
    </w:p>`;

  const inlineRunInParagraph = (leadHeading, bodyText, { italic = false } = {}) => `    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
        <w:ind w:firstLine="720"/>
        <w:jc w:val="left"/>
      </w:pPr>
      <w:r>
        ${rPrRun(`<w:b/>${italic ? '<w:i/>' : ''}`)}
        <w:t xml:space="preserve">${escapeXml(ensurePeriod(leadHeading))} </w:t>
      </w:r>
      <w:r>
        ${rPrRun()}
        <w:t xml:space="preserve">${escapeXml(bodyText)}</w:t>
      </w:r>
    </w:p>`;

  const pageBreakParagraph = () => `    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      </w:pPr>
      <w:r><w:br w:type="page"/></w:r>
    </w:p>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="${escapeXml(fontSpec.family)}" w:hAnsi="${escapeXml(fontSpec.family)}" w:cs="${escapeXml(fontSpec.family)}"/>
        <w:sz w:val="${fontSpec.szHalfPt}"/>
        <w:szCs w:val="${fontSpec.szHalfPt}"/>
        <w:lang w:val="en-US"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="BibliographyEntry">
    <w:name w:val="Bibliography Entry"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
      <w:ind w:left="720" w:hanging="720"/>
      <w:jc w:val="left"/>
    </w:pPr>
  </w:style>
</w:styles>`;

  const pageFieldRuns = `    <w:r>
      ${rPrRun()}
      <w:fldChar w:fldCharType="begin"/>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:instrText xml:space="preserve"> PAGE </w:instrText>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:fldChar w:fldCharType="separate"/>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:t>1</w:t>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:fldChar w:fldCharType="end"/>
    </w:r>`;

  const headerXml = paperType === 'professional'
    ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:tabs>
        <w:tab w:val="right" w:pos="9360"/>
      </w:tabs>
      <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
      <w:jc w:val="left"/>
    </w:pPr>
    <w:r>
      ${rPrRun()}
      <w:t xml:space="preserve">${escapeXml(runningHead)}</w:t>
    </w:r>
    <w:r>
      ${rPrRun()}
      <w:tab/>
    </w:r>
${pageFieldRuns}
  </w:p>
</w:hdr>`
    : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
      <w:jc w:val="right"/>
    </w:pPr>
${pageFieldRuns}
  </w:p>
</w:hdr>`;

  const bodyBlocks = [];

  if (includeTitlePage) {
    bodyBlocks.push(emptyLine(), emptyLine(), emptyLine());
    bodyBlocks.push(plainParagraph(paperTitle, { align: 'center', bold: true }));
    bodyBlocks.push(emptyLine());
    bodyBlocks.push(plainParagraph(authorName, { align: 'center' }));
    bodyBlocks.push(plainParagraph(affiliation, { align: 'center' }));
    if (paperType === 'student') {
      bodyBlocks.push(plainParagraph(courseName, { align: 'center' }));
      bodyBlocks.push(plainParagraph(instructorName, { align: 'center' }));
      bodyBlocks.push(plainParagraph(dateText, { align: 'center' }));
    } else {
      bodyBlocks.push(emptyLine(), emptyLine(), emptyLine(), emptyLine());
      bodyBlocks.push(plainParagraph('Author Note', { align: 'center', bold: true }));
      bodyBlocks.push(plainParagraph(authorNote, { firstLine: true }));
    }
    bodyBlocks.push(pageBreakParagraph());
  }

  // Page 2 repeats bold centered paper title per APA 7th Edition
  bodyBlocks.push(plainParagraph(paperTitle, { align: 'center', bold: true }));
  if (includeBodyParagraph) {
    bodyBlocks.push(plainParagraph(bodyParagraph, { firstLine: true }));
  }

  if (includeAllHeadingLevels) {
    bodyBlocks.push(
      plainParagraph(headings.level1, { align: 'center', bold: true }),
      plainParagraph('Level 1 headings are centered, bold, and written in title case. Body text starts on the next line as a standard 0.5-inch indented paragraph.', { firstLine: true }),
      plainParagraph(headings.level2, { align: 'left', bold: true }),
      plainParagraph('Level 2 headings sit flush left, bold, and in title case to subdivide major sections cleanly.', { firstLine: true }),
      plainParagraph(headings.level3, { align: 'left', bold: true, italic: true }),
      plainParagraph('Level 3 headings sit flush left, bold italic, and in title case with body text beginning on the next line.', { firstLine: true }),
      inlineRunInParagraph(
        headings.level4,
        'Level 4 headings are indented 0.5 inches, bold, in title case, end with a period, and run directly into the opening paragraph on the same line.',
        { italic: false }
      ),
      inlineRunInParagraph(
        headings.level5,
        'Level 5 headings are indented 0.5 inches, bold italic, in title case, end with a period, and continue with normal text on the same line.',
        { italic: true }
      )
    );
  }

  if (includeReferences) {
    bodyBlocks.push(pageBreakParagraph());
    bodyBlocks.push(plainParagraph('References', { align: 'center', bold: true }));
    for (const entry of referencesEntries) {
      const runs = parseCitationRuns(entry);
      const runsXml = runs
        .map(
          (run) => `      <w:r>
        ${rPrRun(run.italic ? '<w:i/>' : '')}
        <w:t xml:space="preserve">${escapeXml(run.text)}</w:t>
      </w:r>`
        )
        .join('\n');
      bodyBlocks.push(`    <w:p>
      <w:pPr>
        <w:pStyle w:val="BibliographyEntry"/>
        <w:spacing w:before="0" w:after="0" w:line="480" w:lineRule="auto"/>
        <w:ind w:left="720" w:hanging="720"/>
        <w:jc w:val="left"/>
      </w:pPr>
${runsXml}
    </w:p>`);
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
${bodyBlocks.join('\n')}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rId2"/>
      ${suppressFirstPageHeader ? '<w:titlePg/>' : ''}
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return [
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'word/_rels/document.xml.rels', content: docRelsXml },
    { name: 'word/styles.xml', content: stylesXml },
    { name: 'word/header1.xml', content: headerXml },
    { name: 'word/document.xml', content: documentXml }
  ];
}

/**
 * Generates a compliant 6-file OOXML .docx APA 7th Edition starter paper with dynamic `word/header1.xml` PAGE field.
 */
export function buildApaPaperDocxBytes(config = {}) {
  return createStoredZip(buildApaPaperOoxmlFiles(config));
}

/**
 * Triggers a browser download of a custom APA 7th Edition starter .docx document.
 */
export function downloadApaPaperDocx(config = {}) {
  if (typeof document === 'undefined') return null;
  const filename = config.filename || 'APA-7-Paper-Template-CitationCheckup.docx';
  const bytes = buildApaPaperDocxBytes(config);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return bytes;
}
