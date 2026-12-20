import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test('Три устройства, четыре игрока и перезапуск сервера', { timeout: 15000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'cz-game-'));
  let proc, base;
  async function start() {
    proc = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0', DB_FILE: join(dir, 'test.sqlite') },
      stdio: ['ignore', 'pipe', 'inherit']
    });
    base = String((await once(proc.stdout, 'data'))[0]).trim().replace('localhost', '127.0.0.1') + '/api/rooms';
  }
  async function stop() {
    if (proc?.exitCode === null && proc.signalCode === null) {
      const exit = once(proc, 'exit');
      proc.kill();
      await exit;
    }
  }
  t.after(async () => {
    await stop();
    rmSync(dir, { recursive: true, force: true });
  });
  await start();
  let path = '';
  function device() {
    let cookie = '';
    return async (body, status = 200) => {
      const headers = { cookie, 'Content-Type': 'application/json' };
      if (body === 'events') return fetch(base + path + '/events', { headers });
      const response = await fetch(base + path, { headers, method: body ? 'POST' : 'GET',
        body: body && JSON.stringify({ id: randomBytes(16).toString('hex'), ...body }) });
      cookie = response.headers.get('set-cookie')?.split(';')[0] || cookie;
      const data = await response.json();
      if (status === null) return response.status;
      assert.equal(response.status, status, data.error);
      return data;
    };
  }
  const a = device(), b = device(), c = device();
  const first = await a({ name: 'Аня', initial: 1500 });
  path = '/' + first.code;
  assert.equal((await b()).players, undefined);
  const stream = await a('events');
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
  async function next() {
    const { value } = await reader.read();
    return JSON.parse(value.slice(6));
  }
  assert.equal((await next()).count, 1);
  await b({ type: 'join', name: 'Ира' });
  assert.equal((await next()).players[1].mine, false);
  await reader.cancel();
  await c({ type: 'join', name: 'ИРА' }, 400);
  await c({ type: 'join', name: 'Макс' });
  const four = await a({ type: 'join', name: 'Оля' });
  assert.deepEqual(four.players.map(p => p.mine), [true, false, false, true]);
  assert.ok(!JSON.stringify(four).includes('device'));
  const pay = { type: 'pay', actor: 4, to: 2, amount: 500, id: 'a'.repeat(32) };
  await b(pay, 403);
  await a(pay);
  await a(pay);
  const balances = async () => (await c()).players.map(p => p.balance);
  assert.deepEqual(await balances(), [1500, 2000, 1500, 1000]);
  await a({ type: 'pay', actor: 1, to: 4, amount: 100 });
  await b({ type: 'withdraw', actor: 2, amount: 200 });
  for (const amount of [-1, 0, 1.5, 2000]) await a({ type: 'deposit', actor: 1, amount }, 400);
  await a({ type: 'pay', actor: 1, to: 1, amount: 1 }, 400);
  const operation = { type: 'deposit', actor: 1, amount: 1000 };
  const statuses = await Promise.all([a(operation, null), a(operation, null)]);
  assert.deepEqual(statuses.sort(), [200, 400]);
  assert.deepEqual(await balances(), [400, 2200, 1500, 1100]);
  for (const count of [1, 2]) {
    const { history } = await c({ type: 'roll', actor: 3, count });
    assert.equal(history[0].dice.length, count);
    assert.ok(history[0].dice.every(n => n >= 1 && n <= 6));
  }
  await c({ type: 'roll', actor: 3, count: 3 }, 400);
  await stop();
  await start();
  assert.deepEqual(await balances(), [400, 2200, 1500, 1100]);
  assert.equal((await a()).players[3].mine, true);
});
