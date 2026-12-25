import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const origin = 'https://emretekstil.com';
const failures = [];
const resolvePage = (raw, source) => {
  const url = new URL(raw, origin);
  if (url.origin !== origin) return;
  const pathname = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const candidates = !pathname
    ? [path.join(root, 'index.html')]
    : pathname.endsWith('/')
      ? [path.join(root, pathname, 'index.html')]
      : [path.join(root, pathname), path.join(root, `${pathname}.html`), path.join(root, pathname, 'index.html')];
  if (!candidates.some((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile())) {
    failures.push(`${path.relative(root, source)} -> missing ${url.pathname}`);
  }
};

const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
for (const url of sitemapUrls) resolvePage(url, path.join(root, 'sitemap.xml'));

const pages = [];
const walk = (folder) => fs.readdirSync(folder, { withFileTypes: true }).forEach((entry) => {
  if (['node_modules', '.git', '.wrangler', 'dist', 'qa-screenshots', 'qa-screenshots-before', 'templates'].includes(entry.name)) return;
  const target = path.join(folder, entry.name);
  if (entry.isDirectory()) walk(target);
  else if (entry.name.endsWith('.html')) pages.push(target);
});
walk(root);
let hreflangCount = 0;
for (const page of pages) {
  const html = fs.readFileSync(page, 'utf8');
  for (const [, href] of html.matchAll(/<link\b[^>]*rel=["']alternate["'][^>]*hreflang=["'][^"']+["'][^>]*href=["']([^"']+)["'][^>]*>/gi)) {
    resolvePage(href, page);
    hreflangCount++;
  }
}

console.log(`Checked ${sitemapUrls.length} sitemap URLs and ${hreflangCount} hreflang targets.`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('All sitemap and hreflang page targets exist.');
}
