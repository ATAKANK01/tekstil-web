# Emre Tekstil — Cloudflare Pages deployment

## Local development

1. Install Node.js 20 or newer and run `pnpm install`.
2. Create Cloudflare Turnstile site/secret keys for `localhost` and the production host.
3. Copy `.dev.vars.example` to `.dev.vars` and fill the secret values. Do not commit `.dev.vars`.
4. Create a Cloudflare KV namespace and bind it as `QUOTE_RATE_LIMIT` in `wrangler.toml` (replace both namespace IDs).
5. Fill the public Turnstile site key in `public/site-config.js`, set `quoteApiEnabled` to `true` only after the Pages bindings and secrets work, and set `legalDraft` to `false` only after legal review and all release checks pass.
6. Fill `QUOTE_TO`, `QUOTE_FROM`, `RESEND_API_KEY`; verify the sender domain with Resend. The function sends request data only by email and does not store it in a database or log it.
7. Run `pnpm run build:prod`, `pnpm run qa:static`, `pnpm run qa:api`, `pnpm run qa:media`, and then `pnpm run release:check`. The build publishes only the website to `dist/`, keeping source scripts, configuration and `.dev.vars.example` out of the static assets. The release check intentionally fails while public placeholders, missing company identity, legal draft status, unverified statistics or certificate metadata remain.
8. If media QA reports source images larger than 2000px, run `pnpm run images:optimize`, rebuild, and rerun `pnpm run qa:media`.
9. Run `pnpm exec wrangler pages dev dist` for a local Cloudflare Pages preview. The Pages Functions directory stays at the repository root. Turnstile local development requires a site key configured for the local hostname and matching secret.

The quote endpoint accepts JSON POST requests from the same origin, validates and bounds fields, checks the server-side honeypot, verifies Turnstile, applies a 5 requests / 10-minute per-IP window through Cloudflare KV (with an IP hash as the key), escapes email HTML, and submits to Resend. It requires `TURNSTILE_SECRET`, `RESEND_API_KEY`, `QUOTE_TO`, `QUOTE_FROM`, and KV binding `QUOTE_RATE_LIMIT`.

## Domain routing

`functions/_middleware.js` performs a host-aware 301 from `www.emretekstil.com` to the apex domain, preserving path and query. Cloudflare Pages `_redirects` is path-based; configure both custom domains and ensure DNS/SSL are active. If a dashboard Bulk Redirect or redirect rule is preferred, use one canonical host redirect there and remove the middleware to avoid maintaining two rules.

## Security headers

Cloudflare Pages applies `_headers` to static responses. Review the CSP in preview after enabling optional services; any newly added third-party origin must be narrowly added to the matching directive. HSTS is served by Cloudflare with a one year max-age. Before requesting preload, verify HTTPS on every subdomain and meet the browser preload list requirements.

## Release-day checklist

- Attach apex and `www` domains, confirm DNS and SSL, and test the canonical redirect.
- Create production Turnstile keys, Cloudflare KV namespace binding, Resend API key, verified sender, recipient and `.dev.vars`/Pages environment values.
- Confirm CSP and cache headers in browser devtools on the Pages preview.
- Run `pnpm run release:check`, then submit one genuine test quote and confirm delivery/reply routing, rate limit and fallback behavior.
- Add the production sitemap to Search Console, verify indexing and canonical host, and add the GA4 measurement ID only after the privacy/legal decision and consent behavior are approved.
- Confirm `/404.html`, sitemap, hreflang targets and legal/certificate metadata on the deployed host.
