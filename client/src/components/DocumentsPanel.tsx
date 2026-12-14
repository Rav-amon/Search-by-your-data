import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createDocument, fetchDocument, fetchDocuments } from '../api/kb';
import type { IDocument, IDocumentListItem } from '../types';

const PREVIEW_LINES = 50;

interface IDocumentsPanelProps {
  initialDocumentId?: string | null;
  onDocumentOpened?: () => void;
}

/**
 * Раздел «Документы»: витрина, форма добавления, просмотр текста.
 */
export function DocumentsPanel({
  initialDocumentId = null,
  onDocumentOpened
}: IDocumentsPanelProps) {
  const [documents, setDocuments] = useState<IDocumentListItem[]>([]);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [selected, setSelected] = useState<IDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDocuments();
      setDocuments(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить документы');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!initialDocumentId) {
      return;
    }
    void (async () => {
      try {
        const doc = await fetchDocument(initialDocumentId);
        setSelected(doc);
        onDocumentOpened?.();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось открыть документ');
      }
    })();
  }, [initialDocumentId, onDocumentOpened]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await createDocument(title, text);
      setSuccess(`Документ добавлен: ${result.document_id}`);
      setTitle('');
      setText('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить документ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpen = async (id: string) => {
    setError(null);
    try {
      const doc = await fetchDocument(id);
      setSelected(doc);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось открыть документ');
    }
  };

  const preview = selected
    ? selected.text.split('\n').slice(0, PREVIEW_LINES).join('\n')
    : '';

  return (
    <section className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-ink">Документы</h2>
        <p className="mt-1 text-sm text-muted">
          Материалы базы знаний: загрузка, список и просмотр.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid gap-3 rounded-xl border border-line bg-panel p-4"
      >
        <label className="grid gap-1 text-sm">
          <span className="font-medium text-ink">Заголовок</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-line bg-white px-3 py-2 outline-none ring-accent/30 focus:ring-2"
            placeholder="Например: Правила работы команды"
            required
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium text-ink">Текст</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-h-36 rounded-lg border border-line bg-white px-3 py-2 outline-none ring-accent/30 focus:ring-2"
            placeholder="Вставьте текст документа. Абзацы разделяйте пустой строкой."
            required
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="justify-self-start rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition hover:bg-accent-dark disabled:opacity-60"
        >
          {submitting ? 'Сохранение…' : 'Добавить документ'}
        </button>
      </form>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      )}
      {success && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {success}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-line bg-panel">
        {loading ? (
          <p className="p-4 text-sm text-muted">Загрузка документов…</p>
        ) : documents.length === 0 ? (
          <p className="p-4 text-sm text-muted">Документов пока нет. Добавьте первый материал.</p>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-line bg-soft text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">title</th>
                <th className="px-4 py-3 font-medium">created_at</th>
                <th className="px-4 py-3 font-medium">document_id</th>
                <th className="px-4 py-3 font-medium">действие</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <tr key={doc.id} className="border-b border-line/70 last:border-0">
                  <td className="px-4 py-3 text-ink">{doc.title}</td>
                  <td className="px-4 py-3 text-muted">
                    {new Date(doc.created_at).toLocaleString('ru-RU')}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{doc.id}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void handleOpen(doc.id)}
                      className="rounded-md border border-line px-2 py-1 text-xs text-ink hover:bg-soft"
                      aria-label={`Открыть документ ${doc.title}`}
                    >
                      Открыть документ
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <article className="rounded-xl border border-line bg-panel p-4">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-xl text-ink">{selected.title}</h3>
              <p className="font-mono text-xs text-muted">{selected.id}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-md border border-line px-2 py-1 text-xs hover:bg-soft"
            >
              Закрыть
            </button>
          </div>
          <pre className="whitespace-pre-wrap rounded-lg bg-soft p-3 text-sm leading-relaxed text-ink">
            {preview}
            {selected.text.split('\n').length > PREVIEW_LINES ? '\n…' : ''}
          </pre>
        </article>
      )}
    </section>
  );
}
