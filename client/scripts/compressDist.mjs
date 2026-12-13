import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const COMPRESSIBLE_EXTENSIONS = new Set(['.js', '.css', '.html', '.json', '.svg', '.txt']);
const MIN_SIZE = 512;

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(file, out);
    } else if (entry.isFile()) {
      out.push(file);
    }
  }
}

/**
 * 为构建产物预生成 .br / .gz，服务端按 Accept-Encoding 直接返回，
 * 避免线上每次请求都现场压缩，也避免未压缩的大 JS 拖慢首屏。
 */
export function compressDist(distDir) {
  if (!fs.existsSync(distDir)) {
    return { files: 0, sourceBytes: 0, brBytes: 0, gzBytes: 0 };
  }

  const files = [];
  walk(distDir, files);

  let count = 0;
  let sourceBytes = 0;
  let brBytes = 0;
  let gzBytes = 0;

  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (!COMPRESSIBLE_EXTENSIONS.has(ext)) continue;

    const source = fs.readFileSync(file);
    if (source.length < MIN_SIZE) continue;

    const br = zlib.brotliCompressSync(source, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 10,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: source.length,
      },
    });
    const gz = zlib.gzipSync(source, { level: 9 });

    fs.writeFileSync(`${file}.br`, br);
    fs.writeFileSync(`${file}.gz`, gz);

    count += 1;
    sourceBytes += source.length;
    brBytes += br.length;
    gzBytes += gz.length;
  }

  return { files: count, sourceBytes, brBytes, gzBytes };
}
