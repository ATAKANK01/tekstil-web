import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages = ['certificates.html', 'en/certificates.html'];
const errors = [];
const documents = new Set();

for (const page of pages) {
  const html = await fs.readFile(path.join(root, page), 'utf8');
  const cardPattern = /<article\b[^>]*data-cert-card[^>]*data-cert="([^"]+)"[^>]*>[\s\S]*?<source\s+type="image\/webp"\s+srcset="([^"]+)"/g;
  for (const match of html.matchAll(cardPattern)) {
    const [, jpegPath, webpPath] = match;
    const normalizedWebp = jpegPath.replace(/\.jpe?g$/i, '.webp');
    if (webpPath !== normalizedWebp) errors.push(`${page}: source mismatch for ${jpegPath}`);
    for (const relativePath of [jpegPath, webpPath]) {
      const absolutePath = path.resolve(path.dirname(path.join(root, page)), relativePath);
      try { await fs.access(absolutePath); }
      catch { errors.push(`${page}: missing ${relativePath}`); }
    }
    documents.add(path.resolve(path.dirname(path.join(root, page)), jpegPath));
  }
}

if (documents.size !== 4) errors.push(`Expected 4 unique certificate documents, found ${documents.size}`);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Verified ${documents.size} certificate JPG/WebP pairs used by previews and dialogs.`);
}
