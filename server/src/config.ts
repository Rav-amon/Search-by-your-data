import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: envPath });

export interface IOpenAiConfig {
  apiKey: string;
  baseUrl: string;
  chatModel: string;
}

/**
 * Читает настройки OpenAI из переменных окружения (.env).
 */
export function getOpenAiConfig(): IOpenAiConfig {
  return {
    apiKey: (process.env.OPENAI_API_KEY ?? '').trim(),
    baseUrl: (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').trim(),
    chatModel: (process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini').trim()
  };
}

/**
 * Порт HTTP API.
 */
export function getPort(): number {
  return Number(process.env.PORT ?? 3001);
}

/**
 * Проверяет, настроен ли ключ OpenAI.
 */
export function isOpenAiConfigured(): boolean {
  return getOpenAiConfig().apiKey.length > 0;
}
