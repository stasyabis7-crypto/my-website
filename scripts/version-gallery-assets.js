// Content-address the gallery assets: the hosting CDN ignores query versions.
// Run only in the deployment checkout, after source checks have passed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
// Dependencies precede their importers, so a token change also versions its CSS.
const assets = [
  ...Array.from({ length: 40 }, (_, i) =>
    `components/page-hero/pictures/sphere-${String(i + 1).padStart(2, '0')}.webp`),
  'components/site-brand/logo.svg',
  'components/site-brand/logo-en.svg',
  'components/site-brand/logo-contrast.js',
  'about/media/about-portrait.webp',
  'projects/playground/media/typorobot-streetwear-collage.webp',
  'projects/playground/media/typorobot-rock-collage.webp',
  'projects/playground/media/typorobot-2111.webp',
  'projects/playground/media/typorobot-moscow-tmr.webp',
  'projects/playground/media/typorobot-blue-fragments.webp',
  'projects/playground/media/typorobot-meladze-forever.webp',
  'projects/playground/media/typorobot-red-rays.webp',
  'projects/playground/media/typorobot-dotted-numbers.webp',
  'projects/playground/media/typorobot-monochrome-band.jpg',
  ...['diamonds-4d5df9-1600', 'hexagons-e8fec0-1600', 'triangles-d998f4-1600', 'white-network-1600']
    .flatMap(name => [`projects/playground/media/${name}.mp4`, `projects/playground/media/${name}-poster.webp`]),
  'components/hero-mood/media/hero-desktop-v2.mp4',
  'components/hero-mood/media/hero-mobile-v2.mp4',
  'components/hero-mood/media/hero-desktop.webp',
  'components/hero-mood/media/hero-mobile.webp',
  'cv.pdf',
  'cv-en.pdf',
  'projects/swtec-medical/patient-app/covers/feed-cover-patient-points-1500x1800.webp',
  'projects/avito-charity/wild-animal-help/covers/feed-cover-wild-animal-help-1500x1800.webp',
  'projects/avito-charity/anti-bullying/covers/feed-cover-anti-bullying-1500x1800.webp',
  'projects/avito-charity/subscription/covers/feed-cover-324719911-1500x1800-en.webp',
  'projects/avito-charity/subscription/covers/feed-cover-subscription-payment-loop-1500x1800-en.mp4',
  'projects/avito-charity/subscription/media/donation-flow/kind-subscription-300-flow-mobile-1500x1800-en.mp4',
  'projects/avito-charity/subscription/media/donation-flow/kind-subscription-300-flow-mobile-poster.webp',
  'projects/ozon-crm/customer-segments/media/research/marketplace-reference-revenue.webp',
  'projects/ozon-crm/customer-segments/media/research/marketplace-reference-homie.webp',
  'projects/ozon-crm/customer-segments/media/summary/dashboard-before-3840x1680.webp',
  'projects/ozon-crm/customer-segments/media/setup/recommendation-settings-v3-3840x1680.webp',
  'projects/articles/covers/skill-sets-cover-1600.webp',
  'projects/articles/covers/inclusive-design-cover-1600.webp',
  'projects/articles/covers/date-selector-cover-1600.webp',
  'projects/articles/covers/text-input-cover-1600.webp',
  'projects/articles/covers/triz-cover-1600.webp',
  'projects/articles/covers/designers-workflow-cover-1600.webp',
  'projects/articles/covers/lottie-plugin-cover-1600.webp',
  'projects/articles/covers/product-metrics-cover-1600.webp',
  'projects/articles/covers/product-designer-interview-cover-1600.webp',
  'projects/articles/covers/dump-2024-cover-1600.webp',
  'projects/articles/covers/designprosmotr-2023-cover-1600.webp',
  'projects/articles/covers/design-weekend-suzdal-2023-cover-1600.webp',
  'projects/articles/covers/designprosmotr-2024-cover-1600.webp',
  'projects/articles/covers/insula-ancient-rome-cover-1600.webp',
  'projects/articles/covers/bystander-effect-cover-1600.webp',
  'projects/articles/covers/markthal-cover-1600.webp',
  'projects/articles/covers/japan-trip-2024-cover-1600.webp',
  'site/languages/english-copy.js',
  'site/languages/editorial-copy.js',
  'site/languages/russian-copy.js',
  'site/languages/media.js',
  'site/language.js',
  ...fs.readdirSync(path.join(root, 'projects/articles/covers')).filter(name => name.endsWith('-diagram.svg')).sort().map(name => 'projects/articles/covers/' + name),
  'projects/articles/articles.js',
  'components/article-catalog/article-catalog.js',
  'components/skills-radar/skills-radar.css',
  'components/skills-radar/skills-radar.js',
  'about/about.css',
  'about/about.js',
  'styles/fonts.css',
  'styles/typography.css',
  'site/typography-rules.js',
  'site/theme.js',
  'styles/buttons.css',
  'components/site-chrome/layout-chrome.js',
  'styles/card-tokens.css',
  'components/hero-mood/hero-layout.css',
  'components/hero-mood/hero-viewport.js',
  'components/hero-mood/hero-spheres.js',
  'components/hero-mood/hero-video.js',
  'components/project-feed/feed-entry.js',
  'components/fridge-magnets/fridge-layout.json',
  'components/fridge-magnets/yellow-fridge.svg',
  'components/fridge-magnets/magnet-letters.svg',
  'components/fridge-magnets/fridge-magnets.css',
  'components/fridge-magnets/fridge-magnets.js',
  'styles/layout.css',
  'components/project-cards/project-cards.css',
  'components/page-hero/page-hero.css',
  'components/page-hero/page-hero.js',
  'components/page-spinner/page-spinner.js',
  'components/page-spinner/page-spinner.css',
  'components/page-motion/page-motion.js',
  'components/site-chrome/site-chrome.css',
  'components/site-chrome/site-chrome.js',
  'components/case-toc/case-toc.js',
  'components/image-reveal/image-reveal.css',
  'components/image-reveal/image-reveal.js',
  'pages/home/data/projects.js',
  'components/chip-scroller/chip-scroller.css',
  'components/chip-scroller/chip-scroller.js',
  'components/project-feed/project-feed.css',
  'components/project-feed/project-feed.js',
  // Everything else the pages link: the CDN caches a ?v= URL forever, so a
  // visit during a partial FTP upload would pin an old file under a new URL.
  'styles/scale.css',
  'styles/spacing.css',
  'styles/theme.css',
  'styles/button-hover.css',
  'components/icons/social/linkedin-round.svg',
  'components/icons/social/telegram-channel.webp',
  'components/icons/arrows/arrow-upward.svg',
  'components/icons/icons.css',
  'components/site-header/header.css',
  'components/site-footer/footer.css',
  'components/content-reveal/content-reveal.css',
  'components/content-reveal/content-reveal.js',
  'components/page-motion/page-motion.css',
  'components/page-loader/page-loader.css',
  'components/page-loader/page-loader.js',
  'components/case-blocks/case-blocks.css',
  'components/case-blocks/case-blocks.js',
  'components/responsive-video/responsive-video.js',
  'components/responsive-video/lazy-video.js',
  'components/case-cards/case-cards.css',
  'components/case-cards/case-cards.js',
  'components/case-grid/case-grid.css',
  'components/case-problem-banners/case-problem-banners.css',
  'components/case-problem-banners/case-problem-banners.js',
  'components/segment-selector/segment-selector.css',
  'components/case-grid/banner-scene.js',
  'components/offer-selector/offer-selector.css',
  'components/message-banner/message-banner.css',
  'components/case-slideshow/case-slideshow.css',
  'components/case-slideshow/case-slideshow.js',
  'components/case-lightbox/case-lightbox.css',
  'components/case-lightbox/case-lightbox.js',
  'components/case-toc/case-toc.css',
  'components/project-cards/project-cards.js',
  'projects/articles/articles.css',
  'projects/posts/posts.css',
  'projects/playground/playground.css',
  'site/analytics-config.js',
  'site/analytics.js',
  'site/haptics.js',
];
const names = new Map();
function rewrite(source) {
  for (const [original, versioned] of names) {
    source = source.replaceAll(original, versioned);
  }
  return source;
}
for (const asset of assets) {
  const binary = /\.(?:webp|jpe?g|pdf|mp4|webm)$/.test(asset);
  const source = binary ? fs.readFileSync(path.join(root, asset)) :
    rewrite(fs.readFileSync(path.join(root, asset), 'utf8'));
  const ext = path.extname(asset);
  const original = path.basename(asset);
  // HTML-ссылки переписываются по имени файла, поэтому имена в списке
  // обязаны быть уникальными: два page.css получили бы один хеш.
  if (names.has(original)) throw new Error(`Duplicate asset name ${original}: rename ${asset}`);
  const hash = crypto.createHash('sha256').update(source).digest('hex').slice(0, 12);
  const versioned = `${path.basename(asset, ext)}.${hash}${ext}`;
  fs.writeFileSync(path.join(root, path.dirname(asset), versioned), source);
  names.set(original, versioned);
}
function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) visit(filename);
    else if (entry.name.endsWith('.html')) {
      const source = fs.readFileSync(filename, 'utf8');
      const output = rewrite(source);
      if (source !== output) fs.writeFileSync(filename, output);
    }
  }
}
visit(root);
console.log(`Versioned ${names.size} gallery assets and their HTML references.`);
