/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * P1 5-Layer Campus Shared-IP Anti-429 Registry Verifier & Metadata Resolver.
 *
 * Layer 1: Local operations make 0 network requests.
 * Layer 2: 7-day localStorage (`cc_meta_cache_v1` — public DOI/ISBN metadata ONLY, never essays)
 *          + sessionStorage (`cc_lookup_cache_v1`) + in-flight Promise deduplication.
 * Layer 3: Dual-Rate Polite Queue (Single DOI: <=3 concurrent, >=220ms interval;
 *          Title/ISBN Search: <=2 concurrent, >=380ms interval, <2.65 req/s) + mailto=contact@citationcheckup.com.
 * Layer 4: 3-Source Waterfall Failover:
 *          - DOI: Crossref `/works/{doi}` -> OpenAlex `/works/https://doi.org/{doi}` ($0 Singleton quota)
 *          - Title: Crossref `?query.bibliographic=` -> OpenAlex `?search=`
 *          - ISBN: Google Books Public GET -> Crossref `?filter=isbn:{isbn}` (<=3s fast failover)
 * Layer 5: Preserves completed rows on HTTP 429/timeout, provides Retry Row & <=3s manual fallback,
 *          and enforces compliant 4-state badges (`verified` | `mismatch` | `not_indexed` | `unavailable`).
 */

import { LIMITS } from './limits.js';
import { formatCitationItem, mergeWrappedBibliographyLines, stripItalicMarkers } from './citation-engine.js';
import { parseBibliographyEntries } from './audit-engine.js';

const inFlightPromises = new Map();
const memoryCache = new Map();

function safeReadJsonStorage(storage, key) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function safeWriteJsonStorage(storage, key, obj) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(obj));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getCachedMetadata(cacheKey) {
  const now = Date.now();

  if (memoryCache.has(cacheKey)) {
    const entry = memoryCache.get(cacheKey);
    if (now - entry.savedAt <= LIMITS.cacheTtlMs) return entry.data;
    memoryCache.delete(cacheKey);
  }

  if (typeof sessionStorage !== 'undefined') {
    const sess = safeReadJsonStorage(sessionStorage, LIMITS.storageKeys.sessionCache);
    if (sess[cacheKey] && now - sess[cacheKey].savedAt <= LIMITS.cacheTtlMs) {
      memoryCache.set(cacheKey, sess[cacheKey]);
      return sess[cacheKey].data;
    }
  }

  if (typeof localStorage !== 'undefined') {
    const local = safeReadJsonStorage(localStorage, LIMITS.storageKeys.metaCache);
    if (local[cacheKey] && now - local[cacheKey].savedAt <= LIMITS.cacheTtlMs) {
      memoryCache.set(cacheKey, local[cacheKey]);
      return local[cacheKey].data;
    }
  }

  return null;
}

export function setCachedMetadata(cacheKey, data) {
  if (!data) return;
  const record = { savedAt: Date.now(), data };
  memoryCache.set(cacheKey, record);

  if (typeof sessionStorage !== 'undefined') {
    const sess = safeReadJsonStorage(sessionStorage, LIMITS.storageKeys.sessionCache);
    sess[cacheKey] = record;
    safeWriteJsonStorage(sessionStorage, LIMITS.storageKeys.sessionCache, sess);
  }

  if (typeof localStorage !== 'undefined') {
    const local = safeReadJsonStorage(localStorage, LIMITS.storageKeys.metaCache);
    // Prune expired or >300 oldest entries to keep localStorage lightweight
    const keys = Object.keys(local);
    if (keys.length >= 300) {
      keys
        .sort((a, b) => (local[a]?.savedAt || 0) - (local[b]?.savedAt || 0))
        .slice(0, 60)
        .forEach((k) => delete local[k]);
    }
    local[cacheKey] = record;
    safeWriteJsonStorage(localStorage, LIMITS.storageKeys.metaCache, local);
  }
}

