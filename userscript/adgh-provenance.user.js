// ==UserScript==
// @name         AdGuard Home - Provenance des regles
// @namespace    https://github.com/Aerya/AdGuardFilters-pour-iOS
// @version      0.9.0
// @description  Indique les sources indexées dans le journal AdGuard Home. Shows indexed sources in the query log.
// @author       Aerya
// @match        http://*/*
// @match        https://*/*
// @inject-into  content
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      aerya.github.io
// @run-at       document-idle
// @downloadURL  https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js
// @updateURL    https://raw.githubusercontent.com/Aerya/AdGuardFilters-pour-iOS/main/userscript/adgh-provenance.user.js
// ==/UserScript==

(() => {
  'use strict';

  // Static shell shared by both generations, before the SPA mounts.
  if (window.top !== window || document.title.trim() !== 'AdGuard Home') return;
  const root = document.querySelector('body > #root');
  if (!root || !document.querySelector('link[rel~="icon"][href*="assets/favicon."]') ||
      ![...document.scripts].some(s => /\/main(?:\.[\w-]+)*\.js$/.test(s.src.split('?')[0]))) return;

  const mode = GM_getValue('mode', 'tooltip');
  const lang = GM_getValue('language', 'auto');
  const fr = (lang === 'auto' ? navigator.language : lang).startsWith('fr');
  const t = (a, b) => fr ? a : b;
  const allowed = GM_getValue('instances', []);
  function choose(label, key, values, current) {
    GM_registerMenuCommand(label + ' · ' + current, () => {
      const answer = prompt(values.join(' / '), current);
      if (values.includes(answer)) {
        GM_setValue(key, answer);
        location.reload();
      }
    });
  }
  choose(t('Affichage', 'Display'), 'mode', ['tooltip', 'badge', 'both'], mode);
  choose(t('Langue', 'Language'), 'language', ['auto', 'fr', 'en'], lang);
  GM_registerMenuCommand(t('Instances autorisées', 'Allowed instances'), () => {
    const input = prompt(t('URL de base séparées par des virgules. Vide = toutes.',
      'Comma-separated base URLs. Empty = all.'), allowed.join(', '));
    if (input === null) return;
    try {
      const bases = input.trim() ? input.split(',').map(value => {
        const u = new URL(value.trim());
        if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash) throw Error();
        return u.origin + u.pathname.replace(/\/?$/, '/');
      }) : [];
      GM_setValue('instances', [...new Set(bases)]);
      location.reload();
    } catch {
      alert(t('Adresse invalide', 'Invalid URL'));
    }
  });
  const permitted = () => !allowed.length || allowed.some(base =>
    (location.origin + location.pathname.replace(/\/?$/, '/')).startsWith(base));
  if (!permitted()) return;

  const base = 'https://aerya.github.io/AdGuardFilters-pour-iOS/';
  function json(path) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET', url: base + path, anonymous: true, timeout: 15000,
        redirect: 'error',
        onerror: reject, onabort: reject, ontimeout: reject,
        onload(r) {
          if (r.status !== 200) return reject();
          try { resolve(JSON.parse(r.responseText)); } catch { reject(); }
        },
      });
    });
  }

  // Pending requests are shared even when the LRU is full. Limit concurrency.
  const queue = [];
  let active = 0;
  function pump() {
    while (active < 4 && queue.length) {
      active++;
      queue.shift()().finally(() => { active--; pump(); });
    }
  }
  function cache(limit, load) {
    const ready = new Map(), pending = new Map();
    return key => {
      if (pending.has(key)) return pending.get(key);
      const hit = ready.get(key);
      ready.delete(key);
      if (hit && hit.until > Date.now()) {
        ready.set(key, hit);
        return hit.value;
      }
      const result = load(key).then(value => {
        ready.set(key, { value, until: Date.now() + 3600000 });
        if (ready.size > limit) ready.delete(ready.keys().next().value);
        return value;
      }).finally(() => pending.delete(key));
      pending.set(key, result);
      return result;
    };
  }
  const manifest = cache(1, async () => {
    const m = await json('index.json');
    const n = m.num_shards;
    if (m.schema !== 1 || m.hash !== 'fnv1a32' || !Number.isInteger(n) ||
        n < 1 || n > 65536 || (n & (n - 1)) || !Array.isArray(m.sources)) throw Error();
    const names = new Map();
    for (const s of m.sources) {
      if (!Number.isInteger(s.id) || names.has(s.id) || typeof s.name !== 'string' || !s.name.trim()) throw Error();
      names.set(s.id, s.url === 'custom_rules.txt' ?
        t('Règles personnalisées', 'Custom rules') + ' (custom_rules.txt)' : s.name);
    }
    return { n, names, date: m.collected_at };
  });
  const shard = cache(64, key => new Promise((resolve, reject) => {
    const number = key.split(':', 1)[0];
    queue.push(() => json('shards/' + number + '.json').then(data => {
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
      resolve(data);
    }).catch(reject));
    pump();
  }));
  function bucket(domain, n) {
    let h = 0x811c9dc5;
    for (const byte of new TextEncoder().encode(domain)) h = Math.imul(h ^ byte, 0x01000193);
    return h & (n - 1);
  }
  const lookup = cache(1024, async domain => {
    const { n, names, date } = await manifest();
    const lines = [];
    // A parent record is only a hint. Never infer wildcard semantics.
    for (let host = domain; host.includes('.'); host = host.slice(host.indexOf('.') + 1)) {
      const data = await shard(bucket(host, n) + ':' + date);
      if (!Object.hasOwn(data, host)) continue;
      const ids = data[host];
      if (!Array.isArray(ids) || !ids.length || ids.some(id => !names.has(id))) throw Error();
      const label = host === domain ? t('Domaine', 'Domain') : 'Parent ' + host;
      lines.push(label + ' · ' + [...new Set(ids.map(id => names.get(id)))].join(' • '));
    }
    return lines.length ? [t('Sources indexées', 'Indexed sources'), ...lines].join('\n') :
      t('Aucune provenance indexée', 'No indexed source');
  });

  const cell = '[data-testid="query-log-request-cell"]';
  const selector = cell + ', .logs__row';
  function read(row) {
    const modern = row.matches(cell);
    const target = modern ? row.firstElementChild : row.querySelector('.logs__cell--response');
    const status = row.parentElement?.nextElementSibling?.querySelector('span')?.textContent.trim();
    if (!target || (modern ? !/^(blocked|bloqué)$/i.test(status) : !row.matches('.logs__row--red'))) return;
    const node = row.querySelector(modern ? 'span[title]' : '.logs__cell--domain [title]');
    const raw = node?.title.trim().replace(/\.$/, '');
    if (!raw || /[\s/@:#?%\\]/.test(raw)) return;
    try {
      const domain = new URL('https://' + raw).hostname;
      if (domain.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]+$/.test(domain))
        return { domain, target };
    } catch { /* Invalid IDN. */ }
  }

  const states = new Map();
  const badgeClass = 'agh-index-source';
  let tip, hovered;
  function hide() {
    tip?.remove();
    tip = hovered = null;
  }
  function paint(state) {
    const { target, text } = state;
    if (mode !== 'tooltip' && text) {
      if (!state.badge) {
        const badge = document.createElement('span');
        badge.className = badgeClass;
        badge.style.cssText = 'display:block;max-height:7em;overflow:auto;white-space:pre-line;overflow-wrap:anywhere;padding:4px 7px;' +
          'border-radius:5px;margin-top:4px;font:500 12px/1.45 system-ui;color:inherit;background:rgba(40,163,137,.16)';
        state.badge = badge;
      }
      if (state.badge.textContent !== text) state.badge.textContent = text;
      if (!target.contains(state.badge)) target.append(state.badge);
    }
    if (hovered === state && tip) {
      tip.textContent = text || t('Recherche…', 'Looking up…');
      const box = target.getBoundingClientRect();
      tip.style.left = Math.max(4, Math.min(box.left, innerWidth - tip.offsetWidth - 8)) + 'px';
      tip.style.top = Math.max(4, box.bottom + tip.offsetHeight + 8 < innerHeight ?
        box.bottom + 5 : box.top - tip.offsetHeight - 5) + 'px';
    }
  }
  async function load(row, state) {
    if (state.loading || Date.now() < state.until) return;
    state.loading = true;
    try {
      state.text = await lookup(state.domain);
      state.until = Date.now() + 3600000;
    } catch {
      state.text = t('Index indisponible', 'Index unavailable');
      state.until = Date.now() + 30000;
    } finally {
      state.loading = false;
    }
    if (states.get(row) === state && row.isConnected && read(row)?.domain === state.domain) paint(state);
  }
  function scan() {
    const rows = new Set(permitted() ? root.querySelectorAll(selector) : []);
    for (const [row, state] of states) {
      const now = rows.has(row) && read(row);
      if (now?.domain === state.domain && now.target === state.target) continue;
      if (hovered === state) hide();
      state.badge?.remove();
      states.delete(row);
    }
    for (const row of rows) {
      if (!states.has(row)) {
        const info = read(row);
        if (!info) continue;
        states.set(row, { ...info, until: 0 });
      }
      const state = states.get(row);
      if (mode !== 'tooltip') {
        if (state.badge && !state.badge.isConnected) paint(state);
        load(row, state);
      }
    }
  }
  if (mode !== 'badge') {
    root.addEventListener('mouseover', event => {
      const row = event.target.closest(selector);
      const state = states.get(row);
      if (!state || !state.target.contains(event.target) || hovered === state) return;
      hide();
      hovered = state;
      tip = document.createElement('div');
      tip.setAttribute('role', 'tooltip');
      tip.className = badgeClass;
      tip.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;white-space:pre-line;' +
        'font:500 13px/1.55 system-ui;max-width:min(560px,95vw);padding:10px 14px;border-radius:8px;' +
        'background:#14263a;color:white;overflow-wrap:anywhere;box-shadow:0 4px 16px #0003';
      document.body.append(tip);
      paint(state);
      load(row, state);
    });
    root.addEventListener('mouseout', e => {
      if (hovered && !hovered.target.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) hide();
    });
    window.addEventListener('blur', hide);
    window.addEventListener('scroll', hide, true);
  }
  let frame;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame = null; scan(); });
  }
  const observer = new MutationObserver(records => {
    for (const r of records) {
      const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!el || el.closest('.' + badgeClass)) continue;
      if (r.type === 'attributes' && r.attributeName === 'class' &&
          !el.matches('.logs__row') && !states.has(el)) continue;
      if (r.addedNodes.length && [...r.addedNodes].every(n => n.classList?.contains(badgeClass))) continue;
      if (states.size || el.closest(selector) || root.querySelector(selector)) {
        schedule();
        break;
      }
    }
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['title', 'data-testid', 'class'] });
  window.addEventListener('hashchange', schedule);
  window.addEventListener('popstate', schedule);
  scan();
})();
