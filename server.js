import { createServer } from 'node:http';
import { randomBytes, randomInt, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

const dbFile = process.env.DB_FILE || 'data/rooms.sqlite';
mkdirSync(dirname(dbFile), { recursive: true });
const db = new DatabaseSync(dbFile);
db.exec(`
  CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, state TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS requests(owner TEXT, id TEXT, code TEXT, PRIMARY KEY(owner,id));
`);
const get = db.prepare('SELECT state FROM rooms WHERE code=?');
const save = db.prepare('INSERT OR REPLACE INTO rooms VALUES(?,?)');
const seen = db.prepare('SELECT code FROM requests WHERE owner=? AND id=?');
const remember = db.prepare('INSERT INTO requests VALUES(?,?,?)');
const streams = new Map();
const chunks = readdirSync(new URL('./dist/chunks/', import.meta.url))
  .filter(name => name.endsWith('.js'))
  .map(name => ['/chunks/' + name, 'text/javascript']);
const files = new Map([...chunks, ['/', 'text/html'], ['/app.js', 'text/javascript'], ['/style.css', 'text/css']]
  .map(([url, type]) => [url, { type, data: readFileSync(new URL('./dist' + (url === '/' ? '/index.html' : url), import.meta.url)) }]));

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}

function roomByCode(code) {
  const row = get.get(code);
  check(row, 'Комната не найдена. Проверьте код.', 404);
  return JSON.parse(row.state);
}

function snapshot(room, owner) {
  const players = room.players.map(({ device, ...p }) => ({ ...p, mine: device === owner }));
  const info = { code: room.code, initial: room.initial, count: players.length, version: room.version };
  return players.some(p => p.mine) ? { ...info, players, history: room.history } : info;
}

function mutate(room, owner, body) {
  const { players, history } = room;
  const event = { at: Date.now(), type: body.type, id: ++room.version };
  if (body.type === 'join') {
    const name = typeof body.name === 'string' && body.name.trim().replace(/\s+/gu, ' ');
    check(name && name.length <= 24, 'Введите имя до 24 символов.');
    check(players.length < 16, 'В комнате уже 16 игроков.');
    check(!players.some(p => p.name.toLowerCase() === name.toLowerCase()), 'Это имя уже занято.');
    event.actor = players.length + 1;
    players.push({ id: event.actor, name, device: owner, balance: room.initial });
  } else {
    const player = players.find(p => p.id === body.actor && p.device === owner);
    check(player, 'Игрок недоступен на этом устройстве.', 403);
    event.actor = player.id;
    if (body.type === 'roll') {
      check([1, 2].includes(body.count), 'Выберите один или два кубика.');
      event.dice = Array.from({ length: body.count }, () => randomInt(1, 7));
    } else {
      const { amount, type } = body;
      check(['pay', 'deposit', 'withdraw'].includes(type), 'Неизвестная операция.');
      check(Number.isInteger(amount) && amount > 0 && amount <= 999999999, 'Укажите целую сумму от 1 до 999 999 999.');
      const from = type === 'withdraw' ? null : player;
      let to = type === 'withdraw' ? player : null;
      if (type === 'pay') {
        to = players.find(p => p.id === body.to);
        check(to && to !== player, 'Выберите другого игрока.');
        event.to = to.id;
      }
      check(!from || from.balance >= amount, 'Недостаточно денег.');
      check(!to || Number.isSafeInteger(to.balance + amount), 'Превышен лимит баланса.');
      if (from) from.balance -= amount;
      if (to) to.balance += amount;
      event.amount = amount;
    }
  }
  history.unshift(event);
  history.length = Math.min(history.length, 100);
}

function change(code, owner, body) {
  check(/^[a-f0-9]{32}$/.test(body?.id), 'Неверный номер запроса.');
  const previous = seen.get(owner, body.id);
  if (previous) return roomByCode(previous.code);
  let room;
  if (!code) {
    check(Number.isInteger(body.initial) && body.initial >= 0 && body.initial <= 999999999, 'Проверьте стартовый баланс.');
    do {
      code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
    } while (get.get(code));
    room = { code, initial: body.initial, players: [], version: 0, history: [] };
    body.type = 'join';
  } else {
    room = roomByCode(code);
  }
  mutate(room, owner, body);
  db.exec('BEGIN');
  try {
    save.run(code, JSON.stringify(room));
    remember.run(owner, body.id, code);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  for (const client of streams.get(code) || []) sendState(client, room);
  return room;
}

function sendState({ res, owner }, room) {
  res.write('data: ' + JSON.stringify(snapshot(room, owner)) + '\n\n');
}

setInterval(() => {
  for (const clients of streams.values()) {
    for (const { res } of clients) if (!res.write(': ping\n\n')) res.end();
  }
}, 15000).unref();

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const path = req.url.split('?')[0];
    const file = files.get(path);
    if (file && req.method === 'GET') {
      res.setHeader('Content-Type', file.type + '; charset=utf-8');
      return res.end(file.data);
    }
    const match = /^\/api\/rooms(?:\/([A-HJ-NP-Z2-9]{6})(\/events)?)?$/.exec(path);
    check(match, 'Адрес не найден.', 404);
    const [, code, events] = match;
    let token = req.headers.cookie?.match(/(?:^|; *)device=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (!token) {
      token = randomBytes(32).toString('hex');
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      res.setHeader('Set-Cookie', 'device=' + token + '; HttpOnly; SameSite=Lax; Path=/api; Max-Age=31536000' + secure);
    }
    const owner = createHash('sha256').update(token).digest('hex');
    if (req.method === 'GET' && code) {
      const room = roomByCode(code);
      if (!events) return res.end(JSON.stringify(snapshot(room, owner)));
      check(room.players.some(p => p.device === owner), 'Нет доступа.', 403);
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
      const clients = streams.get(code) || new Set();
      streams.set(code, clients);
      const client = { res, owner };
      clients.add(client);
      res.on('close', () => {
        clients.delete(client);
        if (!clients.size) streams.delete(code);
      });
      return sendState(client, room);
    }
    check(req.method === 'POST' && !events && req.headers['content-type'] === 'application/json', 'Нужен JSON.');
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      check(raw.length <= 2048, 'Слишком большой запрос.', 413);
    }
    let body;
    try { body = JSON.parse(raw); } catch { check(false, 'Неверный JSON.'); }
    res.end(JSON.stringify(snapshot(change(code, owner, body), owner)));
  } catch (error) {
    if (!error.status) console.error(error);
    res.statusCode = error.status || 500;
    res.end(JSON.stringify({ error: error.status ? error.message : 'Ошибка сервера.' }));
  }
});
server.listen(Number(process.env.PORT ?? 3000), process.env.HOST || '0.0.0.0', () => {
  console.log('http://localhost:' + server.address().port);
});
