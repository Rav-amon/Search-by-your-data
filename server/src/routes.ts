import { Router } from 'express';
import { z } from 'zod';
import { answerWithSources, normalizeAiResponse } from './ai.js';
import { writeAudit, listAuditRuns } from './audit.js';
import {
  addDocument,
  getDocument,
  listDocuments,
  validateDocumentInput
} from './documents.js';
import { askKnowledgeBase, getQaRun, listQaRuns } from './qa.js';
import type { IApiError } from './types.js';

export const router = Router();

function sendError(
  res: import('express').Response,
  status: number,
  error: IApiError
): void {
  res.status(status).json({ data: null, error, message: error.message });
}

/**
 * Корневая точка API: список доступных эндпоинтов.
 */
router.get('/', (_req, res) => {
  res.json({
    data: {
      name: 'Team Knowledge API',
      version: 'v1',
      endpoints: [
        { method: 'POST', path: '/api/v1/kb/documents', description: 'Добавить документ' },
        { method: 'GET', path: '/api/v1/kb/documents', description: 'Список документов' },
        { method: 'GET', path: '/api/v1/kb/documents/:id', description: 'Открыть документ' },
        { method: 'POST', path: '/api/v1/kb/ask', description: 'Задать вопрос' },
        { method: 'POST', path: '/api/v1/ai/answer_with_sources', description: 'ИИ-ответ (строгий JSON)' },
        { method: 'GET', path: '/api/v1/kb/qa', description: 'История вопросов' },
        { method: 'GET', path: '/api/v1/audit', description: 'Журнал аудита' }
      ]
    },
    error: null,
    message: 'ok'
  });
});

router.post('/kb/documents', (req, res) => {
  const started = Date.now();
  const { title, text } = req.body ?? {};
  const validationError = validateDocumentInput(title, text);

  if (validationError) {
    const error: IApiError = {
      code: 'VALIDATION_ERROR',
      message: validationError,
      details: { title, textLength: typeof text === 'string' ? text.length : 0 }
    };
    writeAudit({
      action: 'POST /kb/documents',
      input: { title, text: typeof text === 'string' ? text.slice(0, 200) : text },
      status: 'error',
      error: validationError,
      durationMs: Date.now() - started
    });
    sendError(res, 422, error);
    return;
  }

  try {
    const doc = addDocument(title, text);
    const output = { status: 'ok', document_id: doc.id };
    writeAudit({
      action: 'POST /kb/documents',
      input: { title: doc.title, textLength: doc.text.length },
      output,
      status: 'ok',
      durationMs: Date.now() - started
    });
    res.status(201).json(output);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка сохранения документа';
    writeAudit({
      action: 'POST /kb/documents',
      input: { title },
      status: 'error',
      error: message,
      durationMs: Date.now() - started
    });
    sendError(res, 500, { code: 'INTERNAL_ERROR', message });
  }
});

router.get('/kb/documents', (_req, res) => {
  const started = Date.now();
  try {
    const documents = listDocuments();
    writeAudit({
      action: 'GET /kb/documents',
      input: {},
      output: { count: documents.length },
      status: 'ok',
      durationMs: Date.now() - started
    });
    res.json({ data: documents, error: null, message: 'ok' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка чтения документов';
    writeAudit({
      action: 'GET /kb/documents',
      input: {},
      status: 'error',
      error: message,
      durationMs: Date.now() - started
    });
    sendError(res, 500, { code: 'INTERNAL_ERROR', message });
  }
});

router.get('/kb/documents/:id', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    sendError(res, 404, {
      code: 'NOT_FOUND',
      message: 'Документ не найден'
    });
    return;
  }
  res.json({ data: doc, error: null, message: 'ok' });
});

router.post('/kb/ask', async (req, res) => {
  const started = Date.now();
  const schema = z.object({
    question: z.string().trim().min(1, 'question не должен быть пустым').max(2000)
  });
  const parsed = schema.safeParse(req.body);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Некорректный вход';
    writeAudit({
      action: 'POST /kb/ask',
      input: req.body,
      status: 'error',
      error: message,
      durationMs: Date.now() - started
    });
    sendError(res, 422, {
      code: 'VALIDATION_ERROR',
      message,
      details: parsed.error.flatten()
    });
    return;
  }

  try {
    const result = await askKnowledgeBase(parsed.data.question);
    const output = {
      answer: result.answer,
      sources: result.sources,
      needs_review: result.needs_review
    };

    writeAudit({
      action: 'POST /kb/ask',
      input: { question: parsed.data.question },
      output: { ...output, review_reason: result.error },
      status: result.needs_review ? 'error' : 'ok',
      error: result.error,
      durationMs: Date.now() - started
    });

    res.json(output);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка обработки вопроса';
    writeAudit({
      action: 'POST /kb/ask',
      input: { question: parsed.data.question },
      status: 'error',
      error: message,
      durationMs: Date.now() - started
    });
    sendError(res, 500, { code: 'INTERNAL_ERROR', message });
  }
});

router.post('/ai/answer_with_sources', async (req, res) => {
  const started = Date.now();
  const schema = z.object({
    question: z.string().trim().min(1).max(2000),
    context: z.string().max(50_000)
  });
  const parsed = schema.safeParse(req.body);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Некорректный вход';
    writeAudit({
      action: 'POST /ai/answer_with_sources',
      input: req.body,
      status: 'error',
      error: message,
      durationMs: Date.now() - started
    });
    sendError(res, 422, {
      code: 'VALIDATION_ERROR',
      message,
      details: parsed.error.flatten()
    });
    return;
  }

  try {
    const raw = await answerWithSources(parsed.data.question, parsed.data.context);
    const output = normalizeAiResponse(raw);

    writeAudit({
      action: 'POST /ai/answer_with_sources',
      input: {
        question: parsed.data.question,
        contextLength: parsed.data.context.length
      },
      output,
      status: output.needs_review ? 'error' : 'ok',
      error: output.needs_review
        ? 'needs_review=true (низкая уверенность или нет источников)'
        : null,
      durationMs: Date.now() - started
    });

    res.json(output);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка ИИ-операции';
    writeAudit({
      action: 'POST /ai/answer_with_sources',
      input: { question: parsed.data.question },
      status: 'error',
      error: message,
      durationMs: Date.now() - started
    });
    sendError(res, 500, { code: 'INTERNAL_ERROR', message });
  }
});

router.get('/kb/qa', (req, res) => {
  const needsReviewOnly = req.query.needs_review === 'true';
  const limit = Number(req.query.limit ?? 100);
  const data = listQaRuns({
    limit: Number.isFinite(limit) ? Math.min(limit, 100) : 100,
    needsReviewOnly
  });
  res.json({ data, error: null, message: 'ok' });
});

router.get('/kb/qa/:id', (req, res) => {
  const item = getQaRun(req.params.id);
  if (!item) {
    sendError(res, 404, { code: 'NOT_FOUND', message: 'Запись не найдена' });
    return;
  }
  res.json({ data: item, error: null, message: 'ok' });
});

router.get('/audit', (_req, res) => {
  const data = listAuditRuns(100);
  res.json({ data, error: null, message: 'ok' });
});