export function clearMetadataCaches() {
  memoryCache.clear();
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(LIMITS.storageKeys.metaCache);
    } catch {}
  }
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(LIMITS.storageKeys.sessionCache);
      const toRemove = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(LIMITS.storageKeys.sessionCachePrefix)) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => sessionStorage.removeItem(k));
    } catch {}
  }
}

export function getCacheStats() {
  let localCount = 0;
  let sessionCount = 0;
  if (typeof localStorage !== 'undefined') {
    localCount = Object.keys(safeReadJsonStorage(localStorage, LIMITS.storageKeys.metaCache)).length;
  }
  if (typeof sessionStorage !== 'undefined') {
    sessionCount = Object.keys(safeReadJsonStorage(sessionStorage, LIMITS.storageKeys.sessionCache)).length;
  }
  return { localCount, sessionCount, memoryCount: memoryCache.size };
}

class PoliteLane {
  constructor(concurrency, intervalMs) {
    this.concurrency = concurrency;
    this.intervalMs = intervalMs;
    this.active = 0;
    this.lastLaunchAt = 0;
    this.queue = [];
  }

  schedule(taskFn, signal) {
    return new Promise((resolve, reject) => {
      this.queue.push({ taskFn, resolve, reject, signal });
      this._pump();
    });
  }

  _pump() {
    if (this.active >= this.concurrency || this.queue.length === 0) return;

    const now = Date.now();
    const waitMs = Math.max(0, this.lastLaunchAt + this.intervalMs - now);
    if (waitMs > 0) {
      setTimeout(() => this._pump(), waitMs);
      return;
    }

    const job = this.queue.shift();
    if (!job) return;
    if (job.signal?.aborted) {
      job.reject(new DOMException('Aborted', 'AbortError'));
      this._pump();
      return;
    }

    this.active++;
    this.lastLaunchAt = Date.now();

    Promise.resolve()
      .then(() => job.taskFn())
      .then(job.resolve, job.reject)
      .finally(() => {
        this.active--;
        this._pump();
      });
  }
}

const doiLane = new PoliteLane(LIMITS.doiConcurrency, LIMITS.doiIntervalMs);
const searchLane = new PoliteLane(LIMITS.searchConcurrency, LIMITS.searchIntervalMs);

async function fetchJsonWithTimeout(url, timeoutMs = LIMITS.apiTimeoutMs, externalSignal = null, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (externalSignal) externalSignal.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (res.status === 429) {
      const err = new Error('HTTP 429 Too Many Requests');
      err.status = 429;
      throw err;
    }
    if (res.status === 404) {
      const err = new Error('Not Found');
      err.status = 404;
      throw err;
    }
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
  }
}

function normalizeCrossrefWork(msg, sourceProvider = 'Crossref Polite Pool') {
  const authors = (msg.author || []).map((a) => ({
    family: a.family || a.name || '',
    given: a.given || '',
    literal: !a.family && a.name ? a.name : ''
  }));
  const dateArr =
    msg.published?.['date-parts']?.[0] ||
    msg['published-print']?.['date-parts']?.[0] ||
    msg['published-online']?.['date-parts']?.[0] ||
    msg.issued?.['date-parts']?.[0] ||
    [];
  const year = dateArr[0] ? String(dateArr[0]) : '';
  const month = dateArr[1] || null;
  const day = dateArr[2] || null;

  const isBook = /book|monograph/i.test(msg.type || '');
  return {
    provider: sourceProvider,
    sourceType: isBook ? 'book' : 'journal',
    doi: msg.DOI || '',
    title: Array.isArray(msg.title) ? (msg.title[0] || '') : (msg.title || ''),
    authors,
    issued: { year: year || 'n.d.', month, day, isND: !year },
    containerTitle: Array.isArray(msg['container-title']) ? (msg['container-title'][0] || '') : (msg['container-title'] || ''),
    volume: msg.volume || '',
    issue: msg.issue || '',
    page: msg.page || msg['article-number'] || '',
    publisher: msg.publisher || '',
    url: msg.DOI ? `https://doi.org/${msg.DOI}` : (msg.URL || '')
  };
}

