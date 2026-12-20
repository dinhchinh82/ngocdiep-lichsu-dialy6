import fs from 'node:fs';
import path from 'node:path';
import { createQuestionBank } from '../../src/domain/question-bank.js';

export function loadBankFromDisk(root = process.cwd()) {
  const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel.replace(/^\.\//, '')), 'utf8'));
  const manifest = readJson('./data/manifest.json');
  return createQuestionBank({
    manifest,
    curriculum: readJson(manifest.files.curriculum),
    topics: readJson(manifest.files.topics),
    groups: readJson(manifest.files.groups),
    flashcards: readJson(manifest.files.flashcards),
    lessons: readJson(manifest.files.lessons),
    blueprints: readJson(manifest.files.blueprints),
    exams: readJson(manifest.files.exams),
    pending: readJson(manifest.files.pending),
    questions: manifest.files.questions.flatMap((f) => readJson(f)),
  });
}
