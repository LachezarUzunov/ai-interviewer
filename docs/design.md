# Фаза 0: план, структура, дизайн, чеклист за Hermes

_12.12.2026 · За демото за ID Robots · Дизайнът е одобрен на 15.12.2026 (12-те кода, `end_session`, оценките наведнъж в края)_

> **Датата.** 19.12.2026 е **събота**, а не петък. Петък е 18.12. Планът е изпращане в **петък 18.12**, а събота 19.12 е последният резерв. Ако имаш уговорка за 19.12, остава като таван.
>
> **Допускане:** работиш вечер в делничните дни (3–4 часа) и цял ден в събота и неделя. Ако нямаш толкова време, режи по реда в т. 1.3.

---

## 1. План по дни

### 1.1 Решение за STT днес (сб 12.12) — блокира всичко

1. Инсталация на Hermes, модел през OpenRouter, `hermes doctor`.
2. Бот през BotFather, `TELEGRAM_BOT_TOKEN` + `TELEGRAM_ALLOWED_USERS` в `~/.hermes/.env`, `hermes gateway`.
3. **Тестов набор:** запиши 6 фиксирани гласови съобщения от 20–40 сек и ги пращай на всеки вариант:
   - BG, чисто поведенчески отговор
   - BG с технически термини („useEffect“, „race condition“, „Laravel queue“, „Redis“)
   - BG за заплата („бруто, нето, B2B през ЕООД, осигуровки на минимална“)
   - BG с паразитни думи („ъъъ“, „такова“, „нали“)
   - EN отговор
   - **Смесено:** започваш на BG и минаваш на EN в същото съобщение
4. **Матрица:** `local` с `base` (по подразбиране), `local` с `large-v3` или `turbo`, `groq`, `openai` с `gpt-4o-transcribe`. Всеки вариант с `stt.language: "bg"` и с празен език (auto-detect).
5. Записвай грешките в 4 категории: смисълът се губи / термините са сгрешени / паразитните думи са изтрити / разпознат е като руски или македонски.

**Правило за решение (до края на деня):**

| Резултат                                              | Какво се променя                                                                                                                                                                          |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BG е добър с някой доставчик **и** auto-detect работи | Нищо. Пълен обхват, със смяна на езика.                                                                                                                                                   |
| BG е добър само с `language: "bg"`                    | Езикът се фиксира за цялата инсталация. **Смяната BG→EN по средата отпада от демото.** Интервюто е на BG, споменаваш го като известно ограничение в README.                               |
| BG е добър само с облачен доставчик (Groq/OpenAI)     | Ползваш го. В README: компромис цена/поверителност срещу local.                                                                                                                           |
| BG е лош навсякъде                                    | **Обръщаш демото:** интервю на EN с глас, фийдбек на BG („Интервю на EN, фийдбек на BG“ е диференциатор от roadmap-а). BG остава в текстов режим. Това също е силно наблюдение за Hermes. |

Паразитните думи са отделен въпрос: Whisper моделите често ги изтриват. Ако ги изтриват, `filler_words` в оценката остава празно и го казваш в README, вместо да го имитираш.

### 1.2 По дни

| Ден          | Работа                                                                                                                                           | Готово, когато                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| **Сб 12.12** | STT решение (горе). Потвърждаваш дизайна от т. 2–3. Проверяваш чеклиста от т. 4.                                                                 | Бот отговаря в Telegram; избран STT доставчик; дизайнът е потвърден.                        |
| **Нд 13.12** | Repo, схема, миграция, `save_job_posting`, `start_session`, `save_turn` + vitest върху in-memory SQLite. Регистрация в Hermes с `tools.include`. | В Telegram (текст) агентът извиква 3-те инструмента и редовете са в базата.                 |
| **Пн 14.12** | `SKILL.md` v1 + `references/evaluation-rubric.md`. `save_evaluation`, `end_session`, `export_report`.                                            | Цяло интервю в **текстов режим** завършва с Markdown доклад, изпратен в Telegram.           |
| **Вт 15.12** | Глас от край до край. `get_history`, `get_weaknesses`. Кръг за заплата + resource `negotiation-checklist`.                                       | Втора сесия: агентът сам казва „миналия път не обясни защо си избрал X“, с данни от SQLite. |
| **Ср 16.12** | Eval: 8–10 анонимизирани фикстури, скрипт, първо пускане, поправки на рубриката. Смяна на езика, ако STT позволява.                              | `npm run eval` дава таблица хванати/пропуснати флагове.                                     |
| **Чт 17.12** | **Feature freeze по обед.** README с диаграма, наблюдения за Hermes, запис на видеото (2 мин).                                                   | Всичко е в repo-то, видеото е качено.                                                       |
| **Пт 18.12** | **Буфер до 17:00.** Преглед на README, ново видео при нужда. **Изпращане.**                                                                      | Писмото е изпратено.                                                                        |
| Сб 19.12     | Резерв, само ако нещо се е счупило.                                                                                                              |                                                                                             |

