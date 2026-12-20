<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { ArrowDownLeft, ArrowUpRight, Send, UserPlus, Bell, Share2, Dice5, Dice3, Dice6, X, ChevronRight, History, UsersRound } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import AmountField from './AmountField.vue'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import { sound, vibration, soundAvailable, vibrationAvailable, alertError, toggleAlert } from './alerts'
import { usePreferredReducedMotion } from '@vueuse/core'
import { motion } from 'motion-v'
import { toast, Toaster } from 'vue-sonner'
import 'vue-sonner/style.css'
import type { Room, RoomEvent, Action } from './api'

const DiceResult = defineAsyncComponent(() => import('./DiceResult.vue'))
const reduced = usePreferredReducedMotion()
const props = defineProps<{
  room: Room, active: number, busy: boolean, error: string,
  payments: { id: number, title: string, detail: string }[]
}>()
const emit = defineEmits<{
  choose: [id: number], clear: [],
  operate: [body: { type: string, actor?: number, name?: string, count?: number, amount?: number, to?: number }, done: () => void]
}>()
const titles = { pay: 'Перевести', deposit: 'Внести в банк', withdraw: 'Получить из банка', join: 'Добавить игрока', alerts: 'Уведомления о поступлениях' }
const player = (id: number) => props.room.players.find(p => p.id === id)!
const current = computed(() => player(props.active))
const mine = computed(() => props.room.players.filter(p => p.mine))
const roll = computed(() => props.room.history.find(e => e.dice))
const initialRoll = roll.value?.id
const fmt = (n: number) => n.toLocaleString('ru-RU')
const modal = ref<HTMLDialogElement>()
const action = ref<Action | 'alerts'>('pay')
const amount = ref('')
const recipient = ref<number | ''>('')
const canSubmit = computed(() => !props.busy && (action.value === 'join' ||
  (!!amount.value && (action.value !== 'pay' || !!recipient.value))))
const extra = ref('')

const opened = ref(false)
watch(() => props.payments, (payments, previous) => {
  for (const payment of payments) {
    if (!previous?.some(item => item.id === payment.id)) {
      toast(payment.title, { description: payment.detail, duration: 4500 })
    }
  }
}, { immediate: true })

function label(e: RoomEvent) {
  const name = player(e.actor).name
  return { join: name + ' в игре', roll: name + ' бросает', pay: name + ' → ' + (e.to && player(e.to).name),
    deposit: name + ' → Банк', withdraw: 'Банк → ' + name }[e.type]
}
function diceText(dice: number[]) {
  return dice.join(' + ') + (dice.length === 2 ? ' = ' + (dice[0] + dice[1]) : '')
}

async function open(type: Action | 'alerts', to?: number) {
  if (props.busy) return
  emit('clear')
  if (type === 'pay' && props.room.players.length === 1) return toast('Пригласите друга или добавьте игрока на этом телефоне.')
  amount.value = extra.value = ''
  recipient.value = to ?? ''
  action.value = type
  opened.value = true
  await nextTick()
  modal.value!.showModal()
  if (type === 'join' || !matchMedia('(pointer: coarse)').matches) {
    modal.value!.querySelector<HTMLElement>(type === 'pay' && !to ? '.recipients button' : 'input')?.focus()
  }
}
function close() {
  opened.value = false
  modal.value!.close()
  emit('clear')
}
function confirm() {
  const type = action.value
  if (!canSubmit.value) return
  emit('operate', type === 'join'
    ? { type, name: extra.value.trim().replace(/\s+/gu, ' ') }
    : { type, actor: props.active, amount: Number(amount.value), to: Number(recipient.value) }, close)
}
async function invite() {
  const url = location.href
  try {
    if (navigator.share) await navigator.share({ title: 'Касса', text: 'Код комнаты ' + props.room.code, url })
    else {
      await navigator.clipboard.writeText(url)
      toast('Ссылка скопирована')
    }
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError')) prompt('Скопируйте ссылку', url)
  }
}
</script>

