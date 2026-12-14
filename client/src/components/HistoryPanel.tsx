import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAuditRuns, fetchQaRun, fetchQaRuns } from '../api/kb';
import type { IAuditRun, IQaRun } from '../types';

interface IHistoryPanelProps {
  refreshToken?: number;
  onOpenDocument?: (documentId: string) => void;
}

/**
 * Плавно прокручивает к элементу карточки.
 */
function scrollToCard(node: HTMLElement | null): void {
  if (!node) {
    return;
  }
  node.scrollIntoView({ behavior: 'smooth', block: 'start' });
  node.focus({ preventScroll: true });
}

/**
 * Раздел «История»: вопросы, фильтр ручной проверки, карточка и аудит.
 */
export function HistoryPanel({ refreshToken = 0, onOpenDocument }: IHistoryPanelProps) {
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);
  const [items, setItems] = useState<IQaRun[]>([]);
  const [selected, setSelected] = useState<IQaRun | null>(null);
  const [audit, setAudit] = useState<IAuditRun[]>([]);
  const [selectedAudit, setSelectedAudit] = useState<IAuditRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const questionCardRef = useRef<HTMLElement | null>(null);
  const auditCardRef = useRef<HTMLElement | null>(null);
  const shouldScrollToQuestionRef = useRef(false);
  const shouldScrollToAuditRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [qa, auditRows] = await Promise.all([
        fetchQaRuns(needsReviewOnly),
        fetchAuditRuns()
      ]);
      setItems(qa);
      setAudit(auditRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить историю');
    } finally {
      setLoading(false);
    }
  }, [needsReviewOnly]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  useEffect(() => {
    if (!selected || !shouldScrollToQuestionRef.current) {
      return;
    }
    shouldScrollToQuestionRef.current = false;
    // Ждём отрисовку карточки перед прокруткой
    requestAnimationFrame(() => {
      scrollToCard(questionCardRef.current);
    });
  }, [selected]);

  useEffect(() => {
    if (!selectedAudit || !shouldScrollToAuditRef.current) {
      return;
    }
    shouldScrollToAuditRef.current = false;
    requestAnimationFrame(() => {
      scrollToCard(auditCardRef.current);
    });
  }, [selectedAudit]);

  const handleOpen = async (id: string) => {
    try {
      const item = await fetchQaRun(id);
      shouldScrollToQuestionRef.current = true;
      setSelectedAudit(null);
      setSelected(item);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось открыть карточку');
    }
  };

  const handleOpenAudit = (row: IAuditRun) => {
    shouldScrollToAuditRef.current = true;
    setSelected(null);
    setSelectedAudit(row);
  };

  return (
    <section className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-ink">История</h2>
        <p className="mt-1 text-sm text-muted">
          Вопросы, ручная проверка и аудит запусков сервиса.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={needsReviewOnly}
            onChange={(e) => setNeedsReviewOnly(e.target.checked)}
            className="rounded border-line"
          />
          Только «требует проверки»
        </label>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-md border border-line px-3 py-1 text-xs hover:bg-soft"
        >
          Обновить
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-line bg-panel">
        {loading ? (
          <p className="p-4 text-sm text-muted">Загрузка истории…</p>
        ) : items.length === 0 ? (
          <p className="p-4 text-sm text-muted">Пока нет вопросов в истории.</p>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-line bg-soft text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">created_at</th>
                <th className="px-4 py-3 font-medium">question</th>
                <th className="px-4 py-3 font-medium">needs_review</th>
                <th className="px-4 py-3 font-medium">действие</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-line/70 last:border-0">
                  <td className="px-4 py-3 text-muted">
                    {new Date(item.created_at).toLocaleString('ru-RU')}
                  </td>
                  <td className="max-w-md px-4 py-3 text-ink">{item.question}</td>
                  <td className="px-4 py-3">
                    {item.needs_review ? (
                      <span className="rounded-md bg-amber-100 px-2 py-1 text-xs text-amber-900">
                        true
                      </span>
                    ) : (
                      <span className="text-xs text-muted">false</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void handleOpen(item.id)}
                      className="rounded-md border border-line px-2 py-1 text-xs hover:bg-soft"
                    >
                      Открыть карточку
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <article
          ref={questionCardRef}
          id="qa-card"
          tabIndex={-1}
          className="scroll-mt-6 space-y-3 rounded-xl border border-accent/40 bg-panel p-4 outline-none ring-2 ring-accent/20"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-display text-xl text-ink">Карточка вопроса</h3>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-md border border-line px-2 py-1 text-xs hover:bg-soft"
            >
              Закрыть
            </button>
          </div>
          <p className="text-sm text-muted">
            {new Date(selected.created_at).toLocaleString('ru-RU')}
          </p>
          <p className="text-sm font-medium text-ink">Вопрос: {selected.question}</p>
          <p className="text-sm leading-relaxed text-ink">Ответ: {selected.answer}</p>
          {selected.needs_review && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Причина ручной проверки: {selected.error || 'данных недостаточно'}
            </p>
          )}
          <div>
            <h4 className="mb-2 text-sm font-medium">Источники</h4>
            {selected.sources.length === 0 ? (
              <p className="text-sm text-muted">Пусто</p>
            ) : (
              <ul className="space-y-2">
                {selected.sources.map((source, index) => (
                  <li key={`${source.document_id}-${index}`} className="rounded-lg bg-soft p-3 text-sm">
                    <p>«{source.quote}»</p>
                    <button
                      type="button"
                      className="mt-1 font-mono text-xs text-accent hover:underline"
                      onClick={() => onOpenDocument?.(source.document_id)}
                    >
                      {source.document_id}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
      )}

      <div className="space-y-3">
        <h3 className="font-display text-xl text-ink">Аудит / ошибки</h3>
        <div className="overflow-x-auto rounded-xl border border-line bg-panel">
          {audit.length === 0 ? (
            <p className="p-4 text-sm text-muted">Записей аудита пока нет.</p>
          ) : (
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-line bg-soft text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">created_at</th>
                  <th className="px-4 py-3 font-medium">action</th>
                  <th className="px-4 py-3 font-medium">status</th>
                  <th className="px-4 py-3 font-medium">duration_ms</th>
                  <th className="px-4 py-3 font-medium">действие</th>
                </tr>
              </thead>
              <tbody>
                {audit.slice(0, 50).map((row) => (
                  <tr key={row.id} className="border-b border-line/70 last:border-0">
                    <td className="px-4 py-3 text-muted">
                      {new Date(row.created_at).toLocaleString('ru-RU')}
                    </td>
                    <td className="px-4 py-3 text-ink">{row.action}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          row.status === 'ok'
                            ? 'text-xs text-emerald-700'
                            : 'text-xs text-rose-700'
                        }
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted">{row.duration_ms}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleOpenAudit(row)}
                        className="rounded-md border border-line px-2 py-1 text-xs hover:bg-soft"
                      >
                        Детали
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selectedAudit && (
        <article
          ref={auditCardRef}
          id="audit-card"
          tabIndex={-1}
          className="scroll-mt-6 space-y-3 rounded-xl border border-accent/40 bg-panel p-4 outline-none ring-2 ring-accent/20"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-xl text-ink">Карточка аудита</h3>
            <button
              type="button"
              onClick={() => setSelectedAudit(null)}
              className="rounded-md border border-line px-2 py-1 text-xs hover:bg-soft"
            >
              Закрыть
            </button>
          </div>
          <p className="text-sm text-ink">action: {selectedAudit.action}</p>
          <p className="text-sm text-ink">status: {selectedAudit.status}</p>
          {selectedAudit.error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
              error: {selectedAudit.error}
            </p>
          )}
          <div>
            <h4 className="mb-1 text-sm font-medium">input</h4>
            <pre className="overflow-x-auto rounded-lg bg-soft p-3 text-xs">
              {selectedAudit.input}
            </pre>
          </div>
          <div>
            <h4 className="mb-1 text-sm font-medium">output</h4>
            <pre className="overflow-x-auto rounded-lg bg-soft p-3 text-xs">
              {selectedAudit.output ?? 'null'}
            </pre>
          </div>
        </article>
      )}
    </section>
  );
}
