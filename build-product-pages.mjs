import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = path.dirname(fileURLToPath(import.meta.url));
const products = JSON.parse(await fs.readFile(path.join(root, 'products.json'), 'utf8'));
const template = await fs.readFile(path.join(root, 'templates/product-page.html'), 'utf8');
const configContext = { window: {} };
runInNewContext(await fs.readFile(path.join(root, 'public/site-config.js'), 'utf8'), configContext);
const siteConfig = configContext.window.EMRE_SITE_CONFIG;
const base = siteConfig.siteUrl.replace(/\/+$/, '');
const RAW_KEYS = new Set(['PRODUCT_SCHEMA', 'BREADCRUMB_SCHEMA', 'ORGANIZATION_SCHEMA', 'BODY_ATTRS', 'RELATED_ITEMS']);
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const jsonLd = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

const variants = {
  tr: {
    locale: 'tr_TR', lang: 'tr', home: '../', certificates: '../certificates', privacy: '../kvkk',
    menu: 'Menüyü aç', nav: 'Ana menü', homeLabel: 'Ana sayfa', skip: 'İçeriğe geç', productsLabel: 'Ürünler', productionLabel: 'Üretim tesisi', aboutLabel: 'Hakkımızda', facilityAnchor: '#tesis', aboutAnchor: '#hakkimizda', certLabel: 'Sertifikalar', contact: 'İletişim', offer: 'Teklif al', contactAnchor: '#iletisim',
    language: 'Dil seçimi', quote: 'Teklif talep et', catalog: 'Ürün kataloğunu indir', specLabel: 'TEKNİK BİLGİLER', specTitle: 'Ürün özellikleri',
    loading: 'Ürün teknik föyü ve numune için teklif isteyin.', specNote: 'Teknik özellikler proje şartnamesine göre teyit edilir.',
    ctaEyebrow: 'PROJE TALEBİ', ctaTitle: 'Numune veya fiyat teklifi alın.', ctaText: 'Uygulama, miktar ve hedeflerinizi paylaşın; uygun teknik yapıyı birlikte değerlendirelim.',
    footer: 'EMRE TEKSTİL · TEKNİK TEKSTİL', address: siteConfig.address, email: siteConfig.email, legal: 'Yasal bağlantılar', privacyLabel: 'KVKK ve Gizlilik',
    imageDialog: 'Ürün görseli', close: 'Görseli kapat', whatsapp: 'WhatsApp ile hızlı teklif alın', whatsappRegion: 'WhatsApp ile hızlı iletişim', consent: 'Analitik tercihleri', consentText: 'Site kullanımını anlamak için analiz çerezleri kullanmak ister misiniz?', decline: 'Reddet', accept: 'Kabul et',
    prefix: '../', productsUrl: '../products.json', homePage: '/', quotePage: '/?product={{KEY}}#teklif',
    breadcrumbAria: 'Sayfa konumu', relatedEyebrow: 'DİĞER ÜRÜN GRUPLARI', relatedTitle: 'İlgili çözümlerimiz', relatedOpen: 'Ürünü incele',
    bodyAttrs: 'data-products-url="../products.json" data-root-prefix="../" data-product-key="{{KEY}}"'
  },
  en: {
    locale: 'en_US', lang: 'en', home: '../../en/', certificates: '../../en/certificates', privacy: '../../en/privacy',
    menu: 'Open menu', nav: 'Main navigation', homeLabel: 'Home', skip: 'Skip to content', productsLabel: 'Products', productionLabel: 'Production', aboutLabel: 'About us', facilityAnchor: '#facility', aboutAnchor: '#about', certLabel: 'Certificates', contact: 'Contact', offer: 'Request a quote', contactAnchor: '#contact',
    language: 'Language selection', quote: 'Request a quote', catalog: 'Download product catalogue', specLabel: 'TECHNICAL INFORMATION', specTitle: 'Product specifications',
    loading: 'Request a quotation for the technical data sheet and sample.', specNote: 'Technical characteristics are confirmed against the project specification.',
    ctaEyebrow: 'PROJECT INQUIRY', ctaTitle: 'Request a sample or quotation.', ctaText: 'Share your application, quantity and targets so we can review the right technical construction together.',
    footer: 'EMRE TEKSTIL · TECHNICAL TEXTILES', address: siteConfig.address, email: siteConfig.email, legal: 'Legal links', privacyLabel: 'Privacy notice',
    imageDialog: 'Product image', close: 'Close image', whatsapp: 'Request a quick quote on WhatsApp', whatsappRegion: 'WhatsApp quick contact', consent: 'Analytics preferences', consentText: 'Would you like to allow analytics cookies to help us understand site usage?', decline: 'Decline', accept: 'Accept',
    prefix: '../../', productsUrl: '../../products.json', homePage: '/en/', quotePage: '/en/?product={{KEY}}#quote',
    breadcrumbAria: 'Breadcrumb', relatedEyebrow: 'MORE PRODUCT GROUPS', relatedTitle: 'Related solutions', relatedOpen: 'View product',
    bodyAttrs: 'data-products-url="../../products.json" data-root-prefix="../../" data-product-key="{{KEY}}"'
  }
};