<template>
  <div class="between room">
    <div><small>Код комнаты</small><strong class="tracking-widest">{{ room.code }}</strong></div>
    <Button variant="secondary" class="ml-auto" @click="invite"><Share2 />Пригласить</Button>
    <Button variant="secondary" aria-label="Уведомления о поступлениях" @click="open('alerts')"><Bell /></Button>
  </div>
  <div class="dashboard">
    <section class="grid content-start gap-4 min-w-0">
      <div class="profiles">
        <Button v-for="p in mine" :key="p.id" variant="secondary" :aria-pressed="active === p.id" :disabled="busy" @click="emit('choose', p.id)">{{ p.name }}</Button>
        <Button variant="secondary" @click="open('join')"><UserPlus />Игрок</Button>
      </div>
      <div class="balance">
        <small>{{ current.name }} · Баланс</small>
        <motion.strong :key="active + '-' + current.balance"
          :initial="reduced === 'reduce' ? false : { opacity: 0.6, y: 6 }"
          :animate="{ opacity: 1, y: 0 }" :transition="{ duration: 0.22 }">
          {{ fmt(current.balance) }} <span>₥</span>
        </motion.strong>
        <div class="grid grid-cols-3 gap-2">
          <Button @click="open('pay')"><Send />Перевести</Button>
          <Button @click="open('deposit')"><ArrowUpRight />В банк</Button>
          <Button @click="open('withdraw')"><ArrowDownLeft />Из банка</Button>
        </div>
      </div>
      <div class="panel dice">
        <div class="between">
          <div><h2>Кубики</h2><small aria-live="polite">{{ roll?.dice ? player(roll.actor).name + ' · ' + diceText(roll.dice) : 'Бросить 1 или 2' }}</small></div>
          <Button v-for="count in [1,2]" :key="count" variant="secondary" :disabled="busy"
            :aria-label="count === 1 ? 'Бросить один кубик' : 'Бросить два кубика'"
            @click="emit('operate', { type: 'roll', actor: active, count }, () => { if (roll?.dice) toast(player(roll.actor).name + ' · ' + diceText(roll.dice)) })">
            <Dice5 v-if="count === 1" /><template v-else><Dice3 /><Dice6 /></template>
          </Button>
        </div>
        <DiceResult v-if="roll?.dice" :dice="roll.dice" :event-id="roll.id" :initial-id="initialRoll" />
      </div>
      <p v-if="error && !opened" role="alert">{{ error }}</p>
    </section>
    <Tabs default-value="players" class="panel ledger">
      <TabsList aria-label="Комната">
        <TabsTrigger value="players"><UsersRound />Игроки · {{ room.players.length }}</TabsTrigger>
        <TabsTrigger value="history"><History />История</TabsTrigger>
      </TabsList>
      <TabsContent value="players">
        <button v-for="p in room.players" :key="p.id" class="entry" :disabled="active === p.id || busy" @click="open('pay', p.id)">
          <b class="avatar" :class="'tone' + p.id % 4">{{ Array.from(p.name)[0].toUpperCase() }}</b>
          <span>{{ p.name }}<small v-if="p.mine">{{ active === p.id ? 'Вы' : 'На этом телефоне' }}</small></span>
          <strong>{{ fmt(p.balance) }}</strong><ChevronRight :class="{ invisible: active === p.id }" />
        </button>
      </TabsContent>
      <TabsContent value="history">
        <div v-for="e in room.history" :key="e.id" class="entry">
          <small>{{ new Date(e.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) }}</small>
          <span>{{ label(e) }}</span><strong>{{ e.dice ? diceText(e.dice) : fmt(e.amount ?? room.initial) }}</strong>
        </div>
      </TabsContent>
    </Tabs>
  </div>
  <a class="resume" href="/">На главную</a>

  <dialog ref="modal" aria-labelledby="title" @cancel.prevent="!busy && close()">
    <div class="between mb-4">
      <h2 id="title">{{ titles[action] }}</h2>
      <Button variant="secondary" aria-label="Закрыть" :disabled="busy" @click="close"><X /></Button>
    </div>
    <template v-if="action === 'alerts'">
      <label class="between">Звук <small v-if="!soundAvailable">Недоступен</small><Switch aria-label="Звук" :model-value="sound" :disabled="!soundAvailable" @update:model-value="toggleAlert('sound', $event)" /></label>
      <label class="between mt-5">Вибрация <small v-if="!vibrationAvailable">Недоступна</small><Switch aria-label="Вибрация" :model-value="vibration" :disabled="!vibrationAvailable" @update:model-value="toggleAlert('vibration', $event)" /></label>
      <p v-if="alertError" role="alert">{{ alertError }}</p>
    </template>
    <form v-else :class="{ transfer: action !== 'join' }" @submit.prevent="confirm">
      <small>{{ action === 'join' ? 'На этом телефоне' : current.name + ' · Баланс ' + fmt(current.balance) }}</small>
      <label v-if="action === 'join'">Имя игрока<Input v-model="extra" required maxlength="24" /></label>
      <template v-else>
        <fieldset v-if="action === 'pay'" class="min-w-0">
          <legend class="mb-2 text-sm font-medium">Получатель</legend>
          <div class="recipients flex flex-wrap gap-2">
            <Button v-for="p in room.players.filter(p => p.id !== active)" :key="p.id"
              type="button" variant="secondary" :aria-pressed="recipient === p.id" :disabled="busy"
              class="h-auto max-w-full whitespace-normal wrap-anywhere"
              @click="recipient = p.id; emit('clear')">{{ p.name }}</Button>
          </div>
        </fieldset>
        <AmountField v-if="opened" :disabled="busy" @change="amount = $event; emit('clear')" />
      </template>
      <p v-if="error" role="alert">{{ error }}</p>
      <Button type="submit" :disabled="!canSubmit">{{ busy ? 'Отправляем…' : titles[action] }}</Button>
    </form>
  </dialog>
  <Teleport to="dialog" :disabled="!opened">
    <Toaster theme="dark" position="top-center" :visible-toasts="3" :duration="3500" />
  </Teleport>
</template>
