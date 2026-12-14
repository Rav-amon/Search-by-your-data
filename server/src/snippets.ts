import { randomUUID } from 'node:crypto';
import { db } from './db.js';

const MIN_SNIPPET_LENGTH = 20;

/**
 * Разбивает текст документа на абзацы для поиска по ключевым словам.
 */
export function splitIntoParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((part) => part.trim())
    .filter((part) => part.length >= MIN_SNIPPET_LENGTH);
}

/**
 * Создаёт сниппеты документа в таблице snippets.
 */
export function createSnippets(documentId: string, text: string): number {
  const paragraphs = splitIntoParagraphs(text);
  const chunks = paragraphs.length > 0 ? paragraphs : [text.trim()].filter(Boolean);
  const insert = db.prepare(`
    INSERT INTO snippets (id, created_at, document_id, snippet_text)
    VALUES (?, ?, ?, ?)
  `);
  const createdAt = new Date().toISOString();

  for (const snippet of chunks) {
    insert.run(randomUUID(), createdAt, documentId, snippet);
  }
  return chunks.length;
}