### 1.3 Какво режа

**Отрязвам веднага:**

- **Обявата като прикачен файл.** Документацията на Hermes не казва как се обработват входящи PDF/txt в Telegram. В демото обявата се **поставя като текст**. Ако в т. 4 се окаже, че файловете работят, връщаме го.
- **Смяната BG→EN по средата става stretch goal.** Зависи изцяло от auto-detect на STT. Не ѝ давам ден, докато не мине тестът от днес.

**Ред на рязане, ако изоставаш:**

1. Смяната на езика (вече е stretch).
2. MCP resource `negotiation-checklist` → съдържанието отива в `skills/mock-interviewer/references/`. Губиш демонстрацията на resources, но кръгът за заплата остава.
3. Eval от 10 на 5 фикстури.
4. `export_report` като файл → докладът се връща като текст в чата.

**Не се реже:** паметта между сесиите (`get_weaknesses` + втора сесия), чистият дизайн на инструментите, eval-ът в някакъв вид, README и видеото. Точно това оценява ID Robots.

---

## 2. Структура на repo-то

Един npm пакет, не monorepo. Eval-ът ползва същите zod схеми и таксономията на проблемите, затова живее в същия пакет.

```
ai-interviewer/
├── README.md                      # архитектура (mermaid), пускане, решения, наблюдения за Hermes
├── package.json                   # scripts: build, dev, test, eval, db:reset
├── tsconfig.json
├── .env.example                   # INTERVIEW_DB_PATH, REPORTS_DIR, EVAL_* ключове
├── hermes/
│   └── config.example.yaml        # mcp_servers + skills.external_dirs + stt (за копиране в ~/.hermes)
├── src/
│   ├── index.ts                   # McpServer + StdioServerTransport, регистрира tools и resources
│   ├── db/
│   │   ├── schema.sql
│   │   ├── seed-issue-codes.sql
│   │   └── client.ts              # better-sqlite3, WAL, foreign_keys=ON, миграция при старт
│   ├── domain/
│   │   ├── schemas.ts             # zod: input/output на всеки tool (единствен източник)
│   │   ├── issue-codes.ts         # таксономията (споделена с eval)
│   │   └── errors.ts              # ToolError { code, message } → isError: true
│   ├── tools/                     # по един файл на инструмент, тънък слой над repository
│   │   ├── save-job-posting.ts
│   │   ├── start-session.ts
│   │   ├── save-turn.ts
│   │   ├── save-evaluation.ts
│   │   ├── end-session.ts
│   │   ├── get-history.ts
│   │   ├── get-weaknesses.ts
│   │   └── export-report.ts
│   ├── repository/                # SQL заявки, без MCP зависимости → тестват се директно
│   ├── report/render.ts           # детерминистичен Markdown от редовете в базата
│   └── resources/negotiation-checklist.md
├── skills/
│   └── mock-interviewer/
│       ├── SKILL.md
│       └── references/
│           ├── evaluation-rubric.md   # кога кой issue code, примери за силен отговор
│           └── interview-flow.md      # фази, брой въпроси, кога уточняващ въпрос
├── evals/
│   ├── fixtures/*.json            # анонимизиран въпрос+отговор → очаквани issue codes
│   ├── run-eval.ts                # оценител → сравнение на кодовете → таблица recall/precision
│   └── results/                   # gitignored, освен последния summary
├── test/                          # vitest, in-memory SQLite
└── docs/
    ├── design.md                  # т. 3 от този документ
    └── demo-script.md             # сценарият за видеото
```

**Как eval-ът вика оценителя.** Предпочитам да минава през самия Hermes (истинският skill), ако Hermes има неинтерактивен режим за еднократна заявка (в т. 4 е за проверка). Ако няма: скриптът вика модела директно през OpenRouter с `evaluation-rubric.md` като system prompt и иска JSON по схемата на `save_evaluation`. Това тества рубриката, не harness-а, и го казваш честно в README.

