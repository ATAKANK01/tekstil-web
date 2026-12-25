import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const staticRoot = path.join(root, 'dist');
const { chromium } = await import('playwright');

const mime = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.mp4':'video/mp4','.webm':'video/webm','.ico':'image/x-icon','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8' };
const pagesHeaders = await fs.readFile(path.join(staticRoot, '_headers'), 'utf8');
const securityHeaders = Object.fromEntries([...pagesHeaders.matchAll(/^\s{2}([A-Za-z][A-Za-z-]+):\s*(.+)$/gm)].map((match) => [match[1].toLowerCase(), match[2].trim()]));
const server = http.createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
  const relative = pathname.replace(/^\/+/, '') || 'index.html';
  const target = pathname === '/qa-axe.js' ? path.join(root, 'node_modules/axe-core/axe.min.js') : path.resolve(staticRoot, relative);
  if (pathname !== '/qa-axe.js' && target !== staticRoot && !target.startsWith(`${staticRoot}${path.sep}`)) { response.writeHead(403).end(); return; }
  try {
    const data = await fs.readFile(target);
    response.writeHead(200, { 'content-type': mime[path.extname(target).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', ...securityHeaders });
    if (request.method === 'HEAD') response.end(); else response.end(data);
  } catch {
    if (pathname === '/api/quote') { response.writeHead(503, { 'content-type':'application/json' }).end('{"ok":false}'); return; }
    try {
      const notFound = await fs.readFile(path.join(staticRoot, '404.html'));
      response.writeHead(404, { 'content-type':'text/html; charset=utf-8' }).end(notFound);
    } catch { response.writeHead(404).end('Not found'); }
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;
const pages = [
  ['home','/index.html'], ['certificates','/certificates.html'], ['certificates-en','/en/certificates.html'], ['privacy','/kvkk.html'],
  ['product-tr','/urunler/cordura.html'], ['product-en','/en/products/cordura.html'],
  ['home-en','/en/index.html'], ['not-found','/qa-unknown-route.html']
];
const viewports = [['360x740',360,740],['390x844',390,844],['768x1024',768,1024],['1024x768',1024,768],['1280x720',1280,720],['1366x768',1366,768],['1440x900',1440,900]];
const screenshots = [];
const failures = [];
const axeFindings = [];
const headerChecks = [];
const diagnostics = new Map();
let browser;
try {
  const launchOptions = { headless: true, args: ['--disable-gpu','--no-sandbox'] };
  const winChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (process.platform === 'win32' && fsSync.existsSync(winChrome)) launchOptions.executablePath = winChrome;
  browser = await chromium.launch(launchOptions);
  for (const [slug, pathname] of pages) {
    for (const [viewportLabel, width, height] of viewports) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      const pageErrors = [];
      let axeScanning = false;
      page.on('pageerror', (error) => pageErrors.push(`pageerror: ${error.message}`));
      page.on('console', (message) => {
        const text = message.text();
        const axeStyleViolation = axeScanning && /violates the following Content Security Policy directive 'style-src/i.test(text);
        if (message.type() === 'error' && !axeStyleViolation && !(slug === 'not-found' && /responded with a status of 404/i.test(text))) pageErrors.push(`console: ${text}`);
      });
      page.on('response', (response) => {
        const url = new URL(response.url());
        if (url.origin === base && response.status() >= 400 && !(slug === 'not-found' && response.status() === 404 && url.pathname === pathname)) {
          pageErrors.push(`HTTP ${response.status()}: ${url.pathname}`);
        }
      });
      const response = await page.goto(`${base}${pathname}`, { waitUntil: 'networkidle', timeout: 45000 });
      if (slug === 'not-found' ? response?.status() !== 404 : response?.status() !== 200) pageErrors.push(`Unexpected page status: ${response?.status()}`);
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(async () => {
        const images = [...document.images].filter((image) => image.getAttribute('src') || image.getAttribute('srcset'));
        images.forEach((image) => { image.loading = 'eager'; });
        await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
      });
      const layout = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
      if (layout.width > layout.viewport + 1) pageErrors.push(`Horizontal overflow: ${layout.width}px > ${layout.viewport}px`);
      const brokenImages = await page.locator('img').evaluateAll((images) => images.filter((image) => (image.currentSrc || image.getAttribute('src')) && image.complete && image.naturalWidth === 0).map((image) => image.currentSrc || image.src));
      for (const image of brokenImages) pageErrors.push(`Broken image: ${image}`);
      const outDir = path.join(root, 'qa-screenshots', slug);
      await fs.mkdir(outDir, { recursive: true });
      const out = path.join(outDir, `${viewportLabel}.png`);
      await page.screenshot({ path: out, fullPage: false, animations: 'disabled' });
      screenshots.push(path.relative(root, out).replaceAll('\\','/'));

      if (viewportLabel === '390x844' || viewportLabel === '1440x900') {
        try {
          await page.addScriptTag({ url: `${base}/qa-axe.js` });
          axeScanning = true;
          const axeResult = await page.evaluate(async () => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } }));
          axeScanning = false;
          for (const violation of axeResult.violations) axeFindings.push({ page: pathname, viewport: viewportLabel, id: violation.id, impact: violation.impact, help: violation.help, nodes: violation.nodes.map((node) => node.target.join(', ')) });
        } catch (error) { axeScanning = false; pageErrors.push(`axe-core scan failed: ${error.message}`); }
      }

      if (slug === 'home' && (viewportLabel === '360x740' || viewportLabel === '390x844')) {
        const iframeBeforeClick = await page.locator('.contact-map iframe').count();
        if (iframeBeforeClick !== 0) pageErrors.push('Map iframe loaded before visitor action.');
        await page.locator('[data-map-load]').click();
        if (await page.locator('.contact-map iframe').count() !== 1) pageErrors.push('Map did not load after button action.');
        await page.reload({ waitUntil: 'networkidle' });
        const menu = page.locator('.menu-toggle');
        if (await menu.isVisible()) {
          await menu.click();
          if (await menu.getAttribute('aria-expanded') !== 'true') pageErrors.push('Mobile menu did not open.');
          await page.keyboard.press('Escape');
          if (await menu.getAttribute('aria-expanded') !== 'false') pageErrors.push('Escape did not close the mobile menu.');
        }
        const modalTrigger = page.locator('.product-detail-trigger').first();
        if (await modalTrigger.count()) {
          await modalTrigger.click();
          if (!(await page.locator('.product-dialog').getAttribute('open')) && !(await page.locator('.product-dialog').evaluate((d) => d.open))) pageErrors.push('Product detail dialog did not open.');
          const productClose = page.locator('.product-dialog .dialog-close');
          if (!(await productClose.isVisible())) pageErrors.push('Product dialog close button is not visible.');
          const closeTop = await productClose.evaluate((button) => button.getBoundingClientRect().top);
          if (closeTop < 0 || closeTop > page.viewportSize().height - 44) pageErrors.push(`Product dialog close button is outside viewport (${closeTop}px).`);
          if (await page.evaluate(() => !!window.axe)) {
            const result = await page.evaluate(async () => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } }));
            for (const violation of result.violations) axeFindings.push({ page: pathname, viewport: viewportLabel, state: 'product-dialog', id: violation.id, impact: violation.impact, help: violation.help, nodes: violation.nodes.map((node) => node.target.join(', ')) });
          }
          await page.locator('[data-expand-product]').click();
          const imageClose = page.locator('.image-dialog .image-dialog-close');
          if (!(await imageClose.isVisible())) pageErrors.push('Image dialog close button is not visible.');
          const imageCloseTop = await imageClose.evaluate((button) => button.getBoundingClientRect().top);
          if (imageCloseTop < 0 || imageCloseTop > page.viewportSize().height - 44) pageErrors.push(`Image dialog close button is outside viewport (${imageCloseTop}px).`);
          await imageClose.click();
          if (!(await page.locator('[data-expand-product]').evaluate((button) => document.activeElement === button))) pageErrors.push('Image dialog did not restore focus to its opener.');
          await page.keyboard.press('Escape');
          await page.waitForTimeout(20);
          if (!(await modalTrigger.evaluate((button) => document.activeElement === button))) pageErrors.push('Product dialog did not restore focus to its opener.');
          if (await page.locator('body').evaluate((body) => body.classList.contains('dialog-open'))) pageErrors.push('Body scroll lock remained after dialogs closed.');
        }
      }
      if ((slug === 'certificates' || slug === 'certificates-en') && viewportLabel === '1440x900') {
        if (await page.locator('.cert-dialog').isVisible()) pageErrors.push('Certificate dialog is visible on initial page load.');
        if (await page.locator('.cert-dialog .dialog-close').count() !== 1) pageErrors.push('Certificate dialog must have exactly one close button.');
        await page.locator('[data-cert-open]').first().click();
        if (!(await page.locator('.cert-dialog').evaluate((dialog) => dialog.open))) pageErrors.push('Certificate dialog did not open.');
        const certClose = page.locator('.cert-dialog .dialog-close');
        if (!(await certClose.isVisible())) pageErrors.push('Certificate dialog close button is not visible.');
        const certCloseTop = await certClose.evaluate((button) => button.getBoundingClientRect().top);
        if (certCloseTop < 0 || certCloseTop > page.viewportSize().height - 44) pageErrors.push(`Certificate dialog close button is outside viewport (${certCloseTop}px).`);
        await page.keyboard.press('Escape');
        if (!(await page.locator('[data-cert-open]').first().evaluate((button) => document.activeElement === button))) pageErrors.push('Certificate dialog did not restore focus to its opener.');
      }
      if ((slug === 'home' || slug === 'home-en') && viewportLabel === '1440x900') {
        const consentVisible = await page.locator('[data-consent-banner]').isVisible().catch(() => false);
        if (consentVisible) pageErrors.push('Analytics consent prompt displayed without GA4 ID.');
        const formConsent = await page.locator('[name="privacy_acknowledged"]').count();
        if (formConsent !== 1) pageErrors.push('Privacy notice acknowledgement is missing.');
        if (await page.locator('.video-toggle').count() !== 1) pageErrors.push('Hero video toggle button is missing.');
      }
      if (pageErrors.length) failures.push(`${slug} @ ${viewportLabel}: ${[...new Set(pageErrors)].join(' | ')}`);
      diagnostics.set(`${slug} @ ${viewportLabel}`, [...new Set(pageErrors)]);
      await page.close();
    }
  }

  for (const width of [1280, 1366]) {
    const headerPage = await browser.newPage({ viewport: { width, height: 820 } });
    await headerPage.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
    const result = await headerPage.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewport: innerWidth,
      hamburger: getComputedStyle(document.querySelector('.menu-toggle')).display !== 'none',
      nav: getComputedStyle(document.querySelector('.main-nav')).display !== 'none'
      , heroColumns: getComputedStyle(document.querySelector('.hero-layout')).gridTemplateColumns.split(' ').length
    }));
    const expectedHamburger = width <= 1320;
    const errors = [];
    if (result.width > result.viewport + 1) errors.push(`overflow ${result.width}px`);
    if (result.heroColumns < 2) errors.push(`hero collapsed to one column at ${width}px`);
    if (result.hamburger !== expectedHamburger || result.nav !== !expectedHamburger) errors.push(`unexpected menu mode at ${width}px`);
    if (errors.length) failures.push(`header @ ${width}px: ${errors.join(', ')}`);
    headerChecks.push({ width, ...result, errors });
    await headerPage.close();
  }

  const formPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const configPath = path.join(staticRoot, 'public/site-config.js');
  let testConfig = await fs.readFile(configPath, 'utf8');
  testConfig = testConfig.replace("quoteApiEnabled: false", "quoteApiEnabled: true").replace("turnstileSiteKey: ''", "turnstileSiteKey: 'qa-site-key'");
  await formPage.route(`${base}/public/site-config.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: testConfig }));
  await formPage.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', (route) => route.fulfill({
    contentType: 'text/javascript', body: 'window.turnstile={render:(node,options)=>{setTimeout(()=>options.callback("qa-turnstile-token"),0);return 1;},reset:()=>{}};'
  }));
  let submittedFields = null;
  await formPage.route(`${base}/api/quote`, async (route) => {
    submittedFields = route.request().postDataJSON();
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, message: 'QA request received.' }) });
  });
  await formPage.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
  await formPage.locator('#quote-name').focus();
  await formPage.waitForFunction(() => window.emreTurnstileToken === 'qa-turnstile-token');
  await formPage.locator('#quote-name').fill('QA Contact');
  await formPage.locator('#quote-company').fill('QA Company');
  await formPage.locator('#quote-contact').fill('qa@example.test');
  await formPage.locator('#quote-product').selectOption('cordura');
  await formPage.locator('[name="privacy_acknowledged"]').check();
  await formPage.locator('[data-submit-quote]').click();
  await formPage.waitForFunction(() => document.querySelector('.form-status')?.dataset.state === 'success');
  try {
    assert.equal(submittedFields?.turnstileToken, 'qa-turnstile-token');
    assert.equal(submittedFields?.product, 'cordura');
    assert.equal(submittedFields?.name, 'QA Contact');
    assert.equal(await formPage.locator('.form-status').textContent(), 'QA request received.');
  } catch (error) { failures.push(`Quote form browser flow: ${error.message}`); }
  await formPage.close();
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}

const report = { base, pages: pages.length, viewports: viewports.length, screenshots, failures, axeFindings, headerChecks, diagnostics: Object.fromEntries(diagnostics) };
await fs.writeFile(path.join(root, 'qa-screenshots', 'report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(`Captured ${screenshots.length} screenshots under qa-screenshots/.`);
for (const failure of failures) console.error(failure);
for (const finding of axeFindings) if (['critical','serious'].includes(finding.impact)) console.error(`axe ${finding.impact}: ${finding.page} · ${finding.id} · ${finding.nodes.join('; ')}`);
if (failures.length || axeFindings.some((finding) => ['critical','serious'].includes(finding.impact))) process.exitCode = 1;
