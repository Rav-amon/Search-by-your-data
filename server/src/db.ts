import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../../data');
const dbPath = path.join(dataDir, 'knowledge.db');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

/** Обёртка над sql.js с API, близким к better-sqlite3. */
class DbWrapper {
  private database: SqlJsDatabase | null = null;
  private txDepth = 0;

  /**
   * Инициализирует sql.js и открывает файл БД.
   */
  async init(): Promise<void> {
    const SQL = await initSqlJs({
      locateFile: (file) => path.join(path.dirname(require.resolve('sql.js')), file)
    });

    if (fs.existsSync(dbPath)) {
      const fileBuffer = fs.readFileSync(dbPath);
      this.database = new SQL.Database(fileBuffer);
    } else {
      this.database = new SQL.Database();
    }
  }

  private get db(): SqlJsDatabase {
    if (!this.database) {
      throw new Error('База данных не инициализирована. Вызовите initDb().');
    }
    return this.database;
  }

  /** Сохраняет БД на диск. */
  persist(): void {
    const data = this.db.export();
    fs.writeFileSync(dbPath, Buffer.from(data));
  }

  private maybePersist(): void {
    if (this.txDepth === 0) {
      this.persist();
    }
  }

  exec(sql: string): void {
    this.db.exec(sql);
    this.maybePersist();
  }

  prepare(sql: string) {
    const self = this;
    return {
      run(...params: unknown[]) {
        self.db.run(sql, params as never[]);
        self.maybePersist();
        return { changes: self.db.getRowsModified() };
      },
      get(...params: unknown[]) {
        const stmt = self.db.prepare(sql);
        try {
          stmt.bind(params as never[]);
          if (stmt.step()) {
            return stmt.getAsObject();
          }
          return undefined;
        } finally {
          stmt.free();
        }
      },
      all(...params: unknown[]) {
        const stmt = self.db.prepare(sql);
        try {
          stmt.bind(params as never[]);
          const rows: Record<string, unknown>[] = [];
          while (stmt.step()) {
            rows.push(stmt.getAsObject());
          }
          return rows;
        } finally {
          stmt.free();
        }
      }
    };
  }

  transaction<T>(fn: () => T): () => T {
    return () => {
      this.txDepth += 1;
      this.db.run('BEGIN');
      try {
        const result = fn();
        this.db.run('COMMIT');
        this.txDepth -= 1;
        this.maybePersist();
        return result;
      } catch (error) {
        this.db.run('ROLLBACK');
        this.txDepth -= 1;
        throw error;
      }
    };
  }
}

export const db = new DbWrapper();

/**
 * Инициализирует схему SQLite для базы знаний.
 */
export async function initDb(): Promise<void> {
  await db.init();
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      title TEXT NOT NULL,
      text TEXT NOT NULL
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS snippets (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      document_id TEXT NOT NULL,
      snippet_text TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS qa_runs (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      sources_json TEXT NOT NULL,
      needs_review INTEGER NOT NULL,
      error TEXT
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_runs (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      action TEXT NOT NULL,
      input TEXT NOT NULL,
      output TEXT,
      status TEXT NOT NULL,
      error TEXT,
      duration_ms INTEGER NOT NULL
    );
  `);
}
