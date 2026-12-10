#!/usr/bin/env node
/**
 * 清理冒烟测试产生的记录（昵称以「冒烟测试」开头的提交）。
 *
 * 用法：
 *   DATABASE_URL="postgresql://..." npm run purge:smoke
 */
import { createObjectStore } from '../server/src/objectStore.mjs';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('请先设置 DATABASE_URL');
  process.exit(1);
}

const store = await createObjectStore({ databaseUrl });
const entries = await store.readPrefix('submissions/');
let removed = 0;

for (const [key, raw] of entries) {
  let record;
  try {
    record = JSON.parse(raw.toString('utf8'));
  } catch {
    continue;
  }
  if (!String(record?.nickname || '').startsWith('冒烟测试')) continue;

  await store.remove(key);
  removed += 1;
  if (record.photoFilename) {
    await store.remove(`photos/${record.photoFilename}`);
  }
  console.log(`已删除测试记录 ${record.id}（${record.nickname}）`);
}

// 派生文件重新生成，避免残留已删除的 id
await store.remove('reviews.json');
await store.remove('submissions-index.json');

console.log(`\n共清理 ${removed} 条测试记录，派生索引已重置（下次请求时重建）。`);
await store.close();
