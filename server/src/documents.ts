import { randomUUID } from 'node:crypto';
import { db } from './db.js';
import { createSnippets } from './snippets.js';
import type { IDocument, IDocumentListItem } from './types.js';

const MAX_TITLE_LENGTH = 200;
const MAX_TEXT_LENGTH = 100_000;

/**
 * Проверяет входные данные документа.
 */
export function validateDocumentInput(title: unknown, text: unknown): string | null {
  if (typeof title !== 'string' || typeof text !== 'string') {
    return 'title и text должны быть строками';
  }
  if (!title.trim() || !text.trim()) {
    return 'title и text не должны быть пустыми';
  }
  if (title.trim().length > MAX_TITLE_LENGTH) {
    return `title слишком длинный (макс. ${MAX_TITLE_LENGTH})`;
  }
  if (text.trim().length > MAX_TEXT_LENGTH) {
    return `text слишком длинный (макс. ${MAX_TEXT_LENGTH})`;
  }
  return null;
}

/**
 * Добавляет документ в базу знаний и создаёт сниппеты.
 */
export function addDocument(title: string, text: string): IDocument {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const cleanTitle = title.trim();
  const cleanText = text.trim();

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO documents (id, created_at, title, text)
      VALUES (?, ?, ?, ?)
    `).run(id, createdAt, cleanTitle, cleanText);
    createSnippets(id, cleanText);
  });

  tx();

  return {
    id,
    created_at: createdAt,
    title: cleanTitle,
    text: cleanText
  };
}

/**
 * Возвращает список документов для витрины.
 */
export function listDocuments(): IDocumentListItem[] {
  return db.prepare(`
    SELECT id, title, created_at
    FROM documents
    ORDER BY created_at DESC
  `).all() as unknown as IDocumentListItem[];
}

/**
 * Возвращает документ по id.
 */
export function getDocument(id: string): IDocument | null {
  const row = db.prepare(`
    SELECT id, title, text, created_at
    FROM documents
    WHERE id = ?
  `).get(id) as IDocument | undefined;

  return row ?? null;
}

/**
 * Удаляет все документы (для seed).
 */
export function clearDocuments(): void {
  db.exec('DELETE FROM snippets;');
  db.exec('DELETE FROM documents;');
}
