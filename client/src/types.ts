/** Источник цитаты. */
export interface IKbSource {
  document_id: string;
  quote: string;
}

/** Элемент списка документов. */
export interface IDocumentListItem {
  id: string;
  title: string;
  created_at: string;
}

/** Полный документ. */
export interface IDocument {
  id: string;
  title: string;
  text: string;
  created_at: string;
}

/** Ответ на вопрос. */
export interface IAskResponse {
  answer: string;
  sources: IKbSource[];
  needs_review: boolean;
}

/** Запись истории Q&A. */
export interface IQaRun {
  id: string;
  created_at: string;
  question: string;
  answer: string;
  sources: IKbSource[];
  needs_review: boolean;
  error: string | null;
}

/** Запись аудита. */
export interface IAuditRun {
  id: string;
  created_at: string;
  action: string;
  input: string;
  output: string | null;
  status: string;
  error: string | null;
  duration_ms: number;
}

/** Единый формат ошибки. */
export interface IApiError {
  code: string;
  message: string;
  details?: unknown;
}