function fill(templateText, values) {
  return templateText.replace(/{{([A-Z_]+)}}/g, (_, key) => {
    if (!(key in values) || values[key] == null) throw new Error(`Missing product template value: ${key}`);
    return RAW_KEYS.has(key) ? String(values[key]) : escapeHtml(values[key]);
  });
}

const productEntries = Object.entries(products);
for (const [entryIndex, [key, product]] of productEntries.entries()) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slugEn || '')) throw new Error(`Invalid English slug for product ${key}`);
  const trFile = `urunler/${product.slug}.html`;
  const previousEnFile = `en/products/${product.slug}.html`;
  const enFile = `en/products/${product.slugEn}.html`;
  if (previousEnFile !== enFile) await fs.rm(path.join(root, previousEnFile), { force: true });
  for (const language of ['tr', 'en']) {
    const variant = variants[language];
    const file = language === 'tr' ? trFile : enFile;
    const pagePath = language === 'en' ? `/en/products/${product.slugEn}` : `/urunler/${product.slug}`;
    const canonical = `${base}${pagePath}`;
    const title = language === 'tr' ? product.title : product.titleEn;
    const description = language === 'tr' ? product.summary : product.summaryEn;
    const note = language === 'tr' ? product.note : product.noteEn;
    const imageAbsolute = `${base}/${product.image}`;
    const trCanonical = `${base}/${trFile.replace(/\.html$/, '')}`;
    const enCanonical = `${base}/en/products/${product.slugEn}`;
    const productSchema = {
      '@context': 'https://schema.org', '@type': 'Product', name: title, description,
      image: imageAbsolute, category: language === 'tr' ? product.eyebrow : product.eyebrowEn,
      brand: { '@type': 'Brand', name: 'Emre Tekstil' }, url: canonical
    };
    const breadcrumbSchema = {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: language === 'tr' ? 'Ana sayfa' : 'Home', item: `${base}${variant.homePage}` },
        { '@type': 'ListItem', position: 2, name: language === 'tr' ? 'Ürün grupları' : 'Product groups', item: `${base}${variant.homePage}#${language === 'tr' ? 'urunler' : 'products'}` },
        { '@type': 'ListItem', position: 3, name: title, item: canonical }
      ]
    };
    const organizationSchema = {
      '@context': 'https://schema.org', '@type': ['Organization', 'LocalBusiness'],
      name: 'Emre Tekstil', url: `${base}/`, logo: `${base}/public/images/brand/emre-tekstil-logo-horizontal.png`,
      email: siteConfig.email, telephone: siteConfig.phoneE164,
      address: { '@type': 'PostalAddress', streetAddress: 'Cihangir Mah. Güvercin Cad. No: 4, İç Kapı: 75', addressLocality: 'Avcılar', addressRegion: 'İstanbul', ...(siteConfig.postalCode ? { postalCode: siteConfig.postalCode } : {}), addressCountry: 'TR' }
    };
    const relatedEntries = [1, 2, 3].map((offset) => productEntries[(entryIndex + offset) % productEntries.length]);
    const relatedItems = relatedEntries.map(([, item]) => {
      const itemTitle = escapeHtml(language === 'tr' ? item.title : item.titleEn);
      const itemEyebrow = escapeHtml(language === 'tr' ? item.eyebrow : item.eyebrowEn);
      const itemHref = language === 'en' ? `/en/products/${item.slugEn}` : `/urunler/${item.slug}`;
      const itemWebp = `/${item.image.replace(/\.(jpe?g|png)$/i, '.webp')}`;
      const itemImg = `/${item.image}`;
      return `<a class="related-card" href="${itemHref}"><div class="related-image"><picture class="responsive-picture"><source type="image/webp" srcset="${itemWebp}" /><img decoding="async" loading="lazy" src="${itemImg}" alt="${itemTitle}" width="${item.imageWidth || 1100}" height="${item.imageHeight || 1422}" /></picture></div><div class="related-copy"><span>${itemEyebrow}</span><h3>${itemTitle}</h3><b>${escapeHtml(variant.relatedOpen)} <span aria-hidden="true">↗</span></b></div></a>`;
    }).join('');
    const values = {
      LANG: variant.lang, LOCALE: variant.locale, DESCRIPTION: description, CANONICAL: canonical,
      TITLE: title, IMAGE: product.image, IMAGE_ABSOLUTE: imageAbsolute,
      IMAGE_ALT: `${language === 'tr' ? 'Emre Tekstil ürün görseli — ' : 'Emre Tekstil product image — '}${title}`,
      IMAGE_WEBP: product.image.replace(/\.(jpe?g|png)$/i, '.webp'),
      IMAGE_WIDTH: product.imageWidth || 1200, IMAGE_HEIGHT: product.imageHeight || 800,
      TR_CANONICAL: trCanonical, EN_CANONICAL: enCanonical,
      PRODUCT_SCHEMA: jsonLd(productSchema), BREADCRUMB_SCHEMA: jsonLd(breadcrumbSchema),
      ORGANIZATION_SCHEMA: jsonLd(organizationSchema),
      ROOT: variant.prefix, HOME: variant.home, CERTIFICATES: variant.certificates, PRIVACY: variant.privacy,
      MENU_LABEL: variant.menu, NAV_LABEL: variant.nav, HOME_LABEL: variant.homeLabel, PRODUCTS_LABEL: variant.productsLabel,
      PRODUCTION_LABEL: variant.productionLabel, ABOUT_LABEL: variant.aboutLabel, FACILITY_ANCHOR: variant.facilityAnchor, ABOUT_ANCHOR: variant.aboutAnchor,
      SKIP_LABEL: variant.skip,
      CERT_LABEL: variant.certLabel, CONTACT_LABEL: variant.contact, LANGUAGE_LABEL: variant.language,
      OFFER_LABEL: variant.offer, CONTACT_ANCHOR: variant.contactAnchor,
      QUOTE_LINK: variant.quotePage.replaceAll('{{KEY}}', key), QUOTE_LABEL: variant.quote, CATALOG_LABEL: variant.catalog,
      EYEBROW: language === 'tr' ? product.eyebrow : product.eyebrowEn,
      NOTE: [note, language === 'tr' ? product.trademarkNote : product.trademarkNoteEn].filter(Boolean).join(' '), SPEC_LABEL: variant.specLabel, SPEC_TITLE: variant.specTitle, SPEC_LOADING: variant.loading, SPEC_NOTE: variant.specNote,
      SPEC_TABLE_HIDDEN: Object.values(product.specs || {}).some((v) => String(v || '').trim() && !/^\[.*\]$/.test(String(v).trim())) ? '' : 'hidden',
      SPEC_COMPOSITION_LABEL: language === 'tr' ? 'Kompozisyon' : 'Composition', SPEC_WEIGHT_LABEL: language === 'tr' ? 'Gramaj aralığı' : 'Weight range',
      SPEC_WIDTH_LABEL: language === 'tr' ? 'En' : 'Width', SPEC_FINISH_LABEL: language === 'tr' ? 'Kaplama / laminasyon' : 'Coating / lamination',
      SPEC_COLORS_LABEL: language === 'tr' ? 'Renk seçenekleri' : 'Color options', SPEC_MINIMUMORDER_LABEL: language === 'tr' ? 'Minimum sipariş' : 'Minimum order',
      SPEC_LEADTIME_LABEL: language === 'tr' ? 'Termin süresi' : 'Lead time', SPEC_APPLICATION_LABEL: language === 'tr' ? 'Kullanım alanı' : 'Applications',
      ...Object.fromEntries(['composition','weight','width','finish','colors','minimumOrder','leadTime','application'].flatMap((field) => {
        const value = field === 'application' ? (language === 'tr' ? product.application : product.applicationEn) : product.specs?.[field];
        const normalized = String(value || '').trim();
        const visibleValue = normalized && !/^\[.*\]$/.test(normalized) ? normalized : '';
        return [[`SPEC_${field.toUpperCase()}`, visibleValue], [`SPEC_${field.toUpperCase()}_HIDDEN`, visibleValue ? '' : 'hidden']];
      })),
      CTA_EYEBROW: variant.ctaEyebrow, CTA_TITLE: variant.ctaTitle, CTA_TEXT: variant.ctaText, FOOTER_LABEL: variant.footer,
      ADDRESS: variant.address, LEGAL_LABEL: variant.legal, PRIVACY_LABEL: variant.privacyLabel, IMAGE_DIALOG_LABEL: variant.imageDialog,
      CLOSE_LABEL: variant.close, WHATSAPP_LABEL: variant.whatsapp, WHATSAPP_REGION_LABEL: variant.whatsappRegion, CONSENT_LABEL: variant.consent, CONSENT_TEXT: variant.consentText,
      DECLINE_LABEL: variant.decline, ACCEPT_LABEL: variant.accept,
      KEY: key, SLUG: product.slug, PRODUCTS_ANCHOR: language === 'tr' ? '#urunler' : '#products',
      BREADCRUMB_ARIA: variant.breadcrumbAria,
      RELATED_EYEBROW: variant.relatedEyebrow, RELATED_TITLE: variant.relatedTitle, RELATED_ITEMS: relatedItems,
      EMAIL: siteConfig.email, PHONE_DISPLAY: siteConfig.phoneDisplay, PHONE_LINK: siteConfig.phoneE164.replace(/[^+\d]/g, ''), WA_LINK: siteConfig.phoneE164.replace(/\D/g, ''),
      TR_PATH: language === 'tr' ? `./${product.slug}` : `../../urunler/${product.slug}`,
      EN_PATH: language === 'en' ? `./${product.slugEn}` : `../en/products/${product.slugEn}`,
      BODY_ATTRS: variant.bodyAttrs.replaceAll('{{KEY}}', key)
    };
    let html = fill(template, values);
    html = html.replace(/href="([^"#?]+)\.html([?#][^"]*)?"/g, (_, url, suffix = '') => `href="${url}${suffix}"`);
    const trSwitch = `href="${values.TR_PATH}" lang="tr"`;
    const enSwitch = `href="${values.EN_PATH}" lang="en"`;
    if (!html.includes(trSwitch) || !html.includes(enSwitch)) throw new Error(`Language switch markup missing in ${file}`);
    html = html.replace(trSwitch, `${trSwitch}${language === 'tr' ? ' aria-current="page"' : ''}`);
    html = html.replace(enSwitch, `${enSwitch}${language === 'en' ? ' aria-current="page"' : ''}`);
    const out = path.join(root, file);
    await fs.mkdir(path.dirname(out), { recursive: true });
    await fs.writeFile(out, html, 'utf8');
    if (!html.includes(`data-product-key="${key}"`)) throw new Error(`Generated page has no product key: ${file}`);
  }
}
let enIndex = await fs.readFile(path.join(root, 'en/index.html'), 'utf8');
for (const product of Object.values(products)) {
  const sourceImage = `../${product.image}`;
  const englishImageBase = `../public/images/products/${product.slugEn}`;
  const sourceImageBase = sourceImage.replace(/\.jpe?g$/i, '');
  enIndex = enIndex.replaceAll(`${englishImageBase}.webp`, `${sourceImageBase}.webp`).replaceAll(`${englishImageBase}.jpg`, `${sourceImageBase}.jpg`)
    .replaceAll(`${englishImageBase}-emre.webp`, `${sourceImageBase}.webp`).replaceAll(`${englishImageBase}-emre.jpg`, `${sourceImageBase}.jpg`);
  enIndex = enIndex.replaceAll(`href="products/${product.slug}"`, `href="products/${product.slugEn}"`)
    .replaceAll(`href="./products/${product.slug}"`, `href="./products/${product.slugEn}"`);
}
await fs.writeFile(path.join(root, 'en/index.html'), enIndex, 'utf8');
async function normalizePublicUrls(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    if (['node_modules','.git','dist','qa-screenshots','qa-screenshots-before'].includes(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) await normalizePublicUrls(absolute);
    else if (entry.name.endsWith('.html')) {
      let html = await fs.readFile(absolute, 'utf8');
      html = html.replaceAll('https://emretekstil.com/en/index.html', 'https://emretekstil.com/en/').replaceAll('https://emretekstil.com/en/index', 'https://emretekstil.com/en/')
        .replaceAll('https://emretekstil.com/index.html', 'https://emretekstil.com/').replaceAll('https://emretekstil.com/index', 'https://emretekstil.com/')
        .replace(/(https:\/\/emretekstil\.com[^"\s<>]*?)\.html(?=["\s<>])/g, '$1');
      await fs.writeFile(absolute, html, 'utf8');
    }
  }
}
await normalizePublicUrls(root);
for (const [key, stat] of Object.entries(siteConfig.proofStats || {})) {
  if (!stat?.year || !stat?.source) console.warn(`Proof statistic ${key} is hidden until source and year are verified.`);
}
console.log(`Generated ${Object.keys(products).length * 2} localized product pages.`);
