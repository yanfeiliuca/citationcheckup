/**
 * Made by Gemini · Antigravity ShipSolo Team (MOJIE · 07-frontend | CitationCheckup)
 * Shared Browser-Local Working Reference List (`cc_working_list_v1`, max 250 items),
 * Slide-Over Drawer Controller, and 1-Click Local Data Clear (`/cookies` + Global Drawer).
 */

import { LIMITS } from './limits.js';
import {
  formatCitationItem,
  alphabetizeCitations,
  renderCitationHtml,
  copyRichCitations
} from './citation-engine.js';
import { downloadDocx } from './docx-io.js';
import { exportItemsToBibtex } from './batch-engine.js';
import { clearMetadataCaches, getCacheStats } from './registry-verifier.js';

const listeners = new Set();

function defaultState() {
  return {
    activeStyle: 'apa7',
    items: [],
    updatedAt: Date.now()
  };
}

export function loadWorkingListState() {
  if (typeof localStorage === 'undefined') return defaultState();
  try {
    const raw = localStorage.getItem(LIMITS.storageKeys.workingList);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {
      activeStyle: parsed.activeStyle === 'mla9' ? 'mla9' : 'apa7',
      items: Array.isArray(parsed.items) ? parsed.items.slice(0, LIMITS.maxWorkingListItems) : [],
      updatedAt: parsed.updatedAt || Date.now()
    };
  } catch {
    return defaultState();
  }
}

export function saveWorkingListState(state) {
  const clean = {
    activeStyle: state.activeStyle === 'mla9' ? 'mla9' : 'apa7',
    items: Array.isArray(state.items) ? state.items.slice(0, LIMITS.maxWorkingListItems) : [],
    updatedAt: Date.now()
  };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LIMITS.storageKeys.workingList, JSON.stringify(clean));
    } catch {}
  }
  listeners.forEach((fn) => fn(clean));
  return clean;
}

export function subscribeWorkingList(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function addWorkingListItem(citationEntryOrItem) {
  const state = loadWorkingListState();
  if (state.items.length >= LIMITS.maxWorkingListItems) {
    return { ok: false, reason: 'CAP_REACHED', state };
  }

  let normalized;
  if (typeof citationEntryOrItem === 'string') {
    normalized = {
      id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      rawApa7: citationEntryOrItem,
      rawMla9: citationEntryOrItem,
      title: citationEntryOrItem.slice(0, 80)
    };
  } else if (citationEntryOrItem.rawApa7 || citationEntryOrItem.rawMla9) {
    normalized = {
      id: citationEntryOrItem.id || `wl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...citationEntryOrItem
    };
  } else {
    const formatted = citationEntryOrItem.formatted || formatCitationItem(citationEntryOrItem);
    normalized = {
      id: citationEntryOrItem.id || `wl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...citationEntryOrItem,
      rawApa7: formatted.apa7.reference,
      rawMla9: formatted.mla9.reference
    };
  }

  state.items.push(normalized);
  const saved = saveWorkingListState(state);
  return {
    ok: true,
    softCapWarning: saved.items.length >= LIMITS.softWorkingListItems,
    state: saved
  };
}

export function addWorkingListBatch(entriesOrItems) {
  const state = loadWorkingListState();
  let added = 0;
  for (const entry of entriesOrItems) {
    if (state.items.length >= LIMITS.maxWorkingListItems) break;
    if (typeof entry === 'string') {
      state.items.push({
        id: `wl-${Date.now()}-${added}-${Math.random().toString(36).slice(2, 6)}`,
        rawApa7: entry,
        rawMla9: entry,
        title: entry.slice(0, 80)
      });
    } else {
      const formatted = entry.formatted || formatCitationItem(entry);
      state.items.push({
        id: entry.id || `wl-${Date.now()}-${added}-${Math.random().toString(36).slice(2, 6)}`,
        ...entry,
        rawApa7: entry.rawApa7 || formatted.apa7.reference,
        rawMla9: entry.rawMla9 || formatted.mla9.reference
      });
    }
    added++;
  }
  const saved = saveWorkingListState(state);
  return {
    added,
    capped: added < entriesOrItems.length,
    state: saved
  };
}

export function removeWorkingListItem(id) {
  const state = loadWorkingListState();
  state.items = state.items.filter((it) => it.id !== id);
  return saveWorkingListState(state);
}

export function setWorkingListStyle(style) {
  const state = loadWorkingListState();
  state.activeStyle = style === 'mla9' ? 'mla9' : 'apa7';
  return saveWorkingListState(state);
}

export function getFormattedWorkingListEntries(state = loadWorkingListState()) {
  const key = state.activeStyle === 'mla9' ? 'rawMla9' : 'rawApa7';
  return state.items
    .map((item) => {
      if (item[key]) return item[key];
      const fmt = formatCitationItem(item);
      return fmt[state.activeStyle].reference;
    })
    .filter(Boolean);
}

export function alphabetizeWorkingList() {
  const state = loadWorkingListState();
  const key = state.activeStyle === 'mla9' ? 'rawMla9' : 'rawApa7';
  // Sort items using alphabetizeCitations order
  const decorated = state.items.map((item, idx) => {
    const str = item[key] || formatCitationItem(item)[state.activeStyle].reference;
    return { item, str, idx };
  });
  const sortedStrings = alphabetizeCitations(
    decorated.map((d) => d.str),
    state.activeStyle
  ).entries;

  const used = new Set();
  const reordered = [];
  for (const target of sortedStrings) {
    const found = decorated.find((d) => !used.has(d.idx) && (d.str === target || target.startsWith(d.str.slice(0, 24))));
    if (found) {
      used.add(found.idx);
      found.item[key] = target;
      reordered.push(found.item);
    }
  }
  decorated.forEach((d) => {
    if (!used.has(d.idx)) reordered.push(d.item);
  });
  state.items = reordered;
  return saveWorkingListState(state);
}

/**
 * Mandatory 1-Click Privacy Clear: removes `cc_working_list_v1`, `cc_meta_cache_v1`, and all `cc_lookup_cache_*` keys.
 */
export function clearAllLocalData() {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(LIMITS.storageKeys.workingList);
    } catch {}
  }
  clearMetadataCaches();
  const empty = defaultState();
  listeners.forEach((fn) => fn(empty));
  return empty;
}

