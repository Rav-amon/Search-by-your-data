# Веб-панель Team Knowledge

React + TypeScript + Vite + Tailwind CSS. Три вкладки: **Документы**, **Вопросы**, **История**.

## Команды

| Команда | Что делает |
|---------|------------|
| `npm run dev` | Dev-сервер Vite на http://localhost:5173 (`/api` проксируется на порт 3001) |
| `npm run build` | Проверка типов и сборка в `client/dist` (её отдаёт Express в `npm start` и Docker) |
| `npm run lint` | Линтер oxlint |

## Структура

- `src/api/kb.ts` — запросы к API `/api/v1`
- `src/components/` — панели вкладок
- `src/types.ts` — типы ответов API

Запуск всего проекта описан в корневом [README](../README.md).
