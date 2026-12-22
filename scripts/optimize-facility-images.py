from html.parser import HTMLParser
from pathlib import Path
from PIL import Image, ImageOps
import re

ROOT = Path(__file__).resolve().parent.parent
FACILITY = ROOT / 'public' / 'images' / 'facility'
for path in sorted(FACILITY.glob('plant-*')):
    if path.suffix.lower() not in {'.jpg', '.webp'}:
        continue
    with Image.open(path) as source:
        image = ImageOps.exif_transpose(source)
        if max(image.size) <= 2000:
            continue
        image.thumbnail((2000, 2000), Image.Resampling.LANCZOS)
        options = {'optimize': True}
        if source.info.get('icc_profile'):
            options['icc_profile'] = source.info['icc_profile']
        if path.suffix.lower() == '.jpg':
            image.convert('RGB').save(path, quality=88, progressive=True, **options)
        else:
            image.save(path, 'WEBP', quality=84, method=6, **options)
        print(f'Optimized {path.relative_to(ROOT)} to {image.width}x{image.height}')

def image_size_for(src, page):
    if src.startswith(('http:', 'https:', 'data:', '//')):
        return None
    path = (ROOT if src.startswith('/') else page.parent) / src.split('?', 1)[0].split('#', 1)[0].lstrip('/')
    try:
        with Image.open(path) as image:
            return image.size
    except (OSError, ValueError):
        return None

def update_tag(match, page):
    tag = match.group(0)
    source = re.search(r'\bsrc="([^"]+)"', tag)
    if not source:
        return tag
    size = image_size_for(source.group(1), page)
    if not size:
        return tag
    for key, value in zip(('width', 'height'), size):
        pattern = rf'\b{key}="[^"]*"'
        replacement = f'{key}="{value}"'
        tag = re.sub(pattern, replacement, tag, count=1) if re.search(pattern, tag) else tag[:-1] + f' {replacement}>'
    return tag

for page in ROOT.rglob('*.html'):
    if 'templates' in page.parts:
        continue
    html = page.read_text(encoding='utf-8')
    updated = re.sub(r'<img\b[^>]*>', lambda match: update_tag(match, page), html)
    if updated != html:
        page.write_text(updated, encoding='utf-8')
