<script setup lang="ts">
import { computed } from 'vue'
import { Check, ChevronDown } from '@lucide/vue'
import {
  SelectRoot, SelectTrigger, SelectValue, SelectPortal, SelectContent,
  SelectViewport, SelectItem, SelectItemText, SelectItemIndicator,
} from 'reka-ui'
import type { Player } from './api'

const props = defineProps<{
  players: Player[]
  modelValue: number | ''
  label: string
  disabled: boolean
  portal?: HTMLElement
}>()
const selected = computed(() => props.players.find(p => p.id === props.modelValue))
const emit = defineEmits<{ 'update:modelValue': [id: number] }>()
</script>

<template>
  <SelectRoot :model-value :disabled @update:model-value="id => typeof id === 'number' && emit('update:modelValue', id)">
    <SelectTrigger class="player-trigger" :aria-label="label">
      <b v-if="selected" aria-hidden="true" class="avatar" :class="'tone' + selected.id % 4">{{ Array.from(selected.name)[0].toUpperCase() }}</b>
      <SelectValue class="flex-1 truncate" placeholder="Выберите игрока" />
      <ChevronDown :size="16" class="shrink-0" />
    </SelectTrigger>
    <SelectPortal :to="portal ?? 'body'">
      <SelectContent class="player-menu" position="popper" :side-offset="6" :collision-padding="8">
        <SelectViewport class="p-1">
          <SelectItem v-for="p in players" :key="p.id" :value="p.id" class="player-option">
            <b aria-hidden="true" class="avatar" :class="'tone' + p.id % 4">{{ Array.from(p.name)[0].toUpperCase() }}</b>
            <SelectItemText class="min-w-0 flex-1 wrap-anywhere">{{ p.name }}</SelectItemText>
            <strong class="max-w-1/2 text-right text-sm tabular-nums wrap-anywhere">{{ p.balance.toLocaleString('ru-RU') }}</strong>
            <span class="w-[18px] shrink-0"><SelectItemIndicator><Check :size="18" /></SelectItemIndicator></span>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<style scoped>
.player-trigger, .player-option { display:flex; align-items:center; gap:10px; text-align:left }
.player-trigger { flex:1; min-width:0; justify-content:space-between; height:44px; padding:0 12px 0 14px; border-radius:12px; background:var(--color-secondary) }
.player-trigger:focus-visible, .player-trigger[data-state=open] { outline:2px solid var(--color-ring); outline-offset:2px }
.player-trigger[data-state=open] svg { transform:rotate(180deg); color:var(--color-primary) }
.player-trigger [data-placeholder] { color:var(--color-muted-foreground) }
/* SelectContent forwards the class to the popper without Vue's scope attribute. */
:global(.player-menu) {
  z-index:50; width:var(--reka-select-trigger-width);
  max-height:min(320px, var(--reka-select-content-available-height));
  overflow:hidden; background:#141c1e; color:var(--color-foreground);
  border:1px solid #477664; border-radius:14px; box-shadow:0 12px 32px #0008;
}
.player-option { cursor:pointer; padding:6px 10px; min-height:44px; border-radius:10px; font-size:15px }
.player-trigger .avatar, .player-option .avatar { width:30px; height:30px; flex:none; font-size:13px }
.player-option[data-state=checked] { background:#163f34; color:#8efad0 }
.player-option[data-highlighted] { outline:1px solid var(--color-ring); outline-offset:-1px }
.player-option[data-highlighted]:not([data-state=checked]) { background:var(--color-secondary) }
@media (max-height:720px) {
  .player-trigger { height:36px }
}
</style>