**Защо таксономия от кодове.** Свободен текст не може да се агрегира детерминистично („В 4 от 5 интервюта…“) и не може да се провери с eval. С фиксиран списък `issue_code` и SQL `GROUP BY` правят и двете тривиални. Свободният текст остава в `detail` и `evidence`.

---

## 3. Дизайн (само дизайн, без имплементация)

### 3.1 SQLite схема

```sql
CREATE TABLE candidates (
  id              INTEGER PRIMARY KEY,
  external_ref    TEXT NOT NULL UNIQUE,          -- e.g. "telegram:123456789"
  display_name    TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE job_postings (
  id                INTEGER PRIMARY KEY,
  candidate_id      INTEGER NOT NULL REFERENCES candidates(id),
  title             TEXT NOT NULL,                -- "Frontend Developer"
  company           TEXT,
  seniority         TEXT CHECK (seniority IN ('intern','junior','mid','senior','lead')),
  raw_text          TEXT NOT NULL,
  requirements_json TEXT NOT NULL DEFAULT '[]',  -- extracted by the agent: string[]
  stack_json        TEXT NOT NULL DEFAULT '[]',  -- string[]
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE sessions (
  id              INTEGER PRIMARY KEY,
  candidate_id    INTEGER NOT NULL REFERENCES candidates(id),
  job_posting_id  INTEGER REFERENCES job_postings(id),
  language        TEXT NOT NULL CHECK (language IN ('bg','en')),
  feedback_language TEXT NOT NULL CHECK (feedback_language IN ('bg','en')),
  mode            TEXT NOT NULL CHECK (mode IN ('technical','behavioral','hr','mixed')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','abandoned')),
  summary         TEXT,                           -- set by end_session
  started_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ended_at        TEXT
);

CREATE TABLE turns (
  id              INTEGER PRIMARY KEY,
  session_id      INTEGER NOT NULL REFERENCES sessions(id),
  seq             INTEGER NOT NULL,               -- assigned by the server
  phase           TEXT NOT NULL CHECK (phase IN ('intro','technical','behavioral','salary','candidate_questions')),
  question        TEXT NOT NULL,
  answer          TEXT NOT NULL,
  language        TEXT NOT NULL CHECK (language IN ('bg','en')),
  answer_source   TEXT NOT NULL CHECK (answer_source IN ('voice','text')),
  follow_up_of    INTEGER REFERENCES turns(id),   -- NULL = main question
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (session_id, seq)
);

CREATE TABLE issue_codes (                        -- seeded, read-only at runtime
  code            TEXT PRIMARY KEY,
  category        TEXT NOT NULL CHECK (category IN ('structure','technical','communication','salary')),
  label_en        TEXT NOT NULL,
  label_bg        TEXT NOT NULL
);

CREATE TABLE evaluations (
  id              INTEGER PRIMARY KEY,
  turn_id         INTEGER NOT NULL UNIQUE REFERENCES turns(id),
  strengths_json  TEXT NOT NULL DEFAULT '[]',     -- string[]
  stronger_answer TEXT NOT NULL,                  -- sketch, not a full rewrite
  filler_words_json TEXT NOT NULL DEFAULT '{}',   -- {"ъъъ": 3, "нали": 2}
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE evaluation_issues (
  id              INTEGER PRIMARY KEY,
  evaluation_id   INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
  code            TEXT NOT NULL REFERENCES issue_codes(code),
  detail          TEXT NOT NULL,                  -- what exactly is missing
  evidence        TEXT                            -- short quote from the answer
);

CREATE UNIQUE INDEX ux_one_active_session ON sessions(candidate_id) WHERE status = 'active';
CREATE INDEX idx_sessions_candidate ON sessions(candidate_id, started_at);
CREATE INDEX idx_issues_code ON evaluation_issues(code);
```

Без числови оценки никъде в схемата. Нарочно.

**Таксономия v1 (12 кода, за потвърждение):**

