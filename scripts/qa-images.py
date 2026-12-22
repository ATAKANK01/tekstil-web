from html.parser import HTMLParser
from pathlib import Path
from PIL import Image
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
errors = []
image_files = sorted([*ROOT.joinpath('public/images').rglob('*.jpg'), *ROOT.joinpath('public/images').rglob('*.webp')])
for path in image_files:
    try:
        with Image.open(path) as image:
            image.verify()
    except Exception as exc:
        errors.append(f'Invalid image file: {path.relative_to(ROOT)} ({exc})')

class ImageRefs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'img' and attrs.get('src'):
            self.refs.append((attrs['src'], attrs.get('width'), attrs.get('height'), 'img'))
        if tag == 'source' and attrs.get('srcset'):
            for candidate in attrs['srcset'].split(','):
                self.refs.append((candidate.strip().split()[0], None, None, 'source'))

page_count = 0
for page in ROOT.rglob('*.html'):
    if 'templates' in page.parts:
        continue
    parser = ImageRefs()
    parser.feed(page.read_text(encoding='utf-8'))
    page_count += 1
    for raw, width, height, kind in parser.refs:
        if raw.startswith(('http:', 'https:', 'data:', '//')):
            continue
        candidate = ROOT if raw.startswith('/') else page.parent
        target = (candidate / raw.split('?', 1)[0].split('#', 1)[0].lstrip('/')).resolve()
        if not target.is_file():
            errors.append(f'{page.relative_to(ROOT)}: missing {kind} image {raw}')
            continue
        if kind != 'img' or not width or not height:
            continue
        try:
            with Image.open(target) as image:
                actual_w, actual_h = image.size
            declared_w, declared_h = int(width), int(height)
            if abs(declared_w / declared_h - actual_w / actual_h) > 0.002:
                errors.append(f'{page.relative_to(ROOT)}: {raw} declares {declared_w}x{declared_h}, actual ratio {actual_w}x{actual_h}')
        except (OSError, ValueError) as exc:
            errors.append(f'{page.relative_to(ROOT)}: cannot inspect {raw} ({exc})')

all_image_files = sorted([*ROOT.joinpath('public/images').rglob('*.jpg'), *ROOT.joinpath('public/images').rglob('*.webp'), *ROOT.joinpath('public/images').rglob('*.png')])
stems = {(path.parent, path.stem, path.suffix.lower()) for path in all_image_files}
for directory, stem, extension in stems:
    if extension == '.jpg' and (directory, stem, '.webp') not in stems:
        errors.append(f'Missing WebP companion for {directory.relative_to(ROOT) / (stem + extension)}')
    if extension == '.webp' and not any((directory, stem, other) in stems for other in ('.jpg', '.png')):
        errors.append(f'Missing JPG/PNG companion for {directory.relative_to(ROOT) / (stem + extension)}')
    if extension == '.jpg' and (directory, stem, '.webp') in stems:
        with Image.open(directory / f'{stem}.jpg') as jpg, Image.open(directory / f'{stem}.webp') as webp:
            if abs(jpg.width / jpg.height - webp.width / webp.height) > 0.002:
                errors.append(f'JPG/WebP aspect ratio mismatch: {directory.relative_to(ROOT) / stem}')

oversized = []
for path in image_files:
    if path.parent.name != 'facility' or not re.fullmatch(r'plant-\d+\.(?:jpg|webp)', path.name):
        continue
    with Image.open(path) as image:
        if max(image.size) > 2000:
            oversized.append(f'{path.relative_to(ROOT)}: {image.width}x{image.height}')

print(f'Checked {page_count} pages and {len(image_files)} JPG/WebP files.')
if oversized:
    errors.extend(['Facility images above 2000px: ' + item for item in oversized])
if errors:
    print('\n'.join(errors))
    sys.exit(1)
print('All image files, page references, companions and declared aspect ratios are valid; facility images stay within 2000px.')
