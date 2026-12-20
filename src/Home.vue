<script setup lang="ts">
import { ref } from 'vue'
import { UserRound, Hash, ArrowRight, UsersRound, RotateCcw, Coins } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import Artwork from './Artwork.vue'

const props = defineProps<{ code: string, busy: boolean, error: string }>()
const emit = defineEmits<{ start: [string, string, number, boolean], clear: [] }>()
const mode = ref(props.code ? 'join' : 'create')
const roomCode = ref(props.code)
const name = ref('')
const initial = ref('1500')
const last = localStorage.getItem('lastRoom')
</script>

<template>
  <div class="welcome">
    <section class="intro">
      <Artwork />
      <h1>Игровой банк</h1>
      <p>Баланс, переводы и кубики для всей компании</p>
    </section>
    <section class="panel setup">
      <Tabs v-model="mode" @update:model-value="emit('clear')">
        <TabsList aria-label="Начало игры">
          <TabsTrigger value="create" :disabled="busy">Новая игра</TabsTrigger>
          <TabsTrigger value="join" :disabled="busy">Войти по коду</TabsTrigger>
        </TabsList>
        <form @submit.prevent="emit('start', mode === 'join' ? roomCode.trim().toUpperCase() : '', name, Number(initial), mode === 'join')">
          <label>Ваше имя
            <span class="field"><UserRound /><Input v-model="name" required maxlength="24" autocomplete="nickname" placeholder="Например, Саша" /></span>
          </label>
          <TabsContent value="create">
            <label>Стартовый баланс
              <span class="field"><Coins /><Input v-model="initial" inputmode="numeric" pattern="[0-9]{1,9}" required maxlength="9" /></span>
            </label>
          </TabsContent>
          <TabsContent value="join">
            <label>Код комнаты
              <span class="field"><Hash /><Input v-model="roomCode" class="uppercase" required maxlength="6" placeholder="A3BF7K" autocapitalize="characters" autocomplete="off" /></span>
            </label>
          </TabsContent>
          <p v-if="error" role="alert">{{ error }}</p>
          <Button type="submit" :disabled="busy">{{ busy ? 'Подключение…' : mode === 'join' ? 'Войти в комнату' : 'Создать комнату' }} <ArrowRight /></Button>
        </form>
      </Tabs>
      <a v-if="last && /^[A-HJ-NP-Z2-9]{6}$/.test(last)" class="resume" :href="'/?room=' + last"><RotateCcw />Вернуться в комнату {{ last }}</a>
      <p class="hint"><UsersRound />На одном телефоне могут играть несколько человек</p>
    </section>
  </div>
</template>
