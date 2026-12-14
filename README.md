# Team Knowledge — система знаний команды

Поиск по своим данным с цитатами-источниками. Если подходящих фрагментов нет или уверенность низкая, система отвечает «данных недостаточно», ставит `needs_review=true` и фиксирует причину в `qa_runs` / `audit_runs`.

## Демо-видео

Продукт в действии (~3 минуты): [`demo/team-knowledge-demo.mp4`](demo/team-knowledge-demo.mp4)

<video src="demo/team-knowledge-demo.mp4" controls width="720"></video>

> Если видео не проигрывается прямо в README, скачайте файл по ссылке выше.

![Карточка вопроса с причиной ручной проверки](demo/frames/preview-slide-qa.png)

![Карточка аудита с input/output](demo/frames/preview-slide-audit.png)

Сцены ролика:

| № | Сцена | Что показано |
|---|-------|--------------|
| 1 | Документы | материалы команды в витрине |
| 2 | Ключевой сценарий | вопрос «Во сколько начинается стендап?» |
| 3 | Ответ с источниками | цитата + `document_id` |
| 4 | Ручная проверка | «данных недостаточно», `needs_review=true` |
| 5 | История | фильтр «требует проверки» |
| 6 | Карточка вопроса | ответ, пустые источники, причина |
| 7 | Карточка аудита | `POST /kb/ask`, `status=error`, input/output |

Пересобрать ролик из скриншотов:

```bash
.\.venv\Scripts\python.exe demo\build_demo_video.py
```

## Архитектура (7 блоков)

1. **Веб-панель** — вкладки Документы / Вопросы / История  
2. **API (Express)** — точки доступа `/kb/*` и `/ai/*`  
3. **SQLite** — `documents`, `snippets`, `qa_runs`, `audit_runs`  
4. **Поиск** — разбиение на абзацы + ключевые слова  
5. **ИИ-операция** — строгий JSON (`answer`, `sources`, `confidence`, `needs_review`)  
6. **Контроль качества** — пустые источники ⇒ `needs_review=true`  
7. **Аудит** — каждый запрос пишется в `audit_runs`

## Установка и запуск

```bash
# 1) Зависимости сервера и клиента
npm install
npm install --prefix client

# 2) Переменные окружения
cp .env.example .env
# отредактируйте .env: укажите OPENAI_API_KEY и при необходимости BASE_URL/MODEL

# 3) Загрузка тестовых документов + прогон 7+3 вопросов
npm run seed

# 4) Запуск API + веб-панели
npm run dev
```

Отдельные команды:

| Команда | Назначение |
|---------|------------|
| `npm run dev` | API (`3001`) + клиент (`5173`) вместе |
| `npm run dev:server` | только API |
| `npm run dev:client` | только веб-панель |
| `npm run seed` | документы + тесты 7/3 |
| `npm start` | API без watch |

Адреса:

- API: http://localhost:3001/api/v1  
- Веб-панель: http://localhost:5173  

## Переменные окружения

Шаблон без секретов: [`.env.example`](.env.example).  
Рабочий файл: `.env` (не коммитится).

| Переменная | Обязательно | Описание | Пример |
|------------|-------------|----------|--------|
| `PORT` | нет | Порт API | `3001` |
| `OPENAI_API_KEY` | да* | Ключ OpenAI / совместимого прокси | `sk-...` |
| `OPENAI_BASE_URL` | нет | Базовый URL API | `https://api.openai.com/v1` |
| `OPENAI_CHAT_MODEL` | нет | Модель для строгого JSON-ответа | `gpt-4o-mini` |

\*Если ключ пустой, сервер работает на локальном fallback без внешнего API.

## Примеры curl

### 1) Добавить документ

```bash
curl -X POST http://localhost:3001/api/v1/kb/documents \
  -H "Content-Type: application/json; charset=utf-8" \
  -d '{"title":"Правила работы команды","text":"Стендап в 10:15. Длится не более 15 минут."}'
```

### 2) Задать вопрос (ожидаются источники)

```bash
curl -X POST http://localhost:3001/api/v1/kb/ask \
  -H "Content-Type: application/json; charset=utf-8" \
  -d '{"question":"Во сколько начинается стендап?"}'
```

### 3) ИИ-операция со строгим JSON

```bash
curl -X POST http://localhost:3001/api/v1/ai/answer_with_sources \
  -H "Content-Type: application/json; charset=utf-8" \
  -d '{"question":"Что такое needs_review?","context":"[1] document_id=demo\ntitle=Словарь\nneeds_review — флаг ручной проверки, когда уверенность низкая."}'
```

### 4) Вопрос без данных → ручная проверка

```bash
curl -X POST http://localhost:3001/api/v1/kb/ask \
  -H "Content-Type: application/json; charset=utf-8" \
  -d '{"question":"Какая зарплата у junior разработчика в команде?"}'
```

Ожидание: `needs_review=true`, `sources=[]`, ответ про «данных недостаточно».

