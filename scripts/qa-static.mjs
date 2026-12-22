import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  if (entry.isDirectory() && ['node_modules', '.git', '.wrangler', 'dist', 'qa-screenshots', 'media-source'].includes(entry.name)) return [];
  const file = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(file) : [file];
});
const htmlFiles = walk(root).filter((file) => file.endsWith('.html') && !file.includes(`${path.sep}templates${path.sep}`));
const failures = [];
let pageCount = 0;
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`, 'i'))?.[1];

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  pageCount++;
  const isLegal = /(?:^|[\\/])(?:kvkk|privacy)\.html$/i.test(file);
  if (!isLegal && /\[[^\]]+\]/.test(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ''))) failures.push(`${path.relative(root, file)}: bracket placeholder in HTML`);
  for (const tag of html.match(/<(?:a|img|source|script|link|iframe|video|audio|form)\b[^>]*>/gi) ?? []) {
    const tagName = tag.match(/^<(\w+)/)?.[1].toLowerCase();
    const attrs = tagName === 'source' ? ['src', 'srcset'] : ['href', 'src', 'poster', 'action'];
    for (const name of attrs) {
      const value = attr(tag, name);
      if (!value || /^(?:#|https?:|mailto:|tel:|data:|javascript:|\{\{)/i.test(value)) continue;
      const first = value.split(',')[0].trim().split(/\s+/)[0];
      const local = decodeURIComponent(first.split(/[?#]/)[0]);
      if (!local) continue;
      const target = path.resolve(local.startsWith('/') ? root : path.dirname(file), local.replace(/^\//, ''));
      if (!target.startsWith(root + path.sep) && target !== root) failures.push(`${path.relative(root, file)}: unsafe path ${value}`);
      else if (name === 'action' && local.startsWith('/api/')) {
        const functionTarget = path.join(root, 'functions', `${local.replace(/^\//, '')}.js`);
        if (!fs.existsSync(functionTarget)) failures.push(`${path.relative(root, file)}: missing Pages Function ${value}`);
      }
      else if (!fs.existsSync(target)) {
        const routeTarget = local.startsWith('/') ? path.resolve(root, `${local.replace(/^\//, '')}.html`) : path.resolve(path.dirname(file), `${local}.html`);
        const indexTarget = local === '/' || local.endsWith('/') ? path.join(target, 'index.html') : null;
        if (!fs.existsSync(routeTarget) && !(indexTarget && fs.existsSync(indexTarget))) failures.push(`${path.relative(root, file)}: missing ${name} ${value}`);
      }
    }
  }
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(match[1]); } catch { failures.push(`${path.relative(root, file)}: invalid JSON-LD`); }
  }
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!attr(match[0], 'width') || !attr(match[0], 'height')) failures.push(`${path.relative(root, file)}: img missing width/height`);
  }
}
console.log(`Scanned ${pageCount} HTML pages.`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else console.log('No missing local references, JSON-LD parse errors, or visible HTML placeholders found.');
