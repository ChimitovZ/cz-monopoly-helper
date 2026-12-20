const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString('ru-RU');
const endpoint = code => '/api/rooms' + (code ? '/' + code : '');
const titles = { pay: 'Перевести', deposit: 'Внести в банк', withdraw: 'Получить из банка', join: 'Добавить игрока' };
const faces = ['⚀','⚁','⚂','⚃','⚄','⚅'];
let room, active, joining = false, historyMode = false, busy = false, type, timer, source;
let retry;
const player = id => room.players.find(p => p.id === id);
const key = () => 'active-' + room.code;
const clean = code => code.trim().toUpperCase();
const valid = code => /^[A-HJ-NP-Z2-9]{6}$/.test(code);

const AudioEngine = window.AudioContext || window.webkitAudioContext;
let audio;

function loadAlerts() {
  const unavailable = [];
  for (const [id, supported, label] of [
    ['sound', AudioEngine, 'звук'],
    ['vibration', navigator.vibrate, 'вибрацию']
  ]) {
    $(id).disabled = !supported;
    $(id).checked = !!supported && localStorage.getItem('alerts-' + id) !== 'off';
    if (!supported) unavailable.push(label);
  }
  $('alertHint').textContent = unavailable.length ? 'Браузер не поддерживает ' + unavailable.join(' и ') + '.' : '';
}

async function prepareAudio() {
  if (!$('sound').checked || audio?.state === 'running') return;
  try {
    audio ??= new AudioEngine();
    await audio.resume();
  } catch (error) {
    console.warn('Не удалось включить звук', error);
    $('alertHint').textContent = 'Не удалось включить звук. Проверьте разрешения браузера.';
  }
}

loadAlerts();
window.addEventListener('storage', loadAlerts);
document.addEventListener('click', prepareAudio);
document.addEventListener('keydown', prepareAudio);
for (const input of document.querySelectorAll('.alerts input')) {
  input.onchange = () => {
    localStorage.setItem('alerts-' + input.id, input.checked ? 'on' : 'off');
    if (input.id === 'sound' && input.checked) prepareAudio();
  };
}

function signalReceipt() {
  if ($('vibration').checked) navigator.vibrate(100);
  if (!$('sound').checked || audio?.state !== 'running') return;
  const start = audio.currentTime;
  for (const [delay, hz] of [[0, 660], [0.09, 880]]) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const at = start + delay;
    tone.frequency.value = hz;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.12, at + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.3);
  }
}

function message(text) {
  if ($('modal').open) {
    $('opError').textContent = text;
    return;
  }
  clearTimeout(timer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  timer = setTimeout(() => $('toast').hidden = true, 4000);
}

async function request(code, body) {
  const options = { signal: AbortSignal.timeout(10000) };
  if (body) Object.assign(options, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const result = await fetch(endpoint(code), options);
  const data = await result.json();
  if (!result.ok) throw new Error(data.error);
  return data;
}

function apply(data) {
  if (room && data.version <= room.version) return;
  const previous = room.version;
  room = data;
  render();
  for (const event of room.history.filter(e => e.id > previous).reverse()) {
    if (event.amount) notifyPayment(event);
  }
}

function notifyPayment(event) {
  const from = event.type === 'withdraw' ? null : player(event.actor);
  const to = event.type === 'withdraw' ? player(event.actor) : player(event.to);
  if (!from?.mine && !to?.mine) return;

  const incoming = to?.mine && (!from?.mine || to.id === active);
  const title = incoming ? 'Получено' : 'Отправлено';
  const notice = element('div', '', 'payment');
  notice.append(
    element('strong', title + ' ' + fmt(event.amount)),
    element('span', (from?.name ?? 'Банк') + ' → ' + (to?.name ?? 'Банк'))
  );
  const stack = $('payments');
  stack.prepend(notice);
  if (stack.childElementCount > 3) stack.lastElementChild.remove();
  setTimeout(() => notice.remove(), 4500);
  if (incoming) signalReceipt();
}

function connect() {
  source?.close();
  $('status').textContent = 'Подключение…';
  source = new EventSource(endpoint(room.code) + '/events');
  source.onopen = () => $('status').textContent = '● В сети';
  source.onerror = () => $('status').textContent = 'Переподключение…';
  source.onmessage = event => apply(JSON.parse(event.data));
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && room) connect();
});