function normalizeOpenAlexWork(work, sourceProvider = 'OpenAlex Registry Fallback') {
  const rawDoi = String(work.doi || '').replace(/^https?:\/\/doi\.org\//i, '');
  const authors = (work.authorships || []).map((au) => {
    const display = String(au.author?.display_name || '').trim();
    const parts = display.split(/\s+/);
    if (parts.length <= 1) return { literal: display, family: display, given: '' };
    return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(' '), literal: '' };
  });
  const year = work.publication_year ? String(work.publication_year) : '';
  const biblio = work.biblio || {};
  const page = biblio.first_page && biblio.last_page
    ? `${biblio.first_page}–${biblio.last_page}`
    : (biblio.first_page || '');

  return {
    provider: sourceProvider,
    sourceType: work.type === 'book' ? 'book' : 'journal',
    doi: rawDoi,
    title: work.title || work.display_name || '',
    authors,
    issued: { year: year || 'n.d.', month: null, day: null, isND: !year },
    containerTitle: work.primary_location?.source?.display_name || '',
    volume: biblio.volume || '',
    issue: biblio.issue || '',
    page,
    publisher: work.primary_location?.source?.host_organization_name || '',
    url: rawDoi ? `https://doi.org/${rawDoi}` : (work.id || '')
  };
}

function normalizeGoogleBook(vol, cleanIsbn) {
  const info = vol.volumeInfo || {};
  const authors = (info.authors || []).map((name) => {
    const parts = String(name).trim().split(/\s+/);
    if (parts.length <= 1) return { literal: name, family: name, given: '' };
    return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(' '), literal: '' };
  });
  const yearMatch = String(info.publishedDate || '').match(/\b(18\d{2}|19\d{2}|20\d{2})\b/);
  const fullTitle = info.subtitle ? `${info.title}: ${info.subtitle}` : (info.title || '');
  return {
    provider: 'Google Books Public Catalog',
    sourceType: 'book',
    isbn: cleanIsbn,
    doi: '',
    title: fullTitle,
    authors,
    issued: { year: yearMatch ? yearMatch[1] : 'n.d.', month: null, day: null, isND: !yearMatch },
    containerTitle: '',
    publisher: info.publisher || '',
    url: ''
  };
}

function withInFlightDedup(cacheKey, producerFn) {
  const cached = getCachedMetadata(cacheKey);
  if (cached) {
    return Promise.resolve({ ...cached, fromCache: true });
  }
  if (inFlightPromises.has(cacheKey)) {
    return inFlightPromises.get(cacheKey);
  }
  const promise = Promise.resolve()
    .then(producerFn)
    .then((result) => {
      if (result && result.ok && result.work) {
        setCachedMetadata(cacheKey, result);
      }
      return { ...result, fromCache: false };
    })
    .finally(() => {
      inFlightPromises.delete(cacheKey);
    });

  inFlightPromises.set(cacheKey, promise);
  return promise;
}

/**
 * Resolves a single DOI via Crossref Polite Pool with automatic OpenAlex Singleton ($0 quota) failover.
 */
