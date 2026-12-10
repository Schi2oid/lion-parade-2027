#!/usr/bin/env node
/**
 * 生成 ADMIN_PASSWORD_HASH（部署到 Render 时使用）
 *
 * 用法：
 *   npm run hash-password -- "你的新密码"
 *   或 node scripts/hashAdminPassword.mjs "你的新密码"
 */
import crypto from 'node:crypto';

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

const password = String(process.argv[2] ?? process.env.ADMIN_NEW_PASSWORD ?? '');

if (!password || password.length < 6) {
  console.error('用法: npm run hash-password -- <新密码>（至少 6 位）');
  process.exit(1);
}

const salt = crypto.randomBytes(16).toString('hex');
const hash = crypto.scryptSync(password, salt, KEYLEN, { N, r: R, p: P }).toString('hex');

console.log('');
console.log('把下面这一整行作为 Render 环境变量 ADMIN_PASSWORD_HASH 的值：');
console.log('');
console.log(`scrypt$${N}$${R}$${P}$${salt}$${hash}`);
console.log('');
