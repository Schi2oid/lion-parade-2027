#!/usr/bin/env node
/**
 * 5144×1344 @ 60fps 确定性逐帧视频导出工具（零掉帧、像素级锐利 H.264 MP4）
 *
 * 用法示例：
 *   1) 从已部署网站拉取远端数据直出 60fps MP4：
 *      npm run export:video -- --url https://your-site.onrender.com --password 你的管理员密码 --duration 30
 *   2) 从本地离线单文件 HTML + 演示数据导出：
 *      npm run export:video -- --duration 30 --fps 60 --out parade-5k-60fps.mp4
 *   3) 使用本地 submissions JSON 目录 + photos 照片目录导出：
 *      npm run export:video -- --data server/data/submissions --photos server/data/photos --approved-only
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = {
    url: '',
    password: process.env.ADMIN_PASSWORD || '',
    data: '',
    photos: '',
    approvedOnly: false,
    fps: 60,
    duration: 30,
    width: 5144,
    height: 1344,
    crf: 15,
    out: path.join(REPO_ROOT, 'parade-5144x1344-60fps.mp4'),
    fromRight: false,
    safeBottom: false,
    title: '',
    fireworkFreq: 1.0,
    fireworkIntensity: 1.25,
    theme: 'custom_image',
    lanes: 3,
    software: false,
    chrome: '',
    ffmpeg: 'ffmpeg',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--url') opts.url = next();
    else if (a === '--password') opts.password = next();
    else if (a === '--data') opts.data = next();
    else if (a === '--photos') opts.photos = next();
    else if (a === '--approved-only') opts.approvedOnly = true;
    else if (a === '--fps') opts.fps = Math.max(1, Number(next()) || 60);
    else if (a === '--duration') opts.duration = Math.max(1, Number(next()) || 30);
    else if (a === '--width') opts.width = Math.max(320, Number(next()) || 5144);
    else if (a === '--height') opts.height = Math.max(84, Number(next()) || 1344);
    else if (a === '--crf') opts.crf = Math.max(0, Math.min(35, Number(next()) || 15));
    else if (a === '--out') opts.out = path.resolve(next());
    else if (a === '--from-right') opts.fromRight = true;
    else if (a === '--safe-bottom') opts.safeBottom = true;
    else if (a === '--title') opts.title = next();
    else if (a === '--firework-freq') opts.fireworkFreq = Number(next()) || 1.0;
    else if (a === '--firework-intensity') opts.fireworkIntensity = Number(next()) || 1.25;
    else if (a === '--theme') opts.theme = next();
    else if (a === '--lanes') opts.lanes = Number(next()) || 3;
    else if (a === '--software') opts.software = true;
    else if (a === '--chrome') opts.chrome = next();
    else if (a === '--ffmpeg') opts.ffmpeg = next();
    else if (a === '--help' || a === '-h') {
      console.log(`用法: npm run export:video -- [选项]
  --url <url>                远端站点根地址或 /parade 地址（需配合 --password）
  --password <pwd>           管理员密码（配合 --url 自动验证进入 /parade）
  --data <path>              本地 JSON 文件 / submissions 目录 / CSV 文件
  --photos <dir>             本地头像照片目录（自动按 photoFilename / id / nickname 匹配）
  --approved-only            仅导出审核通过记录
  --fps <n>                  帧率，默认 60
  --duration <sec>           导出时长（秒），默认 30
  --width <px>               宽度，默认 5144
  --height <px>              高度，默认 1344
  --crf <n>                  H.264 画质系数，越小越清晰，默认 15
  --out <file.mp4>           输出 MP4 路径，默认 parade-5144x1344-60fps.mp4
  --from-right               从空屏右侧鱼贯入场
  --safe-bottom              开启底部舞狮安全区
  --title <text>             显示顶部晚会匾额标题
  --firework-freq <n>        烟花发射频率，默认 1.0
  --firework-intensity <n>   烟花绚丽强度，默认 1.25
  --software                 强制使用 SwiftShader 软渲染（无硬件 GPU 时启用）`);
      process.exit(0);
    }
  }
  return opts;
}

function findChromeExecutable(preferred) {
  if (preferred && existsSync(preferred)) return preferred;
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error('未找到 Chrome 或 Edge 可执行文件，请通过 --chrome 指定路径。');
}

async function loadLocalUsers(dataPath, photosDir) {
  if (!dataPath) return null;
  const resolved = path.resolve(dataPath);
  const stat = await fs.stat(resolved);
  let records = [];

  if (stat.isDirectory()) {
    const entries = (await fs.readdir(resolved)).filter((f) => f.endsWith('.json'));
    for (const f of entries) {
      const raw = await fs.readFile(path.join(resolved, f), 'utf8');
      const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
      if (Array.isArray(parsed)) records.push(...parsed);
      else if (Array.isArray(parsed?.items)) records.push(...parsed.items);
      else if (parsed && typeof parsed === 'object') records.push(parsed);
    }
  } else if (resolved.toLowerCase().endsWith('.json')) {
    const raw = await fs.readFile(resolved, 'utf8');
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
    if (Array.isArray(parsed)) records = parsed;
    else if (Array.isArray(parsed?.items)) records = parsed.items;
    else if (Array.isArray(parsed?.records)) records = parsed.records;
    else if (parsed && typeof parsed === 'object') records = [parsed];
  } else {
    throw new Error('CLI --data 暂仅支持 JSON 文件或包含 JSON 的目录。');
  }

  if (photosDir && records.length > 0) {
    const pDir = path.resolve(photosDir);
    const files = (await fs.readdir(pDir)).filter((f) =>
      /\.(png|jpe?g|webp|gif)$/i.test(f),
    );
    const byName = new Map();
    const byStem = new Map();
    for (const f of files) {
      byName.set(f.toLowerCase(), f);
      const dot = f.lastIndexOf('.');
      byStem.set((dot > 0 ? f.slice(0, dot) : f).toLowerCase(), f);
    }
    for (const rec of records) {
      const keys = [
        rec.photoFilename?.toLowerCase(),
        rec.photoFilename ? rec.photoFilename.replace(/\.[^.]+$/, '').toLowerCase() : null,
        rec.id?.toLowerCase(),
        rec.nickname?.toLowerCase(),
      ].filter(Boolean);
      let hit = null;
      for (const k of keys) {
        hit = byName.get(k) || byStem.get(k);
        if (hit) break;
      }
      if (hit) {
        const buf = await fs.readFile(path.join(pDir, hit));
        const ext = path.extname(hit).toLowerCase();
        const mime =
          ext === '.png'
            ? 'image/png'
            : ext === '.webp'
              ? 'image/webp'
              : ext === '.gif'
                ? 'image/gif'
                : 'image/jpeg';
        rec.avatarUrl = `data:${mime};base64,${buf.toString('base64')}`;
      }
    }
  }

  return records;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 零依赖轻量 RFC 6455 WebSocket 客户端（绕过 Node 内置 WebSocket 对 >4MB 单帧 CDP 截图消息的阻塞限制）
 */
