from html.parser import HTMLParser
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}
class MarkupCheck(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.errors = []
        self.ids = set()
        self.duplicates = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get('id'):
            if attrs['id'] in self.ids: self.duplicates.append(attrs['id'])
            self.ids.add(attrs['id'])
        if tag not in VOID: self.stack.append((tag, self.getpos()[0]))
    def handle_endtag(self, tag):
        if not self.stack:
            self.errors.append(f'Unexpected closing </{tag}> at line {self.getpos()[0]}')
        elif self.stack[-1][0] == tag:
            self.stack.pop()
        elif tag in [name for name, _ in self.stack]:
            self.errors.append(f'Misnested </{tag}> at line {self.getpos()[0]}, expected </{self.stack[-1][0]}>')
            while self.stack and self.stack[-1][0] != tag: self.stack.pop()
            if self.stack: self.stack.pop()

files = [p for p in ROOT.rglob('*.html') if 'templates' not in p.parts]
issues=[]
for file in files:
    parser=MarkupCheck()
    parser.feed(file.read_text(encoding='utf-8'))
    parser.close()
    if parser.stack: parser.errors.append('Unclosed: '+', '.join(f'<{name}> line {line}' for name,line in parser.stack[-8:]))
    if parser.duplicates: parser.errors.append('Duplicate IDs: '+', '.join(parser.duplicates))
    if parser.errors: issues.append(f'{file.relative_to(ROOT)}: '+ '; '.join(parser.errors))
print(f'Parsed tag nesting and IDs on {len(files)} HTML pages.')
if issues:
    print('\n'.join(issues)); sys.exit(1)
print('No unclosed/misnested tags or duplicate IDs found.')
