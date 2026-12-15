-- Source of truth: docs/design.md section 3.1. Applied once on startup by src/db/client.ts.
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
