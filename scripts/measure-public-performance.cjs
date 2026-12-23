// Compare local production builds using the same cold-browser conditions.
const {chromium} = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const [label, base, count = '10'] = process.argv.slice(2);
if (!label || !/^[a-z0-9-]+$/i.test(label) || !base ||
    !['localhost', '127.0.0.1'].includes(new URL(base).hostname) || !/^\d+$/.test(count) || Number(count) < 10) {
  throw new Error('Usage: node scripts/measure-public-performance.cjs label http://127.0.0.1:port 10');
}

const output = process.env.PERF_OUTPUT_DIR || path.join(os.tmpdir(), 'linket-performance');
const cases = [['/', 'desktop'], ['/features/courses', 'mobile'], ['/hc', 'mobile'], ['/hc', 'desktop']];

async function main() {
  fs.mkdirSync(output, {recursive: true});
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {}),
    headless: true, args: ['--disable-background-networking'],
  });
  const samples = [];
  try {
    for (let run = 0; run < Number(count); run++) for (const [route, device] of cases) {
      const context = await browser.newContext({
        viewport: device === 'mobile' ? {width: 390, height: 844} : {width: 1440, height: 900},
        deviceScaleFactor: 1, reducedMotion: 'reduce',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36',
      });
      await context.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin
        ? route.continue() : route.abort());
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      const network = [];
      await cdp.send('Network.enable');
      cdp.on('Network.requestWillBeSent', e => {
        try { network.push({id: e.requestId, path: new URL(e.request.url).pathname, priority: e.request.initialPriority, type: e.type}); } catch {}
      });
      cdp.on('Network.resourceChangedPriority', e => { const r = network.find(r => r.id === e.requestId); if (r) r.priority = e.newPriority; });
      cdp.on('Network.responseReceived', e => { const r = network.find(r => r.id === e.requestId); if (r && e.response.timing) r.responseMs = e.response.timing.receiveHeadersEnd; });
      await page.addInitScript(() => {
        window.__metrics = {lcp: 0, cls: 0, longTasks: 0};
        new PerformanceObserver(list => { for (const e of list.getEntries()) {
          window.__metrics.lcp = e.startTime;
          window.__metrics.lcpElement = e.element?.tagName || null;
        }}).observe({type: 'largest-contentful-paint', buffered: true});
        new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__metrics.cls += e.value; })
          .observe({type: 'layout-shift', buffered: true});
        new PerformanceObserver(list => { for (const e of list.getEntries()) window.__metrics.longTasks += e.duration; })
          .observe({type: 'longtask', buffered: true});
      });
      const response = await page.goto(base + route, {waitUntil: 'load'});
      if (response.status() !== 200) throw new Error(`HTTP ${response.status()} for ${route}`);
      await page.locator('h1').first().waitFor({state: 'visible'});
      await page.waitForTimeout(800);
      const metrics = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource');
        return {...window.__metrics, ttfb: nav.responseStart,
          jsBytes: resources.filter(r => r.initiatorType === 'script' || /\.js(?:\?|$)/.test(r.name)).reduce((n, r) => n + r.transferSize, 0),
          totalBytes: nav.transferSize + resources.reduce((n, r) => n + r.transferSize, 0), requests: resources.length + 1};
      });
      let interaction = null;
      const button = page.locator('header button[aria-expanded]:visible, header button:visible').first();
      if (await button.count()) {
        await button.evaluate(el => el.addEventListener('click', e => {
          const start = e.timeStamp;
          requestAnimationFrame(() => requestAnimationFrame(() => { window.__interaction = performance.now() - start; }));
        }, {once: true}));
        try {
          await button.click({timeout: 5000});
          await page.waitForFunction(() => typeof window.__interaction === 'number', null, {timeout: 5000});
          interaction = await page.evaluate(() => window.__interaction);
        } catch {}
      }
      samples.push({route, device, run, ...metrics, interaction, network});
      await context.close();
    }
  } finally { await browser.close(); }
  const summary = {};
  for (const [route, device] of cases) {
    const rows = samples.filter(r => r.route === route && r.device === device);
    summary[`${route} ${device}`] = Object.fromEntries(['lcp', 'ttfb', 'cls', 'jsBytes', 'totalBytes', 'requests', 'interaction', 'longTasks'].map(key => {
      const values = rows.map(r => r[key]).filter(v => v !== null).sort((a, b) => a - b);
      const median = values.length ? (values[Math.floor((values.length - 1) / 2)] + values[Math.ceil((values.length - 1) / 2)]) / 2 : null;
      return [key, {median, p75: values.length ? values[Math.ceil(values.length * .75) - 1] : null}];
    }));
  }
  fs.writeFileSync(path.join(output, `${label}-samples.json`), JSON.stringify(samples, null, 2));
  fs.writeFileSync(path.join(output, `${label}-summary.json`), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