| code                        | category      | Кога                                              |
| --------------------------- | ------------- | ------------------------------------------------- |
| `NO_CONCRETE_EXAMPLE`       | structure     | Общи приказки без конкретен случай                |
| `NO_DECISION_RATIONALE`     | structure     | Казва какво е направил, не и защо                 |
| `WE_NOT_I`                  | structure     | „Ние“ навсякъде, личният принос не е ясен         |
| `NO_OUTCOME_OR_METRIC`      | structure     | Няма резултат или число                           |
| `SKIPS_DIAGNOSIS`           | technical     | Скача към решение без да изясни проблема          |
| `SUBOPTIMAL_SOLUTION`       | technical     | Работещо, но слабо решение (polling на минута)    |
| `SECURITY_GAP`              | technical     | Пропуснат съществен риск (2FA като основна мярка) |
| `NO_TRADEOFFS`              | technical     | Не назовава компромиси или алтернативи            |
| `VAGUE_OR_OFF_TOPIC`        | communication | Не отговаря на зададения въпрос                   |
| `SALARY_NO_ANCHOR`          | salary        | Няма конкретна сума или диапазон                  |
| `SALARY_TERMS_UNCLEAR`      | salary        | Бърка бруто/нето, ТД/B2B, осигуряване             |
| `NO_QUESTIONS_FOR_EMPLOYER` | salary        | Няма въпроси към работодателя                     |

### 3.2 MCP инструменти

Сървърът се регистрира като `interview` → в Hermes инструментите излизат като `mcp__interview__<tool>`. Всеки tool връща `structuredContent` (по `outputSchema`) **и** същия JSON като text content, за клиенти, които четат само текст.

**Грешки:** `isError: true` + `{ "error": { "code": "NOT_FOUND" | "INVALID_STATE" | "VALIDATION" | "CONFLICT", "message": "...", "hint": "..." } }`. `hint` казва на агента какво да направи („Call start_session first“). zod грешките се превръщат във `VALIDATION` с пътя до полето.

---

**`save_job_posting`**

> Store a job posting the candidate wants to practice for, together with the requirements and tech stack you extracted from it. Call once per posting, before start_session. Returns a job_posting_id to pass to start_session.

```ts
input:  { candidate_ref: string,            // "telegram:<user_id>"
          candidate_name?: string,
          title: string, company?: string,
          seniority?: "intern"|"junior"|"mid"|"senior"|"lead",
          raw_text: string,                 // min 50 chars
          requirements: string[],           // 1..20
          stack: string[] }                 // 0..30
output: { job_posting_id: number, candidate_id: number }
```

**`start_session`**

> Start a new mock interview session and return the session_id that every later call needs. Fails with INVALID_STATE if the candidate already has an active session (end it or pass abandon_active: true). Mention top_weaknesses to the candidate in your first question message.

```ts
input:  { candidate_ref: string, job_posting_id?: number,
          language: "bg"|"en", feedback_language: "bg"|"en",
          mode: "technical"|"behavioral"|"hr"|"mixed",
          abandon_active?: boolean }        // default false
output: { session_id: number, previous_sessions: number,
          top_weaknesses: Array<{ code: IssueCode, label: string,    // label in feedback_language
                                  sessions_with_issue: number, completed_sessions: number }> }
// top_weaknesses: get_weaknesses with min_sessions = 1 (same query and order), first 2; [] without history
```

`previous_sessions > 0` е сигналът за агента да извика `get_weaknesses`.

**`save_turn`**

> Record one interviewer question and the candidate's answer, verbatim as transcribed. Call after every answer, including follow-ups. The server assigns the sequence number.

```ts
input:  { session_id: number,
          phase: "intro"|"technical"|"behavioral"|"salary"|"candidate_questions",
          question: string, answer: string,
          language: "bg"|"en", answer_source: "voice"|"text",
          follow_up_of?: number }           // turn_id of the main question
output: { turn_id: number, seq: number, turns_in_session: number }
errors: NOT_FOUND (session), INVALID_STATE (session not active), VALIDATION (follow_up_of from another session)
```

**`save_evaluation`**

> Save the evaluations for all turns of a session in one call at the end of the interview, before end_session; a second call fails with CONFLICT. Use only issue codes from the allowed list; describe what is missing and sketch a stronger answer. No numeric scores.

```ts
input:  { session_id: number,
          evaluations: Array<{
            turn_id: number,
            issues: Array<{ code: IssueCode, detail: string, evidence?: string }>, // 0..5
            strengths: string[],            // 0..3
            stronger_answer: string,
            filler_words?: Record<string, number> }> }  // 1..30
output: { saved: number, unevaluated_turn_ids: number[] }
errors: NOT_FOUND, INVALID_STATE (session not active), VALIDATION (unknown code, turn from another session, duplicate turn), CONFLICT (session already evaluated)
```

Пакетно в края, а не след всеки отговор: по-малко извиквания по време на гласовото интервю и оценителят вижда целия разговор. Цената е дълъг контекст в края; при 8 въпроса не е проблем.

`IssueCode` е zod enum от таксономията. Позволените кодове са в описанието на полето, за да ги вижда моделът.

