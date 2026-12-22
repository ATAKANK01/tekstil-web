import fs from 'node:fs/promises';

for (const [file, label] of [['404.html', 'Menüyü aç'], ['en/404.html', 'Open menu']]) {
  let html = await fs.readFile(file, 'utf8');
  if (!html.includes('class="menu-toggle"')) {
    html = html.replace(
      /(<img src="\/public\/images\/brand\/emre-tekstil-logo-horizontal\.png"[^>]*><\/a>)(<nav class="main-nav")/,
      `$1<button class="menu-toggle" type="button" aria-label="${label}" aria-expanded="false" aria-controls="main-navigation"><span></span><span></span></button>$2`
    );
  }
  html = html.replace(/<nav class="main-nav"(?: id="main-navigation")*/, '<nav class="main-nav" id="main-navigation"');
  if (!html.includes('/script.js')) {
    html = html.replace('</main></body></html>', '</main><script src="/public/site-config.js" defer></script><script src="/script.js" defer></script></body></html>');
  }
  await fs.writeFile(file, html);
}
