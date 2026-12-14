import OpenAI from 'openai';
import { z } from 'zod';
import { getOpenAiConfig, isOpenAiConfigured } from './config.js';
import { extractKeywords, scoreSnippet } from './search.js';
import type { IAiAnswerWithSources } from './types.js';

const INSUFFICIENT_DATA_ANSWER =
  'Данных недостаточно для уверенного ответа. Нужна ручная проверка.';

const HIGH_SCORE = 3;
const MEDIUM_SCORE = 1.5;
const MAX_QUOTES = 3;
const MAX_QUOTE_LENGTH = 280;

const aiResponseSchema = z.object({
  answer: z.string(),
  sources: z.array(z.object({ quote: z.string() })),
  confidence: z.enum(['high', 'medium', 'low']),
  needs_review: z.boolean()
});

interface IContextBlock {
  documentId: string | null;
  title: string | null;
  text: string;
}

export type TAiAnswerResult = IAiAnswerWithSources & {
  documentIds: Array<string | null>;
};

/**
 * Разбирает контекст вида [n] document_id=... title=... текст.
 */
export function parseContextBlocks(context: string): IContextBlock[] {
  if (!context.trim()) {
    return [];
  }

  const parts = context.split(/\[\d+\]\s*/).map((p) => p.trim()).filter(Boolean);

  return parts.map((part) => {
    const lines = part.split('\n');
    let documentId: string | null = null;
    let title: string | null = null;
    let startIndex = 0;

    if (lines[0]?.startsWith('document_id=')) {
      documentId = lines[0].slice('document_id='.length).trim();
      startIndex = 1;
    }
    if (lines[startIndex]?.startsWith('title=')) {
      title = lines[startIndex].slice('title='.length).trim();
      startIndex += 1;
    }

    return {
      documentId,
      title,
      text: lines.slice(startIndex).join('\n').trim()
    };
  });
}

/**
 * Обрезает цитату до разумной длины.
 */
