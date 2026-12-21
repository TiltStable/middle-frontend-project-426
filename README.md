# Интернет-магазин комплектующих для ПК

[![hexlet-check](https://github.com/TiltStable/middle-frontend-project-426/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/TiltStable/middle-frontend-project-426/actions)

Разработайте интернет-магазин комплектующих для ПК целиком на TypeScript.
Фронтенд пишете на любом TS-фреймворке (React, Vue, Svelte, Angular, Solid и др.).
Готового API здесь нет, поэтому сервер под свой интерфейс вы поднимаете сами,
а фреймворк для него и работу с базой выбираете на свой вкус. Спроектируйте API
через TypeSpec → OpenAPI, реализуйте регистрацию и авторизацию, главную
с промо-блоками, каталог с фильтрами и пагинацией, корзину, оформление заказа
и личный кабинет с историей заказов. Приложение деплоится в прод с третьего шага
и развивается под собственными браузерными тестами.

Учебный проект Хекслета: https://ru.hexlet.io/programs/middle-frontend
Как это должно работать: https://files.hexlet.app/a/qf7bsq

## Продакшен

Приложение развёрнуто на Render (docker runtime, собирается из `Dockerfile`
в корне репозитория): **https://bp426-app.onrender.com**

- При старте контейнера применяется миграция схемы и идемпотентный сид каталога
- Managed PostgreSQL: база `pcparts426` на инстансе `bp437-store-postgres`
  (free-план Render), сервис ходит по внутреннему адресу
- Автодеплой: пуш в `main` триггерит workflow `deploy` (GitHub Actions →
  Render API `POST /v1/services/{id}/deploys`), секреты — `RENDER_API_KEY`,
  `RENDER_SERVICE_ID`
- Free-инстанс засыпает при простое: первый запрос после паузы идёт заметно
  дольше — это ожидаемое поведение платформы

## Стек

- TypeScript везде: React 19 + Vite + Mantine 8 на клиенте, Fastify 5 + Drizzle ORM на сервере
- PostgreSQL (локально — docker compose, в проде — managed-база по DATABASE_URL)
- Контракт API: TypeSpec → OpenAPI (см. `contract/`); образ приложения — Docker (multi-stage)
- Тесты: vitest (сервер + база на PGlite), Playwright (браузер, e2e в `e2e/`)

## CI

Workflow `ci` (`.github/workflows/ci.yml`) на каждый пуш и pull request:
установка → линт → vitest → сборка → запуск собранного приложения с PostgreSQL
(сервис-контейнер), ожидание готовности по `/api/health` и прогон браузерных
тестов Playwright. Адрес приложения приходит через `APP_URL` и не зашит в тесты.

## Установка

Требуется Node.js >= 22 и Docker.

```bash
git clone https://github.com/TiltStable/middle-frontend-project-426.git
cd middle-frontend-project-426
docker compose up -d          # локальный PostgreSQL на 127.0.0.1:5434
make install
cp .env.example .env
make build
```

## Использование

```bash
# Собранное приложение (SPA + API) на http://localhost:8080.
# Старт применяет миграции и сид каталога, затем поднимает сервер.
make build
make start

# Режим разработки: два процесса
npm run dev:server   # API на http://localhost:8080
npm run dev:client   # Vite dev-сервер на http://localhost:5173 (проксирует /api)

# Проверки
make lint
make typecheck
make test

# Браузерные тесты (Playwright): сначала собрать и запустить приложение,
# затем передать его адрес через переменную окружения APP_URL
make build
make start                            # останавливается по Ctrl+C
APP_URL=http://localhost:8080 make e2e        # в отдельном терминале (Git Bash/WSL)
# В PowerShell: $env:APP_URL='http://localhost:8080'; npm run test:e2e

# Контракт API: contract/main.tsp -> contract/openapi.yaml ->
# shared/api-types.ts (типы фронта) + shared/schemas/ (JSON-схемы валидации
# бэка с $id). Сгенерированное руками не правят. Пайплайн проверяет, что
# paths не пустые (потерянный @service), и падает громко.
make contract
# После любого падения pipeline перегоните целиком до коммита: генератор
# стирает shared/schemas перед записью, артефакты могут остаться разногласными.

# Мок-сервер API из спецификации (Prism) на http://localhost:4010 —
# проверка спеки без бэкенда. Читает contract/openapi.yaml: после правки
# main.tsp сначала make contract. Если mock падает с пустым «fatal» —
# вероятно, порт 4010 занят (смотрите последнюю строку stderr).
npm run mock

# Сборка и запуск образа (контракт проекта: один процесс на $PORT)
docker build -t bp426 .
docker run --rm -e PORT=8081 -e DATABASE_URL=postgres://postgres:postgres@host.docker.internal:5434/pcparts -p 8081:8081 bp426
```

## Корзина

- Корзина живёт в localStorage и хранит только идентификатор товара и
  количество — названия и цены каждый раз читаются из каталога (свежие);
  переживает перезагрузку страницы
- Страница `/cart`: позиции с актуальными данными, изменение количества,
  удаление и итоговая сумма (справочная — при оформлении сервер пересчитает
  сам); исчезнувшие и недоступные товары помечаются и исключаются из итога,
  корзина не падает
- Недоступный товар нельзя добавить в корзину (кнопка неактивна)
- Пустая корзина показывает своё состояние; переход к оформлению появляется
  только когда в корзине есть позиции
- Признак непустой корзины виден в шапке с любой страницы
- data-testid: `product-name`, `product-price`, `product-description`,
  `product-add-to-cart`, `nav-cart`, `cart-item`, `cart-item-qty`,
  `cart-item-remove`, `cart-total`, `cart-empty`, `cart-checkout`

## Главная страница

- На адресе `/`: описание магазина, переход в каталог и промо-блоки из базы
  (заголовок, текст и товар внутри блока; клик по блоку открывает страницу
  его товара)
- Промо-блоки хранятся в БД: смена акцента магазина — правка данных,
  не кода; сид наполняет их идемпотентно (≥2 блока, только доступные
  товары, один товар не попадает в два блока)
- Пустой список промо-блоков — рабочее состояние главной
- data-testid: `home-promo`, `home-promo-item`, `nav-catalog`

## Каталог

- Страница `/catalog`: список карточек (название-ссылка, цена в целых рублях,
  описание, изображение с заглушкой при отсутствии, доступность с пометкой
  недоступных), панель фильтров слева, на узких экранах — одной колонкой
- Фильтры: категория, диапазон цены, «только в наличии», поиск по названию —
  комбинируются и фильтруются на сервере; невалидные параметры отвечают 400
  в формате problem-details
- Состояние фильтров и страницы живёт в адресе: перезагрузка, «назад/вперёд»
  и шареная ссылка восстанавливают ту же выдачу
- Поиск отправляется через 300 мс после последней буквы, устаревшие запросы
  отменяются
- Сид при старте: 9 категорий, 51 товар (в том числе без изображений и
  недоступные), идемпотентен
- data-testid: `catalog-list`, `catalog-item`, `catalog-item-name`, `catalog-item-price`, `catalog-item-availability`, `catalog-empty`, `nav-catalog`, `catalog-filters`, `filter-category`, `filter-price-min`, `filter-price-max`, `filter-available`, `filter-search`, `filter-reset`, `catalog-pagination`, `catalog-page-prev`, `catalog-page-next`

## Аутентификация

- Учётная запись и покупатель — одна сущность; отдельного «клиента» нет
- Пароли хранятся только как scrypt-строки `scrypt:N:r:p:salt:hash` (соль 16 байт,
  N=16384, verification fail-closed)
- Сессии серверные: cookie `sid` (HttpOnly, Secure, SameSite=Lax) несёт
  непрозрачный 256-битный токен, источник истины — таблица `sessions`;
  выход удаляет запись сессии на сервере. TTL настраивается `SESSION_TTL_DAYS`
  (по умолчанию 7)
- Email нормализуется (trim + lowercase) до валидации; «email занят» и
  «неверный пароль» — бизнес-ошибки в формате problem-details из контракта
- `/account` закрыт от неавторизованных: редирект на `/signin` по прямому адресу
- data-testid: `nav-signup`, `nav-signin`, `nav-signout`, `nav-account`,
  `auth-email`, `auth-password`, `auth-submit`, `auth-error`

## Оформление заказа и личный кабинет

- Заказ создаётся только авторизованным и только при непустой корзине;
  обе ситуации перехватываются редиректами (`/checkout` → `/signin`, пустая
  корзина → `/cart`)
- Тело запроса — только состав (`{productId, quantity}`) и данные получения:
  сервер сам считает итог по ценам из БД, любые цены из тела игнорируются
- Позиции заказа — снимок: `productName` и `priceAtPurchase` фиксируются на
  момент покупки, `product_id` без внешнего ключа, поэтому снимок переживает
  удаление товара из каталога
- Отказ атомарный: если хотя бы один товар недоступен или неизвестен, заказ
  не создаётся вовсе, ответ `400 /problems/unavailable-items` перечисляет
  проблемные `unavailableProductIds`; дубликаты `productId` сливаются с
  суммированием количества (итог за пределами 1..99 — ошибка валидации)
- `delivery` требует адрес (пустой/из пробелов → `400
  /problems/address-required`), `pickup` поле адреса не показывает; город не
  спрашивается, email берётся из сессии
- Статус заказа сразу `paid`, смены статусов нет; успешное оформление
  открывает страницу успеха и очищает корзину
- Кабинет показывает только свои заказы (новые сверху); просмотр одного
  заказа изолирован по `user_id` в SQL, поэтому чужой заказ неотличим от
  несуществующего — `404`
- data-testid: `cart-checkout`, `checkout-form`, `checkout-method`,
  `checkout-name`, `checkout-phone`, `checkout-address`, `checkout-submit`,
  `order-error`, `order-success`, `order-total`, `order-status`,
  `account-orders`, `account-order-item`, `account-order-toggle`,
  `account-order-line`, `account-order-line-qty`, `account-order-line-price`,
  `account-orders-empty`

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
