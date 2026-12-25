const MAX = { name: 100, company: 120, contact: 120, quantity: 100, message: 2000 };
const PRODUCTS = {
  savunma: 'Savunma Sanayii', cordura: 'Cordura', takviye: 'Takviye Kumaş Grubu', mobilya: 'Mobilya Tekstil',
  laminasyon: 'Laminasyon Sistemleri', tibbi: 'Tıbbi Tekstil', cizgiler: 'Çizgiler', moda: 'Moda Tasarımı',
  ag: 'Ağ', ayakkabi: 'Ayakkabı Tekstili', bot: 'Askeri ve Polis Botları', 'is-guvenligi': 'İş Güvenliği',
  anorak: 'Anoraklar', membran: 'Membran Grubu', multiple: 'Birden fazla ürün grubu'
};
const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'strict-transport-security': 'max-age=31536000',
    'content-security-policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'"
  }
});
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[\d\s()./-]{7,30}$/;

async function hash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((item) => item.toString(16).padStart(2, '0')).join('');
}

async function verifyTurnstile(token, ip, env) {
  if (!token || !env.TURNSTILE_SECRET) return false;
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  if (ip) body.set('remoteip', ip);
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    if (!response.ok) return false;
    const result = await response.json();
    return Boolean(result.success);
  } catch { return false; }
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return json(405, { ok: false, message: 'Method not allowed.' });

  const origin = request.headers.get('Origin');
  let sameOrigin = false;
  try { sameOrigin = Boolean(origin) && new URL(origin).origin === new URL(request.url).origin; } catch { /* Invalid Origin is rejected. */ }
  if (!sameOrigin) {
    return json(403, { ok: false, message: 'Request origin rejected.' });
  }
  const host = request.headers.get('Host');
  if (host && host.toLowerCase() !== new URL(request.url).host.toLowerCase()) return json(403, { ok: false, message: 'Request host rejected.' });
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) {
    return json(415, { ok: false, message: 'Content-Type must be application/json.' });
  }
  const declaredLength = Number(request.headers.get('Content-Length') || 0);
  if (declaredLength > 16000) return json(413, { ok: false, message: 'Request too large.' });
  let fields;
  try {
    const raw = await request.text();
    if (raw.length > 16000) return json(413, { ok: false, message: 'Request too large.' });
    fields = JSON.parse(raw);
  } catch {
    return json(400, { ok: false, message: 'Invalid request body.' });
  }
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return json(400, { ok: false, message: 'Invalid request.' });
  if (String(fields._gotcha || '').trim()) return json(200, { ok: true, message: 'Thank you. Your request has been received.' });

  const name = String(fields.name || '').trim();
  const company = String(fields.company || '').trim();
  const contact = String(fields.contact || '').trim();
  const product = String(fields.product || '').trim();
  const quantity = String(fields.quantity || '').trim();
  const message = String(fields.message || '').trim();
  const lang = fields.lang === 'tr' ? 'tr' : 'en';
  const msg = (tr, en) => (lang === 'tr' ? tr : en);
  if (fields.privacyAcknowledged !== true || !['tr', 'en'].includes(fields.lang)) {
    return json(400, { ok: false, message: msg('Aydınlatma metni onayı gereklidir.', 'Privacy acknowledgement is required.') });
  }
  const digitCount = contact.replace(/\D/g, '').length;
  if (!name || name.length > MAX.name || !company || company.length > MAX.company || !contact || contact.length > MAX.contact ||
      quantity.length > MAX.quantity || message.length > MAX.message || !PRODUCTS[product] ||
      (!emailPattern.test(contact) && !(phonePattern.test(contact) && digitCount >= 7 && digitCount <= 15))) {
    return json(400, { ok: false, message: msg('Lütfen zorunlu alanları kontrol edip tekrar deneyin.', 'Please check the required fields and try again.') });
  }
  if (!env.QUOTE_RATE_LIMIT || !env.TURNSTILE_SECRET || !env.RESEND_API_KEY || !env.QUOTE_TO || !env.QUOTE_FROM) {
    return json(503, { ok: false, message: msg('Talep servisi henüz tam olarak yapılandırılmamış.', 'The request service is not fully configured.') });
  }

  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (!await verifyTurnstile(String(fields.turnstileToken || ''), ip, env)) {
    return json(400, { ok: false, message: msg('Güvenlik doğrulaması başarısız oldu. Lütfen tekrar deneyin.', 'Security verification failed. Please try again.') });
  }

  const windowId = Math.floor(Date.now() / 600000);
  const rateKey = `quote:${windowId}:${await hash(ip || 'unknown')}`;
  const current = Number(await env.QUOTE_RATE_LIMIT.get(rateKey) || 0);
  if (current >= 5) return json(429, { ok: false, message: msg('Çok fazla talep gönderildi. Lütfen daha sonra tekrar deneyin.', 'Too many requests. Please try again later.') });
  await env.QUOTE_RATE_LIMIT.put(rateKey, String(current + 1), { expirationTtl: 660 });

  const replyTo = emailPattern.test(contact) ? contact : undefined;
  const subject = `Emre Tekstil · ${PRODUCTS[product]} · B2B talep`;
  const lines = [
    ['Ad Soyad', name], ['Firma', company], ['E-posta / Telefon', contact], ['Ürün grubu', PRODUCTS[product]],
    ['Tahmini metraj / adet', quantity || 'Belirtilmedi'], ['Mesaj', message || 'Belirtilmedi'],
    ['Aydınlatma metni onaylandı', `Evet · ${new Date().toISOString()}`], ['Dil', fields.lang]
  ];
  const text = lines.map(([label, value]) => `${label}: ${value}`).join('\n');
  const html = `<h2>Emre Tekstil teklif talebi</h2><table>${lines.map(([label, value]) => `<tr><th align="left">${escapeHtml(label)}</th><td>${escapeHtml(value).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`;
  const emailPayload = { from: env.QUOTE_FROM, to: [env.QUOTE_TO], subject, text, html };
  if (replyTo) emailPayload.reply_to = replyTo;
  try {
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify(emailPayload)
    });
    if (!sent.ok) return json(502, { ok: false, message: msg('Talep iletilemedi. Lütfen e-posta veya WhatsApp seçeneğini kullanın.', 'The request could not be delivered. Please use the email or WhatsApp fallback.') });
  } catch {
    return json(502, { ok: false, message: msg('Talep iletilemedi. Lütfen e-posta veya WhatsApp seçeneğini kullanın.', 'The request could not be delivered. Please use the email or WhatsApp fallback.') });
  }
  return json(200, { ok: true, message: msg('Talebiniz alındı. En kısa sürede sizinle iletişime geçeceğiz.', 'Your request has been received.') });
}
