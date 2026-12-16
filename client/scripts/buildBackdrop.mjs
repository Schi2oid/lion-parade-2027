import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(here, '..');
const repoRoot = path.resolve(clientRoot, '..');
const tmpDir = path.join(repoRoot, '.build-tmp', 'tmp');
const distDir = path.join(repoRoot, '.build-tmp', 'backdrop-dist');
const glbPath = path.join(clientRoot, 'public', 'assets', 'models', 'base_lion.glb');
const rootBgPath = path.join(repoRoot, 'bg.png');
const assetBgPath = path.join(clientRoot, 'public', 'assets', 'backdrop-bg.png');
const bgImagePath = existsSync(rootBgPath) ? rootBgPath : assetBgPath;
const outputHtmlPath = path.join(repoRoot, 'lion-backdrop-5144x1344.html');

mkdirSync(tmpDir, { recursive: true });
rmSync(distDir, { recursive: true, force: true });

process.env.TEMP = tmpDir;
process.env.TMP = tmpDir;
process.env.TMPDIR = tmpDir;

const { build } = await import('vite');
const reactPluginMod = await import('@vitejs/plugin-react');
const react = reactPluginMod.default;

await build({
  configFile: false,
  root: clientRoot,
  publicDir: false,
  css: {
    postcss: {
      plugins: [],
    },
  },
  plugins: [react()],
  build: {
    outDir: distDir,
    emptyOutDir: true,
    assetsInlineLimit: 100 * 1024 * 1024,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      input: path.join(clientRoot, 'src', 'backdrop', 'main.tsx'),
      output: {
        inlineDynamicImports: true,
        entryFileNames: 'backdrop.js',
        assetFileNames: 'backdrop.[ext]',
      },
    },
  },
});

const builtFiles = readdirSync(distDir);
const jsFile = builtFiles.find((f) => f.endsWith('.js'));
const cssFile = builtFiles.find((f) => f.endsWith('.css'));

if (!jsFile) {
  throw new Error('构建单文件彩幕失败：未找到生成的 JS 产物');
}

const rawJs = readFileSync(path.join(distDir, jsFile), 'utf8');
const rawCss = cssFile ? readFileSync(path.join(distDir, cssFile), 'utf8') : '';
const glbBase64 = readFileSync(glbPath).toString('base64');
const bgMime = bgImagePath.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
const bgDataUrl = `data:${bgMime};base64,${readFileSync(bgImagePath).toString('base64')}`;

// 安全转义脚本与样式闭合标签，防止内联 HTML 被提前截断
const safeJs = rawJs.replace(/<\/script/gi, '<\\/script');
const safeCss = rawCss.replace(/<\/style/gi, '<\\/style');

const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>2027 新年晚会 · 攻城狮舞狮视频彩幕 (5144×1344)</title>
    <style>${safeCss}</style>
  </head>
  <body>
    <div id="root"></div>
    <script>
      window.__EMBEDDED_LION_GLB_BASE64__ = "${glbBase64}";
      window.__EMBEDDED_BACKDROP_BG_DATAURL__ = "${bgDataUrl}";
    </script>
    <script type="module">${safeJs}</script>
  </body>
</html>
`;

writeFileSync(outputHtmlPath, html, 'utf8');
rmSync(distDir, { recursive: true, force: true });

const sizeMb = (Buffer.byteLength(html, 'utf8') / 1024 / 1024).toFixed(2);
console.log(`[backdrop] 已生成独立单文件彩幕: ${outputHtmlPath} (${sizeMb} MB)`);
