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

## Стек

- TypeScript везде: React 19 + Vite + Mantine 8 на клиенте, Fastify 5 + Drizzle ORM на сервере
- PostgreSQL, контракт API: TypeSpec → OpenAPI (см. `contract/`)
- Тесты: vitest (сервер), Playwright (браузер, по мере роста проекта)

## Установка

Требуется Node.js >= 22.

```bash
git clone https://github.com/TiltStable/middle-frontend-project-426.git
cd middle-frontend-project-426
make install
cp .env.example .env
make build
```

## Использование

```bash
# Собранное приложение (SPA + API) на http://localhost:8080
make start

# Режим разработки: два процесса
npm run dev:server   # API на http://localhost:8080
npm run dev:client   # Vite dev-сервер на http://localhost:5173 (проксирует /api)

# Проверки
make lint
make typecheck
make test

# Контракт API: contract/main.tsp -> contract/openapi.yaml -> shared/api-types.ts
make contract
```

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
