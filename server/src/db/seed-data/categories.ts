// Deterministic catalog seed data. The properties of this set back the
// browser checks of the course: 9 categories, 48 products (at least two
// per category), at least one unavailable, a few without an image, prices
// of different orders, at least two pages at the default perPage 6, three
// promos on distinct available products. Slugs are the idempotency keys.
export interface CategorySeed {
  slug: string;
  name: string;
}

export const seedCategories: CategorySeed[] = [
  { slug: 'videokarty', name: 'Видеокарты' },
  { slug: 'processory', name: 'Процессоры' },
  { slug: 'materinskie-platy', name: 'Материнские платы' },
  { slug: 'operativnaya-pamyat', name: 'Оперативная память' },
  { slug: 'nakopiteli', name: 'Накопители' },
  { slug: 'bloki-pitaniya', name: 'Блоки питания' },
  { slug: 'korpusa', name: 'Корпуса' },
  { slug: 'okhlazhdenie', name: 'Охлаждение' },
  { slug: 'periferiya', name: 'Периферия' },
];
