import cors from 'cors';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPort, isOpenAiConfigured } from './config.js';
import { initDb } from './db.js';
import { router } from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = getPort();

async function main(): Promise<void> {
  await initDb();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/v1', router);

  const clientDist = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'), (err) => {
      if (err) {
        res.status(404).json({
          data: null,
          error: {
            code: 'NOT_FOUND',
            message: 'Страница не найдена. Запустите клиент в режиме dev.'
          },
          message: 'not found'
        });
      }
    });
  });

  app.listen(PORT, () => {
    console.log(`KB API listening on http://localhost:${PORT}`);
    console.log(`API base: http://localhost:${PORT}/api/v1`);
    console.log(
      isOpenAiConfigured()
        ? 'OpenAI: включён (ключ из .env)'
        : 'OpenAI: выключен — локальный fallback'
    );
  });
}

main().catch((error) => {
  console.error('Не удалось запустить сервер:', error);
  process.exit(1);
});
