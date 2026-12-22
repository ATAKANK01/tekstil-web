import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const files = [];
async function walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (['node_modules','.git','.wrangler','qa-screenshots','dist'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.name.endsWith('.html')) files.push(full);
  }
}
await walk(root);
const stats = ['activeProjects','customers','exportDestinations','completedProjects'];
const values = ['27+','250+','22+','300+'];
const trLabels = ['Aktif projeler','Memnun müşteri','İhracat ülkesi','Tamamlanan proje'];
const enLabels = ['Active projects','Satisfied customers','Export destinations','Completed projects'];

for (const file of files) {
  let html = await fs.readFile(file, 'utf8');
  html = html.replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com"\s*\/>/gi, '')
    .replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin\s*\/>/gi, '')
    .replace(/\s*<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^\"]+" rel="stylesheet"\s*\/>/gi, '');

  if (['index.html','en/index.html'].includes(path.relative(root, file).replaceAll('\\','/'))) {
    const english = path.relative(root, file).startsWith('en');
    const oldMap = /<div class="contact-map">\s*<iframe[^>]*><\/iframe>([\s\S]*?)<\/div>/i;
    const mapMatch = html.match(oldMap);
    if (mapMatch) {
      const mapButton = english ? 'Load Google Map' : 'Haritayı yükle';
      const mapHint = english ? 'The map is loaded only when requested and connects to Google Maps.' : 'Harita yalnızca isteğinizle yüklenir ve Google Haritalar’a bağlanır.';
      const mapLink = english ? 'VIEW MAP' : 'HARİTADA GÖRÜN';
      const mapTitle = english ? 'Artaş Ticaret ve Sanayi Merkezi, Avcılar map' : 'Artaş Ticaret ve Sanayi Merkezi, Avcılar haritası';
      const mapUrl = mapMatch[1].match(/<a[^>]+href="([^"]+)"/)?.[1] || 'https://maps.google.com/';
      html = html.replace(oldMap, `<div class="contact-map" data-map-container data-map-title="${mapTitle}"><div class="map-placeholder" data-map-placeholder><p>${mapHint}</p><button class="button" type="button" data-map-load>${mapButton}</button><noscript><p>${mapHint} <a href="${mapUrl}" target="_blank" rel="noopener noreferrer">${mapLink}</a></p></noscript></div>$1</div>`);
    } else if (html.includes('data-map-placeholder')) {
      const mapUrl = html.match(/<a href="(https:\/\/maps\.google\.com\/\?q=[^"]+)"[^>]*>[^<]*(?:HARİTADA GÖRÜN|VIEW MAP)/)?.[1]
        || 'https://maps.google.com/';
      const mapLink = english ? 'VIEW MAP' : 'HARİTADA GÖRÜN';
      html = html.replace(/<noscript><p>(The map is loaded only when requested and connects to Google Maps\.|Harita yalnızca isteğinizle yüklenir ve Google Haritalar’a bağlanır\.)<\/p><\/noscript>/,
        `<noscript><p>$1 <a href="${mapUrl}" target="_blank" rel="noopener noreferrer">${mapLink}</a></p></noscript>`);
    }

    html = html.replace(/<form class="quote-form" action="[^"]*" method="post"/g, '<form class="quote-form" action="/api/quote" method="post"');
    html = html.replace('name="name" autocomplete="name" required', 'name="name" autocomplete="name" maxlength="100" required')
      .replace('name="company" autocomplete="organization" required', 'name="company" autocomplete="organization" maxlength="120" required')
      .replace('name="contact" autocomplete="email" placeholder=', 'name="contact" autocomplete="email" maxlength="120" placeholder=')
      .replace('name="quantity" placeholder=', 'name="quantity" maxlength="100" placeholder=')
      .replace('name="message" rows="4" placeholder=', 'name="message" rows="4" maxlength="2000" placeholder=');
    html = html.replace(/<div class="field field-wide consent-field"><label><input type="checkbox" name="privacy_consent" required\s*\/><span>[\s\S]*?<\/span><\/label><\/div>/,
      english ? '<div class="field field-wide consent-field"><label><input type="checkbox" name="privacy_acknowledged" value="yes" required /><span>I have read and understood the <a href="privacy.html" target="_blank" rel="noopener">Privacy Notice</a>.</span></label></div>'
        : '<div class="field field-wide consent-field"><label><input type="checkbox" name="privacy_acknowledged" value="yes" required /><span><a href="kvkk.html" target="_blank" rel="noopener">Aydınlatma metnini</a> okudum ve anladım.</span></label></div>');
    html = html.replace(/<p class="form-help">[^<]*<\/p>/,
      english ? '<div class="field field-wide turnstile-slot" data-turnstile hidden aria-label="Security verification"></div><p class="form-help">Your request is sent securely. Email, WhatsApp and copy options remain available as backups.</p>'
        : '<div class="field field-wide turnstile-slot" data-turnstile hidden aria-label="Güvenlik doğrulaması"></div><p class="form-help">Talebiniz güvenli bağlantı üzerinden gönderilir. E-posta, WhatsApp ve kopyalama seçenekleri yedek olarak kullanılabilir.</p>');
    const turnstileLabel = english ? 'Security verification' : 'Güvenlik doğrulaması';
    html = html.replace(/(?:<div class="field field-wide turnstile-slot" data-turnstile hidden aria-label="[^"]+"><\/div>\s*)+/g,
      `<div class="field field-wide turnstile-slot" data-turnstile hidden aria-label="${turnstileLabel}"></div>`);
    html = html.replace(/class="form-status" aria-live="polite" role="status"(?:\s+tabindex="-1")*/g,
      'class="form-status" aria-live="polite" role="status" tabindex="-1"');

    for (let i = 0; i < stats.length; i++) {
      const cardPattern = new RegExp(`<article class="proof-card">([\\s\\S]*?)<b>${values[i].replace('+','\\+')}<\\/b><span>([^<]*?)(?: <small data-reporting-year hidden><\\/small>)?<\\/span>([\\s\\S]*?)<\\/article>`);
      const label = english ? enLabels[i] : trLabels[i];
      if (cardPattern.test(html)) html = html.replace(cardPattern, `<article class="proof-card" data-proof-stat="${stats[i]}">$1<b data-proof-value>${values[i]}</b><span data-proof-label>${label}</span>$3</article>`);
    }
    for (const stat of stats) html = html.replace(`<article class="proof-card" data-proof-stat="${stat}">`, `<article class="proof-card" data-proof-stat="${stat}" hidden>`);
    html = html.replace('<section class="proof-band" aria-labelledby="proof-title">', '<section class="proof-band" aria-labelledby="proof-title" hidden>');
  }

  if (file === path.join(root, 'kvkk.html')) {
    html = html.replace('kişisel verilerin işlenmesine ilişkin KVKK aydınlatma metni şablonu', 'kişisel verilerin işlenmesine ilişkin KVKK aydınlatma metni');
    html = html.replace('<strong>[VERİ SORUMLUSU TAM TİCARET UNVANI]</strong>. İletişim ve başvuru bilgileri:', '<strong>[VERİ SORUMLUSU TAM TİCARET UNVANI]</strong> (MERSİS: <strong>[MERSİS NO]</strong>; vergi dairesi/no: <strong>[VERGİ DAİRESİ VE NO]</strong>). İletişim ve başvuru bilgileri:');
    html = html.replace(/<h2>7\. KVKK kapsamındaki haklar<\/h2>[\s\S]*?<h2>8\. Güncellemeler<\/h2>/,
      '<h2>7. Hizmet sağlayıcılar ve aktarım alıcıları</h2><p>Form altyapısı ve e-posta iletimi için Cloudflare Pages, Cloudflare Turnstile, Cloudflare KV ve Resend hizmetleri kullanılabilir. Bu sağlayıcıların hangi verileri hangi ülkelerde işlediği, alt işleyenleri ve sözleşmesel güvenceleri yayından önce doğrulanmalıdır: <strong>[SAĞLAYICI, İŞLEME ÜLKESİ VE AKTARIM BİLGİSİ]</strong>. Ziyaretçi WhatsApp bağlantısını seçerse WhatsApp/Meta’ya; harita yükleme düğmesini seçerse Google’a bağlanır. GA4 yalnızca ölçüm kimliği tanımlanmış ve tercih kabul edilmişse etkinleşir.</p><h2>8. Yurt dışına aktarım (KVKK m. 9)</h2><p>Yurt dışındaki hizmet sağlayıcılara aktarım bulunup bulunmadığını ve aktarımın KVKK’nın 9. maddesine uygun hangi mekanizma ile yapıldığını (yeterlilik kararı, uygun güvence veya istisna) hukuk danışmanı ile belirleyin. Uygulanacak gerçek mekanizma ve kayıtlar: <strong>[KVKK m. 9 AKTARIM MEKANİZMASI VE GEREKLİ BELGELER]</strong>.</p><h2>9. Saklama süresi ve güvenlik</h2><p>Talep kayıtlarının saklama süresi ve imha yöntemi: <strong>[SAKLAMA SÜRESİ VE İMHA POLİTİKASI]</strong>. Veriler, amaçla sınırlı ve gerekli süre boyunca tutulmalı; yetkisiz erişime karşı uygun teknik ve idari tedbirlerle korunmalıdır.</p><h2>10. KVKK kapsamındaki haklar</h2><p>KVKK’nın 11. maddesi uyarınca ilgili kişi; verilerinin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, amaç ve amaca uygun kullanım hakkında bilgi alma, yurt içinde/yurt dışında aktarılan üçüncü kişileri bilme, eksik/yanlış verilerin düzeltilmesini isteme, şartları varsa silme/yok etme ve bildirim isteme, otomatik analiz sonucu aleyhe bir sonuca itiraz etme ve kanuna aykırı işlem nedeniyle zararın giderilmesini talep etme haklarını kullanabilir. Başvuru yöntemi ve iletişim: <strong>[BAŞVURU E-POSTA/KEP ADRESİ VE YÖNTEMİ]</strong>. Başvuruların değerlendirme prosedürü ve yasal süreler hukuk danışmanı tarafından teyit edilmelidir.</p><h2>11. Çerezler ve analitik</h2><p>Zorunlu site işlevleri için tarayıcı depolaması kullanılabilir. Google Analytics 4 ölçümü varsayılan olarak kapalıdır; yalnızca GA4 kimliği yapılandırılmış ve ziyaretçi kabul etmişse açılır. Reddetme veya tercihi geri çekme durumunda ölçüm devre dışı bırakılır ve erişilebilen _ga çerezleri silinir. Çerez saklama süresi ve Google veri işleme/aktarım ayrıntıları: <strong>[ÇEREZ SÜRESİ VE ANALİTİK SAĞLAYICI BİLGİSİ]</strong>.</p><h2>12. Güncellemeler</h2>');
    html = html.replace(/<h2>5\. Aktarım ve hizmet sağlayıcılar<\/h2>[\s\S]*?(?=<h2>6\.)/, '');
    html = html.replace('<h2>7. Hizmet sağlayıcılar ve aktarım alıcıları</h2>', '<h2>5. Hizmet sağlayıcılar ve aktarım alıcıları</h2>')
      .replace('<h2>8. Yurt dışına aktarım (KVKK m. 9)</h2>', '<h2>7. Yurt dışına aktarım (KVKK m. 9)</h2>')
      .replace(/<h2>9\. Saklama süresi ve güvenlik<\/h2>[\s\S]*?(?=<h2>10\.)/, '')
      .replace('<h2>10. KVKK kapsamındaki haklar</h2>', '<h2>8. KVKK kapsamındaki haklar</h2>')
      .replace('<h2>11. Çerezler ve analitik</h2>', '<h2>9. Çerezler ve analitik</h2>')
      .replace('<h2>12. Güncellemeler</h2>', '<h2>10. Güncellemeler</h2>');
    const retention = html.match(/<h2>6\. Saklama süresi ve güvenlik<\/h2><p>[\s\S]*?<\/p>/)?.[0];
    if (retention) {
      html = html.replace(retention, '');
      html = html.replace('</p><h2>7. Yurt dışına aktarım (KVKK m. 9)</h2>', `</p>${retention}<h2>7. Yurt dışına aktarım (KVKK m. 9)</h2>`);
    }
  }
  if (file === path.join(root, 'en/privacy.html')) {
    html = html.replace('Privacy notice template for personal data submitted through the Emre Tekstil website.', 'Privacy information for personal data submitted through the Emre Tekstil website.');
    html = html.replace('<strong>[FULL REGISTERED LEGAL NAME]</strong>. Contact details', '<strong>[FULL REGISTERED LEGAL NAME]</strong> (MERSIS: <strong>[MERSIS NUMBER]</strong>; tax office/no.: <strong>[TAX OFFICE AND NUMBER]</strong>). Contact details');
    html = html.replace(/<h2>7\. Your rights<\/h2>[\s\S]*?<h2>8\. Updates<\/h2>/,
      '<h2>7. Service providers and recipients</h2><p>Cloudflare Pages, Cloudflare Turnstile, Cloudflare KV and Resend may support hosting, request security, rate limiting and email delivery. Confirm the actual data received, processing locations, subprocessors and contractual safeguards before publication: <strong>[PROVIDER, PROCESSING LOCATION AND TRANSFER DETAILS]</strong>. Selecting WhatsApp connects the visitor to WhatsApp/Meta; requesting the map connects to Google. GA4 is enabled only when a measurement ID is configured and the visitor opts in.</p><h2>8. International transfers (KVKK Article 9)</h2><p>Determine with Turkish legal counsel whether any data is transferred abroad and identify the actual mechanism under Article 9 of KVKK (adequacy decision, appropriate safeguard or statutory exception). State the mechanism and required records here: <strong>[KVKK ARTICLE 9 TRANSFER MECHANISM AND RECORDS]</strong>.</p><h2>9. Retention and security</h2><p>Retention period and deletion method for inquiry records: <strong>[RETENTION PERIOD AND DELETION POLICY]</strong>. Data should be kept only as long as needed for its stated purpose and protected with appropriate technical and organisational measures.</p><h2>10. Rights under Article 11</h2><p>Subject to Article 11 of KVKK, individuals may ask whether data is processed, request information about processing, learn its purpose and recipients, request correction or deletion where conditions apply, ask recipients to be notified of such actions, object to a solely automated result that is adverse to them, and claim compensation for unlawful processing where applicable. Submission method and contact: <strong>[REQUEST EMAIL/KEP ADDRESS AND METHOD]</strong>. Counsel should confirm the procedure and statutory response periods.</p><h2>11. Cookies and analytics</h2><p>Browser storage may be used for essential site functions. Google Analytics 4 is off by default and runs only if a measurement ID is configured and the visitor opts in. On decline or withdrawal, analytics is disabled and accessible _ga cookies are deleted. Cookie duration and the analytics provider’s processing/transfer details: <strong>[COOKIE PERIOD AND ANALYTICS PROVIDER DETAILS]</strong>.</p><h2>12. Updates</h2>');
    html = html.replace(/<h2>5\. Recipients and transfers<\/h2>[\s\S]*?(?=<h2>6\.)/, '');
    html = html.replace('<h2>7. Service providers and recipients</h2>', '<h2>5. Service providers and recipients</h2>')
      .replace('<h2>8. International transfers (KVKK Article 9)</h2>', '<h2>7. International transfers (KVKK Article 9)</h2>')
      .replace(/<h2>9\. Retention and security<\/h2>[\s\S]*?(?=<h2>10\.)/, '')
      .replace('<h2>10. Rights under Article 11</h2>', '<h2>8. Rights under Article 11</h2>')
      .replace('<h2>11. Cookies and analytics</h2>', '<h2>9. Cookies and analytics</h2>')
      .replace('<h2>12. Updates</h2>', '<h2>10. Updates</h2>');
    const retention = html.match(/<h2>6\. Retention and security<\/h2><p>[\s\S]*?<\/p>/)?.[0];
    if (retention) {
      html = html.replace(retention, '');
      html = html.replace('</p><h2>7. International transfers (KVKK Article 9)</h2>', `</p>${retention}<h2>7. International transfers (KVKK Article 9)</h2>`);
    }
  }
  html = html.replace('<a href="index.html#faaliyetler">Faaliyet alanları</a>', '');
  html = html.replace('<a href="index.html#industries">Industries</a>', '');
  if (file === path.join(root, 'certificates.html')) {
    html = html.replace('Talep ve şikâyetlerin kayıt, değerlendirme ve geri bildirim adımlarıyla tutarlı biçimde ele alınmasını destekler.', 'ISO 10002:2018 belgesi, müşteri memnuniyeti geri bildirimleri ve şikâyetlerinin ele alınmasına yönelik yönetim yaklaşımını destekler; şirket içi uygulama ve sonuçlar ayrıca doğrulanmalıdır.');
  }
  if (file === path.join(root, 'en/certificates.html')) {
    html = html.replace('Supports consistent registration, evaluation and follow-up of customer requests and complaints.', 'The ISO 10002:2018 certificate supports a management approach to customer feedback and complaints; company practices and outcomes should be verified separately.');
  }
  await fs.writeFile(file, html, 'utf8');
}
console.log(`Updated local font references and Cloudflare-ready markup across ${files.length} HTML documents.`);
