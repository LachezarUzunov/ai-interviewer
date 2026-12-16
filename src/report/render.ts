import { ISSUE_CODE_DEFINITIONS, type IssueCode } from '../domain/issue-codes.js';
import type { InterviewMode, Language, Phase } from '../domain/schemas.js';
import type { Evaluation, Session, Turn, WeaknessSummary } from '../repository/index.js';

export interface ReportData {
  session: Session;
  candidateName: string | null;
  job: { title: string; company: string | null } | null;
  turns: { turn: Turn; evaluation: Evaluation | undefined }[];
  patterns: WeaknessSummary;
}

interface Labels {
  title: string;
  candidate: string;
  position: string;
  date: string;
  mode: string;
  modes: Record<InterviewMode, string>;
  phases: Record<Phase, string>;
  summary: string;
  questions: string;
  followUpTo: (seq: number) => string;
  answer: string;
  strengths: string;
  issues: string;
  noIssues: string;
  evidence: string;
  strongerAnswer: string;
  fillerWords: string;
  notEvaluated: string;
  patterns: string;
  noPatterns: string;
  inSessions: (count: number, total: number) => string;
}

const LABELS: Record<Language, Labels> = {
  bg: {
    title: 'Доклад от пробно интервю',
    candidate: 'Кандидат',
    position: 'Позиция',
    date: 'Дата',
    mode: 'Вид интервю',
    modes: { technical: 'техническо', behavioral: 'поведенческо', hr: 'HR', mixed: 'смесено' },
    phases: {
      intro: 'Въведение',
      technical: 'Техническа част',
      behavioral: 'Поведенческа част',
      salary: 'Заплата и условия',
      candidate_questions: 'Въпроси от кандидата',
    },
    summary: 'Обобщение',
    questions: 'Въпроси и отговори',
    followUpTo: (seq) => `уточнение към въпрос ${seq}`,
    answer: 'Отговор',
    strengths: 'Силни страни',
    issues: 'Какво липсва',
    noIssues: 'Няма отбелязани проблеми.',
    evidence: 'цитат',
    strongerAnswer: 'По-силен отговор',
    fillerWords: 'Паразитни думи',
    notEvaluated: 'Този отговор не е оценен.',
    patterns: 'Повтарящи се модели',
    noPatterns: 'Все още няма проблем, който да се повтаря в няколко интервюта.',
    inSessions: (count, total) => `в ${count} от последните ${total} завършени интервюта`,
  },
  en: {
    title: 'Mock interview report',
    candidate: 'Candidate',
    position: 'Position',
    date: 'Date',
    mode: 'Interview type',
    modes: { technical: 'technical', behavioral: 'behavioral', hr: 'HR', mixed: 'mixed' },
    phases: {
      intro: 'Introduction',
      technical: 'Technical',
      behavioral: 'Behavioral',
      salary: 'Salary and terms',
      candidate_questions: "Candidate's questions",
    },
    summary: 'Summary',
    questions: 'Questions and answers',
    followUpTo: (seq) => `follow-up to question ${seq}`,
    answer: 'Answer',
    strengths: 'Strengths',
    issues: 'What is missing',
    noIssues: 'No issues noted.',
    evidence: 'quote',
    strongerAnswer: 'A stronger answer',
    fillerWords: 'Filler words',
    notEvaluated: 'This answer was not evaluated.',
    patterns: 'Recurring patterns',
    noPatterns: 'No issue repeats across several interviews yet.',
    inSessions: (count, total) => `in ${count} of the last ${total} completed interviews`,
  },
};

function issueLabel(code: IssueCode, language: Language): string {
  const definition = ISSUE_CODE_DEFINITIONS.find((d) => d.code === code);
  if (!definition) return code;
  return language === 'bg' ? definition.label_bg : definition.label_en;
}

/** Keeps stored text on one line, for headings and list items. */
function inline(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function quote(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => `> ${line}`.trimEnd())
    .join('\n');
}

function renderEvaluation(evaluation: Evaluation, language: Language): string[] {
  const l = LABELS[language];
  const blocks: string[] = [];
  if (evaluation.strengths.length > 0) {
    blocks.push(`**${l.strengths}**`, evaluation.strengths.map((s) => `- ${inline(s)}`).join('\n'));
  }
  if (evaluation.issues.length > 0) {
    const items = evaluation.issues.map(({ code, detail, evidence }) => {
      const suffix = evidence === null ? '' : ` (${l.evidence}: „${inline(evidence)}“)`;
      return `- **${issueLabel(code, language)}**: ${inline(detail)}${suffix}`;
    });
    blocks.push(`**${l.issues}**`, items.join('\n'));
  } else {
    blocks.push(l.noIssues);
  }
  blocks.push(`**${l.strongerAnswer}**`, evaluation.stronger_answer);
  const fillers = Object.entries(evaluation.filler_words).map(([word, count]) => `${inline(word)} (${count})`);
  if (fillers.length > 0) blocks.push(`**${l.fillerWords}**: ${fillers.join(', ')}`);
  return blocks;
}

/** Renders the report from stored data only: the same data always gives the same text. */
export function renderReport(data: ReportData, language: Language): string {
  const l = LABELS[language];
  const { session, job } = data;
  const seqById = new Map(data.turns.map(({ turn }) => [turn.id, turn.seq]));

  const facts: string[] = [];
  if (data.candidateName !== null) facts.push(`- ${l.candidate}: ${inline(data.candidateName)}`);
  if (job) facts.push(`- ${l.position}: ${inline(job.company === null ? job.title : `${job.title}, ${job.company}`)}`);
  facts.push(`- ${l.date}: ${session.started_at.slice(0, 10)}`, `- ${l.mode}: ${l.modes[session.mode]}`);

  const blocks = [`# ${l.title}`, facts.join('\n')];
  if (session.summary !== null) blocks.push(`## ${l.summary}`, session.summary);

  blocks.push(`## ${l.questions}`);
  for (const { turn, evaluation } of data.turns) {
    const parentSeq = turn.follow_up_of === null ? undefined : seqById.get(turn.follow_up_of);
    const phase = l.phases[turn.phase];
    blocks.push(
      `### ${turn.seq}. ${inline(turn.question)}`,
      `_${parentSeq === undefined ? phase : `${phase}, ${l.followUpTo(parentSeq)}`}_`,
      `**${l.answer}**`,
      quote(turn.answer),
      ...(evaluation ? renderEvaluation(evaluation, language) : [`_${l.notEvaluated}_`]),
    );
  }

  const { completed_sessions, weaknesses } = data.patterns;
  blocks.push(
    `## ${l.patterns}`,
    weaknesses.length === 0
      ? l.noPatterns
      : weaknesses
          .map((w) => `- **${issueLabel(w.code, language)}**: ${l.inSessions(w.sessions_with_issue, completed_sessions)}`)
          .join('\n'),
  );
  return `${blocks.join('\n\n')}\n`;
}