function connectCdpSocket(wsUrl) {
  return new Promise((resolve, reject) => {
    const url = new URL(wsUrl);
    const socket = net.createConnection({
      host: url.hostname,
      port: Number(url.port) || 80,
    });
    socket.setNoDelay(true);

    const key = crypto.randomBytes(16).toString('base64');
    const reqPath = `${url.pathname}${url.search}`;
    const listeners = new Set();
    let handshakeDone = false;
    let chunks = [];
    let totalBytes = 0;
    let neededBytes = 0;
    let fragments = [];
    let fragmentOpcode = 0;
    let closed = false;

    const sendFrame = (opcode, payloadBuf) => {
      if (closed || socket.destroyed) return;
      const len = payloadBuf.length;
      const mask = crypto.randomBytes(4);
      let headerLen = 2 + 4;
      if (len >= 126 && len < 65536) headerLen += 2;
      else if (len >= 65536) headerLen += 8;

      const out = Buffer.allocUnsafe(headerLen + len);
      out[0] = 0x80 | opcode;
      let offset = 2;
      if (len < 126) {
        out[1] = 0x80 | len;
      } else if (len < 65536) {
        out[1] = 0x80 | 126;
        out.writeUInt16BE(len, 2);
        offset = 4;
      } else {
        out[1] = 0x80 | 127;
        out.writeBigUInt64BE(BigInt(len), 2);
        offset = 10;
      }
      mask.copy(out, offset);
      offset += 4;
      for (let i = 0; i < len; i += 1) {
        out[offset + i] = payloadBuf[i] ^ mask[i & 3];
      }
      socket.write(out);
    };

    const compactBuffer = () => {
      if (chunks.length === 0) return Buffer.alloc(0);
      if (chunks.length === 1) return chunks[0];
      const merged = Buffer.concat(chunks, totalBytes);
      chunks = [merged];
      return merged;
    };

    const consumeFrames = () => {
      while (totalBytes >= Math.max(2, neededBytes)) {
        const buf = compactBuffer();
        if (buf.length < 2) {
          neededBytes = 2;
          return;
        }
        const b0 = buf[0];
        const b1 = buf[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let headerLen = 2;

        if (payloadLen === 126) {
          if (buf.length < 4) {
            neededBytes = 4;
            return;
          }
          payloadLen = buf.readUInt16BE(2);
          headerLen = 4;
        } else if (payloadLen === 127) {
          if (buf.length < 10) {
            neededBytes = 10;
            return;
          }
          payloadLen = Number(buf.readBigUInt64BE(2));
          headerLen = 10;
        }

        const maskLen = masked ? 4 : 0;
        const fullLen = headerLen + maskLen + payloadLen;
        if (buf.length < fullLen) {
          neededBytes = fullLen;
          return;
        }

        const payloadStart = headerLen + maskLen;
        let payload = buf.subarray(payloadStart, fullLen);
        if (masked) {
          const maskKey = buf.subarray(headerLen, payloadStart);
          const unmasked = Buffer.allocUnsafe(payloadLen);
          for (let i = 0; i < payloadLen; i += 1) {
            unmasked[i] = payload[i] ^ maskKey[i & 3];
          }
          payload = unmasked;
        } else {
          payload = Buffer.from(payload);
        }

        const rest = buf.subarray(fullLen);
        chunks = rest.length > 0 ? [rest] : [];
        totalBytes = rest.length;
        neededBytes = 2;

        if (opcode === 0x9) {
          sendFrame(0x0a, payload);
          continue;
        }
        if (opcode === 0x8) {
          closed = true;
          socket.end();
          return;
        }
        if (opcode === 0x0a) continue;

        if (opcode !== 0x0) {
          fragmentOpcode = opcode;
          fragments = [payload];
        } else {
          fragments.push(payload);
        }

        if (fin && (fragmentOpcode === 0x1 || fragmentOpcode === 0x2)) {
          const msgText = Buffer.concat(fragments).toString('utf8');
          fragments = [];
          for (const fn of listeners) fn(msgText);
        }
      }
    };

    socket.once('connect', () => {
      socket.write(
        [
          `GET ${reqPath} HTTP/1.1`,
          `Host: ${url.host}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '',
          '',
        ].join('\r\n'),
      );
    });

    socket.on('data', (chunk) => {
      chunks.push(chunk);
      totalBytes += chunk.length;

      if (!handshakeDone) {
        const buf = compactBuffer();
        const headerEnd = buf.indexOf('\r\n\r\n');
        if (headerEnd === -1) return;
        const head = buf.subarray(0, headerEnd).toString('latin1');
        if (!/^HTTP\/1\.1 101 /i.test(head)) {
          socket.destroy();
          reject(new Error(`CDP WebSocket 握手失败: ${head.split('\r\n')[0]}`));
          return;
        }
        handshakeDone = true;
        const rest = buf.subarray(headerEnd + 4);
        chunks = rest.length > 0 ? [rest] : [];
        totalBytes = rest.length;
        neededBytes = 2;
        resolve({
          sendJson: (obj) => sendFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')),
          onMessage: (fn) => listeners.add(fn),
          close: () => {
            if (closed) return;
            closed = true;
            try {
              sendFrame(0x8, Buffer.alloc(0));
            } catch {
              // ignore
            }
            socket.destroy();
          },
        });
      }

      if (handshakeDone && totalBytes > 0) {
        consumeFrames();
      }
    });

    socket.once('error', (err) => {
      if (!handshakeDone) reject(err);
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const chromePath = findChromeExecutable(opts.chrome);
  const cdpPort = 9240 + Math.floor(Math.random() * 400);
  const tmpProfile = path.join(REPO_ROOT, '.build-tmp', `export-profile-${Date.now()}`);
  await fs.mkdir(tmpProfile, { recursive: true });
  await fs.mkdir(path.dirname(opts.out), { recursive: true });

  // 构建目标 URL
  const query = new URLSearchParams({
    render: '1',
    native: '1',
    controls: '0',
    theme: opts.theme,
    lanes: String(opts.lanes),
  });
  if (opts.safeBottom) query.set('safeBottom', '1');
  if (opts.title) query.set('title', opts.title);

  let targetUrl = '';
  if (opts.url) {
    const clean = opts.url.replace(/\/+$/, '');
    const paradeUrl = clean.endsWith('/parade') ? clean : `${clean}/parade`;
    targetUrl = `${paradeUrl}?${query.toString()}`;
  } else {
    const localHtml = path.join(REPO_ROOT, 'lion-backdrop-5144x1344.html');
    if (!existsSync(localHtml)) {
      throw new Error('未找到 lion-backdrop-5144x1344.html，请先运行 npm run build:backdrop。');
    }
    targetUrl = `${pathToFileURL(localHtml).href}?${query.toString()}`;
  }

  const chromeArgs = [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${tmpProfile}`,
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--allow-file-access-from-files',
    '--no-first-run',
    '--no-default-browser-check',
  ];
  if (opts.software) {
    chromeArgs.push('--use-gl=angle', '--use-angle=swiftshader');
  } else {
    chromeArgs.push('--disable-gpu-sandbox');
  }
  chromeArgs.push('about:blank');

  console.log(`[export] 启动浏览器 (${opts.software ? 'SwiftShader' : 'GPU'})...`);
  const chrome = spawn(chromePath, chromeArgs, { stdio: 'ignore' });

  let ws;
  let ffmpeg;
  try {
    let pageTarget = null;
    for (let i = 0; i < 50; i += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
        if (res.ok) {
          const list = await res.json();
          pageTarget = list.find((t) => t.type === 'page') ?? list[0];
          if (pageTarget) break;
        }
      } catch {
        // wait
      }
      await sleep(200);
    }
    if (!pageTarget) throw new Error('无法连接 Chrome CDP 调试接口');

    ws = await connectCdpSocket(pageTarget.webSocketDebuggerUrl);
    let nextId = 1;
    const pending = new Map();
    const loadWaiters = [];

    ws.onMessage((rawMsg) => {
      const msg = JSON.parse(rawMsg);
      if (msg.id) {
        const p = pending.get(msg.id);
        if (!p) return;
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
        return;
      }
      if (msg.method === 'Page.loadEventFired') {
        for (const r of loadWaiters.splice(0)) r();
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        ws.sendJson({ id, method, params });
      });

    const evaluate = async (expression) => {
      const res = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
      }
      return res.result?.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: opts.width,
      height: opts.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    console.log(`[export] 打开舞台页面 (${opts.width}×${opts.height})...`);
    const loaded = new Promise((r) => loadWaiters.push(r));
    await send('Page.navigate', { url: targetUrl });
    await loaded;
    await sleep(1000);

    // 若连接远端 /parade 且处于密码拦截页，自动执行管理员登录
    const needsAuth = await evaluate(`Boolean(document.querySelector('#parade-password'))`);
    if (needsAuth) {
      if (!opts.password) {
        throw new Error('远端 /parade 需要管理员密码，请通过 --password <pwd> 提供。');
      }
      console.log('[export] 正在执行远端管理员鉴权并拉取后台投稿...');
      await evaluate(`(() => {
        const input = document.querySelector('#parade-password');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, ${JSON.stringify(opts.password)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('form button[type="submit"]').click();
      })()`);
    }

    // 等待舞台与 3D 雕刻素体就绪
    let ready = false;
    for (let i = 0; i < 80; i += 1) {
      const st = await evaluate(`(() => {
        const stage = window.__BACKDROP_STAGE__;
        if (!stage) return null;
        return stage.getStats();
      })()`);
      if (st && st.sculptLoaded) {
        ready = true;
        break;
      }
      await sleep(250);
    }
    if (!ready) {
      console.warn('[export] 提示：3D 雕刻素体未确认就绪，继续使用当前素体渲染。');
    }

    // 若指定本地数据文件，导入覆盖
    const localUsers = await loadLocalUsers(opts.data, opts.photos);
    if (localUsers && localUsers.length > 0) {
      const imported = await evaluate(
        `window.__BACKDROP_STAGE__.importUsers(${JSON.stringify(localUsers)})`,
      );
      console.log(`[export] 已导入本地数据 ${imported} 条`);
      await sleep(500);
    }

    await evaluate(
      `window.__BACKDROP_STAGE__.setSettings(${JSON.stringify({
        approvedOnly: opts.approvedOnly,
        fireworkFrequency: opts.fireworkFreq,
        fireworkIntensity: opts.fireworkIntensity,
        stageSafeBottom: opts.safeBottom,
        ...(opts.title ? { showHeaderTitle: true, headerTitle: opts.title } : {}),
      })})`,
    );

    await evaluate(
      `window.__BACKDROP_STAGE__.prepareExport(${JSON.stringify({
        resetFromRight: opts.fromRight,
      })})`,
    );
    await sleep(400);

    const totalFrames = Math.round(opts.duration * opts.fps);
    console.log(
      `[export] 启动 FFmpeg 管道导出：${opts.width}×${opts.height} @ ${opts.fps}fps，共 ${totalFrames} 帧 (CRF=${opts.crf}) -> ${opts.out}`,
    );

    ffmpeg = spawn(
      opts.ffmpeg,
      [
        '-y',
        '-f',
        'image2pipe',
        '-vcodec',
        'png',
        '-framerate',
        String(opts.fps),
        '-i',
        '-',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        String(opts.crf),
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        opts.out,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    );

    let ffmpegStderr = '';
    ffmpeg.stderr.on('data', (chunk) => {
      ffmpegStderr += chunk.toString();
    });

    const ffmpegDone = new Promise((resolve, reject) => {
      ffmpeg.on('error', reject);
      ffmpeg.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg 退出码 ${code}\n${ffmpegStderr.slice(-800)}`));
      });
    });

    const dtSec = 1 / opts.fps;
    const tStart = performance.now();

    for (let i = 0; i < totalFrames; i += 1) {
      const simTimeSec = i * dtSec;
      await evaluate(`window.__BACKDROP_STAGE__.stepFrame(${simTimeSec}, ${i === 0 ? 0 : dtSec})`);
      const shot = await send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
      });
      const pngBuf = Buffer.from(shot.data, 'base64');

      if (!ffmpeg.stdin.write(pngBuf)) {
        await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
      }

      if (i === 0 || i === totalFrames - 1 || (i + 1) % Math.max(10, Math.round(opts.fps / 2)) === 0) {
        const elapsed = (performance.now() - tStart) / 1000;
        const pct = (((i + 1) / totalFrames) * 100).toFixed(1);
        const rate = (i + 1) / Math.max(0.05, elapsed);
        const eta = ((totalFrames - (i + 1)) / rate).toFixed(1);
        console.log(
          `[export] ${i + 1}/${totalFrames} (${pct}%) | ${rate.toFixed(1)} fps | ETA ${eta}s`,
        );
      }
    }

    ffmpeg.stdin.end();
    await ffmpegDone;

    const outStat = await fs.stat(opts.out);
    console.log(
      `[export] 导出成功！文件：${opts.out} (${(outStat.size / 1024 / 1024).toFixed(2)} MB)`,
    );
  } finally {
    if (ws) ws.close();
    chrome.kill();
    await fs.rm(tmpProfile, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[export] 失败:', err instanceof Error ? err.message : err);
  process.exit(1);
});