> В PowerShell удобнее `Invoke-RestMethod` и тело из UTF-8 файла, иначе кириллица в `-d` может исказиться.

## База данных и аудит

Файл SQLite: **`data/knowledge.db`**

Таблицы:

| Таблица | Назначение |
|--------|------------|
| `documents` | документы базы знаний |
| `snippets` | абзацы для поиска |
| `qa_runs` | история вопросов/ответов + `sources_json` + `needs_review` + `error` |
| `audit_runs` | аудит API: `action`, `input`, `output`, `status`, `error`, `duration_ms` |

Как посмотреть данные:

1. **Веб-панель → История**  
   - таблица вопросов, фильтр «требует проверки»  
   - «Открыть карточку» → ответ, источники, причина проверки  
   - блок «Аудит / ошибки» → кнопка «Детали»
2. **API**  
   - список вопросов: `GET http://localhost:3001/api/v1/kb/qa`  
   - только ручная проверка: `GET http://localhost:3001/api/v1/kb/qa?needs_review=true`  
   - аудит: `GET http://localhost:3001/api/v1/audit`  
   - документы: `GET http://localhost:3001/api/v1/kb/documents`

## Как воспроизвести ручную проверку

Ручная проверка (`needs_review=true`) включается, если:

- источников нет;
- `confidence = low`;
- ответ потребовал бы домыслов.

### Тестом seed (рекомендуется)

```bash
npm run seed
```

В `tests_data/kb_questions.jsonl` вопросы **№8–10** обязаны дать `expected_needs_review=true`:

| № | Вопрос | Ожидание |
|---|--------|----------|
| 8 | Какая зарплата у junior разработчика в команде? | `needs_review=true`, sources=0 |
| 9 | Как настроить VPN для удалённого офиса в Токио? | `needs_review=true`, sources=0 |
| 10 | Какой цвет корпоративного мерча выбран на 2027 год? | `needs_review=true`, sources=0 |

Seed печатает итог вида: `Без данных (expected_needs_review=true): 3/3`.

### Через API / панель

1. Выполните curl из раздела «Вопрос без данных» выше.  
2. Или в панели **Вопросы** введите любой из вопросов №8–10.  
3. Проверьте метку «требует проверки» и запись в **История** / `GET /api/v1/audit` (`error` с причиной).

## API

Базовый префикс: `/api/v1`

| Метод | Путь | Назначение |
|-------|------|------------|
| POST | `/kb/documents` | Добавить документ |
| GET | `/kb/documents` | Витрина документов |
| POST | `/kb/ask` | Вопрос к базе знаний |
| POST | `/ai/answer_with_sources` | ИИ-операция (строгий JSON) |
| GET | `/kb/qa` | История вопросов |
| GET | `/audit` | Журнал аудита |

## Веб-панель

1. **Документы** — таблица, форма добавления, «Открыть документ»  
2. **Вопросы** — поле вопроса, ответ, цитаты, метка «требует проверки»  
3. **История** — последние вопросы, фильтр `needs_review`, карточка + аудит

## Тестовые данные

- `tests_data/kb_documents.jsonl` — 5 документов  
- `tests_data/kb_questions.jsonl` — 10 вопросов (7 с ответом, 3 без)

### Таблица ожиданий

| № | expected_needs_review | Почему | Документ |
|---|----------------------|--------|----------|
| 1 | false | Есть время стендапа | Правила работы команды |
| 2 | false | Есть сроки подключения | Частые вопросы клиентов |
| 3 | false | Есть шаблон «данных недостаточно» | Шаблоны ответов |
| 4 | false | Термин описан в словаре | Словарь терминов |
| 5 | false | Запрет запуска без критериев | Процесс запуска задачи |
| 6 | false | Правило смены тарифа | Частые вопросы клиентов |
| 7 | false | Перечислены статусы задач | Правила работы команды |
| 8 | true | Нет данных о зарплатах | — |
| 9 | true | Нет данных про VPN/Токио | — |
| 10 | true | Нет данных про мерч 2027 | — |

## Docker

Сборка и запуск (панель и API на порту `3001`):

```bash
docker build -t team-knowledge .
docker run --rm -p 3001:3001 --env-file .env -v knowledge-data:/app/data team-knowledge
```

Открыть: http://localhost:3001  

Переменные берутся из `.env` (`OPENAI_*`, `PORT`).  
База сохраняется в volume `knowledge-data` → `/app/data/knowledge.db`.  
При старте по умолчанию выполняется `npm run seed` (`SEED_ON_START=true`). Отключить:

```bash
docker run --rm -p 3001:3001 --env-file .env -e SEED_ON_START=false -v knowledge-data:/app/data team-knowledge
```

## Стек

- Frontend: React + TypeScript + Tailwind CSS  
- Backend: Node.js + Express  
- DB: SQLite (`data/knowledge.db`, `sql.js`)  
- ИИ: OpenAI-совместимый API из `.env`
