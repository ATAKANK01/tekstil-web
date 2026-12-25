const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.main-nav');
const pageLanguage = document.documentElement.lang.startsWith('en') ? 'en' : 'tr';
const renumberSections = () => {
  let position = 0;
  document.querySelectorAll('.section-index > span').forEach((number) => {
    if (number.closest('[hidden]')) return;
    number.textContent = String(++position).padStart(2, '0');
  });
};
renumberSections();
new MutationObserver(renumberSections).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
const menuText = (open) => pageLanguage === 'en' ? (open ? 'Close menu' : 'Open menu') : (open ? 'Menüyü kapat' : 'Menüyü aç');

const dialogOpeners = new WeakMap();
const syncDialogScrollLock = () => window.setTimeout(() => {
  document.body.classList.toggle('dialog-open', [...document.querySelectorAll('dialog')].some((dialog) => dialog.open));
}, 0);
window.openAccessibleDialog = (dialog, opener = document.activeElement) => {
  if (!dialog || dialog.open) return;
  dialogOpeners.set(dialog, opener);
  document.body.classList.add('dialog-open');
  dialog.showModal();
};
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.addEventListener('close', () => {
    syncDialogScrollLock();
    const opener = dialogOpeners.get(dialog);
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  dialog.addEventListener('cancel', syncDialogScrollLock);
});

if (menuToggle && navigation) {
  menuToggle.addEventListener('click', () => {
    const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
    menuToggle.setAttribute('aria-expanded', String(!isOpen));
    menuToggle.setAttribute('aria-label', menuText(!isOpen));
    navigation.classList.toggle('open', !isOpen);
  });

  navigation.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      navigation.classList.remove('open');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', menuText(false));
    });
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.target.closest?.('dialog[open]')) return;
  if (navigation?.classList.contains('open')) {
    navigation.classList.remove('open');
    menuToggle?.setAttribute('aria-expanded', 'false');
    menuToggle?.setAttribute('aria-label', menuText(false));
    menuToggle?.focus();
  }
});

document.querySelectorAll('.year, #year').forEach((year) => {
  year.textContent = new Date().getFullYear();
});

/* Render only configured company facts, references and reporting metadata. */
const contentSettings = {
  foundedYear: pageLanguage === 'en' ? 'Founded' : 'Kuruluş yılı',
  annualCapacity: pageLanguage === 'en' ? 'Annual production capacity' : 'Yıllık kapasite',
  employeeCount: pageLanguage === 'en' ? 'Employees' : 'Çalışan sayısı',
  exportCountryCount: pageLanguage === 'en' ? 'Export countries' : 'İhracat ülkesi sayısı'
};
document.querySelectorAll('[data-site-fact]').forEach((node) => {
  const key = node.dataset.siteFact;
  const value = String(window.EMRE_SITE_CONFIG?.[key] || '').trim();
  const card = node.closest('article');
  if (!value) { if (card) card.hidden = true; return; }
  node.textContent = value;
  const label = card?.querySelector('[data-fact-label]');
  if (label && contentSettings[key]) label.textContent = contentSettings[key];
});
document.querySelectorAll('.company-facts').forEach((facts) => {
  facts.hidden = ![...facts.querySelectorAll('[data-site-fact]')].some((node) => String(window.EMRE_SITE_CONFIG?.[node.dataset.siteFact] || '').trim());
});
document.querySelectorAll('[data-company-story]').forEach((node) => {
  const story = String(window.EMRE_SITE_CONFIG?.companyStory || '').trim();
  node.textContent = story;
  node.hidden = !story;
});
document.querySelectorAll('[data-reporting-year]').forEach((node) => {
  const year = String(window.EMRE_SITE_CONFIG?.reportingYear || '').trim();
  node.textContent = year ? `(${year})` : '';
  node.hidden = !year;
});
document.querySelectorAll('[data-proof-stat]').forEach((card) => {
  const stats = window.EMRE_SITE_CONFIG?.proofStats || {};
  const stat = stats[card.dataset.proofStat];
  if (!stat?.year || !stat?.source || !stat?.value || !stat?.label) { card.hidden = true; return; }
  const value = card.querySelector('[data-proof-value]');
  const label = card.querySelector('[data-proof-label]');
  if (value) value.textContent = stat.value;
  const localizedLabel = typeof stat.label === 'string' ? stat.label : stat.label[pageLanguage] || stat.label.tr || '';
  if (label) label.textContent = `${localizedLabel} (${stat.year})`;
  card.title = `${localizedLabel} · ${stat.year} · ${stat.source}`;
  card.hidden = false;
});
document.querySelectorAll('.proof-band').forEach((band) => {
  band.hidden = ![...band.querySelectorAll('[data-proof-stat]')].some((card) => !card.hidden);
});
const logoSection = document.querySelector('[data-client-logos-section]');
const logoList = logoSection?.querySelector('[data-client-logos]');
const clientLogos = (Array.isArray(window.EMRE_SITE_CONFIG?.clientLogos) ? window.EMRE_SITE_CONFIG.clientLogos : [])
  .filter((logo) => logo?.name && logo?.src);
