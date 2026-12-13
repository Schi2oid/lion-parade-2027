#!/usr/bin/env node
/**
 * 校验《线上猜歌》题库引用的音频是否都已生成，且 public 目录里没有多余文件。
 *
 *   node scripts/checkGuessAudio.mjs
 *
 * 音频由 scripts/buildGuessAudio.py 生成。
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dataFile = path.join(root, 'client/src/config/guessSongData.ts');
const audioDir = path.join(root, 'client/public/audio/guess');

if (!existsSync(dataFile)) {
  console.error(`找不到题库文件: ${dataFile}`);
  process.exit(1);
}
if (!existsSync(audioDir)) {
  console.error(`找不到音频目录: ${audioDir}（先运行 scripts/buildGuessAudio.py）`);
  process.exit(1);
}

const source = readFileSync(dataFile, 'utf8');
const referenced = new Set();

for (const match of source.matchAll(
  /(?:AUDIO_BASE\}|audio\/guess)\/([\w.-]+\.mp3)/g,
)) {
  referenced.add(match[1]);
}

const onDisk = new Set(
  readdirSync(audioDir).filter((name) => name.endsWith('.mp3')),
);

const missing = [...referenced].filter((name) => !onDisk.has(name)).sort();
const orphaned = [...onDisk].filter((name) => !referenced.has(name)).sort();

if (missing.length > 0) {
  console.error('题库引用但缺少的音频:');
  for (const name of missing) console.error(`  - ${name}`);
}
if (orphaned.length > 0) {
  console.warn('存在于目录但题库未引用的音频:');
  for (const name of orphaned) console.warn(`  - ${name}`);
}
if (missing.length === 0) {
  console.log(`音频校验通过：题库引用 ${referenced.size} 个文件，全部存在。`);
}
process.exit(missing.length > 0 ? 1 : 0);
