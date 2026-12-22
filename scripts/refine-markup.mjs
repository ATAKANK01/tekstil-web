import fs from 'node:fs/promises';

for (const [file, replacements, language] of [
  ['index.html', [
    ['<a href="#faaliyetler">Faaliyet alanları</a>', ''],
    ['<a class="line-link" href="#faaliyetler">Faaliyet alanlarımız <span>↗</span></a>', '<a class="line-link" href="#urunler">Ürün gruplarımız <span>↗</span></a>'],
    ['<span>VİDEO</span>', '<span>ÜRETİM TESİSİ</span>'],
    ['<span>ÜRETİM TESİSİ</span><div></div><span>ÜRETİM TESİSİ</span>', '<span>ÜRETİM TESİSİ</span><div></div><span>İSTANBUL · TÜRKİYE</span>'],
    ['alt="Üretim tesisi videosu için hareketsiz poster görseli"', 'alt="Emre Tekstil üretim tesisinde kumaş makineleri"'],
    ['class="trust-label"><b>06</b>', 'class="trust-label"><b>04</b>'],
    ['class="section-index proof-index"><span>07</span>', 'class="section-index proof-index"><span>05</span>'],
    ['<div class="section-index"><span>08</span><i></i> TEKLİF TALEBİ</div>', '<div class="section-index"><span>06</span><i></i> TEKLİF TALEBİ</div>'],
    ['<div class="section-index"><span>09</span><i></i> İLETİŞİM</div>', '<div class="section-index"><span>07</span><i></i> İLETİŞİM</div>']
  ], 'tr'],
  ['en/index.html', [
    ['<a href="#industries">Industries</a>', ''],
    ['<a class="line-link" href="#industries">Our industries <span>↗</span></a>', '<a class="line-link" href="#products">Explore product groups <span>↗</span></a>'],
    ['alt="Static poster image for the production facility video"', 'alt="Fabric machinery at the Emre Tekstil production facility"'],
    ['<span>VIDEO</span>', '<span>PRODUCTION FACILITY</span>'],
    ['<span>PRODUCTION FACILITY</span></div></div>', '<span>ISTANBUL · TÜRKİYE</span></div></div>'],
    ['class="trust-label"><b>06</b>', 'class="trust-label"><b>04</b>'],
    ['class="section-index proof-index"><span>07</span>', 'class="section-index proof-index"><span>05</span>'],
    ['<div class="section-index"><span>08</span><i></i> REQUEST A QUOTE</div>', '<div class="section-index"><span>06</span><i></i> REQUEST A QUOTE</div>'],
    ['<div class="section-index"><span>09</span><i></i> CONTACT</div>', '<div class="section-index"><span>07</span><i></i> CONTACT</div>']
  ], 'en']
]) {
  let html = await fs.readFile(file, 'utf8');
  for (const [before, after] of replacements) {
    html = html.replaceAll(before, after);
  }
  const marquee = html.indexOf('<div class="product-marquee"');
  if (marquee >= 0) {
    const sectionEnd = html.indexOf('</section>', marquee);
    if (sectionEnd >= 0) html = `${html.slice(0, marquee)}${html.slice(sectionEnd)}`;
  }
  const activitiesStart = html.indexOf('<section class="activities section"');
  if (activitiesStart >= 0) {
    const activitiesEnd = html.indexOf('</section>', activitiesStart);
    if (activitiesEnd >= 0) html = `${html.slice(0, activitiesStart)}${html.slice(activitiesEnd + '</section>'.length)}`;
  }
  const hint = language === 'tr' ? 'Ürün sayfasını aç ↗' : 'Open product page ↗';
  html = html.replaceAll('</h3></div><button class="product-detail-trigger"', `</h3><span class="product-page-hint">${hint}</span></div><button class="product-detail-trigger"`);
  await fs.writeFile(file, html);
}

// Keep the primary WhatsApp icon markup identical on the legal page.
const home = await fs.readFile('index.html', 'utf8');
const kvkk = await fs.readFile('kvkk.html', 'utf8');
const whatsapp = home.match(/<a class="whatsapp-fab"[\s\S]*?<\/a>/)?.[0];
if (whatsapp) await fs.writeFile('kvkk.html', kvkk.replace(/<a class="whatsapp-fab"[\s\S]*?<\/a>/, whatsapp));

