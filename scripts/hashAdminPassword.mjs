#!/usr/bin/env node
/**
 * 生成后台口令的 scrypt 哈希（部署到 Render 时使用）
 *
 * 用法：
 *   npm run hash-password -- "你的新密码"            # 普通管理员 ADMIN_PASSWORD_HASH
 *   npm run hash-password -- "你的新密码" --super    # 高级管理员 ADMIN_SUPER_PASSWORD_HASH
 */
import crypto from 'node:crypto';

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

const args = process.argv.slice(2);
const isSuper = args.includes('--super');
const positional = args.filter((arg) => arg !== '--super');
const password = String(positional[0] ?? process.env.ADMIN_NEW_PASSWORD ?? '');
const envName = isSuper ? 'ADMIN_SUPER_PASSWORD_HASH' : 'ADMIN_PASSWORD_HASH';

if (!password || password.length < 6) {
  console.error('用法: npm run hash-password -- <新密码> [--super]（至少 6 位）');
  process.exit(1);
}

const salt = crypto.randomBytes(16).toString('hex');
const hash = crypto.scryptSync(password, salt, KEYLEN, { N, r: R, p: P }).toString('hex');

console.log('');
console.log(`把下面这一整行作为 Render 环境变量 ${envName} 的值：`);
console.log('');
console.log(`scrypt$${N}$${R}$${P}$${salt}$${hash}`);
console.log('');
