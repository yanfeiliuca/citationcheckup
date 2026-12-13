/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Single Source of Truth for Phase 1 Protective Client Guardrails & Polite API Throttling.
 */

export const LIMITS = Object.freeze({
  maxAuditWords: 20000,
  softAuditWords: 15000,
  maxAuditRefs: 200,
  softAuditRefs: 120,
  maxDocxBytes: 10485760, // 10 MB hard safety cap
  softDocxBytes: 5242880, // 5 MB soft notice
  maxApiBatch: 50,
  softApiBatch: 30,
  maxWorkingListItems: 250,
  softWorkingListItems: 200,
  doiConcurrency: 3,
  doiIntervalMs: 220,
  searchConcurrency: 2,
  searchIntervalMs: 380, // < 2.65 req/s (safely below Crossref 3 req/s search limit)
  apiTimeoutMs: 8000,
  manualFallbackMs: 3000,
  cacheTtlMs: 604800000, // 7 days in milliseconds
  tiktokMaxCaptionWords: 20,
  redditMaxTitleWords: 20,
  storageKeys: Object.freeze({
    workingList: 'cc_working_list_v1',
    metaCache: 'cc_meta_cache_v1',
    sessionCachePrefix: 'cc_lookup_cache_',
    sessionCache: 'cc_lookup_cache_v1'
  }),
  politeMailto: 'contact@citationcheckup.com',
  siteUrl: 'https://citationcheckup.com',
  brandName: 'CitationCheckup'
});

export function countWords(text) {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}
