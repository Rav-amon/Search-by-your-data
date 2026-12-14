import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './config.js';
import { initDb } from './db.js';
import { addDocument, clearDocuments, listDocuments } from './documents.js';
import { askKnowledgeBase } from './qa.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const docsPath = path.resolve(__dirname, '../../tests_data/kb_documents.jsonl');
const questionsPath = path.resolve(__dirname, '../../tests_data/kb_questions.jsonl');

const EXPECTED_WITH_SOURCES = 7;
const EXPECTED_NEEDS_REVIEW = 3;

interface IQuestionCase {
  question: string;
  expected_needs_review: boolean;
  why: string;
  doc?: string | null;
}

async function main(): Promise<void> {
  await initDb();
  clearDocuments();

  const docLines = fs.readFileSync(docsPath, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of docLines) {
    const item = JSON.parse(line) as { title: string; text: string };
    const doc = addDocument(item.title, item.text);
    console.log(`Документ добавлен: ${doc.title} → ${doc.id}`);
  }

  console.log(`Всего документов: ${listDocuments().length}`);

  const questionLines = fs.readFileSync(questionsPath, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const cases = questionLines.map((line) => JSON.parse(line) as IQuestionCase);
  const plannedWithSources = cases.filter((c) => !c.expected_needs_review).length;
  const plannedNeedsReview = cases.filter((c) => c.expected_needs_review).length;

  if (
    plannedWithSources !== EXPECTED_WITH_SOURCES
    || plannedNeedsReview !== EXPECTED_NEEDS_REVIEW
  ) {
    throw new Error(
      `В tests_data ожидалось ${EXPECTED_WITH_SOURCES}+${EXPECTED_NEEDS_REVIEW}, `
      + `сейчас ${plannedWithSources}+${plannedNeedsReview}`
    );
  }

  console.log('\nПрогон тестовых вопросов (7 с источниками / 3 needs_review):');

  let passed = 0;
  let withSourcesOk = 0;
  let needsReviewOk = 0;

  for (const [index, item] of cases.entries()) {
    const result = await askKnowledgeBase(item.question);
    const sourcesOk = item.expected_needs_review
      ? result.sources.length === 0
      : result.sources.length > 0;
    const reviewOk = result.needs_review === item.expected_needs_review;
    const ok = sourcesOk && reviewOk;

    if (ok) {
      passed += 1;
      if (item.expected_needs_review) {
        needsReviewOk += 1;
      } else {
        withSourcesOk += 1;
      }
    }

    const docHint = item.doc ? ` | doc=${item.doc}` : '';
    console.log(
      `${ok ? 'OK' : 'FAIL'} | #${index + 1}`
      + ` | needs_review=${result.needs_review} (ожидали ${item.expected_needs_review})`
      + ` | sources=${result.sources.length}`
      + ` | ${item.question}${docHint}`
    );
    if (!ok) {
      console.log(`  why: ${item.why}`);
    }
  }

  console.log('\nИтог:');
  console.log(
    `С источниками (expected_needs_review=false): ${withSourcesOk}/${EXPECTED_WITH_SOURCES}`
  );
  console.log(
    `Без данных (expected_needs_review=true): ${needsReviewOk}/${EXPECTED_NEEDS_REVIEW}`
  );
  console.log(`Всего: ${passed}/${cases.length}`);

  if (
    withSourcesOk !== EXPECTED_WITH_SOURCES
    || needsReviewOk !== EXPECTED_NEEDS_REVIEW
  ) {
    process.exitCode = 1;
    throw new Error('Критерии приёмки по вопросам не выполнены');
  }
}

main().catch((error) => {
  console.error('Ошибка seed:', error);
  process.exit(1);
});
