// ==UserScript==
// @name         AdGuard Home - Provenance des regles
// @namespace    https://github.com/Aerya/AdGuardFilters-pour-iOS
// @version      0.8.0
// @description  Affiche les listes sources des domaines bloques dans AdGuard Home 0.107.x et 1.0.x.
// @author       Aerya
// @match        http://192.168.0.64/*
// @match        https://192.168.0.64/*
// @include      /^https?:\/\/192\.168\.0\.64(:\d+)?\//
// @grant        GM_xmlhttpRequest
// @connect      aerya.github.io
// @run-at       document-idle
// @downloadURL  https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js
// @updateURL    https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js
// ==/UserScript==

(function () {
  'use strict';

  const CONFIG = {
    BASE_URL: 'https://aerya.github.io/AdGuardFilters-pour-iOS/',
    ROW_SELECTOR: '.logs__row, [data-testid="query-log-request-cell"]',
    RESPONSE_SELECTOR: '.logs__cell--response, [data-testid="query-log-request-cell"]',
    REQUEST_SELECTOR: '[data-testid="query-log-request-cell"]',
    MODE: 'tooltip', // 'tooltip' | 'badge' | 'both'
    MAX_CACHE: 4096,
    LABEL: 'sources',
    DEBUG: false,
  };

  const FNV_PRIME = 0x01000193;

  const STRICT_DOMAIN =
    /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

  function debug(...args) {
    if (CONFIG.DEBUG) {
      console.log('[provenance]', ...args);
    }
  }

  function fnv1a32(str) {
    const bytes = new TextEncoder().encode(str);
    let h = 0x811c9dc5;

    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, FNV_PRIME);
    }

    return h >>> 0;
  }

  // Requetes vers GitHub Pages

  function gmGetJson(url) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        timeout: 15000,
        anonymous: true,

        onload: (r) => {
          if (r.status >= 200 && r.status < 300) {
            try {
              resolve(JSON.parse(r.responseText));
            } catch (e) {
              reject(e);
            }
          } else if (r.status === 404) {
            resolve(null);
          } else {
            reject(new Error('HTTP ' + r.status + ' ' + url));
          }
        },

        onerror: () => {
          reject(new Error('Echec requete ' + url));
        },

        ontimeout: () => {
          reject(new Error('Timeout ' + url));
        },

        onabort: () => {
          reject(new Error('Requete annulee ' + url));
        },
      });
    });
  }

  // Gestion des caches

  let manifestPromise = null;

  const shardCache = new Map();
  const domainCache = new Map();
  const matchCache = new Map();
  const lookupPending = new Map();
  const matchPending = new Map();

  function cacheGet(cache, key) {
    if (!cache.has(key)) return undefined;

    const value = cache.get(key);

    cache.delete(key);
    cache.set(key, value);

    return value;
  }

  function cacheSet(cache, key, value) {
    cache.delete(key);
    cache.set(key, value);

    while (cache.size > CONFIG.MAX_CACHE) {
      cache.delete(cache.keys().next().value);
    }
  }

  function getManifest() {
    if (!manifestPromise) {
      manifestPromise = gmGetJson(
        CONFIG.BASE_URL + 'index.json'
      ).then((man) => {
        if (
          !man ||
          !Number.isInteger(man.num_shards) ||
          man.num_shards <= 0 ||
          (man.num_shards & (man.num_shards - 1)) !== 0 ||
          !Array.isArray(man.sources)
        ) {
          throw new Error('Manifeste invalide');
        }

        debug('manifeste', man);

        return man;
      }).catch((e) => {
        manifestPromise = null;
        throw e;
      });
    }

    return manifestPromise;
  }

  function getShard(index) {
    if (!shardCache.has(index)) {
      const promise = gmGetJson(
        CONFIG.BASE_URL + 'shards/' + index + '.json'
      ).catch((e) => {
        shardCache.delete(index);
        throw e;
      });

      shardCache.set(index, promise);
    }

    return shardCache.get(index);
  }

  // Recherche exacte d'un domaine

  async function lookupOne(domain) {
    const cached = cacheGet(domainCache, domain);

    if (cached !== undefined) {
      return cached;
    }

    if (lookupPending.has(domain)) {
      return lookupPending.get(domain);
    }

    const promise = (async () => {
      const man = await getManifest();

      const index =
        fnv1a32(domain) & (man.num_shards - 1);

      const shard = await getShard(index);
      const ids = shard && shard[domain];

      let names = null;

      if (Array.isArray(ids) && ids.length) {
        const byId = Object.create(null);

        for (const source of man.sources) {
          byId[source.id] = source.name;
        }

        names = ids.map(
          (id) => byId[id] || ('#' + id)
        );
      }

      cacheSet(domainCache, domain, names);

      return names;
    })();

    lookupPending.set(domain, promise);

    try {
      return await promise;
    } finally {
      lookupPending.delete(domain);
    }
  }

  // Recherche du domaine et de ses parents

  async function getMatches(domain) {
    const cached = cacheGet(matchCache, domain);

    if (cached !== undefined) {
      return cached;
    }

    if (matchPending.has(domain)) {
      return matchPending.get(domain);
    }

    const promise = (async () => {
      const labels = domain.split('.');
      const candidates = [];

      for (let i = 0; i < labels.length - 1; i++) {
        candidates.push(labels.slice(i).join('.'));
      }

      const results = await Promise.all(
        candidates.map(async (candidate) => {
          const names = await lookupOne(candidate);

          return {
            domain: candidate,
            names,
          };
        })
      );

      const matches = results.filter(
        (result) => result.names && result.names.length
      );

      cacheSet(matchCache, domain, matches);

      return matches;
    })();

    matchPending.set(domain, promise);

    try {
      return await promise;
    } finally {
      matchPending.delete(domain);
    }
  }

  // Formatage de la provenance

  function renderMatches(matches, queryDomain) {
    if (!matches || !matches.length) {
      return null;
    }

    if (
      matches.length === 1 &&
      matches[0].domain === queryDomain
    ) {
      return CONFIG.LABEL + ' : ' +
        matches[0].names.join(', ');
    }

    return CONFIG.LABEL + ' :\n' +
      matches.map((match) =>
        '· ' + match.domain + ' : ' +
        match.names.join(', ')
      ).join('\n');
  }

  // Extraction du domaine

  function normalizeDomain(value) {
    const domain = (value || '')
      .trim()
      .toLowerCase()
      .replace(/\.$/, '');

    return STRICT_DOMAIN.test(domain)
      ? domain
      : null;
  }

  function extractDomain(row) {

    // AdGuard Home 1.0.x

    const request = row.matches(CONFIG.REQUEST_SELECTOR)
      ? row
      : row.querySelector(CONFIG.REQUEST_SELECTOR);

    if (request) {
      for (const el of request.querySelectorAll('span[title]')) {
        const domain = normalizeDomain(
          el.getAttribute('title')
        );

        if (domain) return domain;
      }
    }

    // AdGuard Home 0.107.x

    for (const el of row.querySelectorAll('[title]')) {
      const domain = normalizeDomain(
        el.getAttribute('title')
      );

      if (domain) return domain;
    }

    // Fallback

    for (const el of row.querySelectorAll('*')) {
      if (
        el.children.length === 0 &&
        !el.closest('.provenance-badge')
      ) {
        const domain = normalizeDomain(el.textContent);

        if (domain) return domain;
      }
    }

    return null;
  }

  // Selection de la cellule a annoter

  function getTarget(row) {
    if (row.matches(CONFIG.REQUEST_SELECTOR)) {
      return row;
    }

    return row.querySelector(
      CONFIG.RESPONSE_SELECTOR
    ) || row;
  }

  // Tooltip personnalise

  let tipEl = null;
  let activeCell = null;

  function ensureTip() {
    if (!tipEl) {
      tipEl = document.createElement('div');

      tipEl.id = 'agh-provenance-tooltip';

      tipEl.style.cssText =
        'position:fixed;' +
        'z-index:2147483647;' +
        'pointer-events:none;' +
        'display:none;' +
        'max-width:420px;' +
        'padding:8px 11px;' +
        'border-radius:7px;' +
        'background:#1f2430;' +
        'color:#cfe0ff;' +
        'font-size:12px;' +
        'line-height:1.45;' +
        'white-space:pre-line;' +
        'overflow-wrap:anywhere;' +
        'box-shadow:0 4px 14px rgba(0,0,0,.45);';

      document.body.appendChild(tipEl);
    }

    return tipEl;
  }

  function hideTooltip() {
    activeCell = null;

    if (tipEl) {
      tipEl.style.display = 'none';
    }
  }

  function positionTooltip(x, y) {
    if (!tipEl) return;

    const margin = 10;

    const left = Math.max(
      margin,
      Math.min(
        x + 14,
        window.innerWidth - tipEl.offsetWidth - margin
      )
    );

    const top = Math.max(
      margin,
      Math.min(
        y + 16,
        window.innerHeight - tipEl.offsetHeight - margin
      )
    );

    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  }

  function tooltipTextForCell(cell) {
    const row = cell.closest(CONFIG.ROW_SELECTOR);

    if (!row) return null;

    const domain = extractDomain(row);

    if (!domain) return null;

    return renderMatches(
      matchCache.get(domain),
      domain
    );
  }

  function setupTooltip() {
    document.addEventListener('mouseover', (e) => {
      if (!(e.target instanceof Element)) return;

      const cell = e.target.closest(
        CONFIG.RESPONSE_SELECTOR
      );

      if (!cell) return;

      const text = tooltipTextForCell(cell);

      if (!text) {
        hideTooltip();
        return;
      }

      activeCell = cell;

      const tip = ensureTip();

      tip.textContent = text;
      tip.style.display = 'block';

      positionTooltip(e.clientX, e.clientY);
    });

    document.addEventListener('mousemove', (e) => {
      if (
        activeCell &&
        !activeCell.isConnected
      ) {
        hideTooltip();
        return;
      }

      if (
        tipEl &&
        tipEl.style.display === 'block'
      ) {
        positionTooltip(e.clientX, e.clientY);
      }
    });

    document.addEventListener('mouseout', (e) => {
      if (!activeCell) return;

      if (
        !(e.relatedTarget instanceof Node) ||
        !activeCell.contains(e.relatedTarget)
      ) {
        hideTooltip();
      }
    });

    document.addEventListener(
      'scroll',
      hideTooltip,
      true
    );

    window.addEventListener(
      'blur',
      hideTooltip
    );

    window.addEventListener(
      'hashchange',
      hideTooltip
    );
  }

  // Badge de provenance

  function makeBadge(text) {
    const span = document.createElement('span');

    span.className = 'provenance-badge';

    span.style.cssText =
      'display:block;' +
      'margin-top:3px;' +
      'padding:2px 6px;' +
      'border-radius:4px;' +
      'background:rgba(120,160,255,.18);' +
      'color:#9ec1ff;' +
      'font-size:11px;' +
      'font-weight:500;' +
      'line-height:1.4;' +
      'white-space:pre-line;' +
      'overflow-wrap:anywhere;';

    span.textContent = text;

    return span;
  }

  // Gestion des lignes et du recyclage React

  const rowStates = new WeakMap();

  function clearAnnotation(target) {
    if (!target) return;

    target.querySelectorAll(
      '.provenance-badge'
    ).forEach((el) => el.remove());

    if (target.dataset.provenanceCursor === '1') {
      target.style.cursor = '';
      delete target.dataset.provenanceCursor;
    }

    if (activeCell === target) {
      hideTooltip();
    }
  }

  function applyAnnotation(target, text) {
    if (!text || !target.isConnected) return;

    if (
      CONFIG.MODE === 'tooltip' ||
      CONFIG.MODE === 'both'
    ) {
      target.style.cursor = 'help';
      target.dataset.provenanceCursor = '1';
    }

    if (
      CONFIG.MODE === 'badge' ||
      CONFIG.MODE === 'both'
    ) {
      const existing = target.querySelector(
        '.provenance-badge'
      );

      if (existing) {
        if (existing.textContent !== text) {
          existing.textContent = text;
        }
      } else {
        target.appendChild(makeBadge(text));
      }
    }
  }

  async function annotateRow(row) {
    const domain = extractDomain(row);
    const target = getTarget(row);

    const previous = rowStates.get(row);

    if (!domain) {
      if (previous) {
        clearAnnotation(previous.target);
        rowStates.delete(row);
      }
      return;
    }

    // La ligne n'a pas change.

    if (
      previous &&
      previous.domain === domain &&
      previous.target === target
    ) {
      if (previous.status === 'pending') {
        return;
      }

      if (previous.status === 'done') {
        if (previous.text) {
          applyAnnotation(target, previous.text);
        }
        return;
      }

      if (
        previous.status === 'error' &&
        Date.now() < previous.retryAt
      ) {
        return;
      }
    }

    // Nettoyage d'une ligne recyclee.

    if (previous) {
      clearAnnotation(previous.target);
    }

    const state = {
      domain,
      target,
      status: 'pending',
      text: null,
    };

    rowStates.set(row, state);

    debug('domaine', domain);

    try {
      const matches = await getMatches(domain);

      // La ligne peut avoir change durant la requete.

      if (
        !row.isConnected ||
        !target.isConnected ||
        rowStates.get(row) !== state ||
        extractDomain(row) !== domain ||
        getTarget(row) !== target
      ) {
        return;
      }

      const text = renderMatches(matches, domain);

      state.status = 'done';
      state.text = text;

      if (text) {
        applyAnnotation(target, text);
      }

    } catch (e) {
      debug('erreur', domain, e);

      if (rowStates.get(row) === state) {
        state.status = 'error';
        state.retryAt = Date.now() + 10000;
      }
    }
  }

  // Detection du journal

  function isLogsPage() {
    return (
      location.hash.includes('logs') ||
      /\/logs(?:\/|$)/.test(location.pathname)
    );
  }

  function scanRows() {
    if (!isLogsPage()) {
      hideTooltip();
      return;
    }

    const rows = document.querySelectorAll(
      CONFIG.ROW_SELECTOR
    );

    debug('lignes trouvees', rows.length);

    rows.forEach(annotateRow);
  }

  // Limitation de la frequence des scans

  let pending = false;

  function scheduleScan() {
    if (pending) return;

    pending = true;

    const run = () => {
      pending = false;
      scanRows();
    };

    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(run, {
        timeout: 500,
      });
    } else {
      window.requestAnimationFrame(run);
    }
  }

  // Demarrage

  function start() {
    if (
      CONFIG.MODE === 'tooltip' ||
      CONFIG.MODE === 'both'
    ) {
      setupTooltip();
    }

    const observer = new MutationObserver(
      (mutations) => {
        const relevant = mutations.some((mutation) => {
          const node = mutation.target;

          if (!(node instanceof Element)) {
            return true;
          }

          return !node.closest(
            '#agh-provenance-tooltip, .provenance-badge'
          );
        });

        if (relevant) {
          scheduleScan();
        }
      }
    );

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['title', 'data-testid'],
    });

    window.addEventListener(
      'hashchange',
      scheduleScan
    );

    window.addEventListener(
      'popstate',
      scheduleScan
    );

    // Permet notamment de retenter les requetes en erreur.

    setInterval(() => {
      if (isLogsPage()) {
        scheduleScan();
      }
    }, 10000);

    scheduleScan();

    debug('version 0.8.0 demarree');
    debug('BASE_URL', CONFIG.BASE_URL);
  }

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      start
    );
  } else {
    start();
  }

})();