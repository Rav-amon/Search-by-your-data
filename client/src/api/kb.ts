import type {
  IAskResponse,
  IAuditRun,
  IDocument,
  IDocumentListItem,
  IQaRun
} from '../types';

const API_BASE = '/api/v1';

async function parseJson<T>(response: Response): Promise<T> {
  const payload = await response.json();
  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || 'Ошибка запроса';
    throw new Error(message);
  }
  return payload as T;
}

/**
 * Загружает список документов витрины.
 */
export async function fetchDocuments(): Promise<IDocumentListItem[]> {
  const payload = await parseJson<{ data: IDocumentListItem[] }>(
    await fetch(`${API_BASE}/kb/documents`)
  );
  return payload.data;
}

/**
 * Добавляет документ в базу знаний.
 */
export async function createDocument(
  title: string,
  text: string
): Promise<{ status: string; document_id: string }> {
  return parseJson(
    await fetch(`${API_BASE}/kb/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, text })
    })
  );
}

/**
 * Загружает полный текст документа.
 */
export async function fetchDocument(id: string): Promise<IDocument> {
  const payload = await parseJson<{ data: IDocument }>(
    await fetch(`${API_BASE}/kb/documents/${id}`)
  );
  return payload.data;
}

/**
 * Задаёт вопрос базе знаний.
 */
export async function askQuestion(question: string): Promise<IAskResponse> {
  return parseJson(
    await fetch(`${API_BASE}/kb/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question })
    })
  );
}

/**
 * Загружает историю вопросов.
 */
export async function fetchQaRuns(needsReviewOnly: boolean): Promise<IQaRun[]> {
  const query = needsReviewOnly ? '?needs_review=true&limit=100' : '?limit=100';
  const payload = await parseJson<{ data: IQaRun[] }>(
    await fetch(`${API_BASE}/kb/qa${query}`)
  );
  return payload.data;
}

/**
 * Загружает карточку вопроса.
 */
export async function fetchQaRun(id: string): Promise<IQaRun> {
  const payload = await parseJson<{ data: IQaRun }>(
    await fetch(`${API_BASE}/kb/qa/${id}`)
  );
  return payload.data;
}

/**
 * Загружает журнал аудита.
 */
export async function fetchAuditRuns(): Promise<IAuditRun[]> {
  const payload = await parseJson<{ data: IAuditRun[] }>(
    await fetch(`${API_BASE}/audit`)
  );
  return payload.data;
}
