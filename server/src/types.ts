/** Источник цитаты из документа базы знаний. */
export interface IKbSource {
  document_id: string;
  quote: string;
}

/** Ответ на вопрос по базе знаний. */
export interface IAskResponse {
  answer: string;
  sources: IKbSource[];
  needs_review: boolean;
}

/** Строгий JSON ответа ИИ-операции. */
export interface IAiAnswerWithSources {
  answer: string;
  sources: Array<{ quote: string }>;
  confidence: 'high' | 'medium' | 'low';
  needs_review: boolean;
}

/** Документ в витрине. */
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

/** Запись истории вопросов. */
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

/** Единый формат ошибки API. */
export interface IApiError {
  code: string;
  message: string;
  details?: unknown;
}
