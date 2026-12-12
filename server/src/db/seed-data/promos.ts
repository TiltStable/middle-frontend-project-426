export interface PromoSeed {
  title: string;
  text: string;
  // Resolved to product_id by slug at seed time: ids come from serial on
  // insert and must never be hardcoded.
  productSlug: string;
}

// Three promos on distinct available products: the unique index on
// promo_blocks.product_id rejects a product appearing in two blocks.
export const seedPromos: PromoSeed[] = [
  {
    title: 'Готовься к апгрейду',
    text: 'RTX 4070 Super в наличии: идеальный апгрейд для 1440p-сборки',
    productSlug: 'nvidia-geforce-rtx-4070-super',
  },
  {
    title: 'Собери рабочую станцию',
    text: 'Ryzen 9 7950X: 16 ядер для рендеринга и компиляции без компромиссов',
    productSlug: 'amd-ryzen-9-7950x',
  },
  {
    title: 'Тишина и скорость',
    text: 'Samsung 970 EVO Plus 1 ТБ: быстрая система без лишнего шума',
    productSlug: 'samsung-970-evo-plus-1tb',
  },
];
