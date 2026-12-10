#!/usr/bin/env node
/**
 * 数据备份：把线上的提交记录与照片全部导出到本地 backup/ 目录。
 *
 * 用法：
 *   DATABASE_URL="postgresql://..." npm run backup
 *   未设置 DATABASE_URL 时备份本地 server/data
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createObjectStore } from '../server/src/objectStore.mjs';

const root = path.resolve(process.cwd());
const dataDir = path.join(root, 'server', 'data');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.join(root, 'backup', stamp);
const databaseUrl = process.env.DATABASE_URL;

async function walk(dir, base = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full, base)));
    } else if (entry.isFile()) {
      files.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return files;
}

async function main() {
  await fs.mkdir(outDir, { recursive: true });

  let keys = [];
  let store = null;

  if (databaseUrl) {
    store = await createObjectStore({ databaseUrl });
    keys = await store.list('');
  } else {
    const files = await walk(dataDir);
    keys = files;
  }

  let count = 0;
  let bytes = 0;
  for (const key of keys) {
    let buffer;
    if (store) {
      buffer = await store.get(key);
    } else {
      buffer = await fs.readFile(path.join(dataDir, key.split('/').join(path.sep)));
    }
    if (!buffer) continue;
    const target = path.join(outDir, key.split('/').join(path.sep));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    count += 1;
    bytes += buffer.length;
  }

  console.log(`已备份 ${count} 个对象（${(bytes / 1024 / 1024).toFixed(2)} MB）到：`);
  console.log(`  ${outDir}`);
  if (store) await store.close?.();
}

main().catch((err) => {
  console.error('备份失败：', err);
  process.exit(1);
});
