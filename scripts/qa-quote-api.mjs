import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/quote.js';

const values = new Map();
const writes = [];
const emails = [];
let turnstilePass = true;
let resendPass = true;
const env = {
  TURNSTILE_SECRET: 'test-secret', RESEND_API_KEY: 'test-key', QUOTE_TO: 'quotes@example.test', QUOTE_FROM: 'Emre Tekstil <verified@example.test>',
  QUOTE_RATE_LIMIT: {
    async get(key) { return values.get(key) ?? null; },
    async put(key, value) { values.set(key, value); writes.push(key); }
  }
};
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  if (String(input).includes('turnstile')) return new Response(JSON.stringify({ success: turnstilePass }), { status: 200 });
  if (String(input).includes('resend')) { if (!resendPass) return new Response('{"message":"private provider detail"}', { status: 500 }); emails.push(JSON.parse(init.body)); return new Response('{"id":"test"}', { status: 200 }); }
  throw new Error(`Unexpected outbound request: ${input}`);
};
const make = (method, body, headers = {}) => new Request('https://emretekstil.com/api/quote', {
  method, headers: { Origin: 'https://emretekstil.com', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.42', ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
const base = { name: '<img src=x onerror=alert(1)>', company: 'Örnek Firma', contact: 'buyer@example.test', product: 'cordura', quantity: '500 m', message: '<script>alert(1)</script>', _gotcha: '', turnstileToken: 'valid-token', privacyAcknowledged: true, lang: 'tr' };
try {
  assert.equal((await onRequest({ request: make('GET'), env })).status, 405, 'non-POST is rejected');
  assert.equal((await onRequest({ request: make('POST', base, { Origin: 'https://evil.example' }), env })).status, 403, 'cross-origin is rejected');
  assert.equal((await onRequest({ request: make('POST', base, { 'Content-Type': 'text/plain' }), env })).status, 415, 'invalid content type is rejected');
  assert.equal((await onRequest({ request: make('POST', base, { Host: 'evil.example' }), env })).status, 403, 'host mismatch is rejected');
  assert.equal((await onRequest({ request: make('POST', { ...base, message: 'x'.repeat(16001) }), env })).status, 413, 'oversized request body is rejected');
  const success = await onRequest({ request: make('POST', base), env });
  assert.equal(success.status, 200, 'valid same-origin request is delivered');
  assert.equal(success.headers.get('cache-control'), 'no-store', 'quote responses are never cached');
  assert.equal(success.headers.get('x-content-type-options'), 'nosniff', 'API responses include browser security headers');
  assert.equal((await success.json()).ok, true);
  assert.match(emails[0].html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/, 'email HTML escapes user content');
  assert.equal(emails[0].reply_to, base.contact, 'email is used as Reply-To');
  assert.match(emails[0].text, /Aydınlatma metni onaylandı: Evet · \d{4}-/, 'acknowledgement timestamp is included in email');
  assert.ok(writes.every((key) => !key.includes('203.0.113.42')), 'rate-limit keys do not store raw IPs');
  const honeypot = await onRequest({ request: make('POST', { ...base, _gotcha: 'bot text' }), env });
  assert.equal(honeypot.status, 200, 'honeypot receives a neutral success response');
  assert.equal(emails.length, 1, 'honeypot submissions are not sent');
  assert.equal((await onRequest({ request: make('POST', { ...base, privacyAcknowledged: false }), env })).status, 400, 'missing privacy acknowledgement is rejected');
  assert.equal((await onRequest({ request: make('POST', { ...base, message: 'x'.repeat(2001) }), env })).status, 400, 'overlong field is rejected');
  turnstilePass = false;
  assert.equal((await onRequest({ request: make('POST', { ...base, contact: 'other@example.test' }, { 'CF-Connecting-IP': '203.0.113.77' }), env })).status, 400, 'invalid Turnstile token is rejected');
  turnstilePass = true;
  resendPass = false;
  const resendError = await onRequest({ request: make('POST', { ...base, contact: 'resend-fail@example.test' }, { 'CF-Connecting-IP': '203.0.113.88' }), env });
  assert.equal(resendError.status, 502, 'Resend failure returns a retryable server error');
  assert.doesNotMatch(await resendError.text(), /private provider detail/, 'provider details are not exposed');
  resendPass = true;
  const beforeRateLimit = emails.length;
  let final;
  for (let i = 0; i < 5; i++) final = await onRequest({ request: make('POST', { ...base, message: `request ${i}` }), env });
  assert.equal(final.status, 429, 'requests beyond the limit are rejected');
  assert.equal(emails.length, beforeRateLimit + 4, 'rate limit permits five requests in the window');
  const badContact = await onRequest({ request: make('POST', { ...base, contact: '---......' }), env });
  assert.equal(badContact.status, 400, 'invalid phone-like contact is rejected');
  console.log('Quote API checks passed: method/origin/content type, validation, Turnstile, rate limit, escaping, delivery and reply-to.');
} finally {
  globalThis.fetch = originalFetch;
}
