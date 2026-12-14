// Run with Playwright installed locally. All pages and responses are synthetic.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, firefox } = require('playwright');
const script = path.join(__dirname, 'adgh-provenance.user.js');
const host = 'adguard.example.org';
const base = 'https://aerya.github.io/AdGuardFilters-pour-iOS/';
const shell = '<title>AdGuard Home</title><link rel="icon" href="assets/favicon.svg"><script src="main.abc.js"></script>';
const modern = `<div><div data-testid="query-log-request-cell"><div><span title="${host}">${host}</span></div></div></div><div><span>Blocked</span></div>`;
const legacy = `<div class="logs__row logs__row--red"><div class="logs__cell--domain"><span title="${host}">${host}</span></div><div class="logs__cell--response">Bloqué</div></div>`;
const badge = 'span.agh-index-source';
const tip = 'div.agh-index-source';

async function run(engine, executablePath) {
  const browser = await engine.launch({ executablePath });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let html;
    await page.route('**/*', route => route.request().isNavigationRequest() ?
      route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
    async function setup(mode, body, options = {}) {
      await page.mouse.move(900, 600);
      html = '<!doctype html>' + (options.other ? '<title>AdGuard Home</title>' : shell) +
        '<body><div id="root">' + body + '</div></body>';
      await page.goto('about:blank');
      await page.goto(options.url || 'https://adguard.example.org/dns/#logs');
      await page.evaluate(({ mode, options, host, base }) => {
        window.calls = [];
        window.menus = [];
        window.GM_getValue = (k, v) => ({ mode, language: 'en', ...options })[k] ?? v;
        window.GM_registerMenuCommand = label => menus.push(label);
        window.GM_xmlhttpRequest = req => {
          calls.push([req.url, req.method, req.anonymous, !!req.data, !!req.headers]);
          if (options.offline) return req.onerror();
          if (options.fail && req.url !== base + 'index.json') return req.onload({status: 404});
          const data = req.url === base + 'index.json' ?
            { schema: 1, hash: 'fnv1a32', num_shards: 8, sources: [
              {id: 4, name: 'Alpha'}, {id: 2, name: 'Beta'},
              {id: 7, name: 'Custom', url: 'custom_rules.txt'}] } :
            options.empty ? {} : { [host]: [4, 2, 4], [host.split('.').slice(1).join('.')]: [7] };
          setTimeout(() => req.onload({status: 200, responseText: JSON.stringify(data)}), 20);
        };
        window.before = document.body.innerHTML;
      }, { mode, options, host, base });
      await page.addScriptTag({path: script});
    }
    const calls = () => page.evaluate(() => calls);
    const wait = (selector, text) => page.locator(selector).filter({hasText: text}).first().waitFor({timeout: 3000});
    await setup('both', modern, {other: true});
    assert.deepEqual(await calls(), []);
    assert.equal(await page.evaluate(() => menus.length), 0);
    assert.ok(await page.evaluate(() => before === document.body.innerHTML));
    await setup('badge', modern, {instances: ['https://adguard.example.org/other/']});
    assert.deepEqual(await calls(), []);
    await setup('tooltip', modern, {url: 'http://[2001:db8::10]:8080/#logs'});
    assert.deepEqual(await calls(), []);
    await page.locator('[title]').hover();
    await wait(tip, 'Alpha • Beta');
    assert.equal(await page.locator(badge).count(), 0);
    await setup('badge', legacy, {language: 'fr', url: 'http://192.0.2.10/#logs'});
    await wait(badge, 'Règles personnalisées');
    await page.locator('.logs__row').evaluate(e => e.classList.remove('logs__row--red'));
    await page.locator(badge).waitFor({state: 'detached'});
    await setup('both', modern.repeat(3));
    await wait(badge, 'Alpha • Beta');
    await page.locator('[title]').first().hover();
    await wait(tip, 'Custom rules');
    const requests = await calls();
    assert.deepEqual(requests.map(r => r[0]), ['index.json', 'shards/5.json', 'shards/1.json'].map(f => base + f));
    assert.ok(requests.every(([,method,anon,data,headers]) => method === 'GET' && anon && !data && !headers));
    assert.equal(await page.locator(badge).count(), 3);
    await page.evaluate(() => document.getElementById('root').lastChild.firstChild.textContent = 'Allowed');
    await page.waitForFunction(() => document.querySelectorAll('span.agh-index-source').length === 2);
    await page.evaluate(() => {
      location.hash = '#dashboard';
      document.getElementById('root').replaceChildren();
    });
    await page.locator(tip).waitFor({state: 'detached'});
    await page.evaluate(markup => {
      location.hash = '#logs';
      document.getElementById('root').innerHTML = markup;
    }, modern);
    await wait(badge, 'Alpha • Beta');
    assert.deepEqual(await calls(), requests);
    await setup('badge', modern, {offline: true});
    await wait(badge, 'Index unavailable');
    await setup('badge', modern, {empty: true});
    await wait(badge, 'No indexed source');
    await setup('badge', modern, {fail: true});
    await wait(badge, 'Index unavailable');
    await setup('badge', modern);
    await page.evaluate(() => document.querySelector('[title]').title = '192.0.2.10');
    await page.waitForTimeout(150);
    assert.equal(await page.locator(badge).count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine.name(), browser.version(), 'OK');
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium, process.env.CHROMIUM);
  await run(firefox, process.env.FIREFOX);
})();
