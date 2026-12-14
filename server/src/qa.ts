import { randomUUID } from 'node:crypto';
import { answerWithSources, INSUFFICIENT_DATA_ANSWER, normalizeAiResponse } from './ai.js';
import { db } from './db.js';
import { buildContext, searchSnippets } from './search.js';
import type { IAskResponse, IKbSource, IQaRun } from './types.js';

/**
 * Сопоставляет цитаты ИИ с document_id из контекста или сниппетов.
 */
function mapSourcesToDocuments(
  quotes: Array<{ quote: string }>,
  documentIds: Array<string | null>,
  snippets: Array<{ document_id: string; snippet_text: string }>
): IKbSource[] {
  const sources: IKbSource[] = [];

  for (let index = 0; index < quotes.length; index += 1) {
    const item = quotes[index];
    const fromAi = documentIds[index];
    if (fromAi) {
      sources.push({ document_id: fromAi, quote: item.quote });
      continue;
    }

    const quoteLower = item.quote.toLowerCase().slice(0, 80);
    const match = snippets.find((s) => {
      const snippetLower = s.snippet_text.toLowerCase();
      return snippetLower.includes(quoteLower) || quoteLower.includes(snippetLower.slice(0, 80));
    });

    sources.push({
      document_id: match?.document_id ?? snippets[0]?.document_id ?? 'unknown',
      quote: item.quote
    });
  }

  return sources;
}
/**
 * Задаёт вопрос базе знаний: поиск → ИИ → контроль качества → запись истории.
 */
export async function askKnowledgeBase(
  question: string
): Promise<IAskResponse & { error: string | null }> {
  const cleanQuestion = question.trim();
  const snippets = searchSnippets(cleanQuestion);

  if (snippets.length === 0) {
    const response: IAskResponse = {
      answer: INSUFFICIENT_DATA_ANSWER,
      sources: [],
      needs_review: true
    };
    const error = 'Подходящие фрагменты не найдены';
    saveQaRun(cleanQuestion, response, error);
    return { ...response, error };
  }

  const context = buildContext(snippets);
  const rawAi = await answerWithSources(cleanQuestion, context);
  const ai = normalizeAiResponse(rawAi);

  let sources: IKbSource[] = [];
  let needsReview = ai.needs_review;
  let answer = ai.answer;
  let error: string | null = null;

  if (ai.sources.length > 0 && !ai.needs_review) {
    sources = mapSourcesToDocuments(ai.sources, rawAi.documentIds, snippets);
    needsReview = false;
  } else {
    needsReview = true;
    sources = [];
    answer = INSUFFICIENT_DATA_ANSWER;
    if (ai.confidence === 'low') {
      error = 'Низкая уверенность модели (confidence=low)';
    } else if (ai.sources.length === 0) {
      error = 'ИИ не вернул источники — ответ требует ручной проверки';
    } else {
      error = 'Требуется ручная проверка: недостаточно данных без домыслов';
    }
  }

  // Инвариант: пустые источники ⇒ needs_review=true
  if (sources.length === 0) {
    needsReview = true;
  }

  const response: IAskResponse = { answer, sources, needs_review: needsReview };
  saveQaRun(cleanQuestion, response, error);
  return { ...response, error };
}

/**
 * Сохраняет вопрос/ответ в qa_runs.
 */
function saveQaRun(
  question: string,
  response: IAskResponse,
  error: string | null
): string {
  const id = randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO qa_runs (id, created_at, question, answer, sources_json, needs_review, error)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    createdAt,
    question,
    response.answer,
    JSON.stringify(response.sources),
    response.needs_review ? 1 : 0,
    error
  );

  return id;
}

/**
 * Список последних вопросов для раздела «История».
 */
export function listQaRuns(params: {
  limit?: number;
  needsReviewOnly?: boolean;
}): IQaRun[] {
  const limit = params.limit ?? 100;
  const rows = params.needsReviewOnly
    ? db.prepare(`
        SELECT id, created_at, question, answer, sources_json, needs_review, error
        FROM qa_runs
        WHERE needs_review = 1
        ORDER BY created_at DESC
        LIMIT ?
      `).all(limit)
    : db.prepare(`
        SELECT id, created_at, question, answer, sources_json, needs_review, error
        FROM qa_runs
        ORDER BY created_at DESC
        LIMIT ?
      `).all(limit);

  return (rows as Array<{
    id: string;
    created_at: string;
    question: string;
    answer: string;
    sources_json: string;
    needs_review: number;
    error: string | null;
  }>).map((row) => ({
    id: row.id,
    created_at: row.created_at,
    question: row.question,
    answer: row.answer,
    sources: JSON.parse(row.sources_json) as IKbSource[],
    needs_review: Boolean(row.needs_review),
    error: row.error
  }));
}

/**
 * Карточка одного вопроса.
 */
export function getQaRun(id: string): IQaRun | null {
  const row = db.prepare(`
    SELECT id, created_at, question, answer, sources_json, needs_review, error
    FROM qa_runs
    WHERE id = ?
  `).get(id) as {
    id: string;
    created_at: string;
    question: string;
    answer: string;
    sources_json: string;
    needs_review: number;
    error: string | null;
  } | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    created_at: row.created_at,
    question: row.question,
    answer: row.answer,
    sources: JSON.parse(row.sources_json) as IKbSource[],
    needs_review: Boolean(row.needs_review),
    error: row.error
  };
}
