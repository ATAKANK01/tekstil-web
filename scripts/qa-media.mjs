import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const optimize = process.argv.includes('--optimize');
const { chromium } = await import('playwright');

async function walk(dir) {
  const files = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', '.wrangler', 'dist', 'qa-screenshots', 'qa-screenshots-before'].includes(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(file)); else files.push(file);
  }
  return files;
}

const publicFiles = (await walk(path.join(root, 'public'))).filter((file) => /\.(?:jpe?g|webp|png)$/i.test(file));
const launchOptions = { headless: true, args: ['--disable-gpu', '--no-sandbox'] };
const winChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (process.platform === 'win32' && fsSync.existsSync(winChrome)) launchOptions.executablePath = winChrome;
const browser = await chromium.launch(launchOptions);
const page = await browser.newPage();
const dimensions = new Map();
const resized = [];
const errors = [];
try {
  await page.setContent('<canvas></canvas>');
  for (const file of publicFiles) {
    let bytes = await fs.readFile(file);
    const ext = path.extname(file).toLowerCase();
    const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : `image/${ext.slice(1)}`;
    const result = await page.evaluate(async ({ encoded, mime, optimize }) => {
      const image = new Image();
      image.src = `data:${mime};base64,${encoded}`;
      await image.decode();
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      if (!optimize || Math.max(width, height) <= 2000) return { width, height };
      const scale = 2000 / Math.max(width, height);
      const canvas = document.querySelector('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      canvas.getContext('2d', { alpha: false }).drawImage(image, 0, 0, canvas.width, canvas.height);
      const outputType = mime === 'image/webp' ? 'image/webp' : mime === 'image/png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, outputType, outputType === 'image/jpeg' ? 0.88 : 0.84));
      const data = await new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.readAsDataURL(blob); });
      return { width: canvas.width, height: canvas.height, data };
    }, { encoded: bytes.toString('base64'), mime, optimize });
    if (result.data) {
      bytes = Buffer.from(result.data, 'base64');
      await fs.writeFile(file, bytes);
      resized.push(`${path.relative(root, file)} ${result.width}×${result.height}`);
    }
    dimensions.set(path.resolve(file).toLowerCase(), { width: result.width, height: result.height });
  }

  const htmlFiles = (await walk(root)).filter((file) => file.endsWith('.html') && !file.includes(`${path.sep}dist${path.sep}`));
  for (const htmlFile of htmlFiles) {
    const html = await fs.readFile(htmlFile, 'utf8');
    for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
      const tag = match[0];
      const src = tag.match(/\bsrc="([^"]+)"/i)?.[1];
      if (!src || /^(?:[a-z]+:|\/\/|data:)/i.test(src)) continue;
      const sourcePath = src.startsWith('/') ? path.resolve(root, src.slice(1)) : path.resolve(path.dirname(htmlFile), src);
      const actual = dimensions.get(sourcePath.toLowerCase());
      if (!actual) continue;
      const declaredWidth = Number(tag.match(/\bwidth="(\d+)"/i)?.[1] || 0);
      const declaredHeight = Number(tag.match(/\bheight="(\d+)"/i)?.[1] || 0);
      if (!declaredWidth || !declaredHeight) errors.push(`Missing width/height: ${path.relative(root, htmlFile)} · ${src}`);
      else if (Math.abs(declaredWidth / declaredHeight - actual.width / actual.height) > 0.012) {
        errors.push(`Aspect ratio mismatch: ${path.relative(root, htmlFile)} · ${src} declared ${declaredWidth}×${declaredHeight}, actual ${actual.width}×${actual.height}`);
      }
    }
  }
} finally { await browser.close(); }

const video = path.join(root, 'public/videos/emre-tekstil-uretim.webm');
const videoMp4 = path.join(root, 'public/videos/emre-tekstil-uretim.mp4');
const videoStat = await fs.stat(video).catch(() => null);
const videoMp4Stat = await fs.stat(videoMp4).catch(() => null);
console.log(`Checked ${publicFiles.length} JPG/WebP/PNG assets.`);
console.log(`Production video (WebM): ${videoStat ? (videoStat.size / 1_000_000).toFixed(2) + ' MB' : 'missing'} (target <4 MB).`);
console.log(`Production video (MP4): ${videoMp4Stat ? (videoMp4Stat.size / 1_000_000).toFixed(2) + ' MB' : 'missing'} (target <4 MB).`);
if (videoMp4Stat && videoMp4Stat.size >= 4_000_000) console.warn(`Warning: MP4 fallback video is ${(videoMp4Stat.size / 1_000_000).toFixed(2)} MB (recommend compressing below 4 MB).`);
if (videoStat && videoStat.size >= 4_000_000) errors.push(`Production video exceeds the 4 MB target: ${videoStat.size} bytes`);
if (resized.length) console.log(`Resized ${resized.length} assets above 2000px:\n- ${resized.join('\n- ')}`);
else if (optimize) console.log('No images above 2000px required resizing.');
if (errors.length) {
  console.error(`Media QA failed (${errors.length}):\n- ${errors.join('\n- ')}`);
  process.exitCode = 1;
} else console.log('All local image declarations have matching real aspect ratios and dimensions.');
