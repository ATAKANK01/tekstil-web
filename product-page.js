const productRoot = document.body.dataset.rootPrefix || '../';
const productKey = document.body.dataset.productKey;
const productLanguage = document.documentElement.lang.startsWith('en') ? 'en' : 'tr';
const productSpecsLabels = productLanguage === 'en'
  ? {composition:'Composition',weight:'Weight range',width:'Width',finish:'Coating / lamination',colors:'Color options',minimumOrder:'Minimum order',leadTime:'Lead time',application:'Applications'}
  : {composition:'Kompozisyon',weight:'Gramaj aralığı',width:'En',finish:'Kaplama / laminasyon',colors:'Renk seçenekleri',minimumOrder:'Minimum sipariş',leadTime:'Termin süresi',application:'Kullanım alanı'};

fetch(document.body.dataset.productsUrl)
  .then((response) => {
    if (!response.ok) throw new Error(`Product data request failed: ${response.status}`);
    return response.json();
  })
  .then((catalog) => {
    const product = catalog[productKey];
    if (!product) throw new Error(`No product data found for ${productKey}`);
    const english = productLanguage === 'en';
    const title = english ? product.titleEn : product.title;
    const description = english ? product.summaryEn : product.summary;
    const note = english ? product.noteEn : product.note;
    const titleNode = document.querySelector('[data-product-title]');
    const summaryNode = document.querySelector('[data-product-summary]');
    const noteNode = document.querySelector('[data-product-note]');
    const image = document.querySelector('[data-product-image]');
    const imageWebp = document.querySelector('[data-product-image-webp]');
    if (titleNode) titleNode.textContent = title;
    if (summaryNode) summaryNode.textContent = description;
    const trademarkNote = english ? product.trademarkNoteEn : product.trademarkNote;
    if (noteNode) noteNode.textContent = [note, trademarkNote].filter(Boolean).join(' ');
    if (image) {
      image.src = `${productRoot}${product.image}`;
      image.alt = title;
    }
    if (imageWebp) imageWebp.srcset = `${productRoot}${product.image}`.replace(/\.(jpe?g|png)$/i, '.webp');

    const technicalRows = Object.entries(product.specs || {}).filter(([, value]) => {
      const normalized = String(value || '').trim();
      return normalized && !/^\[.*\]$/.test(normalized);
    });
    const target = document.querySelector('[data-product-specs]');
    const emptyState = document.querySelector('[data-product-spec-empty]');
    const dataNote = document.querySelector('[data-product-data-note]');
    if (technicalRows.length) {
      const table = document.createElement('table');
      table.className = 'product-spec-table product-page-spec-table';
      const caption = document.createElement('caption');
      caption.textContent = english ? 'Technical information' : 'Teknik özellikler';
      table.append(caption);
      const body = document.createElement('tbody');
      const rows = { ...Object.fromEntries(technicalRows), application: english ? product.applicationEn : product.application };
      Object.entries(rows).forEach(([key, value]) => {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = productSpecsLabels[key] || key;
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(heading, cell);
      body.append(row);
      });
      table.append(body);
      target?.replaceChildren(table);
      if (target) target.hidden = false;
      if (emptyState) emptyState.hidden = true;
      if (dataNote) dataNote.hidden = false;
    } else {
      if (target) target.hidden = true;
      if (emptyState) emptyState.hidden = false;
      if (dataNote) dataNote.hidden = true;
    }

    const figure = image?.closest('figure');
    const imageDialog = document.querySelector('.image-dialog');
    if (figure && imageDialog) {
      figure.tabIndex = 0;
      figure.setAttribute('role', 'button');
      figure.setAttribute('aria-label', english ? `Enlarge ${title} image` : `${title} görselini büyüt`);
      const openImage = () => {
        const dialogImage = imageDialog.querySelector('img');
        const captionText = imageDialog.querySelector('p');
        dialogImage.src = image.src;
        dialogImage.alt = title;
        const dialogWebp = imageDialog.querySelector('source[type="image/webp"]');
        if (dialogWebp) dialogWebp.srcset = image.src.replace(/\.(jpe?g|png)$/i, '.webp');
        captionText.textContent = title;
        window.openAccessibleDialog(imageDialog, figure);
        imageDialog.querySelector('.image-dialog-close')?.focus();
      };
      figure.addEventListener('click', openImage);
      figure.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openImage();
        }
      });
    }
  })
  .catch((error) => {
    console.error('Product details could not be loaded.', error);
    const target = document.querySelector('[data-product-specs]');
    if (target) {
      target.hidden = false;
      target.textContent = productLanguage === 'en' ? 'Product details are temporarily unavailable.' : 'Ürün bilgileri şu anda yüklenemiyor.';
    }
  });
