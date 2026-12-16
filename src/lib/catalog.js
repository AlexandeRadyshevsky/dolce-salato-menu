/* Хелперы каталога. Структура категорий и порядок — строго по PDF-каталогу
   (src/data/menu.json → categories, поле parent задаёт подкатегории «Заправок»). */

export const topCategories = (data) => data.categories.filter((c) => !c.parent);

export const childrenOf = (data, cat) => data.categories.filter((c) => c.parent === cat.id);

export const findCategory = (data, slug) => data.categories.find((c) => c.slug === slug);

export const categoryById = (data, id) => data.categories.find((c) => c.id === id);

/* Все товары категории, включая товары подкатегорий */
export function productsOf(data, cat) {
  return [...cat.products, ...childrenOf(data, cat).flatMap((c) => c.products)];
}

export const countOf = (data, cat) => productsOf(data, cat).length;

export const totalProducts = (data) => data.categories.reduce((n, c) => n + c.products.length, 0);

export const catPath = (cat) => '/catalog/' + cat.slug;
export const productPath = (cat, p) => '/catalog/' + cat.slug + '/' + p.slug;
export const hasPackageShadow = (p) => ['spagetti-amadio-optom', 'linguine-amadio-optom'].includes(p.slug);

// Target bottle height, as a percentage of the square image frame.
const bottleHeights = {
  250: 67,
  500: 76,
  750: 83,
  1000: 88,
  5000: 89,
};

// Retail jar photos share the same crop, even when the jars have different weights.
const retailJarBounds = [8.4, 91];
const retailJarHeights = new Map([
  ['210 г', 49],
  ['225 г', 54],
  ['280 г', 67],
  ['295 г', 73],
  ['320 г', 79],
  ['340 г', 85],
]);

export function productImageFrame(product, className) {
  if (hasPackageShadow(product)) return { className: `${className} package-shadow` };

  const classes = [className];
  const style = {};
  const isRetailJar = product.image?.includes('/catalog/liniya-riteyl/');
  const jarHeight = isRetailJar ? retailJarHeights.get(product.format) : undefined;
  const bounds = jarHeight ? retailJarBounds : product.image_bottle_bounds;
  if (bounds) {
    const [top, base] = bounds;
    const height = jarHeight ?? bottleHeights[product.image_bottle_volume] ?? 81.5;
    const scale = height / (base - top);
    classes.push('scaled-packshot');
    style['--packshot-scale'] = scale;
    style['--packshot-offset'] = `${90.5 - base * scale}%`;
  }
  if (!product.image_lighting) return { className: classes.join(' '), style };

  const [center, base, width, angle] = product.image_lighting;
  const isPackagedVegetable = isRetailJar || product.image.includes('/catalog/ovoshchi/');
  const isVinegar = product.image.includes('/catalog/uksus/');
  const isDressing = isVinegar || product.image.includes('/catalog/olivkovoe-maslo/');
  const isRice = product.image.includes('/catalog/ris/');
  const isDessert = product.image.includes('/catalog/deserty/');
  const isHolidayProduct = product.image.includes('/catalog/prazdnichnaya-produktsiya/');
  const contactOnly = /\/catalog\/(ris|muka|deserty|prazdnichnaya-produktsiya|kremy-i-sousy)\//.test(product.image);
  classes.push('oil-studio');
  Object.assign(style, {
    '--oil-center': `${center}%`,
    '--oil-base': `${base}%`,
    '--oil-shadow-width': `${width}%`,
    '--contact-angle': angle === undefined ? undefined : `${angle}deg`,
  });

  if (isPackagedVegetable || isVinegar) classes.push('studio-softbox');
  if (isPackagedVegetable) classes.push('studio-container');
  if (isDressing) classes.push('studio-dressing');
  if (contactOnly) classes.push('studio-contact');
  if (isRice) classes.push('studio-rice');
  if (product.image.includes('/catalog/muka/')) classes.push('studio-flour');
  if (isDessert) classes.push('studio-dessert');
  if (isHolidayProduct) classes.push('studio-holiday');
  if (product.image_secondary_shadow) {
    const [secondaryCenter, secondaryBase, secondaryWidth] = product.image_secondary_shadow;
    classes.push('studio-contact-pair');
    style['--secondary-center'] = `${secondaryCenter}%`;
    style['--secondary-base'] = `${secondaryBase}%`;
    style['--secondary-width'] = `${secondaryWidth}%`;
  }
  if (product.image_shadow_crop) {
    classes.push('studio-shadow-crop');
    style['--shadow-crop'] = `polygon(0 0, 100% 0, ${product.image_shadow_crop})`;
  }

  return { className: classes.join(' '), style };
}

export const asset = (rel) => (rel ? import.meta.env.BASE_URL + rel : null);

/* Превью карточек и поиска имеют суффикс -600 и тот же формат, что оригинал. */
export const thumb = (rel) => (rel ? asset(rel.replace(/\.(jpg|webp)$/, '-600.$1')) : null);
export const imgSrcSet = (rel, width = 1200) => (rel ? `${thumb(rel)} 600w, ${asset(rel)} ${width}w` : undefined);

/* Привязка обложки к краю, за который уходит объект (из сборки обложек) */
export const coverPos = (cat) => cat.cover_pos || 'center';

/* Обложка категории из PDF. Фото первого товара используется как запасной вариант. */
export function coverOf(data, cat) {
  if (cat.cover) return asset(cat.cover);
  const withImg = productsOf(data, cat).find((p) => p.image);
  return withImg ? asset(withImg.image) : null;
}

/* ---------- поиск ---------- */
const norm = (s = '') =>
  s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"“”’'`.,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

let index = null;
function buildIndex(data) {
  const rows = [];
  for (const c of data.categories) {
    for (const p of c.products) {
      rows.push({
        cat: c,
        product: p,
        hay: norm([p.name_ru, p.name_it, p.producer, c.name_ru, c.name_it].join(' ')),
        name: norm(p.name_ru + ' ' + p.name_it),
      });
    }
  }
  return rows;
}

export function search(data, query, limit = 60) {
  const q = norm(query);
  if (q.length < 2) return [];
  if (!index) index = buildIndex(data);
  const terms = q.split(' ');
  return index
    .filter((r) => terms.every((t) => r.hay.includes(t)))
    .map((r) => ({ ...r, score: (r.name.startsWith(q) ? 0 : 1) + (r.name.includes(q) ? 0 : 1) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, limit);
}

export function plural(n, [one, few, many]) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