**`end_session`** _(ново спрямо roadmap-а)_

> Mark a session as completed and store a 2–3 sentence summary. Call after save_evaluation. Completed sessions are what get_history and get_weaknesses count.

```ts
input:  { session_id: number, summary: string }
output: { session_id: number, status: "completed", turns: number, evaluated_turns: number }
errors: NOT_FOUND, INVALID_STATE (session not active), INVALID_STATE (no turns), INVALID_STATE (no evaluation)
```

Защо отделен инструмент: без явен статус не различаваш завършено от прекъснато интервю, а „в 4 от 5 интервюта“ трябва да брои само завършените. `export_report` остава само за четене и може да се вика многократно.

**`get_history`**

> List the candidate's completed interview sessions, newest first, with the job title and the most frequent issue codes per session. Use at the start of a session to reference past interviews.

```ts
input:  { candidate_ref: string, limit?: number }   // default 5, max 20
output: { sessions: Array<{ session_id, started_at, job_title|null, language, mode,
                            status: "completed", turns: number, top_issue_codes: IssueCode[] }> } // max 3 codes
errors: NOT_FOUND (candidate)
```

**`get_weaknesses`**

> Aggregate recurring weaknesses across the candidate's completed sessions. Returns, per issue code, in how many sessions it appeared and recent evidence. Use this to tell the candidate which patterns repeat and to target questions at them.

```ts
input:  { candidate_ref: string, min_sessions?: number, last_n_sessions?: number } // defaults 2, 10
output: { completed_sessions: number,           // inside the last_n_sessions window
          weaknesses: Array<{ code, label_bg, label_en, sessions_with_issue: number,
                              occurrences: number, last_seen: string,
                              examples: Array<{ session_id, question, detail, evidence|null }> }> } // max 2 examples
order:  sessions_with_issue desc, code
errors: NOT_FOUND (candidate)
```

Чист SQL. „В 4 от 5 интервюта не обясни защо“ = `sessions_with_issue / completed_sessions`.

**`export_report`**

> Render the report of a completed session as Markdown from stored data (questions, answers, issues, stronger answers, recurring patterns). Call after end_session. Writes it to a file and returns the path, which you can send to the user as a file.

```ts
input:  { candidate_ref: string, session_id: number, language?: "bg"|"en" }   // default: session.feedback_language
output: { path: string, markdown: string, bytes: number }
errors: NOT_FOUND (session unknown or of another candidate), INVALID_STATE (session not completed)
```

Пътят се праща в Telegram с `MEDIA:/path` (документирано в Hermes). Етикетите на секциите са на двата езика, рендерът е шаблон.

**Resource `interview://negotiation-checklist`** (markdown) — въпроси за заплата и условия по български: бруто/нето, ТД срещу B2B през ЕООД, осигуряване на пълната или на минималната заплата, извънреден труд, бонуси, пробен период, отпуск.

**Филтриране в Hermes:** `tools.include` с изброени 8-те инструмента (не glob), `resources: true`, `prompts: false`. В README го обясняваш като принцип: агентът вижда точно толкова инструменти, колкото му трябват. Това е директно релевантно за ID Robots и техния сървър със 100+ инструмента.

### 3.3 Отворени въпроси за теб

1. Таксономията от 12 кода: добавяш или махаш ли нещо?
2. `end_session` като 8-ми инструмент: ОК ли е?
3. Оценка пакетно в края или след всеки отговор?

---

## 4. Чеклист за документацията на Hermes

Проверено днес в документацията (сайтът пренасочва `hermes-agent.nousresearch.com/docs` към `hermesagent.com/docs`). Където пише **НЕПРОВЕРЕНО**, документацията не отговаря и трябва да се провери на практика.

### Инсталация и конфигурация

- [ ] Конфигурацията е в `~/.hermes/config.yaml`, тайните в `~/.hermes/.env`.
- [ ] `hermes doctor` съществува и минава (от roadmap-а; не го видях в прочетените страници).

### Telegram

- [ ] `hermes gateway setup` → Telegram, или ръчно `TELEGRAM_BOT_TOKEN=` и `TELEGRAM_ALLOWED_USERS=` (числови ID от @userinfobot) в `.env`.
- [ ] Пускане: `hermes gateway` (или `gateway start|status|stop`).
- [ ] **НЕПРОВЕРЕНО:** как се обработват **входящи** PDF/txt файлове. Документацията покрива само изходящи (`MEDIA:/path`) и лимита от 20 MB.
- [ ] **НЕПРОВЕРЕНО:** вижда ли агентът Telegram user ID на изпращача в контекста. Нужен е за `candidate_ref`. Ако не го вижда: агентът пита за име в първата сесия и го пази в паметта на Hermes.
- [ ] **НЕПРОВЕРЕНО:** как започваш нов разговор в Telegram (команда за reset), за да демонстрираш „втора сесия“ без контекста на първата.

