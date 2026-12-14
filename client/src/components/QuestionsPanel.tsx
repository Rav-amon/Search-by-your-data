import { useState } from 'react';
import type { FormEvent } from 'react';
import { askQuestion } from '../api/kb';
import type { IAskResponse } from '../types';

interface IQuestionsPanelProps {
  onAsked?: () => void;
  onOpenDocument?: (documentId: string) => void;
}

/**
 * Раздел «Вопросы»: форма вопроса, ответ, источники и метка проверки.
 */
export function QuestionsPanel({ onAsked, onOpenDocument }: IQuestionsPanelProps) {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<IAskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await askQuestion(question);
      setResult(response);
      onAsked?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось получить ответ');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-ink">Вопросы</h2>
        <p className="mt-1 text-sm text-muted">
          Ответ строится только по найденным фрагментам базы знаний.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid gap-3 rounded-xl border border-line bg-panel p-4"
      >
        <label className="grid gap-1 text-sm">
          <span className="font-medium text-ink">Ваш вопрос</span>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="min-h-24 rounded-lg border border-line bg-white px-3 py-2 outline-none ring-accent/30 focus:ring-2"
            placeholder="Например: Во сколько начинается стендап?"
            required
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="justify-self-start rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition hover:bg-accent-dark disabled:opacity-60"
        >
          {loading ? 'Ищем…' : 'Спросить'}
        </button>
      </form>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      )}

      {result && (
        <article className="space-y-4 rounded-xl border border-line bg-panel p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl text-ink">Ответ</h3>
            {result.needs_review && (
              <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900">
                требует проверки
              </span>
            )}
          </div>
          <p className="text-sm leading-relaxed text-ink">{result.answer}</p>

          <div>
            <h4 className="mb-2 text-sm font-medium text-ink">Источники</h4>
            {result.sources.length === 0 ? (
              <p className="text-sm text-muted">Источники отсутствуют — нужна ручная проверка.</p>
            ) : (
              <ul className="space-y-3">
                {result.sources.map((source, index) => (
                  <li
                    key={`${source.document_id}-${index}`}
                    className="rounded-lg border border-line bg-soft p-3"
                  >
                    <blockquote className="text-sm leading-relaxed text-ink">
                      «{source.quote}»
                    </blockquote>
                    <button
                      type="button"
                      onClick={() => onOpenDocument?.(source.document_id)}
                      className="mt-2 font-mono text-xs text-accent hover:underline"
                    >
                      document_id: {source.document_id}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
      )}
    </section>
  );
}
