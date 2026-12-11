#!/usr/bin/env node
/**
 * 部署后冒烟测试脚本（也可用于本地验证）
 *
 * 用法：
 *   node scripts/smokeTest.mjs https://your-service.onrender.com
 *   node scripts/smokeTest.mjs http://127.0.0.1:3002 --write   # 额外测试提交链路（会写入一条测试数据）
 */
const base = (process.argv[2] || 'http://127.0.0.1:3002').replace(/\/+$/, '');
const withWrite = process.argv.includes('--write');

/** 写入链路创建的记录 id，供管理后台清理使用 */
let createdId = null;

const results = [];
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  console.log(`\n冒烟测试目标: ${base}\n`);

  // 1. 健康检查
  const health = await fetch(`${base}/api/health`).catch((err) => ({ ok: false, err }));
  if (health?.ok) {
    const body = await health.json();
    record('GET /api/health', body.ok === true, `storage=${body.storage}`);
  } else {
    record('GET /api/health', false, String(health?.err || 'unreachable'));
  }

  // 2. 广场接口（不应包含任何照片字段）
  const plaza = await fetch(`${base}/api/plaza`).catch(() => null);
  if (plaza?.ok) {
    const body = await plaza.json();
    const leaked = JSON.stringify(body).match(/photo|photoUrl|photoFilename/i);
    record('GET /api/plaza', body.ok === true && !leaked, `avatars=${body.avatars?.length ?? 0}`);
  } else {
    record('GET /api/plaza', false);
  }

  // 3. 未登录访问管理接口必须被拒绝
  const admin = await fetch(`${base}/api/admin/avatars`);
  record('GET /api/admin/avatars 未登录被拒', admin.status === 401, `status=${admin.status}`);

  const adminLottery = await fetch(`${base}/api/admin/lottery`);
  record(
    'GET /api/admin/lottery 未登录被拒',
    adminLottery.status === 401,
    `status=${adminLottery.status}`,
  );

  const photoGuess = await fetch(`${base}/api/admin/photos/test.jpg`);
  record('GET /api/admin/photos 未登录被拒', photoGuess.status === 401, `status=${photoGuess.status}`);

  // 4. 未报名用户的抽奖查询应返回空记录
  const lotteryMine = await fetch(`${base}/api/lottery/mine`);
  const lotteryMineBody = await lotteryMine.json().catch(() => ({}));
  record(
    'GET /api/lottery/mine 未报名',
    lotteryMine.ok && lotteryMineBody.ok === true && lotteryMineBody.exists === false,
    `exists=${lotteryMineBody.exists}`,
  );

  // 5. 前端首页
  const home = await fetch(`${base}/`);
  const html = await home.text();
  record('GET / 首页', home.ok && html.includes('<div id="root">'), `status=${home.status}`);

  const spa = await fetch(`${base}/plaza`);
  record('GET /plaza SPA 回退', spa.ok, `status=${spa.status}`);

  // 6. 写入链路（可选）
  if (withWrite) {
    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]),
      Buffer.alloc(256, 0x20),
      Buffer.from([0xff, 0xd9]),
    ]);
    const form = new FormData();
    form.append('nickname', `冒烟测试${Date.now() % 1000}`);
    form.append('blessing', '这是一条来自部署自检脚本的祝福，可以安全删除。');
    form.append(
      'config_json',
      JSON.stringify({
        headwear: 'sprout',
        outfit: 'hoodie',
        handheld: 'coffee',
        animation: 'Walk_Happy',
        expression: 'happy_squint',
        color_variant: 'classic_gold',
        aura_effect: 'golden_ring',
      }),
    );
    form.append('photo', new Blob([jpeg], { type: 'image/jpeg' }), 'test.jpg');
    form.append('photo_ratio', '1:1');

    const created = await fetch(`${base}/api/avatars`, { method: 'POST', body: form });
    const createdBody = await created.json().catch(() => ({}));
    record(
      'POST /api/avatars（含照片）',
      created.ok && createdBody.ok === true,
      `status=${created.status} id=${createdBody.avatar?.id ?? '-'}`,
    );

    if (created.ok) {
      createdId = createdBody.avatar?.id ?? null;
      const setCookies =
        typeof created.headers.getSetCookie === 'function'
          ? created.headers.getSetCookie()
          : [created.headers.get('set-cookie') || ''];
      const cookie = setCookies
        .filter(Boolean)
        .map((raw) => raw.split(';')[0])
        .join('; ');

      const mine = await fetch(`${base}/api/avatars/mine`, { headers: { cookie } });
      const mineBody = await mine.json().catch(() => ({}));
      record(
        'GET /api/avatars/mine（带 Cookie）',
        mine.ok && mineBody.exists === true,
        `hasPhoto=${mineBody.avatar?.hasPhoto}`,
      );
      console.log(`   ↳ 测试记录 id: ${createdBody.avatar?.id}`);
    }
  }

  // 7. 管理后台链路（可选，需要提供测试口令）
  const adminPassword = process.env.SMOKE_ADMIN_PASSWORD;
  if (adminPassword) {
    const login = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: adminPassword }),
    });
    const loginBody = await login.json().catch(() => ({}));
    record('POST /api/admin/login', login.ok && loginBody.ok === true, `status=${login.status}`);

    const sessionCookie = (login.headers.getSetCookie?.() || [])
      .map((raw) => raw.split(';')[0])
      .join('; ');

    const list = await fetch(`${base}/api/admin/avatars`, { headers: { cookie: sessionCookie } });
    const listBody = await list.json().catch(() => ({}));
    const firstWithPhoto = (listBody.items || []).find((item) => item.photoUrl);
    record('GET /api/admin/avatars（已登录）', list.ok && Array.isArray(listBody.items),
      `items=${listBody.items?.length ?? 0}`);

    const lotteryList = await fetch(`${base}/api/admin/lottery`, {
      headers: { cookie: sessionCookie },
    });
    const lotteryListBody = await lotteryList.json().catch(() => ({}));
    record(
      'GET /api/admin/lottery（已登录）',
      lotteryList.ok && Array.isArray(lotteryListBody.items),
      `报名=${lotteryListBody.summary?.total ?? 0}`,
    );

    if (firstWithPhoto) {
      const photo = await fetch(`${base}${firstWithPhoto.photoUrl}`, {
        headers: { cookie: sessionCookie },
      });
      const bytes = photo.ok ? (await photo.arrayBuffer()).byteLength : 0;
      record('GET /api/admin/photos/:file（已登录）', photo.ok && bytes > 0, `bytes=${bytes}`);

      const review = await fetch(`${base}/api/admin/avatars/${firstWithPhoto.id}`, {
        method: 'PATCH',
        headers: { cookie: sessionCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ reviewStatus: 'approved', reviewNote: '冒烟测试通过' }),
      });
      const reviewBody = await review.json().catch(() => ({}));
      record(
        'PATCH /api/admin/avatars/:id 审核',
        review.ok && reviewBody.item?.reviewStatus === 'approved',
        `status=${reviewBody.item?.reviewStatus}`,
      );
    }

    // 把冒烟测试写入的记录驳回，避免测试数据出现在公共广场
    if (createdId) {
      const cleanup = await fetch(`${base}/api/admin/avatars/${createdId}`, {
        method: 'PATCH',
        headers: { cookie: sessionCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ reviewStatus: 'rejected', reviewNote: '冒烟测试记录，已自动隐藏' }),
      });
      record('清理测试记录（驳回隐藏）', cleanup.ok, `id=${createdId}`);
    }
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n结果：${results.length - failed.length}/${results.length} 通过`);
  if (failed.length) process.exit(1);
}

main().catch((err) => {
  console.error('冒烟测试异常：', err);
  process.exit(1);
});
