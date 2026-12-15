/**
 * Issue code taxonomy v1, the single list of codes (docs/design.md section 3.1).
 * src/db/seed-issue-codes.sql must contain exactly these rows; test/issue-codes.test.ts enforces it.
 */
export const ISSUE_CATEGORIES = ['structure', 'technical', 'communication', 'salary'] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export interface IssueCodeDefinition {
  readonly code: string;
  readonly category: IssueCategory;
  readonly label_en: string;
  readonly label_bg: string;
}

export const ISSUE_CODE_DEFINITIONS = [
  { code: 'NO_CONCRETE_EXAMPLE', category: 'structure', label_en: 'No concrete example', label_bg: 'Няма конкретен пример' },
  { code: 'NO_DECISION_RATIONALE', category: 'structure', label_en: 'Does not explain why', label_bg: 'Не обяснява защо' },
  { code: 'WE_NOT_I', category: 'structure', label_en: 'Personal contribution unclear ("we", not "I")', label_bg: 'Личният принос не е ясен („ние“ вместо „аз“)' },
  { code: 'NO_OUTCOME_OR_METRIC', category: 'structure', label_en: 'No outcome or metric', label_bg: 'Няма резултат или число' },
  { code: 'SKIPS_DIAGNOSIS', category: 'technical', label_en: 'Jumps to a solution without diagnosing', label_bg: 'Скача към решение без диагностика' },
  { code: 'SUBOPTIMAL_SOLUTION', category: 'technical', label_en: 'Working but weak solution', label_bg: 'Работещо, но слабо решение' },
  { code: 'SECURITY_GAP', category: 'technical', label_en: 'Misses a significant security risk', label_bg: 'Пропуснат съществен риск за сигурността' },
  { code: 'NO_TRADEOFFS', category: 'technical', label_en: 'No trade-offs or alternatives', label_bg: 'Не назовава компромиси или алтернативи' },
  { code: 'VAGUE_OR_OFF_TOPIC', category: 'communication', label_en: 'Vague or does not answer the question', label_bg: 'Неясно или не отговаря на въпроса' },
  { code: 'SALARY_NO_ANCHOR', category: 'salary', label_en: 'No concrete amount or range', label_bg: 'Няма конкретна сума или диапазон' },
  { code: 'SALARY_TERMS_UNCLEAR', category: 'salary', label_en: 'Confuses gross/net, employment/B2B or social security', label_bg: 'Бърка бруто/нето, ТД/B2B или осигуряване' },
  { code: 'NO_QUESTIONS_FOR_EMPLOYER', category: 'salary', label_en: 'No questions for the employer', label_bg: 'Няма въпроси към работодателя' },
] as const satisfies readonly IssueCodeDefinition[];

export type IssueCode = (typeof ISSUE_CODE_DEFINITIONS)[number]['code'];

export const ISSUE_CODES = ISSUE_CODE_DEFINITIONS.map((d) => d.code) as unknown as readonly [IssueCode, ...IssueCode[]];