if (logoList) {
  logoSection.setAttribute('aria-label', pageLanguage === 'en' ? 'Approved client references' : 'İzin alınmış müşteri referansları');
  clientLogos.forEach((logo) => {
    const item = document.createElement('span');
    item.className = 'client-logo';
    const image = document.createElement('img');
    image.src = logo.src;
    image.alt = logo.name;
    image.loading = 'lazy';
    image.width = 180;
    image.height = 64;
    item.append(image);
    logoList.append(item);
  });
}
if (logoSection) logoSection.hidden = clientLogos.length === 0;
document.querySelectorAll('[data-legal-draft]').forEach((node) => {
  node.hidden = window.EMRE_SITE_CONFIG?.legalDraft !== true;
});

document.querySelectorAll('[data-map-load]').forEach((button) => {
  button.addEventListener('click', () => {
    const container = button.closest('[data-map-container]');
    if (!container) return;
    const query = String(window.EMRE_SITE_CONFIG?.mapQuery || '').trim();
    if (!query) return;
    const frame = document.createElement('iframe');
    frame.title = container.dataset.mapTitle || (pageLanguage === 'en' ? 'Google Maps location' : 'Google Haritalar konumu');
    frame.loading = 'lazy';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allowFullscreen = true;
    frame.src = `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
    container.querySelector('[data-map-placeholder]')?.replaceWith(frame);
    trackLeadEvent('map_load', {});
  });
});

document.querySelectorAll('[data-company-identity]').forEach((container) => {
  const identity = window.EMRE_SITE_CONFIG?.companyIdentity || {};
  const fields = pageLanguage === 'en'
    ? [['Registered company name', identity.legalName], ['MERSIS no.', identity.mersis], ['Tax office', identity.taxOffice], ['Tax no.', identity.taxNumber], ['Registered e-notification (KEP)', identity.kep]]
    : [['Ticari unvan', identity.legalName], ['MERSİS no.', identity.mersis], ['Vergi dairesi', identity.taxOffice], ['Vergi no.', identity.taxNumber], ['KEP adresi', identity.kep]];
  const populated = fields.filter(([, value]) => String(value || '').trim());
  if (!populated.length) { container.hidden = true; return; }
  const list = document.createElement('dl');
  list.className = 'company-identity-list';
  for (const [label, value] of populated) {
    const term = document.createElement('dt'); term.textContent = label;
    const detail = document.createElement('dd'); detail.textContent = value;
    list.append(term, detail);
  }
  container.replaceChildren(list);
  container.hidden = false;
});

/* Certificate metadata and keyboard-friendly document dialog. */
const certificateDialog = document.querySelector('.cert-dialog');
if (certificateDialog) {
  const certificateImage = certificateDialog.querySelector('img');
  const certificateWebp = certificateDialog.querySelector('source[type="image/webp"]');
  const certificateTitle = certificateDialog.querySelector('h2');
  const closeButton = certificateDialog.querySelector('.dialog-close');
  document.querySelectorAll('[data-cert-card]').forEach((card) => {
    const meta = card.querySelector('[data-cert-meta]');
    const metaFields = pageLanguage === 'en'
      ? [['Document no.', card.dataset.documentNumber], ['Issued by', card.dataset.issuer], ['Valid until', card.dataset.validUntil]]
      : [['Belge no', card.dataset.documentNumber], ['Veren kuruluş', card.dataset.issuer], ['Geçerlilik tarihi', card.dataset.validUntil]];
    const populated = metaFields.filter(([, value]) => value?.trim());
    if (meta && populated.length) {
      meta.replaceChildren(...populated.flatMap(([label, value]) => {
        const term = document.createElement('dt'); term.textContent = label;
        const detail = document.createElement('dd'); detail.textContent = value;
        return [term, detail];
      }));
      meta.hidden = false;
    }
    const pdf = card.querySelector('[data-cert-pdf]');
    if (pdf && card.dataset.pdf?.trim()) { pdf.href = card.dataset.pdf; pdf.hidden = false; }

    card.querySelector('[data-cert-open]')?.addEventListener('click', () => {
      const opener = card.querySelector('[data-cert-open]');
      certificateImage.src = card.dataset.cert;
      if (certificateWebp) certificateWebp.srcset = card.dataset.cert.replace(/\.(jpe?g|png)$/i, '.webp');
      certificateImage.alt = pageLanguage === 'en' ? `${card.dataset.title} certificate` : `${card.dataset.title} belgesi`;
      certificateTitle.textContent = card.dataset.title;
      window.openAccessibleDialog(certificateDialog, opener);
      closeButton?.focus({ preventScroll: true });
    });
  });

  closeButton?.addEventListener('click', () => certificateDialog.close());
  certificateDialog.addEventListener('click', (event) => {
    if (event.target === certificateDialog) certificateDialog.close();
  });
}

/* Product filters */
const productFilters = [...document.querySelectorAll('.product-filter')];
const productCards = [...document.querySelectorAll('.product-card')];

productFilters.forEach((filter) => {
  filter.addEventListener('click', () => {
    const selectedCategory = filter.dataset.filter;
    productFilters.forEach((button) => {
      const isActive = button === filter;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    productCards.forEach((card) => {
      card.hidden = selectedCategory !== 'all' && card.dataset.category !== selectedCategory;
    });
    const shown = productCards.filter((card) => !card.hidden).length;
    const count = document.querySelector('[data-filter-count]');
    if (count) count.textContent = pageLanguage === 'en' ? `${shown} product groups shown` : `${shown} ürün grubu gösteriliyor`;
    history.replaceState(null, '', selectedCategory === 'all' ? `${location.pathname}${location.search}` : `#filter-${encodeURIComponent(selectedCategory)}`);
  });
});
const initialFilter = decodeURIComponent(location.hash.match(/^#filter-(.+)$/)?.[1] || 'all');
productFilters.find((button) => button.dataset.filter === initialFilter)?.click();

document.addEventListener('click', (event) => {
  const navigation = document.querySelector('.main-nav.open');
  const toggle = document.querySelector('.menu-toggle[aria-expanded="true"]');
  if (navigation && !navigation.contains(event.target) && !toggle?.contains(event.target)) {
    navigation.classList.remove('open');
    toggle?.setAttribute('aria-expanded', 'false');
  }
});

const productsUrl = document.body.dataset.productsUrl || (pageLanguage === 'en' ? '../products.json' : 'products.json');
const siteConfig = window.EMRE_SITE_CONFIG || {};
const rootPrefix = document.body.dataset.rootPrefix || (pageLanguage === 'en' ? '../' : '');
document.querySelectorAll('[data-config-email]').forEach((link) => {
  if (siteConfig.email) link.href = `mailto:${siteConfig.email}`;
});
document.querySelectorAll('[data-catalog-link]').forEach((link) => {
  if (siteConfig.catalogPath && !siteConfig.catalogPath.includes('[')) {
    const catalogPath = siteConfig.catalogPath.replace(/^\/+/, '');
    link.href = `${rootPrefix}${catalogPath}`;
    link.hidden = false;
  } else {
    link.hidden = true;
  }
});
let productCatalog = {};
const productCatalogReady = document.querySelector('.product-dialog') ? fetch(productsUrl)
  .then((response) => {
    if (!response.ok) throw new Error(`Products data request failed: ${response.status}`);
    return response.json();
  })
  .then((catalog) => { productCatalog = catalog; return catalog; })
  .catch((error) => {
    console.error('Product data could not be loaded.', error);
    return {};
  }) : Promise.resolve({});

const specificationLabels = pageLanguage === 'en'
  ? {composition:'Composition',weight:'Weight range',width:'Width',finish:'Coating / lamination',colors:'Color options',minimumOrder:'Minimum order',leadTime:'Lead time',application:'Applications'}
  : {composition:'Kompozisyon',weight:'Gramaj aralığı',width:'En',finish:'Kaplama / laminasyon',colors:'Renk seçenekleri',minimumOrder:'Minimum sipariş',leadTime:'Termin süresi',application:'Kullanım alanı'};

const imageDialog = document.querySelector('.image-dialog');
function setResponsiveImage(image, source, alt = image?.alt || '') {
  if (!image || !source) return;
  image.src = source;
  image.alt = alt;
  const webp = image.closest('picture')?.querySelector('source[type="image/webp"]');
  if (webp) webp.srcset = source.replace(/\.(jpe?g|png)([?#].*)?$/i, '.webp$2');
}

/* Keep the floating WhatsApp request aligned with the current B2B context. */
const whatsappLinks = [...document.querySelectorAll('.whatsapp-fab, .topline-contact a[href^="https://wa.me/"]')];
let activeProductCategory = '';
function updateWhatsAppRequest() {
  if (!whatsappLinks.length) return;
  const form = document.querySelector('.quote-form');
  const productField = form?.querySelector('[name="product"]');
  const company = form?.querySelector('[name="company"]')?.value.trim();
  const activeOption = [...(productField?.options || [])].find((option) => option.value === activeProductCategory);
  const product = activeProductCategory
    ? activeOption?.textContent.trim() || activeProductCategory
    : productField?.value ? productField.selectedOptions[0]?.textContent.trim() : '';
  const quantity = form?.querySelector('[name="quantity"]')?.value.trim();
  const message = form?.querySelector('[name="message"]')?.value.trim().slice(0, 300);
  const english = pageLanguage === 'en';
  const lines = [english ? 'Hello Emre Tekstil, I would like to request a quick quotation.' : 'Merhaba Emre Tekstil, hızlı teklif talebim var.'];
  if (company) lines.push(`${english ? 'Company' : 'Firma'}: ${company}`);
  if (product && product !== (english ? 'Select a product group' : 'Ürün grubu seçin')) lines.push(`${english ? 'Product group' : 'Ürün grubu'}: ${product}`);
  if (quantity) lines.push(`${english ? 'Estimated quantity' : 'Tahmini miktar'}: ${quantity}`);
  if (message) lines.push(`${english ? 'Message' : 'Not'}: ${message}`);
  const phone = (siteConfig.phoneE164 || '+902126184576').replace(/\D/g, '');
  const href = `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
  whatsappLinks.forEach((link) => {
    link.href = href;
    link.setAttribute('aria-label', product
      ? (english ? `Request a quick quote for ${product} on WhatsApp` : `WhatsApp ile ${product} için hızlı teklif alın`)
      : (english ? 'Request a quick quote on WhatsApp' : 'WhatsApp ile hızlı teklif alın'));
  });
}
updateWhatsAppRequest();

const mobileLeadTargets = document.querySelectorAll('.quote-panel, .footer');
if (window.matchMedia('(max-width: 1320px)').matches && 'IntersectionObserver' in window) {
  const whatsappFab = document.querySelector('.whatsapp-fab');
  if (whatsappFab && mobileLeadTargets.length) {
    const visibleLeadTargets = new Set();
    const overlapObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visibleLeadTargets.add(entry.target);
        else visibleLeadTargets.delete(entry.target);
      });
      whatsappFab.classList.toggle('is-obscured', visibleLeadTargets.size > 0);
    }, { threshold: 0.02 });
    mobileLeadTargets.forEach((target) => overlapObserver.observe(target));
  }
}

/* Keep large video off mobile and reduced-data connections; the WebP poster remains visible. */
const heroVideo = document.querySelector('.hero-video');
if (heroVideo) {
  const videoSources = [...heroVideo.querySelectorAll('source[data-src]')];
  const videoToggle = document.querySelector('.video-toggle');
  const mobilePoster = document.querySelector('.hero-poster');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reduceData = navigator.connection?.saveData === true
    || window.matchMedia('(prefers-reduced-data: reduce)').matches;
  const smallScreen = window.matchMedia('(max-width: 760px)').matches;
  if (smallScreen || reduceData || reduceMotion) {
    heroVideo.pause();
    heroVideo.hidden = true;
    if (videoToggle) videoToggle.hidden = true;
    if (mobilePoster) mobilePoster.hidden = false;
  } else if (videoSources.length) {
    heroVideo.preload = 'metadata';
    videoSources.forEach((source) => { source.src = source.dataset.src; });
    heroVideo.load();
    videoToggle?.addEventListener('click', () => {
      const english = pageLanguage === 'en';
      if (heroVideo.paused) {
        heroVideo.play().catch(() => {});
        videoToggle.textContent = english ? 'Pause' : 'Duraklat';
        videoToggle.setAttribute('aria-label', english ? 'Pause video' : 'Videoyu duraklat');
        videoToggle.setAttribute('aria-pressed', 'false');
      } else {
        heroVideo.pause();
        videoToggle.textContent = english ? 'Play' : 'Oynat';
        videoToggle.setAttribute('aria-label', english ? 'Play video' : 'Videoyu oynat');
        videoToggle.setAttribute('aria-pressed', 'true');
      }
    });
    heroVideo.addEventListener('playing', () => {
      heroVideo.classList.add('is-ready');
      if (mobilePoster) mobilePoster.hidden = true;
    }, { once: true });
  }
}

/* Product detail and request flow */
function buildProductSpecs(product) {
  const fields = Object.entries(product.specs || {}).filter(([, value]) => {
    const normalized = String(value || '').trim();
    return normalized && !/^\[.*\]$/.test(normalized);
  });
  if (!fields.length) return null;
  const table = document.createElement('table');
  table.className = 'product-spec-table';
  const caption = document.createElement('caption');
  caption.textContent = pageLanguage === 'en' ? 'Technical information' : 'Teknik özellikler';
  table.append(caption);
  const body = document.createElement('tbody');
  const rows = { ...Object.fromEntries(fields), application: pageLanguage === 'en' ? product.applicationEn : product.application };
  Object.entries(rows).forEach(([key, value]) => {
    const row = document.createElement('tr');
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = specificationLabels[key] || key;
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(heading, cell);
    body.append(row);
  });
  table.append(body);
  return table;
}

const productDialog = document.querySelector('.product-dialog');
if (productDialog) {
  const detailImage = productDialog.querySelector('.product-dialog-visual img');
  const expandImageButton = productDialog.querySelector('[data-expand-product]');
  const detailTitle = productDialog.querySelector('#product-dialog-title');
  const detailSummary = productDialog.querySelector('#product-dialog-summary');
  const detailNote = productDialog.querySelector('.product-spec-note');
  const detailSpecs = productDialog.querySelector('.product-dialog-specs');
  const requestButton = productDialog.querySelector('[data-request-product]');
  const productPageLink = productDialog.querySelector('[data-product-page]');
  const closeButton = productDialog.querySelector('.dialog-close');
  let selectedProduct = null;

  async function openProductDetails(card) {
    if (!card) return;
    const category = card.dataset.category;
    await productCatalogReady;
    const product = productCatalog[category];
    const title = product ? (pageLanguage === 'en' ? product.titleEn : product.title) : card.querySelector('h3')?.textContent.trim() || 'Ürün grubu';
    const image = card.querySelector('.product-image img');
    if (!product) return;

    selectedProduct = { category, title };
    const productPageHref = card.querySelector('.product-page-hint')?.href;
    if (productPageLink) {
      productPageLink.href = productPageHref || '#';
      productPageLink.hidden = !productPageHref;
    }
    activeProductCategory = category;
    updateWhatsAppRequest();
    setResponsiveImage(detailImage, image?.src || '', image?.alt || title);
    expandImageButton?.setAttribute('aria-label', pageLanguage === 'en' ? `Enlarge ${title} image` : `${title} görselini büyüt`);
    detailTitle.textContent = title;
    detailSummary.textContent = pageLanguage === 'en' ? product.summaryEn : product.summary;
    const specsTable = buildProductSpecs(product);
    detailSpecs.replaceChildren(...(specsTable ? [specsTable] : []));
    detailSpecs.hidden = !specsTable;
    detailNote.textContent = [pageLanguage === 'en' ? product.noteEn : product.note, pageLanguage === 'en' ? product.trademarkNoteEn : product.trademarkNote].filter(Boolean).join(' ');
    const requestHint = productDialog.querySelector('[data-request-hint]');
    if (requestHint) requestHint.textContent = pageLanguage === 'en'
      ? 'Tell us about your application, quantity and sample needs in the quote form.'
      : 'Teklif formunda kullanım alanınızı, miktarı ve numune ihtiyacınızı paylaşın.';
    window.openAccessibleDialog(productDialog);
    closeButton?.focus();
  }

  document.querySelectorAll('.product-card').forEach((card) => {
    const title = card.querySelector('h3')?.textContent.trim() || 'Ürün grubu';
    const trigger = card.querySelector('.product-detail-trigger');
    trigger?.setAttribute('aria-label', pageLanguage === 'en' ? `${title}: explore and request a quote` : `${title}: incele ve teklif al`);
    trigger?.addEventListener('click', () => openProductDetails(card));

    const imageContainer = card.querySelector('.product-image');
    imageContainer?.setAttribute('role', 'button');
    imageContainer?.setAttribute('tabindex', '0');
    imageContainer?.setAttribute('aria-haspopup', 'dialog');
    imageContainer?.setAttribute('aria-label', pageLanguage === 'en' ? `Explore ${title} product details` : `${title} ürün detaylarını incele`);
    imageContainer?.addEventListener('click', () => openProductDetails(card));
    imageContainer?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openProductDetails(card);
      }
    });
  });

  closeButton?.addEventListener('click', () => productDialog.close());
  productDialog.addEventListener('click', (event) => {
    if (event.target === productDialog) productDialog.close();
  });

  requestButton?.addEventListener('click', () => {
    if (!selectedProduct) return;
    const productSelect = document.querySelector('#quote-product');
    const quoteSection = document.querySelector('#teklif, #quote');
    const nameField = document.querySelector('#quote-name');
    const status = document.querySelector('.form-status');
    if (productSelect) productSelect.value = selectedProduct.category;
    activeProductCategory = selectedProduct.category;
    updateWhatsAppRequest();
    if (status) status.textContent = pageLanguage === 'en'
      ? `The quote form is ready for ${selectedProduct.title}.`
      : `${selectedProduct.title} için talep formu hazır.`;
    productDialog.close();
    quoteSection?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    window.setTimeout(() => nameField?.focus({ preventScroll: true }), 350);
  });

  expandImageButton?.addEventListener('click', () => {
    if (!detailImage?.src || !imageDialog) return;
    const enlargedImage = imageDialog.querySelector('img');
    const enlargedCaption = imageDialog.querySelector('p');
    setResponsiveImage(enlargedImage, detailImage.src, detailImage.alt);
    enlargedCaption.textContent = detailTitle.textContent;
    window.openAccessibleDialog(imageDialog, expandImageButton);
    imageDialog.querySelector('.image-dialog-close')?.focus();
  });
}

/* Keyboard-operable image zoom with facility gallery prev/next navigation. */
if (imageDialog) {
  const enlargedImage = imageDialog.querySelector('img');
  const enlargedCaption = imageDialog.querySelector('p');
  const closeButton = imageDialog.querySelector('.image-dialog-close');
  const factoryPhotos = [...document.querySelectorAll('.factory-photo')];
  let activeGalleryIndex = -1;

  let prevButton = null;
  let nextButton = null;
  let counterNode = null;
  if (factoryPhotos.length > 1) {
    const controls = document.createElement('div');
    controls.className = 'lightbox-nav';
    controls.hidden = true;
    prevButton = document.createElement('button');
    prevButton.type = 'button';
    prevButton.className = 'lightbox-btn lightbox-prev';
    prevButton.setAttribute('aria-label', pageLanguage === 'en' ? 'Previous image' : 'Önceki görsel');
    prevButton.textContent = '‹';
    counterNode = document.createElement('span');
    counterNode.className = 'lightbox-counter';
    counterNode.setAttribute('aria-live', 'polite');
    nextButton = document.createElement('button');
    nextButton.type = 'button';
    nextButton.className = 'lightbox-btn lightbox-next';
    nextButton.setAttribute('aria-label', pageLanguage === 'en' ? 'Next image' : 'Sonraki görsel');
    nextButton.textContent = '›';
    controls.append(prevButton, counterNode, nextButton);
    imageDialog.append(controls);

    const stepGallery = (delta) => {
      if (activeGalleryIndex < 0) return;
      activeGalleryIndex = (activeGalleryIndex + delta + factoryPhotos.length) % factoryPhotos.length;
      const container = factoryPhotos[activeGalleryIndex];
      const image = container.querySelector('img');
      if (!image) return;
      const title = container.querySelector('figcaption')?.textContent.trim() || image.alt || (pageLanguage === 'en' ? 'Facility photo' : 'Üretim görseli');
      setResponsiveImage(enlargedImage, image.src, image.alt);
      enlargedCaption.textContent = title;
      counterNode.textContent = `${activeGalleryIndex + 1} / ${factoryPhotos.length}`;
    };
    prevButton.addEventListener('click', () => stepGallery(-1));
    nextButton.addEventListener('click', () => stepGallery(1));
    imageDialog.addEventListener('keydown', (event) => {
      if (activeGalleryIndex < 0) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); stepGallery(-1); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); stepGallery(1); }
    });
    imageDialog.addEventListener('close', () => {
      activeGalleryIndex = -1;
      controls.hidden = true;
    });
  }

  function showLargeImage(container) {
    const image = container.querySelector('img');
    if (!image) return;
    const productCard = container.closest('.product-card');
    const title = productCard?.querySelector('h3')?.textContent.trim()
      || container.querySelector('figcaption')?.textContent.trim()
      || image.alt
      || (pageLanguage === 'en' ? 'Facility photo' : 'Üretim görseli');
    setResponsiveImage(enlargedImage, image.src, image.alt);
    enlargedCaption.textContent = title;
    const galleryControls = imageDialog.querySelector('.lightbox-nav');
    activeGalleryIndex = factoryPhotos.indexOf(container);
    if (galleryControls && activeGalleryIndex >= 0) {
      galleryControls.hidden = false;
      if (counterNode) counterNode.textContent = `${activeGalleryIndex + 1} / ${factoryPhotos.length}`;
    } else if (galleryControls) {
      galleryControls.hidden = true;
    }
    window.openAccessibleDialog(imageDialog, container);
    closeButton?.focus();
  }

  factoryPhotos.forEach((container) => {
    const title = container.closest('.product-card')?.querySelector('h3')?.textContent.trim()
      || container.querySelector('figcaption')?.textContent.trim()
      || container.querySelector('img')?.alt
      || (pageLanguage === 'en' ? 'Facility photo' : 'Üretim görseli');
    container.tabIndex = 0;
    container.setAttribute('role', 'button');
    container.setAttribute('aria-label', pageLanguage === 'en' ? `Enlarge ${title} image` : `${title} görselini büyüt`);
    container.addEventListener('click', () => showLargeImage(container));
    container.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        showLargeImage(container);
      }
    });
  });

  closeButton?.addEventListener('click', () => imageDialog.close());
  imageDialog.addEventListener('click', (event) => {
    if (event.target === imageDialog) imageDialog.close();
  });
}

/* Highlight active section link in header navigation on scroll. */
const sectionNavLinks = [...document.querySelectorAll('.main-nav > a[href^="#"]')];
if (sectionNavLinks.length && 'IntersectionObserver' in window) {
  const linkById = new Map(sectionNavLinks.map((link) => [link.getAttribute('href').slice(1), link]));
  const sections = [...linkById.keys()].map((id) => document.getElementById(id)).filter(Boolean);
  const setCurrentLink = (id) => {
    sectionNavLinks.forEach((link) => {
      const isMatch = link.getAttribute('href') === `#${id}`;
      link.classList.toggle('is-current', isMatch);
    });
  };
  const visibleSections = new Map();
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) visibleSections.set(entry.target.id, entry.intersectionRatio);
      else visibleSections.delete(entry.target.id);
    });
    const active = [...visibleSections.entries()].sort((a, b) => b[1] - a[1])[0];
    if (active) setCurrentLink(active[0]);
  }, { rootMargin: '-18% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] });
  sections.forEach((section) => spy.observe(section));
}