export async function resolveDoiMetadata(rawDoi, options = {}) {
  const cleanDoi = String(rawDoi ?? '')
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/[.,;)\]]+$/, '');

  if (!cleanDoi) return { ok: false, status: 'not_indexed', error: 'Empty DOI' };
  const cacheKey = `doi:${cleanDoi.toLowerCase()}`;
  const fetchImpl = options.fetchImpl || fetch;

  return withInFlightDedup(cacheKey, () =>
    doiLane.schedule(async () => {
      let saw429 = false;
      // Primary: Crossref Polite Pool
      try {
        const crUrl = `https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}?mailto=${encodeURIComponent(LIMITS.politeMailto)}`;
        const json = await fetchJsonWithTimeout(crUrl, LIMITS.apiTimeoutMs, options.signal, fetchImpl);
        if (json?.message) {
          return { ok: true, status: 'found', work: normalizeCrossrefWork(json.message, 'Crossref Polite Pool'), failoverUsed: false };
        }
      } catch (err) {
        if (err.name === 'AbortError' && options.signal?.aborted) throw err;
        if (err.status === 429) saw429 = true;
      }

      // Seamless Failover: OpenAlex Singleton DOI Endpoint ($0 free quota!)
      try {
        const oaUrl = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(cleanDoi)}?mailto=${encodeURIComponent(LIMITS.politeMailto)}`;
        const oaJson = await fetchJsonWithTimeout(oaUrl, LIMITS.apiTimeoutMs, options.signal, fetchImpl);
        if (oaJson && (oaJson.id || oaJson.title)) {
          return {
            ok: true,
            status: 'found',
            work: normalizeOpenAlexWork(oaJson, 'OpenAlex Singleton DOI Fallback'),
            failoverUsed: true
          };
        }
      } catch (err) {
        if (err.name === 'AbortError' && options.signal?.aborted) throw err;
        if (err.status === 429) saw429 = true;
        if (err.status === 404 && !saw429) {
          return { ok: false, status: 'not_indexed' };
        }
        return { ok: false, status: 'unavailable', rateLimited: saw429 };
      }

      return { ok: false, status: saw429 ? 'unavailable' : 'not_indexed', rateLimited: saw429 };
    }, options.signal)
  );
}

/**
 * Resolves an ISBN via Google Books Public GET with <=3s fast failover to Crossref `filter=isbn:`.
 */
export async function resolveIsbnMetadata(rawIsbn, options = {}) {
  const cleanIsbn = String(rawIsbn ?? '').replace(/[^0-9Xx]/g, '').toUpperCase();
  if (cleanIsbn.length !== 10 && cleanIsbn.length !== 13) {
    return { ok: false, status: 'not_indexed', error: 'Invalid ISBN length' };
  }
  const cacheKey = `isbn:${cleanIsbn}`;
  const fetchImpl = options.fetchImpl || fetch;

  return withInFlightDedup(cacheKey, () =>
    searchLane.schedule(async () => {
      let saw429 = false;
      // Primary: Google Books Public GET (fast 3s timeout so campus shared-IP 429 fails over immediately)
      try {
        const gbUrl = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(cleanIsbn)}`;
        const gbJson = await fetchJsonWithTimeout(gbUrl, LIMITS.manualFallbackMs, options.signal, fetchImpl);
        if (gbJson?.items?.length > 0) {
          return {
            ok: true,
            status: 'found',
            work: normalizeGoogleBook(gbJson.items[0], cleanIsbn),
            failoverUsed: false
          };
        }
      } catch (err) {
        if (err.name === 'AbortError' && options.signal?.aborted) throw err;
        if (err.status === 429) saw429 = true;
      }

      // Seamless Failover: Crossref ISBN filter
      try {
        const crUrl = `https://api.crossref.org/works?filter=isbn:${encodeURIComponent(cleanIsbn)}&rows=1&mailto=${encodeURIComponent(LIMITS.politeMailto)}`;
        const crJson = await fetchJsonWithTimeout(crUrl, LIMITS.apiTimeoutMs, options.signal, fetchImpl);
        const first = crJson?.message?.items?.[0];
        if (first) {
          return {
            ok: true,
            status: 'found',
            work: normalizeCrossrefWork(first, 'Crossref ISBN Fallback'),
            failoverUsed: true
          };
        }
      } catch (err) {
        if (err.name === 'AbortError' && options.signal?.aborted) throw err;
        if (err.status === 429) saw429 = true;
        return { ok: false, status: 'unavailable', rateLimited: saw429 };
      }

      return { ok: false, status: saw429 ? 'unavailable' : 'not_indexed', rateLimited: saw429 };
    }, options.signal)
  );
}

