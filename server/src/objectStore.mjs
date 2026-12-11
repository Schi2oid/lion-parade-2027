import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * 统一的对象存储抽象。
 *
 * 本地开发：文件系统（server/data 目录，保持原有行为）
 * 线上部署：PostgreSQL（Neon / 任意 pg 兼容数据库），因为 Render 免费实例的磁盘是临时的
 *
 * 键名约定（与原来 server/data 下的相对路径一一对应）：
 *   submissions/<id>.json
 *   photos/<filename>
 *   reviews.json
 *   submissions-index.json
 *   song-wishes.json
 *   lottery-entries.json
 */

const KEY_PATTERN = /^[A-Za-z0-9._/-]+$/;
const PREFIX_PATTERN = /^[A-Za-z0-9._/-]*$/;

export function assertStorageKey(key) {
  if (
    typeof key !== 'string' ||
    !KEY_PATTERN.test(key) ||
    key.includes('..') ||
    key.startsWith('/')
  ) {
    throw new Error(`非法的存储键名: ${String(key)}`);
  }
  return key;
}

function assertStoragePrefix(prefix) {
  if (
    typeof prefix !== 'string' ||
    !PREFIX_PATTERN.test(prefix) ||
    prefix.includes('..') ||
    prefix.startsWith('/')
  ) {
    throw new Error(`非法的存储前缀: ${String(prefix)}`);
  }
  return prefix;
}

function toBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === 'string') return Buffer.from(value, 'utf8');
  throw new Error('对象存储只支持 Buffer / Uint8Array / string');
}

