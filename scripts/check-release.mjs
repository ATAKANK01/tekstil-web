import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const errors = [];
const warnings = [];
const previewPaths = new Set();
const required = ['index.html','certificates.html','kvkk.html','404.html','styles.css','script.js','product-page.js','products.json','build-product-pages.mjs','templates/product-page.html','public/site-config.js','.well-known/security.txt','sitemap.xml','robots.txt','site.webmanifest','_headers','_redirects','functions/api/quote.js','functions/_middleware.js','en/index.html','en/certificates.html','en/privacy.html','en/404.html','dist/index.html','dist/certificates.html','dist/kvkk.html','dist/404.html','dist/site.webmanifest','dist/sitemap.xml','dist/_headers','dist/_redirects','dist/.well-known/security.txt'];
for (const name of required) try { await fs.access(path.join(root, name)); } catch { errors.push(`Eksik dosya: ${name}`); }

const scope = { window: {} };
try { runInNewContext(await fs.readFile(path.join(root, 'public/site-config.js'), 'utf8'), scope); }
catch (error) { errors.push(`site-config.js okunamadı: ${error.message}`); }
const config = scope.window.EMRE_SITE_CONFIG || {};
for (const [name, extension] of [['styles','css'],['script','js'],['product-page','js']]) {
  const assets = await fs.readdir(path.join(root, 'dist/assets')).catch(() => []);
  if (!assets.some((asset) => new RegExp(`^${name}\\.[a-f0-9]{12}\\.${extension}$`).test(asset))) errors.push(`Hashli asset eksik: dist/assets/${name}.[hash].${extension}`);
}
const headers = await fs.readFile(path.join(root,'_headers'),'utf8').catch(()=>'');
if (!/\/assets\/\*[\s\S]*?Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/i.test(headers)) errors.push('_headers içinde /assets/* immutable kuralı eksik.');
if (/\/'?unsafe-inline'?/.test(headers)) errors.push('CSP style-src içinde unsafe-inline kaldı.');
const robots = await fs.readFile(path.join(root,'robots.txt'),'utf8');
if (!/^Disallow:\s*\/api\//m.test(robots)) errors.push('robots.txt /api/ için Disallow içermiyor.');
if (!/^Expires:\s*\d{4}-\d\d-\d\dT/m.test(await fs.readFile(path.join(root,'.well-known/security.txt'),'utf8').catch(()=>''))) errors.push('security.txt Expires eksik.');
if (config.legalDraft === true) errors.push('legalDraft=true; yasal metin taslak durumunda.');
if (config.quoteApiEnabled !== true) errors.push('quoteApiEnabled=true yapılmalı ve Cloudflare Pages servis ayarları doğrulanmalı.');
for (const key of ['siteUrl','email','phoneDisplay','phoneE164','address','mapQuery','turnstileSiteKey','catalogPath']) {
  if (!String(config[key] || '').trim() || String(config[key]).includes('[')) errors.push(`site-config zorunlu alanı eksik: ${key}`);
}
for (const [key, value] of Object.entries(config.companyIdentity || {})) if (!String(value || '').trim()) errors.push(`Şirket kimlik alanı eksik: ${key}`);
for (const [key, value] of Object.entries(config.proofStats || {})) if (!value?.source || !value?.year) warnings.push(`Rakam kaynağı/yılı eksik: ${key}`);
const wrangler = await fs.readFile(path.join(root, 'wrangler.toml'), 'utf8').catch(() => '');
for (const key of ['id','preview_id']) {
  const value = wrangler.match(new RegExp(`^${key}\\s*=\\s*"([^"]+)"`, 'm'))?.[1] || '';
  if (!value || value.startsWith('REPLACE_')) errors.push(`Cloudflare KV ${key} eksik.`);
}

const htmlFiles = [];
async function routeExists(siteRoot, pathname) {
  const clean = decodeURIComponent(pathname.replace(/^\/+/, ''));
  const candidates = !clean ? ['index.html'] : clean.endsWith('/') ? [path.join(clean, 'index.html')] : [clean, `${clean}.html`, path.join(clean, 'index.html')];
  for (const candidate of candidates) try { if ((await fs.stat(path.join(siteRoot, candidate))).isFile()) return true; } catch { /* try next Pages route form */ }
  return false;
}
async function routeFile(siteRoot, pathname) {
  const clean = decodeURIComponent(pathname.replace(/^\/+/, ''));
  const candidates = !clean ? ['index.html'] : clean.endsWith('/') ? [path.join(clean, 'index.html')] : [clean, `${clean}.html`, path.join(clean, 'index.html')];
  for (const candidate of candidates) try { if ((await fs.stat(path.join(siteRoot, candidate))).isFile()) return path.join(siteRoot, candidate); } catch { /* try next route form */ }
  return null;
}
async function walk(dir) {
  for (const item of await fs.readdir(dir, { withFileTypes: true })) {
    if (['.git','node_modules','.wrangler','qa-screenshots','dist'].includes(item.name)) continue;
    const absolute = path.join(dir, item.name);
    if (item.isDirectory() && item.name !== 'templates') await walk(absolute);
    else if (item.name.endsWith('.html')) htmlFiles.push(absolute);
  }
}
await walk(root);
const distRoot = path.join(root, 'dist');
try { await walk(distRoot); } catch { errors.push('Cloudflare Pages build output (dist/) is missing. Run npm run build.'); }
for (const file of htmlFiles) {
  const html = await fs.readFile(file, 'utf8');
  const relative = path.relative(root, file).replaceAll('\\', '/');
  const siteRoot = file.startsWith(`${distRoot}${path.sep}`) ? distRoot : root;
  const publicHtml = html.replace(/<script\b[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, '');
  if (/\[[^\]]+\]/.test(publicHtml)) errors.push(`Köşeli parantezli yer tutucu: ${relative}`);
  const refs = [...html.matchAll(/\b(?:href|src|poster)="([^"#?]+)(?:[?#][^"]*)?"/gi)].map((m) => m[1]);
  for (const [, srcset] of html.matchAll(/\bsrcset="([^"]+)"/gi)) {
    refs.push(...srcset.split(',').map((candidate) => candidate.trim().split(/\s+/)[0]).filter(Boolean));
  }
  for (const ref of refs) {
    if (/^(?:[a-z]+:|\/\/|#|data:)/i.test(ref) || ref === '#') continue;
    const absoluteTarget = ref.startsWith('/')
      ? path.join(siteRoot, decodeURIComponent(ref.replace(/^\/+/, '')))
      : path.resolve(path.dirname(file), decodeURIComponent(ref));
    try { await fs.access(absoluteTarget); }
    catch { if (!await routeExists(siteRoot, path.relative(siteRoot, absoluteTarget))) errors.push(`Kırık yerel bağlantı (${relative}): ${ref}`); }
  }
  for (const [, json] of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(json); } catch { errors.push(`Bozuk JSON-LD: ${relative}`); }
  }
  if (/<body\b[^>]*data-product-key=/i.test(html) && !/data-product-key="[^"]+"/.test(html)) errors.push(`data-product-key eksik: ${relative}`);
}
for (const file of ['kvkk.html', 'en/privacy.html']) {
  const source = await fs.readFile(path.join(root, file), 'utf8');
  const publicText = source.replace(/<([a-z][a-z0-9]*)\b[^>]*data-legal-draft[^>]*>[\s\S]*?<\/\1>/gi, '');
  if (/\b(?:burada belirtin|hukuk danışmanı|danışman tarafından|doğrulanmalıdır|tamamlayın|TODO|specify here|legal counsel|counsel should|should be verified|confirm before publication)\b/i.test(publicText)) errors.push(`Yayımlanabilir hukuk metninde taslak yönergesi var: ${file}`);
}

const products = JSON.parse(await fs.readFile(path.join(root, 'products.json'), 'utf8'));
for (const [key, product] of Object.entries(products)) {
  for (const [field, value] of Object.entries(product.specs || {})) if (/\[[^\]]+\]/.test(String(value))) errors.push(`Ürün teknik değeri doldurulmamış: ${key}.${field}`);
}
for (const product of Object.values(products)) for (const page of [`urunler/${product.slug}.html`,`en/products/${product.slugEn}.html`]) {
  try {
    const html = await fs.readFile(path.join(root, page), 'utf8');
    if (!/data-product-key="[^"]+"/.test(html)) errors.push(`Ürün anahtarı yok: ${page}`);
  } catch { errors.push(`Ürün sayfası eksik: ${page}`); }
}
for (const siteRoot of [root, distRoot]) {
  const pagePaths = ['index.html','certificates.html','kvkk.html','en/index.html','en/certificates.html','en/privacy.html', ...Object.values(products).flatMap((p) => [`urunler/${p.slug}.html`,`en/products/${p.slugEn}.html`])];
  for (const relativePath of pagePaths) {
    const file = path.join(siteRoot, relativePath);
    const html = await fs.readFile(file, 'utf8').catch(() => '');
    if (!html) { errors.push(`Dil/SEO sayfası eksik: ${path.relative(root,file)}`); continue; }
    const canonical = html.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1];
    const expectedPath = relativePath === 'index.html' ? '/' : relativePath === 'en/index.html' ? '/en/' : `/${relativePath.replace(/\.html$/, '')}`;
    if (!canonical || new URL(canonical).pathname !== expectedPath) errors.push(`Self-canonical tutarsız: ${path.relative(root,file)} (beklenen ${expectedPath})`);
    if (canonical) previewPaths.add(new URL(canonical).pathname);
    if (canonical && /\.html(?:$|[?#])|\/index(?:$|[?#])/.test(new URL(canonical).pathname)) errors.push(`Canonical URL biçimi uzantısız değil: ${canonical}`);
    const alternates = Object.fromEntries([...html.matchAll(/<link\b[^>]*rel="alternate"[^>]*hreflang="([^"]+)"[^>]*href="([^"]+)"/gi)].map((m) => [m[1], m[2]]));
    for (const requiredLang of ['tr-TR','en','x-default']) if (!alternates[requiredLang]) errors.push(`Hreflang ${requiredLang} eksik: ${path.relative(root,file)}`);
    if (alternates['x-default'] && alternates['tr-TR'] && new URL(alternates['x-default']).pathname !== new URL(alternates['tr-TR']).pathname) errors.push(`x-default Türkçe varsayılanla eşleşmiyor: ${path.relative(root,file)}`);
    for (const [lang, url] of Object.entries(alternates)) {
      const pathname = new URL(url).pathname;
      previewPaths.add(pathname);
      if (/\.html(?:$|[?#])|\/index(?:$|[?#])/.test(pathname)) errors.push(`Hreflang URL biçimi uzantısız değil (${lang}): ${url}`);
      if (!await routeExists(siteRoot, pathname)) errors.push(`Hreflang hedefi yok: ${pathname}`);
      const documentLanguage = html.match(/<html\b[^>]*lang="([^"]+)"/i)?.[1]?.slice(0, 2);
      const isCrossLanguageAlternate = (documentLanguage === 'tr' && lang === 'en') || (documentLanguage === 'en' && lang === 'tr-TR');
      if (isCrossLanguageAlternate) {
        const targetFile = await routeFile(siteRoot, pathname);
        const targetHtml = targetFile ? await fs.readFile(targetFile, 'utf8') : '';
        const reciprocalLang = documentLanguage === 'tr' ? 'tr-TR' : 'en';
        const reciprocal = [...targetHtml.matchAll(/<link\b[^>]*rel="alternate"[^>]*hreflang="([^"]+)"[^>]*href="([^"]+)"/gi)].find((m) => m[1] === reciprocalLang)?.[2];
        if (!reciprocal || new URL(reciprocal).pathname !== new URL(canonical || 'https://invalid/').pathname) errors.push(`Hreflang karşılıklılığı bozuk: ${path.relative(root,file)} → ${pathname}`);
      }
    }
    const ogUrl = html.match(/<meta\b[^>]*property="og:url"[^>]*content="([^"]+)"/i)?.[1];
    if (ogUrl && new URL(ogUrl).pathname !== expectedPath) errors.push(`og:url canonical ile tutarsız: ${path.relative(root,file)}`);
  }
}
for (const languageFile of ['urunler/cordura.html','en/products/cordura.html']) {
  const html = await fs.readFile(path.join(root, languageFile), 'utf8').catch(() => '');
  const langLinks = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*lang="(tr|en)"/gi)];
  for (const [, href] of langLinks) {
    const target = path.resolve(path.dirname(path.join(root, languageFile)), href);
    if (!await routeExists(root, path.relative(root, target))) errors.push(`Ürün dil değiştirici hedefi yok (${languageFile}): ${href}`);
  }
  if (langLinks.length !== 2) errors.push(`Ürün dil değiştiricide TR/EN bağlantısı eksik: ${languageFile}`);
}
for (const file of ['index.html','en/index.html']) {
  const html = await fs.readFile(path.join(root,file),'utf8');
  const filters = [...html.matchAll(/data-filter="([^"]+)"/g)].map((m) => m[1]).filter((v) => v !== 'all');
  const cards = new Set([...html.matchAll(/data-category="([^"]+)"/g)].map((m) => m[1]));
  const options = new Set([...html.matchAll(/<option\b[^>]*value="([^"]+)"/g)].map((m) => m[1]));
  if (filters.length !== 14 || new Set(filters).size !== 14 || cards.size !== 14) errors.push(`Ürün filtresi/kart sayısı 14 değil: ${file}`);
  for (const value of filters) if (!cards.has(value) || !options.has(value)) errors.push(`Filtre-kart-form seçeneği eşleşmiyor (${file}): ${value}`);
  const group = html.match(/<div class="product-filters"[\s\S]*?<\/div>/)?.[0] || '';
  if (group.includes('data-filter-count')) errors.push(`Filtre sayacı filtre grubunun içinde: ${file}`);
}
for (const file of htmlFiles) {
  const html = await fs.readFile(file, 'utf8');
  const siteRoot = file.startsWith(`${distRoot}${path.sep}`) ? distRoot : root;
  for (const [, url] of html.matchAll(/hreflang="[^"]+" href="([^"]+)"/g)) {
    if (!await routeExists(siteRoot, new URL(url).pathname)) errors.push(`hreflang hedefi yok: ${new URL(url).pathname}`);
  }
}
for (const siteRoot of [root, distRoot]) {
  const sitemap = await fs.readFile(path.join(siteRoot, 'sitemap.xml'), 'utf8').catch(() => '');
  if (!sitemap) { errors.push(`Sitemap dosyası yok: ${path.relative(root, siteRoot) || '.'}`); continue; }
  for (const [, url] of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) {
    const pathname = new URL(url).pathname;
    previewPaths.add(pathname);
    if (/\.html(?:$|[?#])|\/index(?:$|[?#])/.test(pathname)) errors.push(`Sitemap URL biçimi uzantısız değil: ${pathname}`);
    if (!await routeExists(siteRoot, pathname)) errors.push(`Sitemap hedefi yok: ${pathname} (${path.relative(root, siteRoot) || '.'})`);
  }
}
if (process.env.PAGES_PREVIEW_URL) {
  const preview = process.env.PAGES_PREVIEW_URL.replace(/\/+$/, '');
  for (const pathname of previewPaths) {
    try {
      const response = await fetch(`${preview}${pathname}`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(10000) });
      if (response.status !== 200) errors.push(`Preview HEAD ${response.status} ${pathname} (3xx yönlendirme kabul edilmez).`);
    } catch (error) { errors.push(`Preview HEAD başarısız ${pathname}: ${error.message}`); }
  }
} else warnings.push('Cloudflare preview için yönlendirmesiz HEAD testi atlandı; PAGES_PREVIEW_URL ayarlayın.');
for (const file of ['certificates.html','en/certificates.html']) {
  const html = await fs.readFile(path.join(root, file), 'utf8');
  for (const card of html.matchAll(/<article\b[^>]*data-cert-card[^>]*>/g)) {
    const tag = card[0];
    const docNo = tag.match(/data-document-number="([^"]*)"/)?.[1] || '';
    const issuer = tag.match(/data-issuer="([^"]*)"/)?.[1] || '';
    const expiry = tag.match(/data-valid-until="([^"]*)"/)?.[1] || '';
    if (!docNo.trim()) errors.push(`Sertifika belge numarası eksik (${file}).`);
    if (!issuer.trim()) errors.push(`Sertifika veren kuruluş eksik (${file}).`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) errors.push(`Sertifika tarihi boş veya ISO biçiminde değil (${file}): ${expiry || 'boş'}`);
    else if (Date.parse(`${expiry}T23:59:59Z`) < Date.now()) errors.push(`Süresi geçmiş sertifika (${file}): ${expiry}`);
  }
}
const cordura = products.cordura;
if (cordura && !String(cordura.trademarkNote || '').trim()) errors.push('Cordura marka/lisans açıklaması ve kullanım durumu doğrulanmadı.');
for (const font of ['dm-sans-latin.woff2','dm-sans-latin-ext.woff2','manrope-latin.woff2','manrope-latin-ext.woff2']) {
  try { await fs.access(path.join(root, 'public/fonts', font)); } catch { errors.push(`Self-hosted font missing: ${font}`); }
}
if (warnings.length) console.warn(`Uyarılar:\n- ${warnings.join('\n- ')}`);
if (errors.length) {
  console.error(`YAYINA HAZIR DEĞİL (${errors.length} bulgu):\n- ${errors.join('\n- ')}`);
  process.exitCode = 1;
} else console.log('YAYINA HAZIR');