/* Consent-gated GA4 events. No analytics request is made until consent is granted. */
const consentBanner = document.querySelector('[data-consent-banner]');
if (consentBanner && !consentBanner.id) consentBanner.id = 'analytics-consent';
const consentKey = 'emre-analytics-consent';
let analyticsConsent = '';
try { analyticsConsent = localStorage.getItem(consentKey) || ''; } catch { /* Storage may be disabled. */ }
function validMeasurementId(value) { return /^G-[A-Z0-9]+$/.test(value || ''); }
const analyticsConfigured = validMeasurementId(window.EMRE_SITE_CONFIG?.ga4MeasurementId);
if (!analyticsConfigured) consentBanner?.remove();
else if (consentBanner && !analyticsConsent) consentBanner.hidden = false;
if (analyticsConfigured) document.querySelectorAll('.footer-bottom nav').forEach((footerNav) => {
  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'privacy-settings';
  settings.textContent = pageLanguage === 'en' ? 'Analytics settings' : 'Analitik tercihleri';
  settings.setAttribute('aria-controls', 'analytics-consent');
  settings.addEventListener('click', () => {
    if (!consentBanner) return;
    consentBanner.hidden = false;
    consentBanner.querySelector('button')?.focus();
  });
  footerNav.prepend(settings);
});