async function mapWithConcurrency(items, limit, worker) {
  const result = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      result[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return result;
}

/* ------------------------------------------------------------------ */
/* 文件系统驱动（本地开发 / 传统部署）                                  */
/* ------------------------------------------------------------------ */

function createFileSystemStore(rootDir) {
  const root = path.resolve(rootDir);
  const rootPrefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;

  function resolveKey(key) {
    assertStorageKey(key);
    const target = path.resolve(root, key);
    if (!target.startsWith(rootPrefix)) {
      throw new Error(`存储键名越界: ${key}`);
    }
    return target;
  }

  return {
    kind: 'filesystem',

    async init() {
      await fs.mkdir(root, { recursive: true });
    },

    async get(key) {
      try {
        return await fs.readFile(resolveKey(key));
      } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
      }
    },

    async put(key, value) {
      const target = resolveKey(key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      const tmpPath = `${target}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      await fs.writeFile(tmpPath, toBuffer(value));
      await fs.rename(tmpPath, target);
    },

    async remove(key) {
      await fs.unlink(resolveKey(key)).catch(() => {});
    },

    async list(prefix) {
      assertStoragePrefix(prefix);
      if (!prefix.endsWith('/')) {
        const exists = await fs
          .access(resolveKey(prefix))
          .then(() => true)
          .catch(() => false);
        return exists ? [prefix] : [];
      }
      const dirPath = resolveKey(prefix.slice(0, -1));
      let entries;
      try {
        entries = await fs.readdir(dirPath, { withFileTypes: true });
      } catch (err) {
        if (err.code === 'ENOENT') return [];
        throw err;
      }
      return entries
        .filter((entry) => entry.isFile())
        .map((entry) => `${prefix}${entry.name}`)
        .sort();
    },

    async readPrefix(prefix) {
      const keys = await this.list(prefix);
      const values = await mapWithConcurrency(keys, 8, async (key) => [
        key,
        await this.get(key),
      ]);
      const map = new Map();
      for (const [key, value] of values) {
        if (value !== null) map.set(key, value);
      }
      return map;
    },
  };
}

/* ------------------------------------------------------------------ */
/* PostgreSQL 驱动（Render + Neon 线上部署）                            */
/* ------------------------------------------------------------------ */

/**
 * 容错清洗连接串：
 *  1. 去掉误粘贴的 `DATABASE_URL=` 前缀
 *  2. 去掉包裹的引号
 *  3. 缺少协议头时自动补 `postgresql://`
 * 这样即使环境变量填得不规范，也不会退化成 key/value 解析（表现为 host=base）。
 */
function sanitizeConnectionString(raw) {
  let value = String(raw ?? '').trim();
  if (!value) throw new Error('DATABASE_URL 为空');

  value = value.replace(/^DATABASE_URL\s*=\s*/i, '').trim();

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }

  if (!/^postgres(ql)?:\/\//i.test(value)) {
    if (value.includes('@')) {
      value = `postgresql://${value}`;
    }
  }

  return value;
}

function normalizeConnectionString(raw) {
  const value = sanitizeConnectionString(raw);

  // 不同版本的 pg 对 sslmode / channel_binding 的语义不一致，这里统一剥离，
  // 由 resolveSsl() 显式决定 SSL 行为，避免出现 verify-full 与 require 的歧义。
  try {
    const url = new URL(value);
    if (!url.hostname) {
      throw new Error('连接串缺少主机名');
    }
    url.searchParams.delete('sslmode');
    url.searchParams.delete('channel_binding');
    url.searchParams.delete('ssl');
    return {
      connectionString: url.toString(),
      host: url.hostname,
      database: url.pathname.replace(/^\//, '') || null,
    };
  } catch (err) {
    throw new Error(
      `DATABASE_URL 格式不正确（应以 postgresql:// 开头）。当前值无法解析：${err.message}`,
    );
  }
}

function resolveSsl(rawValue) {
  if (process.env.DATABASE_SSL === 'false') return false;
  if (/sslmode=disable/i.test(String(rawValue || ''))) return false;
  // Neon / Supabase / Render 等托管库使用平台托管的证书链，这里只做传输加密不做 CA 校验
  return { rejectUnauthorized: false };
}

function createPostgresStore(databaseUrl) {
  const { connectionString, host, database } = normalizeConnectionString(databaseUrl);
  let pool = null;
  let pgModule = null;

  console.log(`[object-store] PostgreSQL 目标: ${host}/${database ?? ''}`);

  async function getPool() {
    if (pool) return pool;
    if (!pgModule) {
      try {
        pgModule = await import('pg');
      } catch (err) {
        throw new Error(
          `缺少 pg 依赖，无法连接线上数据库。请先运行 npm install。原始错误：${err.message}`,
        );
      }
    }
    const PgPool = pgModule.Pool || pgModule.default?.Pool;
    pool = new PgPool({
      connectionString,
      ssl: resolveSsl(databaseUrl),
      max: Number(process.env.DATABASE_POOL_MAX || 5),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      keepAlive: true,
    });
    // 避免连接池里的空闲连接异常导致进程崩溃（Neon 自动休眠时会断开空闲连接）
    pool.on('error', (err) => {
      console.warn('[object-store] PostgreSQL 连接池异常:', err.message);
    });
    return pool;
  }

  async function query(text, params = [], retry = 1) {
    const activePool = await getPool();
    try {
      return await activePool.query(text, params);
    } catch (err) {
      const code = String(err?.code || '');
      const isTransient =
        ['ECONNRESET', 'ETIMEDOUT', 'EPIPE', '57P01', '08006', '08003'].includes(code) ||
        /Connection terminated|timeout|ECONNRESET/i.test(String(err?.message || ''));
      if (retry > 0 && isTransient) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        return query(text, params, retry - 1);
      }
      throw err;
    }
  }

  return {
    kind: 'postgres',
    query,

    async init() {
      await query(`
        CREATE TABLE IF NOT EXISTS app_objects (
          key        text PRIMARY KEY,
          data       bytea NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `);
    },

    async get(key) {
      assertStorageKey(key);
      const { rows } = await query('SELECT data FROM app_objects WHERE key = $1', [key]);
      if (!rows.length) return null;
      return Buffer.from(rows[0].data);
    },

    async put(key, value) {
      assertStorageKey(key);
      const buffer = toBuffer(value);
      await query(
        `INSERT INTO app_objects (key, data, updated_at)
         VALUES ($1, $2, now())
         ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [key, buffer],
      );
    },

    async remove(key) {
      assertStorageKey(key);
      await query('DELETE FROM app_objects WHERE key = $1', [key]);
    },

    async list(prefix) {
      assertStoragePrefix(prefix);
      const { rows } = await query(
        'SELECT key FROM app_objects WHERE key LIKE $1 ORDER BY key',
        [`${prefix}%`],
      );
      return rows.map((row) => row.key);
    },

    async readPrefix(prefix) {
      assertStoragePrefix(prefix);
      const { rows } = await query(
        'SELECT key, data FROM app_objects WHERE key LIKE $1 ORDER BY key',
        [`${prefix}%`],
      );
      const map = new Map();
      for (const row of rows) {
        map.set(row.key, Buffer.from(row.data));
      }
      return map;
    },

    async close() {
      if (pool) {
        const closing = pool;
        pool = null;
        await closing.end().catch(() => {});
      }
    },
  };
}

/* ------------------------------------------------------------------ */

export async function createObjectStore({ dataDir, databaseUrl } = {}) {
  if (databaseUrl && String(databaseUrl).trim()) {
    const store = createPostgresStore(databaseUrl);
    await store.init();
    return store;
  }
  if (!dataDir) {
    throw new Error('createObjectStore 需要 dataDir 或 databaseUrl');
  }
  const store = createFileSystemStore(dataDir);
  await store.init();
  return store;
}