/**
 * Resolves a bibliographic title/author query via Crossref Polite Pool with OpenAlex fallback.
 */
export async function searchBibliographicMetadata(queryStr, options = {}) {
  const cleanQuery = String(queryStr ?? '').trim().replace(/\s+/g, ' ').slice(0, 260);
  if (cleanQuery.length < 5) return { ok: false, status: 'not_indexed' };
  const cacheKey = `q:${cleanQuery.toLowerCase()}`;
  const fetchImpl = options.fetchImpl || fetch;

  return withInFlightDedup(cacheKey, () =>
    searchLane.schedule(async () => {
      let saw429 = false;
      try {
        const crUrl = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(cleanQuery)}&rows=3&mailto=${encodeURIComponent(LIMITS.politeMailto)}`;
        const crJson = await fetchJsonWithTimeout(crUrl, LIMITS.apiTimeoutMs, options.signal, fetchImpl);
        const items = crJson?.message?.items || [];
        if (items.length > 0) {
          return {
            ok: true,
            status: 'found',
            work: normalizeCrossrefWork(items[0], 'Crossref Polite Pool'),
            candidates: items.map((it) => normalizeCrossrefWork(it, 'Crossref Polite Pool')),
            failoverUsed: false
          };
        }
        return { ok: false, status: 'not_indexed' };
      } catch (err) {
        if (err.name === 'AbortError' && options.signal?.aborted) throw err;
        if (err.status === 429) saw429 = true;
      }

      // Network / 429 fallback to OpenAlex search
      try {
        const oaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(cleanQuery)}&per-page=3&mailto=${encodeURIComponent(LIMITS.politeMailto)}`;
        const oaJson = await fetchJsonWithTimeout(oaUrl, LIMITS.apiTimeoutMs, options.signal, fetchImpl);
        const results = oaJson?.results || [];
        if (results.length > 0) {
          return {
            ok: true,
            status: 'found',
            work: normalizeOpenAlexWork(results[0], 'OpenAlex Search Fallback'),
            candidates: results.map((r) => normalizeOpenAlexWork(r, 'OpenAlex Search Fallback')),
            failoverUsed: true
          };
        }
      } catch (err) {
        if (err.name === 'AbortError' && options.signal?.aborted) throw err;
        if (err.status === 429) saw429 = true;
        return { ok: false, status: 'unavailable', rateLimited: saw429 };
      }

      return { ok: false, status: saw429 ? 'unavailable' : 'not_indexed', rateLimited: saw429 };
    }, options.signal)
  );
}

/**
 * Unified identifier lookup for Generator bars (auto-detects DOI vs ISBN vs Title).
 */
export async function smartLookupIdentifier(rawInput, options = {}) {
  const input = String(rawInput ?? '').trim();
  if (!input) return { ok: false, detectedType: 'empty', status: 'not_indexed' };

  const doiMatch = input.match(/(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/);
  if (doiMatch) {
    const res = await resolveDoiMetadata(doiMatch[1], options);
    return { ...res, detectedType: 'doi', identifier: doiMatch[1] };
  }

  const strippedDigits = input.replace(/[-\s]/g, '');
  if (/^(?:97[89]\d{10}|\d{9}[\dXx])$/.test(strippedDigits)) {
    const res = await resolveIsbnMetadata(strippedDigits, options);
    return { ...res, detectedType: 'isbn', identifier: strippedDigits };
  }

  const res = await searchBibliographicMetadata(input, options);
  return { ...res, detectedType: 'title', identifier: input };
}

function computeTitleTokenOverlap(citedTitle, registeredTitle) {
  const tokenize = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3 && !/^(with|from|that|this|into|over|under|among|between|study|analysis|review)$/.test(w));

  const a = new Set(tokenize(citedTitle));
  const b = new Set(tokenize(registeredTitle));
  if (a.size === 0 || b.size === 0) return 0.5;

  let overlap = 0;
  for (const w of a) {
    if (b.has(w)) overlap++;
  }
  return overlap / Math.min(a.size, b.size);
}