function enter(data) {
  room = data;
  localStorage.setItem('lastRoom', room.code);
  const saved = Number(sessionStorage.getItem(key()));
  active = player(saved)?.mine ? saved : room.players.find(p => p.mine).id;
  history.replaceState(null, '', '/?room=' + room.code);
  $('home').hidden = true;
  $('game').hidden = false;
  $('roomCode').textContent = room.code;
  render();
  connect();
}

async function run(task) {
  if (busy) return;
  busy = true;
  document.body.setAttribute('aria-busy', 'true');
  $('opError').textContent = '';
  try {
    await task();
  } catch (error) {
    message(error.name === 'Error' ? error.message : 'Нет ответа сервера. Проверьте историю перед повтором.');
  } finally {
    busy = false;
    document.body.removeAttribute('aria-busy');
  }
}

async function submit(code, body) {
  const signature = JSON.stringify([code, body]);
  if (signature !== retry?.signature) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
    retry = { signature, id };
  }
  const data = await request(code, { ...body, id: retry.id });
  retry = null;
  return data;
}

function mode(join) {
  joining = join;
  $('create').ariaPressed = String(!join);
  $('join').ariaPressed = String(join);
  $('codeLabel').hidden = $('code').disabled = !join;
  $('code').required = join;
  $('initialLabel').hidden = $('initial').disabled = join;
  $('startButton').textContent = join ? 'Войти в комнату' : 'Создать комнату';
}
$('create').onclick = () => mode(false);
$('join').onclick = () => mode(true);
$('start').onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const code = joining ? clean($('code').value) : '';
    const name = $('name').value;
    if (joining) {
      if (!valid(code)) return message('Введите 6 символов кода комнаты.');
      const data = await request(code);
      if (data.players) return enter(data);
    }
    enter(await submit(code, { type: 'join', name, initial: Number($('initial').value) }));
  });
};

function element(tag, value, cls) {
  const el = document.createElement(tag);
  el.textContent = value;
  if (cls) el.className = cls;
  return el;
}
function choose(id) {
  active = id;
  sessionStorage.setItem(key(), id);
  render();
}
function diceText(dice) {
  return dice.join(' + ') + (dice.length === 2 ? ' = ' + (dice[0] + dice[1]) : '');
}
function render() {
  const current = player(active);
  $('balanceLabel').textContent = current.name + ' · Баланс';
  $('money').textContent = fmt(current.balance);
  const profiles = room.players.filter(p => p.mine).map(p => {
    const button = element('button', p.name);
    button.ariaPressed = String(p.id === active);
    button.onclick = () => choose(p.id);
    return button;
  });
  const add = element('button', '+ Игрок', 'add');
  add.onclick = () => openForm('join');
  $('profiles').replaceChildren(...profiles, add);
  const roll = room.history.find(e => e.dice);
  if (roll) $('rollResult').textContent = player(roll.actor).name + ' · ' + diceText(roll.dice);
  $('playersTab').textContent = 'Игроки · ' + room.players.length;
  $('playersTab').ariaPressed = String(!historyMode);
  $('historyTab').ariaPressed = String(historyMode);
  $('list').replaceChildren(...(historyMode ? room.history.map(historyRow) : room.players.map(playerRow)));
  if ($('modal').open && type !== 'join') {
    $('actor').textContent = $('balanceLabel').textContent + ' ' + fmt(current.balance);
    if (type === 'pay') recipients($('recipient').value);
  }
}

