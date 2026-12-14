import { db } from './db.js';

/** Стоп-слова для простого поиска. */
const STOP_WORDS = new Set([
  'а', 'и', 'в', 'на', 'по', 'с', 'со', 'к', 'о', 'об', 'от', 'до', 'из', 'у',
  'за', 'для', 'как', 'что', 'это', 'то', 'не', 'но', 'или', 'ли', 'же', 'бы',
  'мы', 'вы', 'он', 'она', 'они', 'я', 'ты', 'наш', 'нашa', 'нашe', 'наши',
  'the', 'a', 'an', 'to', 'of', 'in', 'on', 'is', 'are', 'be', 'and', 'or'
]);

const MAX_RESULTS = 5;
const MIN_SCORE = 1;

export interface IScoredSnippet {
  id: string;
  document_id: string;
  snippet_text: string;
  title: string;
  score: number;
}

/**
 * Извлекает ключевые слова из вопроса.
 */
export function extractKeywords(question: string): string[] {
  return question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/**
 * Считает релевантность сниппета по ключевым словам.
 */
export function scoreSnippet(snippetText: string, keywords: string[]): number {
  const lower = snippetText.toLowerCase();
  let score = 0;

  for (const keyword of keywords) {
    if (lower.includes(keyword)) {
      score += 1;
      const occurrences = lower.split(keyword).length - 1;
      score += Math.min(occurrences - 1, 2) * 0.25;
    }
  }

  return score;
}

/**
 * Ищет релевантные фрагменты документов по ключевым словам вопроса.
 */
export function searchSnippets(question: string): IScoredSnippet[] {
  const keywords = extractKeywords(question);
  if (keywords.length === 0) {
    return [];
  }

  const rows = db.prepare(`
    SELECT s.id, s.document_id, s.snippet_text, d.title
    FROM snippets s
    JOIN documents d ON d.id = s.document_id
  `).all() as Array<{
    id: string;
    document_id: string;
    snippet_text: string;
    title: string;
  }>;

  return rows
    .map((row) => ({
      ...row,
      score: scoreSnippet(row.snippet_text, keywords)
    }))
    .filter((row) => row.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RESULTS);
}

/**
 * Собирает текстовый контекст из найденных сниппетов для ИИ-операции.
 */
export function buildContext(snippets: IScoredSnippet[]): string {
  return snippets
    .map((s, index) => {
      return `[${index + 1}] document_id=${s.document_id}\ntitle=${s.title}\n${s.snippet_text}`;
    })
    .join('\n\n');
}
