<script setup lang="ts">
import { ref } from 'vue'
import { Calculator, Delete, X } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

defineProps<{ disabled: boolean }>()
const emit = defineEmits<{ change: [value: string] }>()
const expanded = ref(false)
const display = ref('')
const error = ref('')
const operations = {
  '+': (a: number, b: number) => a + b,
  '−': (a: number, b: number) => a - b,
  '×': (a: number, b: number) => a * b,
  '÷': (a: number, b: number) => a / b,
}
type Operator = keyof typeof operations
const pending = ref<{ left: number, operator: Operator }>()
const keys = ['7','8','9','÷','4','5','6','×','1','2','3','−','0','erase','=','+'] as const
const limit = 999999999
let replaceNext = false

function fail(message: string) {
  error.value = message
  emit('change', '')
}

function update(value: string) {
  replaceNext = false
  display.value = value
  if (!/^\d{0,9}$/.test(value)) return fail('Введите до 9 цифр.')
  error.value = ''
  // Only a completed calculation can be submitted.
  emit('change', !pending.value && Number(value) > 0 ? value : '')
}

function clear() {
  pending.value = undefined
  update('')
}

function add(n: number) {
  const value = Number(display.value) + n
  if (value > limit) return fail('Максимальная сумма 999 999 999.')
  update(String(value))
}

function press(key: typeof keys[number]) {
  if (key === 'erase') {
    update(display.value.slice(0, -1))
    return
  }
  if (/^\d+$/.test(key)) {
    const digits = (replaceNext ? '' : display.value) + key
    update(String(Number(digits)))
    return
  }
  if (!display.value && pending.value && key !== '=') {
    pending.value.operator = key as Operator
    return
  }
  if (!display.value) return fail('Введите число.')
  let value = Number(display.value)
  if (pending.value) {
    const { left, operator } = pending.value
    if (operator === '÷' && value === 0) return fail('На ноль делить нельзя.')
    value = operations[operator](left, value)
  }
  if (!Number.isInteger(value)) return fail('Результат должен быть целым числом.')
  if (value < 0 || value > limit) return fail('Результат должен быть от 0 до 999 999 999.')
  if (key === '=') {
    pending.value = undefined
    update(String(value))
    replaceNext = true
  } else {
    pending.value = { left: value, operator: key as Operator }
    update('')
  }
}
</script>

<template>
  <fieldset class="amount grid min-w-0 gap-2" :disabled="disabled">
    <div class="between">
      <label for="amount">Сумма</label>
      <button type="button" class="flex items-center gap-2 text-sm text-primary min-h-9"
        :aria-expanded="expanded" aria-controls="keypad" @click="expanded = !expanded">
        <Calculator :size="17" />{{ expanded ? 'Свернуть' : 'Калькулятор' }}
      </button>
    </div>
    <div class="relative">
      <Input id="amount" :model-value="display" :readonly="expanded" autocomplete="off"
        inputmode="numeric" maxlength="9" placeholder="0" @update:model-value="update(String($event))" />
      <button type="button" aria-label="Очистить сумму" class="absolute right-0 inset-y-0 px-3 text-muted-foreground" @click="clear">
        <X :size="19" />
      </button>
    </div>
    <div v-if="pending" class="between text-primary" aria-live="polite">
      <span>{{ pending.left.toLocaleString('ru-RU') }} {{ pending.operator }} {{ display || '…' }}</span>
      <Button v-if="!expanded" type="button" variant="secondary" @click="press('=')">=</Button>
    </div>
    <div class="grid grid-cols-4 gap-2">
      <Button v-for="n in [1,10,100,500]" :key="n" type="button" variant="secondary"
        class="text-primary" @click="add(n)">+{{ n }}</Button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-show="expanded" id="keypad" class="grid grid-cols-4 gap-2 pt-1">
      <Button v-for="key in keys" :key="key" type="button" :variant="key === '=' ? 'default' : 'secondary'"
        :aria-label="key === 'erase' ? 'Стереть цифру' : undefined"
        :class="{ 'text-primary': key in operations }" @click="press(key)">
        <Delete v-if="key === 'erase'" :size="18" />
        <template v-else>{{ key }}</template>
      </Button>
    </div>
  </fieldset>
</template>

<style scoped>
.amount :deep(input) { padding-right: 44px; font-size: 22px; font-weight: 600 }
.amount [data-slot=button] { padding: 0; font-size: 16px }
</style>