function playerRow(p) {
  const row = element(p.id === active ? 'div' : 'button', '', 'row entry');
  const label = element('span', p.name);
  if (p.mine) label.append(element('small', p.id === active ? 'Вы' : 'На этом телефоне'));
  row.append(element('b', Array.from(p.name)[0].toUpperCase(), 'avatar tone' + (p.id % 4)), label, element('strong', fmt(p.balance)));
  if (p.id !== active) row.onclick = () => openForm('pay', p.id);
  return row;
}
function historyRow(e) {
  const row = element('div', '', 'row entry');
  const name = player(e.actor).name;
  const label = { join: name + ' в игре', roll: name + ' бросает', pay: name + ' → ' + player(e.to)?.name,
    deposit: name + ' → Банк', withdraw: 'Банк → ' + name }[e.type];
  const time = new Date(e.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  row.append(element('small', time), element('span', label), element('strong', e.dice ? diceText(e.dice) : fmt(e.amount ?? room.initial)));
  return row;
}
$('playersTab').onclick = () => { historyMode = false; render(); };
$('historyTab').onclick = () => { historyMode = true; render(); };

function recipients(selected) {
  const options = room.players.filter(p => p.id !== active).map(p => new Option(p.name, p.id));
  $('recipient').replaceChildren(new Option('Выберите игрока', ''), ...options);
  $('recipient').value = selected || '';
}

function openForm(action, to) {
  if (busy) return;
  if (action === 'pay' && room.players.length < 2) return message('Пригласите друга или добавьте игрока на этом телефоне.');
  type = action;
  const add = type === 'join';
  $('operation').reset();
  $('opError').textContent = '';
  $('title').textContent = $('confirm').textContent = titles[type];
  $('actor').textContent = add ? 'На этом телефоне' : player(active).name + ' · Баланс ' + fmt(player(active).balance);
  $('extraLabel').hidden = $('extra').disabled = !add;
  $('recipientLabel').hidden = $('recipient').disabled = type !== 'pay';
  $('amountLabel').hidden = $('amount').disabled = $('presets').hidden = add;
  if (type === 'pay') recipients(to);
  $('modal').append($('payments'));
  $('modal').showModal();
  $(add ? 'extra' : type === 'pay' && !to ? 'recipient' : 'amount').focus();
}
$('close').onclick = () => $('modal').close();
$('modal').onclose = () => document.body.append($('payments'));
$('modal').oncancel = event => { if (busy) event.preventDefault(); };
for (const btn of document.querySelectorAll('[data-type]')) btn.onclick = () => openForm(btn.dataset.type);
for (const btn of $('presets').children) btn.onclick = () => $('amount').value = btn.textContent;
$('operation').onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const name = $('extra').value.trim().replace(/\s+/gu, ' ');
    const body = type === 'join' ? { type, name } : { type, actor: active, amount: Number($('amount').value), to: Number($('recipient').value) };
    const data = await submit(room.code, body);
    $('modal').close();
    apply(data);
    if (type === 'join') choose(data.players.find(p => p.mine && p.name === name).id);
  });
};

for (const btn of document.querySelectorAll('[data-count]')) {
  const count = Number(btn.dataset.count);
  btn.textContent = count === 1 ? faces[4] : faces[2] + faces[5];
  btn.onclick = () => run(async () => {
    apply(await submit(room.code, { type: 'roll', actor: active, count }));
    message($('rollResult').textContent);
  });
}
$('invite').onclick = async () => {
  const url = location.href;
  try {
    if (navigator.share) await navigator.share({ title: 'Касса', text: 'Код комнаты ' + room.code, url });
    else {
      await navigator.clipboard.writeText(url);
      message('Ссылка скопирована');
    }
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Скопируйте ссылку', url);
  }
};

const last = localStorage.getItem('lastRoom');
if (last && valid(last)) {
  $('resume').hidden = false;
  $('resume').href = '/?room=' + last;
  $('resume').textContent = 'Вернуться в комнату ' + last;
}
const code = clean(new URLSearchParams(location.search).get('room') || '');
mode(!!code);
if (code) {
  $('code').value = code;
  if (valid(code)) run(async () => {
    const data = await request(code);
    if (data.players) enter(data);
  });
}
