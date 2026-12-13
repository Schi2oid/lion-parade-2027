#!/usr/bin/env node
/**
 * 《线上猜歌》题库自检：
 *   - 题目数量 / ID 唯一性 / 四大玩法的题目覆盖
 *   - 每道题的答案都能被 checkSongAnswer 判定为正确（含《》与空格等写法）
 *   - 每段音频都真实存在于 client/public/audio/guess/
 *   - 循迹寻歌的关键词结构完整
 *
 * 用法：node scripts/checkGuessSongBank.mjs
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const require = createRequire(import.meta.url);
const tsPath = path.join(root, 'client/node_modules/typescript');

if (!existsSync(tsPath)) {
  console.error('缺少 client/node_modules/typescript，请先在 client 下执行 npm install');
  process.exit(1);
}

const ts = require(tsPath);
const dataFile = path.join(root, 'client/src/config/guessSongData.ts');
const source = readFileSync(dataFile, 'utf8');

const transpiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2020,
  },
  fileName: dataFile,
}).outputText;

const tmpDir = path.join(root, '.build-tmp');
mkdirSync(tmpDir, { recursive: true });
const tmpFile = path.join(tmpDir, 'guessSongData.check.mjs');
writeFileSync(tmpFile, transpiled, 'utf8');

const bank = await import(pathToFileURL(tmpFile).href);
const {
  GUESS_SONG_QUESTIONS,
  GUESS_SONG_MODES,
  SONG_TITLE_TIERS,
  HARDEST_TITLE_MIN_CORRECT,
  checkSongAnswer,
  normalizeSongAnswer,
  getSongTitleInfo,
  SONG_BANK_SIZE,
} = bank;

const errors = [];
const warnings = [];

function audioPaths(question) {
  if (question.mode === 'clue') {
    return [question.accompanimentUrl, question.originalUrl];
  }
  return [question.audioUrl];
}

if (SONG_BANK_SIZE !== GUESS_SONG_QUESTIONS.length) {
  errors.push('SONG_BANK_SIZE 与题库长度不一致');
}

const ids = new Set();
for (const question of GUESS_SONG_QUESTIONS) {
  if (ids.has(question.id)) errors.push(`题目 ID 重复：${question.id}`);
  ids.add(question.id);

  if (!GUESS_SONG_MODES.some((mode) => mode.id === question.mode)) {
    errors.push(`${question.id} 的玩法 ${question.mode} 不存在`);
  }

  const normalizedAccepted = question.acceptedAnswers.map(normalizeSongAnswer);
  if (!normalizedAccepted.includes(normalizeSongAnswer(question.answer))) {
    errors.push(`${question.id} 的 acceptedAnswers 未包含标准答案《${question.answer}》`);
  }

  if (!checkSongAnswer(question, question.answer)) {
    errors.push(`${question.id} 无法用标准答案判定通过`);
  }
  if (!checkSongAnswer(question, `《${question.answer}》`)) {
    errors.push(`${question.id} 无法识别加书名号的答案`);
  }
  if (checkSongAnswer(question, '这不是一首歌')) {
    errors.push(`${question.id} 会把无关输入判为正确`);
  }

  for (const url of audioPaths(question)) {
    const rel = url.replace(/^\/+/, '');
    const file = path.join(root, 'client/public', rel);
    if (!existsSync(file)) errors.push(`${question.id} 缺少音频 ${url}`);
  }

  if (question.mode === 'clue' && question.keywords.length !== 3) {
    errors.push(`${question.id} 的关键词应为 3 条，实际 ${question.keywords.length} 条`);
  }
}

for (const mode of GUESS_SONG_MODES) {
  const count = GUESS_SONG_QUESTIONS.filter((q) => q.mode === mode.id).length;
  if (count < 2) errors.push(`玩法「${mode.name}」题目过少（${count} 题）`);
}

if (HARDEST_TITLE_MIN_CORRECT !== 3) {
  errors.push('最难称号门槛应为 3 道题');
}
if (getSongTitleInfo(0).title === getSongTitleInfo(3).title) {
  errors.push('0 道与 3 道的称号不应相同');
}
const tierMins = SONG_TITLE_TIERS.map((tier) => tier.minCorrect);
if (tierMins.some((value, index) => index > 0 && value <= tierMins[index - 1])) {
  errors.push('称号阶梯的 minCorrect 未递增');
}

// 题库里出现重复曲目时给出提醒（同一首歌不应跨玩法重复）
const answerSeen = new Map();
for (const question of GUESS_SONG_QUESTIONS) {
  const key = question.answer.toLowerCase();
  if (answerSeen.has(key)) {
    warnings.push(`曲目重复出现：${question.answer}（${answerSeen.get(key)} / ${question.id}）`);
  }
  answerSeen.set(key, question.id);
}

const modeSummary = GUESS_SONG_MODES.map((mode) => {
  const count = GUESS_SONG_QUESTIONS.filter((q) => q.mode === mode.id).length;
  return `${mode.no} ${mode.name} ${count} 题`;
}).join(' · ');

console.log(`题库共 ${GUESS_SONG_QUESTIONS.length} 题：${modeSummary}`);
console.log(`最难称号门槛：${HARDEST_TITLE_MIN_CORRECT} 道 → ${getSongTitleInfo(3).title}`);

for (const warning of warnings) console.warn(`提醒: ${warning}`);

if (errors.length > 0) {
  console.error(`\n题库自检失败，共 ${errors.length} 项：`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log('题库自检通过。');
