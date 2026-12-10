#!/usr/bin/env node
/**
 * 把本地 server/data 里已有的提交记录 / 照片迁移到线上 PostgreSQL。
 *
 * 用法：
 *   DATABASE_URL="postgresql://..." npm run migrate:local
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createObjectStore } from '../server/src/objectStore.mjs';

const root = path.resolve(process.cwd());
const dataDir = path.join(root, 'server', 'data');
const databaseUrl = process.env.DATABASE_URL;

async function walk(dir, base = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full, base)));
    } else if (entry.isFile()) {
      if (entry.name === '.session-secret') continue;
      files.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return files;
}

async function main() {
  if (!databaseUrl) {
    console.error('请先设置 DATABASE_URL 环境变量，例如：');
    console.error('  $env:DATABASE_URL="postgresql://..." ; npm run migrate:local');
    process.exit(1);
  }

  const files = await walk(dataDir);
  const target = await createObjectStore({ databaseUrl });

  let count = 0;
  for (const key of files) {
    const buffer = await fs.readFile(path.join(dataDir, key.split('/').join(path.sep)));
    await target.put(key, buffer);
    count += 1;
    console.log(`  ✓ ${key} (${buffer.length} B)`);
  }

  console.log(`\n共迁移 ${count} 个文件到线上数据库。`);
  console.log('提示：迁移后访问线上 /api/health 确认 storage=postgres，再刷新 /plaza 查看。');
}

main().catch((err) => {
  console.error('迁移失败：', err);
  process.exit(1);
});