/**
 * Verifies a single parsed bibliography reference against Crossref + OpenAlex and returns one of the 4 compliant states:
 * - `verified` (`Verified in Crossref/OpenAlex (Metadata Match)`)
 * - `mismatch` (`DOI Mismatch Warning — Cited details differ from the Crossref/OpenAlex record. Verify source manually.`)
 * - `not_indexed` (`Not indexed in academic DOI registries — verify source manually`)
 * - `unavailable` (`Lookup Unavailable / Rate Limited`)
 */
export async function verifySingleReference(parsedRef, options = {}) {
  const plain = parsedRef.plain || stripItalicMarkers(parsedRef.raw || '');

  // Detect obvious non-DOI web / social / AI chat sources without DOIs -> immediately return neutral `not_indexed` without wasting campus API quota!
  if (
    !parsedRef.doi &&
    (/\[(Generative AI chat|Large language model|AI-generated|Video|Audio podcast|Online forum post|Comment on)/i.test(plain) ||
      /\b(chatgpt\.com|claude\.ai|gemini\.google\.com|perplexity\.ai|tiktok\.com|youtube\.com|youtu\.be|reddit\.com)\b/i.test(plain))
  ) {
    return {
      index: parsedRef.index,
      citedRaw: parsedRef.raw,
      status: 'not_indexed',
      fromCache: false,
      failoverUsed: false,
      provider: 'Local Source-Type Pre-Filter',
      registeredWork: null,
      note: 'Generative AI, social media, and streaming video sources do not carry academic Crossref DOIs.'
    };
  }

  // Path A: Reference contains an explicit DOI -> verify exact DOI metadata match!
  if (parsedRef.doi) {
    const res = await resolveDoiMetadata(parsedRef.doi, options);
    if (!res.ok) {
      return {
        index: parsedRef.index,
        citedRaw: parsedRef.raw,
        citedDoi: parsedRef.doi,
        status: res.status === 'unavailable' ? 'unavailable' : 'mismatch',
        rateLimited: Boolean(res.rateLimited),
        fromCache: Boolean(res.fromCache),
        failoverUsed: Boolean(res.failoverUsed),
        provider: res.work?.provider || 'Crossref + OpenAlex',
        registeredWork: null,
        note: res.status === 'unavailable'
          ? 'Temporary network timeout or HTTP 429 rate limit.'
          : `Cited DOI (${parsedRef.doi}) did not resolve in either Crossref or OpenAlex—verify for typos or fabricated DOI digits.`
      };
    }

    const work = res.work;
    const titleScore = computeTitleTokenOverlap(parsedRef.openingTitle || plain, work.title);
    const regLeadAuthor = (work.authors?.[0]?.family || work.authors?.[0]?.literal || '').toLowerCase();
    const citedLead = (parsedRef.primarySurname || '').toLowerCase();
    const authorAligned = !regLeadAuthor || !citedLead || plain.toLowerCase().includes(regLeadAuthor) || regLeadAuthor.includes(citedLead);
    const regYear = work.issued?.year || '';
    const yearAligned = !regYear || regYear === 'n.d.' || !parsedRef.baseYear || Math.abs(parseInt(regYear, 10) - parseInt(parsedRef.baseYear, 10)) <= 1;

    // Chimera hallucination detection: DOI exists, but title or lead author diverges sharply!
    if (titleScore < 0.34 || (!authorAligned && !yearAligned)) {
      return {
        index: parsedRef.index,
        citedRaw: parsedRef.raw,
        citedDoi: parsedRef.doi,
        status: 'mismatch',
        fromCache: Boolean(res.fromCache),
        failoverUsed: Boolean(res.failoverUsed),
        provider: work.provider,
        registeredWork: work,
        formattedRegistered: formatCitationItem(work)
      };
    }

    return {
      index: parsedRef.index,
      citedRaw: parsedRef.raw,
      citedDoi: parsedRef.doi,
      status: 'verified',
      fromCache: Boolean(res.fromCache),
      failoverUsed: Boolean(res.failoverUsed),
      provider: work.provider,
      registeredWork: work,
      formattedRegistered: formatCitationItem(work)
    };
  }

  // Path B: No DOI present -> search bibliographic title + lead author
  const query = `${parsedRef.primaryDisplay || ''} ${parsedRef.openingTitle || plain.slice(0, 140)} ${parsedRef.baseYear || ''}`.trim();
  const res = await searchBibliographicMetadata(query, options);
  if (!res.ok) {
    return {
      index: parsedRef.index,
      citedRaw: parsedRef.raw,
      status: res.status === 'unavailable' ? 'unavailable' : 'not_indexed',
      rateLimited: Boolean(res.rateLimited),
      fromCache: Boolean(res.fromCache),
      failoverUsed: Boolean(res.failoverUsed),
      provider: 'Crossref + OpenAlex',
      registeredWork: null
    };
  }

  const best = (res.candidates || [res.work]).find((cand) => {
    const tScore = computeTitleTokenOverlap(parsedRef.openingTitle || plain, cand.title);
    const regLead = (cand.authors?.[0]?.family || cand.authors?.[0]?.literal || '').toLowerCase();
    const authorOk = !regLead || plain.toLowerCase().includes(regLead);
    return tScore >= 0.55 && authorOk;
  });

  if (best) {
    return {
      index: parsedRef.index,
      citedRaw: parsedRef.raw,
      status: 'verified',
      fromCache: Boolean(res.fromCache),
      failoverUsed: Boolean(res.failoverUsed),
      provider: best.provider,
      registeredWork: best,
      formattedRegistered: formatCitationItem(best)
    };
  }

  return {
    index: parsedRef.index,
    citedRaw: parsedRef.raw,
    status: 'not_indexed',
    fromCache: Boolean(res.fromCache),
    failoverUsed: Boolean(res.failoverUsed),
    provider: 'Crossref + OpenAlex',
    registeredWork: null
  };
}

/**
 * Verifies a batch of up to 50 bibliography lines with live progress & cache hit callbacks.
 */
export async function verifyReferenceBatch(rawRefsOrArray, options = {}) {
  const lines = Array.isArray(rawRefsOrArray)
    ? rawRefsOrArray
    : mergeWrappedBibliographyLines(String(rawRefsOrArray ?? ''));
  const totalDetected = lines.length;
  const cappedText = lines.slice(0, LIMITS.maxApiBatch).join('\n\n');
  const parsedRefs = parseBibliographyEntries(cappedText, options.style || 'apa7');

  const results = new Array(parsedRefs.length);
  let completed = 0;
  let cacheHits = 0;
  let sawRateLimit = false;

  await Promise.all(
    parsedRefs.map(async (ref, idx) => {
      const rowResult = await verifySingleReference(ref, options);
      results[idx] = rowResult;
      completed++;
      if (rowResult.fromCache) cacheHits++;
      if (rowResult.rateLimited || rowResult.status === 'unavailable') sawRateLimit = true;
      if (typeof options.onProgress === 'function') {
        options.onProgress({
          completed,
          total: parsedRefs.length,
          cacheHits,
          sawRateLimit,
          latestRow: rowResult
        });
      }
    })
  );

  return {
    results,
    totalDetected,
    checkedCount: parsedRefs.length,
    wasCapped: totalDetected > LIMITS.maxApiBatch,
    cacheHits,
    sawRateLimit
  };
}
