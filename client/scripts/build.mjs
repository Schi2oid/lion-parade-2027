/**
 * 本地构建入口。
 *
 * Windows 下 esbuild 在系统临时目录（%TEMP%\esbuild-*）清理临时文件时，
 * 可能被杀毒软件或目录权限拦住，报 `[vite:esbuild-transpile] remove ... Access is denied`。
 * 这里把 TEMP/TMP 指到仓库内的 .build-tmp/tmp（已在 .gitignore 中），绕开该问题；
 * Linux 下同样可用，只是把临时文件放在项目目录里。
 *
 * 用法：npm --prefix client run build（会先执行 tsc，再调用本脚本）
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compressDist } from './compressDist.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(here, '..');
const repoRoot = path.resolve(clientRoot, '..');
const tmpDir = path.join(repoRoot, '.build-tmp', 'tmp');

mkdirSync(tmpDir, { recursive: true });
process.env.TEMP = tmpDir;
process.env.TMP = tmpDir;
process.env.TMPDIR = tmpDir;

const { build } = await import('vite');
await build();

const compressed = compressDist(path.join(clientRoot, 'dist'));
if (compressed.files > 0) {
  const mb = (bytes) => (bytes / 1024 / 1024).toFixed(2);
  console.log(
    `[compress] ${compressed.files} 个文件：${mb(compressed.sourceBytes)}MB -> br ${mb(
      compressed.brBytes,
    )}MB / gz ${mb(compressed.gzBytes)}MB`,
  );
}