function initializeAnalytics() {
  const measurementId = window.EMRE_SITE_CONFIG?.ga4MeasurementId;
  if (analyticsConsent !== 'granted' || !validMeasurementId(measurementId) || window.__emreAnalyticsReady) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', measurementId, { send_page_view: false, allow_google_signals: false });
  const analyticsScript = document.createElement('script');
  analyticsScript.async = true;
  analyticsScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.append(analyticsScript);
  window.__emreAnalyticsReady = true;
}
function revokeAnalytics() {
  const measurementId = window.EMRE_SITE_CONFIG?.ga4MeasurementId;
  if (validMeasurementId(measurementId)) {
    window[`ga-disable-${measurementId}`] = true;
    if (window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied' });
  }
  document.cookie.split(';').map((cookie) => cookie.trim().split('=')[0]).filter((name) => /^_ga(?:_|$)/.test(name)).forEach((name) => {
    document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
    document.cookie = `${name}=; Max-Age=0; path=/; domain=${location.hostname}; SameSite=Lax`;
  });
}
function trackLeadEvent(eventName, parameters = {}) {
  window.dispatchEvent(new CustomEvent('emre:analytics', { detail: { event: eventName, ...parameters } }));
  if (analyticsConsent !== 'granted') return;
  initializeAnalytics();
  if (window.__emreAnalyticsReady) window.gtag('event', eventName, parameters);
}
document.querySelectorAll('[data-consent]').forEach((button) => {
  button.addEventListener('click', () => {
    analyticsConsent = button.dataset.consent;
    try { localStorage.setItem(consentKey, analyticsConsent); } catch { /* Consent remains for this page view. */ }
    if (consentBanner) consentBanner.hidden = true;
    if (analyticsConsent === 'granted') {
      const measurementId = window.EMRE_SITE_CONFIG?.ga4MeasurementId;
      if (validMeasurementId(measurementId)) window[`ga-disable-${measurementId}`] = false;
      initializeAnalytics();
    } else revokeAnalytics();
  });
});
if (analyticsConsent === 'granted') initializeAnalytics();
document.querySelectorAll('[data-whatsapp]').forEach((link) => {
  link.addEventListener('click', () => trackLeadEvent('whatsapp_click', {
    product_category: activeProductCategory || document.querySelector('[name="product"]')?.value || undefined
  }));
});

/* Prepare a server-side form request and retain email/copy fallbacks. */
const quoteForm = document.querySelector('.quote-form');
if (quoteForm) {
  const contactInput = quoteForm.querySelector('[name="contact"]');
  const status = quoteForm.querySelector('.form-status');
  const copyButton = quoteForm.querySelector('[data-copy-quote]');
  const mailButton = quoteForm.querySelector('[data-mail-quote]');
  const submitButton = quoteForm.querySelector('[data-submit-quote]');
  const turnstileContainer = quoteForm.querySelector('[data-turnstile]');
  const turnstileSiteKey = String(window.EMRE_SITE_CONFIG?.turnstileSiteKey || '').trim();
  const quoteEndpoint = String(window.EMRE_SITE_CONFIG?.quoteEndpoint || '').trim();
  let turnstileWidgetId = null;
  window.emreTurnstileToken = '';
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phonePattern = /^\+?[\d\s()./-]{7,30}$/;
  const isValidContact = (value) => emailPattern.test(value) || (phonePattern.test(value) && value.replace(/\D/g, '').length >= 7 && value.replace(/\D/g, '').length <= 15);
  const english = pageLanguage === 'en';
  const setStatus = (message, state = '') => {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state;
    if (['success', 'error'].includes(state)) status.focus({ preventScroll: true });
  };

  const quoteApiEnabled = window.EMRE_SITE_CONFIG?.quoteApiEnabled === true;
  if (turnstileContainer && turnstileSiteKey && quoteEndpoint && quoteApiEnabled) {
    turnstileContainer.hidden = false;
    let turnstileLoading = false;
    const loadTurnstile = () => {
      if (turnstileLoading || window.turnstile) return;
      turnstileLoading = true;
      const turnstileScript = document.createElement('script');
      turnstileScript.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      turnstileScript.async = true;
      turnstileScript.onload = () => {
        if (!window.turnstile || !turnstileContainer.isConnected) return;
        turnstileWidgetId = window.turnstile.render(turnstileContainer, {
          sitekey: turnstileSiteKey,
          theme: 'light',
          callback: (token) => { window.emreTurnstileToken = token; },
          'expired-callback': () => { window.emreTurnstileToken = ''; },
          'error-callback': () => { window.emreTurnstileToken = ''; }
        });
      };
      document.head.append(turnstileScript);
    };
    if ('IntersectionObserver' in window) new IntersectionObserver((entries, observer) => { if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); loadTurnstile(); } }, { rootMargin: '200px' }).observe(turnstileContainer);
    quoteForm.addEventListener('focusin', loadTurnstile, { once: true });
    const help = quoteForm.querySelector('.form-help');
    if (help) help.textContent = english ? 'Complete the security check to send online. Email and WhatsApp remain available as backups.' : 'Çevrim içi gönderim için güvenlik doğrulamasını tamamlayın. E-posta ve WhatsApp yedek seçeneklerdir.';
  } else if (turnstileContainer) turnstileContainer.hidden = true;
  if (!quoteApiEnabled) {
    const help = quoteForm.querySelector('.form-help');
    if (help) help.textContent = english ? 'Online sending is unavailable; a prefilled email draft will open.' : 'Çevrim içi gönderim kapalı; doldurulmuş bir e-posta taslağı açılır.';
  }

  function getQuoteDraft() {
    const formData = new FormData(quoteForm);
    const productLabel = quoteForm.querySelector('[name="product"]')?.selectedOptions[0]?.textContent.trim() || formData.get('product');
    const fields = english
      ? [['Name', formData.get('name')], ['Company', formData.get('company')], ['Email / Phone', formData.get('contact')], ['Product group', productLabel], ['Estimated quantity', formData.get('quantity') || 'Not provided'], ['Message', formData.get('message') || 'Not provided']]
      : [['Ad Soyad', formData.get('name')], ['Firma', formData.get('company')], ['E-posta / Telefon', formData.get('contact')], ['İlgili Ürün Grubu', productLabel], ['Tahmini Metraj / Adet', formData.get('quantity') || 'Belirtilmedi'], ['Mesaj', formData.get('message') || 'Belirtilmedi']];
    return {
      productLabel,
      subject: english ? `Sample / quotation request — ${productLabel}` : `Numune / fiyat teklifi talebi — ${productLabel}`,
      body: fields.map(([label, value]) => `${label}: ${value}`).join('\n')
    };
  }

  function copyFallback(body) {
    const temporary = document.createElement('textarea');
    temporary.value = body;
    temporary.setAttribute('aria-hidden', 'true');
    temporary.className = 'sr-only';
    document.body.append(temporary);
    temporary.select();
    const copied = document.execCommand('copy');
    temporary.remove();
    return copied;
  }

  async function copyDraft(body) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(body);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setStatus(english ? 'Request text copied. You can paste it into an email draft.' : 'Talep metni panoya kopyalandı; e-posta taslağına yapıştırabilirsiniz.', 'success');
    } catch {
      const copied = copyFallback(body);
      setStatus(copied
        ? (english ? 'Request text copied.' : 'Talep metni panoya kopyalandı.')
        : (english ? 'Could not copy automatically. Please use the email draft option.' : 'Metin kopyalanamadı. Lütfen e-posta taslağı seçeneğini kullanın.'), copied ? 'success' : 'error');
    }
  }

  copyButton?.addEventListener('click', async () => {
    if (!quoteForm.reportValidity()) return;
    const { body } = getQuoteDraft();
    await copyDraft(body);
  });

  mailButton?.addEventListener('click', () => {
    if (!quoteForm.reportValidity()) return;
    const { subject, body } = getQuoteDraft();
    const recipient = window.EMRE_SITE_CONFIG?.email || 'info@emretekstil.com';
    trackLeadEvent('email_draft_open', { product_category: quoteForm.querySelector('[name="product"]')?.value });
    setStatus(english ? 'Opening your email app with a prefilled draft.' : 'E-posta uygulamanızda doldurulmuş taslak açılıyor.', 'success');
    window.location.href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });

  contactInput?.addEventListener('input', () => {
    const valid = isValidContact(contactInput.value.trim());
    contactInput.setCustomValidity(valid || !contactInput.value.trim() ? '' : (english ? 'Enter a valid email address or phone number.' : 'Lütfen geçerli bir e-posta adresi veya telefon numarası girin.'));
  });

  quoteForm.querySelectorAll('[name="company"], [name="product"], [name="quantity"], [name="message"]').forEach((field) => {
    field.addEventListener(field.tagName === 'SELECT' ? 'change' : 'input', () => {
      if (field.name === 'product') activeProductCategory = '';
      updateWhatsAppRequest();
    });
  });

  quoteForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!quoteForm.reportValidity()) return;
    if (!quoteEndpoint || !turnstileSiteKey || !quoteApiEnabled) {
      const { subject, body } = getQuoteDraft();
      const recipient = window.EMRE_SITE_CONFIG?.email || 'info@emretekstil.com';
      trackLeadEvent('email_draft_fallback', { product_category: quoteForm.querySelector('[name="product"]')?.value });
      setStatus(english ? 'Online sending is not configured. Opening a prefilled email draft instead.' : 'Çevrim içi gönderim yapılandırılmamış; doldurulmuş e-posta taslağı açılıyor.', 'success');
      window.location.href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      return;
    }

    if (!window.emreTurnstileToken) {
      setStatus(english ? 'Complete the security check before sending.' : 'Göndermeden önce güvenlik doğrulamasını tamamlayın.', 'error');
      turnstileContainer?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const formData = new FormData(quoteForm);
    const productCategory = formData.get('product');
    const submitLabel = submitButton?.innerHTML;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.setAttribute('aria-busy', 'true');
      submitButton.textContent = english ? 'Sending request…' : 'Talep gönderiliyor…';
    }
    quoteForm.setAttribute('aria-busy', 'true');
    setStatus(english ? 'Sending your request securely…' : 'Talebiniz güvenli bağlantı üzerinden gönderiliyor…', 'loading');
    trackLeadEvent('form_submit_attempt', { product_category: productCategory });

    try {
      const response = await fetch(quoteEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: formData.get('name'), company: formData.get('company'), contact: formData.get('contact'),
          product: formData.get('product'), quantity: formData.get('quantity'), message: formData.get('message'),
          _gotcha: formData.get('_gotcha'), turnstileToken: window.emreTurnstileToken,
          privacyAcknowledged: Boolean(formData.get('privacy_acknowledged')), lang: pageLanguage
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error('Quote request failed.');
      setStatus(result.message || quoteForm.dataset.success || (english ? 'Your request has been received.' : 'Talebiniz alındı.'), 'success');
      trackLeadEvent('generate_lead', { product_category: productCategory });
      quoteForm.reset();
      window.emreTurnstileToken = '';
      if (window.turnstile && turnstileWidgetId !== null) window.turnstile.reset(turnstileWidgetId);
      activeProductCategory = '';
      updateWhatsAppRequest();
    } catch (error) {
      window.emreTurnstileToken = '';
      if (window.turnstile && turnstileWidgetId !== null) window.turnstile.reset(turnstileWidgetId);
      console.error('Quote request could not be submitted.');
      setStatus(english ? 'Could not send the request. Complete the security check again before retrying, or use email or WhatsApp.' : 'Talep gönderilemedi. Yeniden denemeden önce güvenlik doğrulamasını tekrar tamamlayın veya e-posta/WhatsApp kullanın.', 'error');
      trackLeadEvent('form_submit_error', { product_category: productCategory });
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.removeAttribute('aria-busy');
        submitButton.innerHTML = submitLabel || (english ? 'Send request' : 'Teklif talebi gönder');
      }
      quoteForm.removeAttribute('aria-busy');
    }
  });

  const requestedProduct = new URLSearchParams(window.location.search).get('product');
  const productSelect = quoteForm.querySelector('[name="product"]');
  if (requestedProduct && productSelect && [...productSelect.options].some((option) => option.value === requestedProduct)) {
    productSelect.value = requestedProduct;
    activeProductCategory = requestedProduct;
    updateWhatsAppRequest();
  }
}