function trimQuote(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= MAX_QUOTE_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_QUOTE_LENGTH - 1)}…`;
}

/**
 * Сопоставляет цитаты ответа с document_id из блоков контекста.
 */
function resolveDocumentIds(
  sources: Array<{ quote: string }>,
  blocks: IContextBlock[]
): Array<string | null> {
  return sources.map((source) => {
    const quoteLower = source.quote.toLowerCase().slice(0, 80);
    const match = blocks.find((block) => {
      const textLower = block.text.toLowerCase();
      return textLower.includes(quoteLower) || quoteLower.includes(textLower.slice(0, 80));
    });
    return match?.documentId ?? blocks[0]?.documentId ?? null;
  });
}

/**
 * Формирует краткий ответ на основе релевантных фрагментов без домыслов.
 */
function composeAnswer(question: string, blocks: IContextBlock[]): string {
  const top = blocks.slice(0, 2);
  const quotes = top.map((b) => trimQuote(b.text));
  const topicHint = question.replace(/\?+$/, '').trim();

  if (quotes.length === 1) {
    return `По вопросу «${topicHint}» в базе знаний найдено следующее: ${quotes[0]}`;
  }

  return [
    `По вопросу «${topicHint}» найдены релевантные фрагменты базы знаний:`,
    `1) ${quotes[0]}`,
    `2) ${quotes[1]}`
  ].join(' ');
}

/**
 * Локальный fallback без внешнего API (если ключ не задан).
 */
export function answerWithSourcesLocal(question: string, context: string): TAiAnswerResult {
  const blocks = parseContextBlocks(context);
  const keywords = extractKeywords(question);

  if (blocks.length === 0 || keywords.length === 0) {
    return {
      answer: INSUFFICIENT_DATA_ANSWER,
      sources: [],
      confidence: 'low',
      needs_review: true,
      documentIds: []
    };
  }

  const scored = blocks
    .map((block) => ({
      block,
      score: scoreSnippet(block.text, keywords)
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return {
      answer: INSUFFICIENT_DATA_ANSWER,
      sources: [],
      confidence: 'low',
      needs_review: true,
      documentIds: []
    };
  }

  const bestScore = scored[0].score;
  let confidence: IAiAnswerWithSources['confidence'] = 'low';
  if (bestScore >= HIGH_SCORE) {
    confidence = 'high';
  } else if (bestScore >= MEDIUM_SCORE) {
    confidence = 'medium';
  }

  const needsReview = confidence === 'low';
  const selected = scored.slice(0, MAX_QUOTES);

  if (needsReview) {
    return {
      answer: INSUFFICIENT_DATA_ANSWER,
      sources: [],
      confidence,
      needs_review: true,
      documentIds: []
    };
  }

  return {
    answer: composeAnswer(question, selected.map((s) => s.block)),
    sources: selected.map((s) => ({ quote: trimQuote(s.block.text) })),
    confidence,
    needs_review: false,
    documentIds: selected.map((s) => s.block.documentId)
  };
}

/**
 * Вызывает OpenAI со строгим JSON по схеме ответа с источниками.
 */
async function answerWithSourcesOpenAi(
  question: string,
  context: string
): Promise<TAiAnswerResult> {
  const blocks = parseContextBlocks(context);
  if (blocks.length === 0) {
    return {
      answer: INSUFFICIENT_DATA_ANSWER,
      sources: [],
      confidence: 'low',
      needs_review: true,
      documentIds: []
    };
  }

  const { apiKey, baseUrl, chatModel } = getOpenAiConfig();
  const client = new OpenAI({
    apiKey,
    baseURL: baseUrl
  });

  const systemPrompt = [
    'Ты помощник базы знаний команды.',
    'Отвечай ТОЛЬКО на основе переданного context.',
    'Не додумывай факты, которых нет в context.',
    'Если данных недостаточно — needs_review=true, confidence="low",',
    'sources=[], answer ровно: "' + INSUFFICIENT_DATA_ANSWER + '".',
    'Цитаты в sources.quote бери дословно или почти дословно из context.',
    'Верни только JSON-объект без markdown.'
  ].join(' ');

  const userPrompt = JSON.stringify({
    question,
    context,
    output_schema: {
      answer: 'string',
      sources: [{ quote: 'string' }],
      confidence: 'high|medium|low',
      needs_review: 'boolean'
    }
  });

  const completion = await client.chat.completions.create({
    model: chatModel,
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ]
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error('OpenAI вернул пустой ответ');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(content);
  } catch {
    throw new Error('OpenAI вернул невалидный JSON');
  }

  const parsed = aiResponseSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error('OpenAI JSON не соответствует схеме ответа');
  }

  const normalized = normalizeAiResponse(parsed.data);
  const documentIds = resolveDocumentIds(normalized.sources, blocks);

  return {
    ...normalized,
    documentIds
  };
}

/**
 * ИИ-операция со строгим JSON: OpenAI из .env, иначе локальный fallback.
 */
export async function answerWithSources(
  question: string,
  context: string
): Promise<TAiAnswerResult> {
  if (!isOpenAiConfigured()) {
    console.warn('OPENAI_API_KEY не задан — используется локальный fallback');
    return answerWithSourcesLocal(question, context);
  }

  try {
    return await answerWithSourcesOpenAi(question, context);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'неизвестная ошибка';
    console.error('Ошибка OpenAI, локальный fallback:', message);
    return answerWithSourcesLocal(question, context);
  }
}

/**
 * Валидирует и нормализует строгий JSON ответа ИИ.
 */
export function normalizeAiResponse(raw: IAiAnswerWithSources): IAiAnswerWithSources {
  const confidence = raw.confidence;
  const sources = Array.isArray(raw.sources)
    ? raw.sources
      .filter((s) => s && typeof s.quote === 'string' && s.quote.trim().length > 0)
      .map((s) => ({ quote: trimQuote(s.quote) }))
    : [];

  let needsReview = Boolean(raw.needs_review);
  if (sources.length === 0 || confidence === 'low') {
    needsReview = true;
  }

  const answer = needsReview && sources.length === 0
    ? INSUFFICIENT_DATA_ANSWER
    : String(raw.answer ?? INSUFFICIENT_DATA_ANSWER);

  return {
    answer,
    sources: needsReview && sources.length === 0 ? [] : sources,
    confidence,
    needs_review: needsReview
  };
}

export { INSUFFICIENT_DATA_ANSWER };