export function showToast(message) {
  if (typeof document === 'undefined') return;
  const toast = document.getElementById('cc-global-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.hidden = true;
  }, 4500);
}

/**
 * Mounts the shared Working Reference List drawer & `/cookies` 1-click Local Storage Manager in the browser DOM.
 */
export function initWorkingListUi() {
  if (typeof document === 'undefined') return;

  const openBtn = document.getElementById('cc-open-drawer-btn');
  const closeBtn = document.getElementById('cc-close-drawer-btn');
  const drawer = document.getElementById('cc-working-drawer');
  const backdrop = document.getElementById('cc-drawer-backdrop');
  const pillCount = document.getElementById('cc-pill-count');
  const listContainer = document.getElementById('cc-drawer-items');
  const emptyBox = document.getElementById('cc-drawer-empty');
  const capNotice = document.getElementById('cc-drawer-cap-notice');
  const styleApaBtn = document.getElementById('cc-drawer-style-apa');
  const styleMlaBtn = document.getElementById('cc-drawer-style-mla');
  const exportDocxBtn = document.getElementById('cc-drawer-export-docx');
  const sortBtn = document.getElementById('cc-drawer-sort');
  const copyAllBtn = document.getElementById('cc-drawer-copy-all');
  const exportBibBtn = document.getElementById('cc-drawer-export-bib');

  function updateCookiesStorageCard(state) {
    const countEl = document.getElementById('cc-cookies-wl-count');
    const cacheEl = document.getElementById('cc-cookies-cache-count');
    if (countEl) countEl.textContent = `${state.items.length} / ${LIMITS.maxWorkingListItems} saved entries`;
    if (cacheEl) {
      const stats = getCacheStats();
      cacheEl.textContent = `${stats.localCount} 7-day metadata records · ${stats.sessionCount} tab-session records`;
    }
  }

  function renderDrawer(state) {
    if (pillCount) pillCount.textContent = String(state.items.length);
    updateCookiesStorageCard(state);

    if (styleApaBtn && styleMlaBtn) {
      const isApa = state.activeStyle === 'apa7';
      styleApaBtn.setAttribute('aria-pressed', isApa ? 'true' : 'false');
      styleMlaBtn.setAttribute('aria-pressed', isApa ? 'false' : 'true');
    }

    if (capNotice) {
      if (state.items.length >= LIMITS.maxWorkingListItems) {
        capNotice.hidden = false;
        capNotice.textContent =
          'Your browser Working List has reached its 250-citation local storage cap. Download your current list as a formatted .docx or BibTeX backup, then clear completed items to start a new paper.';
      } else if (state.items.length >= LIMITS.softWorkingListItems) {
        capNotice.hidden = false;
        capNotice.textContent = `Your browser Working List holds ${state.items.length} of 250 local slots. Export a .docx backup soon.`;
      } else {
        capNotice.hidden = true;
      }
    }

    if (!listContainer || !emptyBox) return;
    if (state.items.length === 0) {
      listContainer.hidden = true;
      listContainer.innerHTML = '';
      emptyBox.hidden = false;
      return;
    }

    emptyBox.hidden = true;
    listContainer.hidden = false;
    const key = state.activeStyle === 'mla9' ? 'rawMla9' : 'rawApa7';

    listContainer.innerHTML = state.items
      .map((item) => {
        const entryStr = item[key] || formatCitationItem(item)[state.activeStyle].reference;
        return `<div class="cc-drawer-item" data-wl-id="${item.id}">
          <div class="cc-hanging-entry" style="font-size:0.9rem;padding-left:1.75rem;text-indent:-1.75rem;">${renderCitationHtml(entryStr)}</div>
          <div class="cc-drawer-item-actions">
            <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-wl-copy="${item.id}">Copy</button>
            <button type="button" class="cc-btn cc-btn--secondary cc-btn--compact" data-wl-remove="${item.id}">Remove</button>
          </div>
        </div>`;
      })
      .join('');
  }

  function openDrawer() {
    if (!drawer || !backdrop) return;
    drawer.hidden = false;
    backdrop.hidden = false;
    closeBtn?.focus();
  }

  function closeDrawer() {
    if (!drawer || !backdrop) return;
    drawer.hidden = true;
    backdrop.hidden = true;
    openBtn?.focus();
  }

  openBtn?.addEventListener('click', openDrawer);
  closeBtn?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer && !drawer.hidden) closeDrawer();
  });

  styleApaBtn?.addEventListener('click', () => setWorkingListStyle('apa7'));
  styleMlaBtn?.addEventListener('click', () => setWorkingListStyle('mla9'));

  sortBtn?.addEventListener('click', () => {
    const next = alphabetizeWorkingList();
    showToast(`Sorted ${next.items.length} Working List entries A–Z (${next.activeStyle === 'mla9' ? 'MLA 9th' : 'APA 7th'}).`);
  });

  exportDocxBtn?.addEventListener('click', () => {
    const state = loadWorkingListState();
    const entries = getFormattedWorkingListEntries(state);
    if (entries.length === 0) {
      showToast('Your Working List is empty — add at least one citation first.');
      return;
    }
    downloadDocx(entries, { style: state.activeStyle });
    showToast(`Downloaded ${entries.length}-citation ${state.activeStyle === 'mla9' ? 'MLA 9 Works Cited' : 'APA 7 References'} .docx.`);
  });

  copyAllBtn?.addEventListener('click', async () => {
    const state = loadWorkingListState();
    const entries = getFormattedWorkingListEntries(state);
    if (entries.length === 0) {
      showToast('Your Working List is empty — add at least one citation first.');
      return;
    }
    await copyRichCitations(entries, state.activeStyle);
    showToast(`Copied ${entries.length} formatted entries with hanging indent and preserved italics.`);
  });

  exportBibBtn?.addEventListener('click', () => {
    const state = loadWorkingListState();
    if (state.items.length === 0) {
      showToast('Your Working List is empty — add at least one citation first.');
      return;
    }
    const bib = exportItemsToBibtex(state.items);
    const blob = new Blob([bib], { type: 'application/x-bibtex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'citationcheckup-working-list.bib';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast('Downloaded .bib backup of your Working Reference List.');
  });

  listContainer?.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('[data-wl-copy]');
    if (copyBtn) {
      const id = copyBtn.getAttribute('data-wl-copy');
      const state = loadWorkingListState();
      const found = state.items.find((it) => it.id === id);
      if (found) {
        const key = state.activeStyle === 'mla9' ? 'rawMla9' : 'rawApa7';
        await copyRichCitations([found[key] || formatCitationItem(found)[state.activeStyle].reference], state.activeStyle);
        showToast('Copied citation with preserved italics.');
      }
      return;
    }
    const rmBtn = e.target.closest('[data-wl-remove]');
    if (rmBtn) {
      removeWorkingListItem(rmBtn.getAttribute('data-wl-remove'));
    }
  });

  // Bind ALL 1-click clear buttons (both inside Working List drawer AND on `/cookies` page!)
  document.querySelectorAll('[data-clear-local-storage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearAllLocalData();
      const confirmMsg =
        'All locally saved citations and temporary lookup caches have been removed from this browser.';
      showToast(confirmMsg);
      const inlineStatus = document.getElementById('cc-cookies-clear-status');
      if (inlineStatus) {
        inlineStatus.hidden = false;
        inlineStatus.textContent = confirmMsg;
      }
    });
  });

  subscribeWorkingList(renderDrawer);
  renderDrawer(loadWorkingListState());
}
