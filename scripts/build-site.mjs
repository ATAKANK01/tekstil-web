import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const output = path.resolve(root, 'dist');
if (!output.startsWith(`${root}${path.sep}`)) throw new Error('Refusing to build outside the project directory.');
await fs.rm(output, { recursive: true, force: true });
await fs.mkdir(output, { recursive: true });
const files = [
  'index.html','certificates.html','kvkk.html','404.html','styles.css','script.js','product-page.js','products.json',
  'site.webmanifest','sitemap.xml','robots.txt','_headers','_redirects','public','en','urunler','.well-known'
];
for (const relative of files) {
  const source = path.join(root, relative);
  await fs.access(source);
  await fs.cp(source, path.join(output, relative), { recursive: true });
}
const configSource = await fs.readFile(path.join(root, 'public/site-config.js'), 'utf8');
const configuredEmail = configSource.match(/\bemail:\s*'([^']+)'/)?.[1];
if (!configuredEmail) throw new Error('site-config.js has no email for security.txt.');
const securityFile = path.join(output, '.well-known/security.txt');
let securityText = await fs.readFile(securityFile, 'utf8');
securityText = securityText.replace(/^Contact:.*$/m, `Contact: mailto:${configuredEmail}`)
  .replace(/^Expires:.*$/m, `Expires: ${new Date(Date.now() + 360 * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z')}`);
await fs.writeFile(securityFile, securityText);
// Fingerprint executable assets so immutable caching is safe across deployments.
let stylesheet = await fs.readFile(path.join(output, 'styles.css'), 'utf8');
stylesheet = stylesheet.replace(/url\((\s*['"]?)public\//g, 'url($1../public/');
await fs.writeFile(path.join(output, 'styles.css'), stylesheet);
const names = ['styles.css', 'script.js', 'product-page.js'];
const fingerprints = {};
for (const name of names) {
  const bytes = await fs.readFile(path.join(output, name));
  const hash = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  const next = name.replace(/^(.*)\.(css|js)$/, `$1.${hash}.$2`);
  await fs.mkdir(path.join(output, 'assets'), { recursive: true });
  await fs.rename(path.join(output, name), path.join(output, 'assets', next));
  fingerprints[name] = `assets/${next}`;
}
async function rewriteHtml(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await rewriteHtml(file);
    else if (entry.name.endsWith('.html')) {
      let html = await fs.readFile(file, 'utf8');
      for (const [oldName, newName] of Object.entries(fingerprints)) html = html.replaceAll(oldName, newName);
      html = html.replaceAll('https://emretekstil.com/index.html', 'https://emretekstil.com/').replaceAll('https://emretekstil.com/en/index.html', 'https://emretekstil.com/en/').replace(/https:\/\/emretekstil\.com([^"\s<>]*?)\.html(?=["\s<>])/g, 'https://emretekstil.com$1');
      html = html.replaceAll('href="/index', 'href="/').replaceAll('href="/en/index', 'href="/en/')
        .replaceAll('href="en/index"', 'href="/en/"').replaceAll('href="../index"', 'href="/"');
      html = html.replaceAll('https://emretekstil.com/en/index', 'https://emretekstil.com/en/').replaceAll('https://emretekstil.com/index', 'https://emretekstil.com/');
      html = html.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/gi, (tag, open, raw, close) => {
        try {
          const data = JSON.parse(raw);
          const types = Array.isArray(data['@type']) ? data['@type'] : [data['@type']];
          if (types.includes('LocalBusiness') && data.address) data.address = { ...data.address, streetAddress: 'Cihangir Mah. Güvercin Cad. No: 4, İç Kapı: 75', addressLocality: 'Avcılar', addressRegion: 'İstanbul', addressCountry: 'TR' };
          const serialized = JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
          return `${open}${serialized}${close}`;
        } catch { return tag; }
      });
      if (!/"@type":"WebSite"/.test(html)) html = html.replace('</head>', '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Emre Tekstil","url":"https://emretekstil.com/"}</script></head>');
      await fs.writeFile(file, html);
    }
  }
}
await rewriteHtml(output);
const urls = [];
async function collectPages(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) await collectPages(absolute);
    else if (entry.name.endsWith('.html') && entry.name !== '404.html') {
      const rel = path.relative(output, absolute).replaceAll('\\', '/');
      const route = rel === 'index.html' ? '/' : rel === 'en/index.html' ? '/en/' : `/${rel.replace(/\.html$/, '')}`;
      const stat = await fs.stat(absolute);
      urls.push({ route, date: stat.mtime.toISOString().slice(0, 10) });
    }
  }
}
await collectPages(output);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.sort((a,b) => a.route.localeCompare(b.route)).map(({route,date}) => `  <url><loc>https://emretekstil.com${route}</loc><lastmod>${date}</lastmod></url>`).join('\n')}\n</urlset>\n`;
await fs.writeFile(path.join(output, 'sitemap.xml'), sitemap);
await fs.writeFile(path.join(root, 'sitemap.xml'), sitemap);
console.log(`Built Cloudflare Pages static output in ${path.relative(root, output)}; Functions remain at repository root.`);
