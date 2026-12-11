import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_CONFIG_PATH = path.resolve(__dirname, '../config/admin-auth.json');

async function main() {
  const args = process.argv.slice(2);
  const isSuper = args.includes('--super');
  const positional = args.filter((arg) => arg !== '--super');
  const candidate = positional[0] ?? process.env.ADMIN_NEW_PASSWORD ?? '';
  if (!candidate || candidate.length < 6) {
    console.error(
      'Usage: node scripts/setAdminPassword.mjs <newPassword> [--super] (min 6 chars)',
    );
    process.exit(1);
  }

  const N = 16384;
  const r = 8;
  const p = 1;
  const keylen = 64;
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(candidate, salt, keylen, { N, r, p }).toString('hex');

  const record = {
    algorithm: 'scrypt',
    N,
    r,
    p,
    keylen,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };

  let existing = {};
  try {
    existing = JSON.parse(await fs.readFile(AUTH_CONFIG_PATH, 'utf8'));
  } catch {
    existing = {};
  }

  const payload = isSuper
    ? { ...existing, super: record }
    : { ...existing, ...record };

  await fs.mkdir(path.dirname(AUTH_CONFIG_PATH), { recursive: true });
  const tmpPath = `${AUTH_CONFIG_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  await fs.rename(tmpPath, AUTH_CONFIG_PATH);

  console.log(
    `${isSuper ? 'Super admin' : 'Admin'} password hash updated at ${AUTH_CONFIG_PATH}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
