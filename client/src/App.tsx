import { useState } from 'react';
import { DocumentsPanel } from './components/DocumentsPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { QuestionsPanel } from './components/QuestionsPanel';

type TTab = 'documents' | 'questions' | 'history';

const TABS: Array<{ id: TTab; label: string }> = [
  { id: 'documents', label: 'Документы' },
  { id: 'questions', label: 'Вопросы' },
  { id: 'history', label: 'История' }
];

/**
 * Веб-панель базы знаний команды: 3 раздела.
 */
export function App() {
  const [tab, setTab] = useState<TTab>('documents');
  const [historyToken, setHistoryToken] = useState(0);
  const [focusDocumentId, setFocusDocumentId] = useState<string | null>(null);

  const openDocument = (documentId: string) => {
    setFocusDocumentId(documentId);
    setTab('documents');
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(47,110,92,0.12),transparent_40%),radial-gradient(circle_at_bottom_right,rgba(194,140,74,0.12),transparent_35%)]" />

      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <header className="mb-8">
          <p className="font-display text-4xl tracking-tight text-ink sm:text-5xl">
            Team Knowledge
          </p>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Поиск по своим данным с цитатами-источниками. Если данных мало —
            система честно говорит об этом и ставит ручную проверку.
          </p>
        </header>

        <nav className="mb-6 flex flex-wrap gap-2" aria-label="Разделы панели">
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={
                  active
                    ? 'rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white'
                    : 'rounded-lg border border-line bg-panel px-4 py-2 text-sm text-ink hover:bg-soft'
                }
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <main>
          {tab === 'documents' && (
            <DocumentsPanel
              initialDocumentId={focusDocumentId}
              onDocumentOpened={() => setFocusDocumentId(null)}
            />
          )}
          {tab === 'questions' && (
            <QuestionsPanel
              onAsked={() => setHistoryToken((value) => value + 1)}
              onOpenDocument={openDocument}
            />
          )}
          {tab === 'history' && (
            <HistoryPanel
              refreshToken={historyToken}
              onOpenDocument={openDocument}
            />
          )}
        </main>

      </div>
    </div>
  );
}

export default App;