### Транскрипция (STT)

- [ ] Гласовите съобщения се транскрибират автоматично и агентът получава текст.
- [ ] Доставчици: `local` (faster-whisper, по подразбиране, без ключ), `groq` (`GROQ_API_KEY`), `openai` (`VOICE_TOOLS_OPENAI_KEY` или `OPENAI_API_KEY`), също `mistral`, `xai`.
- [ ] **По подразбиране е `local` с модел `base`.** Той почти сигурно е слаб за български. Тествай `large-v3` или `turbo` (~3 GB при първо пускане).
- [ ] Ключове: `stt.provider`, `stt.language`, `stt.local.model`, `stt.openai.model` (`whisper-1`, `gpt-4o-transcribe`, `gpt-4o-mini-transcribe`), `stt.groq.language`.
- [ ] Език: специфичният за доставчика → `stt.language` → `HERMES_LOCAL_STT_LANGUAGE` → auto-detect. **Примерният config има `language: "en"`. Ако го копираш, българският ще се транскрибира като английски.**
- [ ] Ако зададеш `stt.provider` изрично, няма fallback: при грешка получаваш грешка. Без зададен доставчик: local → whisper CLI → Groq → OpenAI → Mistral → xAI.
- [ ] `stt.language` е **глобален**, не за сесия. Затова смяната на езика по средата зависи от auto-detect.

### MCP

- [ ] Регистрация под `mcp_servers.<name>`: `command`, `args`, `env` (`${VAR}` работи), `enabled`, `timeout` (300 сек), `connect_timeout` (60 сек).
- [ ] Филтриране под `mcp_servers.<name>.tools`: `include` / `exclude` (точни имена или glob; `include` печели), `resources: true|false`, `prompts: true|false`. Филтрите са с **оригиналните** имена, не с `mcp__…`.
- [ ] Имена в агента: `mcp__<server>__<tool>`, тирета и точки стават `_`.
- [ ] След промяна: `/reload mcp`.
- [ ] **НЕПРОВЕРЕНО:** подава ли Hermes `structuredContent` / `outputSchema` на модела, или само text content. Затова сървърът връща и двете.
- [ ] **НЕПРОВЕРЕНО:** как моделът вижда resources (по документацията през `list_resources` / `read_resource`, когато `resources: true`).
- [ ] Няма документирана команда за тест на връзката. Тествай сървъра самостоятелно с MCP Inspector (`npx @modelcontextprotocol/inspector`), преди да го закачиш.

### Skills

- [ ] Основна директория: `~/.hermes/skills/`. За skill-а от repo-то: `skills.external_dirs: [<път до repo>/skills]` в `config.yaml` (несъществуващи пътища се прескачат **тихо**, проверявай пътя).
- [ ] Алтернатива: `<repo>/.hermes/skills/` или `<repo>/.agents/skills/`, но само след `hermes skills trust`.
- [ ] Frontmatter: задължителни `name`, `description`; по желание `version`, `platforms`, `metadata.hermes`.
- [ ] Извикване като slash команда `/mock-interviewer …`; презареждане на командите с `/reload skills`.
- [ ] **НЕПРОВЕРЕНО:** може ли skill да декларира, че изисква MCP инструменти (`metadata.hermes` споменава requires/fallback за toolset). Ако може, е добър детайл за демото.

### Памет и eval

- [ ] **НЕПРОВЕРЕНО:** къде и как се пази постоянната памет, на потребител ли е, и как да я изчистиш между тестовете. Важно, за да покажеш, че „помни“ идва от SQLite, а не случайно от паметта.
- [ ] **НЕПРОВЕРЕНО:** има ли неинтерактивен режим (една заявка от командния ред) за eval скрипта. Ако няма, eval-ът вика модела директно.

### Източници

- [MCP Config Reference](https://hermes-agent.nousresearch.com/docs/reference/mcp-config-reference)
- [Voice & TTS](https://hermes-agent.nousresearch.com/docs/user-guide/features/tts)
- [Skills System](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills)
- [Telegram](https://hermes-agent.nousresearch.com/docs/user-guide/messaging/telegram)