// All paths on both 404 pages resolve from the origin root at any depth.
await fs.writeFile('404.html', `<!doctype html>
<html lang="tr"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="theme-color" content="#142638" /><meta name="robots" content="noindex,follow" /><title>Sayfa bulunamadı | Emre Tekstil</title>
<link rel="stylesheet" href="/styles.css" /><link rel="icon" href="/public/images/brand/favicon.ico" sizes="any" /><link rel="icon" type="image/png" sizes="32x32" href="/public/images/brand/favicon-32.png" /><link rel="apple-touch-icon" href="/public/images/brand/apple-touch-icon.png" /><link rel="manifest" href="/site.webmanifest" /></head>
<body><header class="site-header"><div class="container header-inner"><a href="/index.html" class="brand" aria-label="Emre Tekstil ana sayfa"><img src="/public/images/brand/emre-tekstil-logo-horizontal.png" width="360" height="112" alt="Emre Tekstil" /></a><nav class="main-nav" aria-label="Ana menü"><a href="/index.html">Ana sayfa</a><a href="/index.html#urunler">Ürünler</a><a href="/certificates.html">Sertifikalar</a><a href="/index.html#iletisim" class="nav-contact">İletişim</a><a href="/index.html#teklif" class="nav-cta">Teklif al <span aria-hidden="true">↗</span></a><div class="language-switch"><a href="/404.html" lang="tr" aria-current="page">TR</a><span>|</span><a href="/en/404.html" lang="en">EN</a></div></nav></div></header>
<main class="not-found"><div class="container"><div class="eyebrow"><span></span> 404 · SAYFA BULUNAMADI</div><h1>Aradığınız sayfa<br /><em>burada değil.</em></h1><p>Bağlantı değişmiş veya sayfa kaldırılmış olabilir. Ürün gruplarına ya da ana sayfaya dönebilirsiniz.</p><div class="hero-actions"><a class="button button-light" href="/index.html">Ana sayfaya dön <span>↗</span></a><a class="button button-outline" href="/index.html#urunler">Ürünleri incele</a></div></div></main></body></html>\n`);

await fs.mkdir('en', { recursive: true });
await fs.writeFile('en/404.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="theme-color" content="#142638" /><meta name="robots" content="noindex,follow" /><title>Page not found | Emre Tekstil</title>
<link rel="stylesheet" href="/styles.css" /><link rel="icon" href="/public/images/brand/favicon.ico" sizes="any" /><link rel="icon" type="image/png" sizes="32x32" href="/public/images/brand/favicon-32.png" /><link rel="apple-touch-icon" href="/public/images/brand/apple-touch-icon.png" /><link rel="manifest" href="/site.webmanifest" /></head>
<body><header class="site-header"><div class="container header-inner"><a href="/en/index.html" class="brand" aria-label="Emre Tekstil home"><img src="/public/images/brand/emre-tekstil-logo-horizontal.png" width="360" height="112" alt="Emre Tekstil" /></a><nav class="main-nav" aria-label="Main navigation"><a href="/en/index.html">Home</a><a href="/en/index.html#products">Products</a><a href="/en/certificates.html">Certificates</a><a href="/en/index.html#contact">Contact</a><a href="/en/index.html#quote" class="nav-cta">Request a quote <span aria-hidden="true">↗</span></a><div class="language-switch"><a href="/404.html" lang="tr">TR</a><span aria-hidden="true">|</span><a href="/en/404.html" lang="en" aria-current="page">EN</a></div></nav></div></header>
<main class="not-found"><div class="container"><div class="eyebrow"><span></span> 404 · PAGE NOT FOUND</div><h1>The page you need<br /><em>isn’t here.</em></h1><p>The link may have changed or the page may have been removed. You can return to our product groups or home page.</p><div class="hero-actions"><a class="button button-light" href="/en/index.html">Back to home <span>↗</span></a><a class="button button-outline" href="/en/index.html#products">Explore products</a></div></div></main></body></html>\n`);

for (const [file, label] of [['404.html', 'Menüyü aç'], ['en/404.html', 'Open menu']]) {
  let page = await fs.readFile(file, 'utf8');
  page = page.replace('</a><nav class="main-nav"', `</a><button class="menu-toggle" type="button" aria-label="${label}" aria-expanded="false" aria-controls="main-navigation"><span></span><span></span></button><nav class="main-nav" id="main-navigation"`);
  page = page.replace('</main></body></html>', '</main><script src="/public/site-config.js" defer></script><script src="/script.js" defer></script></body></html>');
  await fs.writeFile(file, page);
}
