import { randomUUID } from 'node:crypto';
import { db } from './db.js';

/**
 * Фиксирует запуск команды сервиса в audit_runs.
 */
export function writeAudit(params: {
  action: string;
  input: unknown;
  output?: unknown;
  status: 'ok' | 'error';
  error?: string | null;
  durationMs: number;
}): string {
  const id = randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO audit_runs (id, created_at, action, input, output, status, error, duration_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    createdAt,
    params.action,
    JSON.stringify(params.input),
    params.output === undefined ? null : JSON.stringify(params.output),
    params.status,
    params.error ?? null,
    params.durationMs
  );

  return id;
}

/**
 * Возвращает последние записи аудита.
 */
export function listAuditRuns(limit = 100): Array<{
  id: string;
  created_at: string;
  action: string;
  input: string;
  output: string | null;
  status: string;
  error: string | null;
  duration_ms: number;
}> {
  return db.prepare(`
    SELECT id, created_at, action, input, output, status, error, duration_ms
    FROM audit_runs
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit) as Array<{
    id: string;
    created_at: string;
    action: string;
    input: string;
    output: string | null;
    status: string;
    error: string | null;
    duration_ms: number;
  }>;
}
