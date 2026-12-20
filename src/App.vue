<script setup lang="ts">
import { defineAsyncComponent, h, ref, shallowRef, onUnmounted } from 'vue'
import { Landmark } from '@lucide/vue'
import { endpoint, lookup, submit, type Room } from './api'
import { signalReceipt } from './alerts'
import Home from './Home.vue'
const Game = defineAsyncComponent({
  loader: () => import('./Game.vue'),
  loadingComponent: () => h('p', { role: 'status' }, 'Открываем комнату…'),
  errorComponent: () => h('a', { href: location.href }, 'Не удалось открыть комнату. Обновить страницу'),
})

const room = shallowRef<Room>()
const active = ref(0)
const status = ref('')
const busy = ref(false)
const error = ref('')
const payments = ref<{ id: number, title: string, detail: string }[]>([])
let source: EventSource | undefined
const code = new URLSearchParams(location.search).get('room')?.trim().toUpperCase() || ''
const valid = (value: string) => /^[A-HJ-NP-Z2-9]{6}$/.test(value)

function apply(data: Room) {
  const previous = room.value
  if (!previous || data.version <= previous.version) return
  room.value = data
  for (const e of data.history.filter(e => e.id > previous.version && e.amount).reverse()) {
    const from = e.type === 'withdraw' ? undefined : data.players.find(p => p.id === e.actor)
    const to = data.players.find(p => p.id === (e.type === 'withdraw' ? e.actor : e.to))
    if (!from?.mine && !to?.mine) continue
    const incoming = to?.mine && (!from?.mine || to.id === active.value)
    if (incoming) signalReceipt()
    payments.value = [...payments.value.slice(-2), {
      id: e.id, title: (incoming ? 'Получено ' : 'Отправлено ') + e.amount!.toLocaleString('ru-RU'),
      detail: (from?.name ?? 'Банк') + ' → ' + (to?.name ?? 'Банк'),
    }]
  }
}

function connect() {
  if (!room.value || document.hidden) return
  source?.close()
  status.value = 'Подключение…'
  source = new EventSource(endpoint(room.value.code) + '/events')
  source.onopen = () => status.value = 'В сети'
  source.onerror = () => status.value = 'Переподключение…'
  source.onmessage = event => apply(JSON.parse(event.data))
}
document.addEventListener('visibilitychange', connect)
onUnmounted(() => {
  source?.close()
  document.removeEventListener('visibilitychange', connect)
})

function choose(id: number) {
  active.value = id
  sessionStorage.setItem('active-' + room.value!.code, String(id))
}

function enter(data: Room) {
  room.value = data
  localStorage.setItem('lastRoom', data.code)
  const saved = Number(sessionStorage.getItem('active-' + data.code))
  const mine = data.players.filter(p => p.mine)
  choose(mine.find(p => p.id === saved)?.id ?? mine[0].id)
  history.replaceState(null, '', '?room=' + data.code)
  connect()
}

async function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await task()
  } catch (e) {
    error.value = e instanceof Error && e.name === 'Error' ? e.message : 'Нет ответа сервера. Проверьте историю перед повтором.'
  } finally {
    busy.value = false
  }
}

async function resume(value: string) {
  if (!valid(value)) throw new Error('Введите 6 символов кода комнаты.')
  const data = await lookup(value)
  if ('players' in data) enter(data)
}

function start(value: string, name: string, initial: number, joining: boolean) {
  run(async () => {
    if (joining) await resume(value)
    if (!room.value) enter(await submit(value, { type: 'join', name, initial }))
  })
}

function operate(body: { type: string, name?: string }, done: () => void) {
  run(async () => {
    const data = await submit(room.value!.code, body)
    apply(data)
    if (body.type === 'join') choose(data.players.find(p => p.mine && p.name === body.name)!.id)
    done()
  })
}

if (valid(code)) run(() => resume(code))
</script>

<template>
  <main :aria-busy="busy" :class="{ lobby: !room }">
    <header class="between">
      <a class="brand" href="./"><Landmark />Касса</a>
      <span v-if="room" class="status" :class="{ online: status === 'В сети' }">{{ status }}</span>
      <span v-else class="caption">Для Монополии</span>
    </header>
    <Game v-if="room" :room :active :busy :error :payments @choose="choose" @operate="operate" @clear="error = ''" />
    <Home v-else :code :busy :error @start="start" @clear="error = ''" />
  </main>
</template>
