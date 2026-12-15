-- Issue code taxonomy v1 (docs/design.md section 3.1). Must match src/domain/issue-codes.ts; a test enforces it.
INSERT INTO issue_codes (code, category, label_en, label_bg) VALUES
  ('NO_CONCRETE_EXAMPLE',       'structure',     'No concrete example',                      'Няма конкретен пример'),
  ('NO_DECISION_RATIONALE',     'structure',     'Does not explain why',                     'Не обяснява защо'),
  ('WE_NOT_I',                  'structure',     'Personal contribution unclear ("we", not "I")', 'Личният принос не е ясен („ние“ вместо „аз“)'),
  ('NO_OUTCOME_OR_METRIC',      'structure',     'No outcome or metric',                     'Няма резултат или число'),
  ('SKIPS_DIAGNOSIS',           'technical',     'Jumps to a solution without diagnosing',   'Скача към решение без диагностика'),
  ('SUBOPTIMAL_SOLUTION',       'technical',     'Working but weak solution',                'Работещо, но слабо решение'),
  ('SECURITY_GAP',              'technical',     'Misses a significant security risk',       'Пропуснат съществен риск за сигурността'),
  ('NO_TRADEOFFS',              'technical',     'No trade-offs or alternatives',            'Не назовава компромиси или алтернативи'),
  ('VAGUE_OR_OFF_TOPIC',        'communication', 'Vague or does not answer the question',    'Неясно или не отговаря на въпроса'),
  ('SALARY_NO_ANCHOR',          'salary',        'No concrete amount or range',              'Няма конкретна сума или диапазон'),
  ('SALARY_TERMS_UNCLEAR',      'salary',        'Confuses gross/net, employment/B2B or social security', 'Бърка бруто/нето, ТД/B2B или осигуряване'),
  ('NO_QUESTIONS_FOR_EMPLOYER', 'salary',        'No questions for the employer',            'Няма въпроси към работодателя');
