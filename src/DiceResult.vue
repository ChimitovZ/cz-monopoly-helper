<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { usePreferredReducedMotion } from '@vueuse/core'
import { Euler, Quaternion, Vector3 } from 'three'
import confetti from 'canvas-confetti'

const props = defineProps<{ dice: number[], eventId: number, initialId?: number }>()
const celebrate = confetti.create(undefined, { resize: true, useWorker: false })
const canvas = ref<HTMLCanvasElement>()
const reduced = usePreferredReducedMotion()
const pips = [[4], [0,8], [0,4,8], [0,2,6,8], [0,2,4,6,8], [0,2,3,5,6,8]]
const half = Math.PI / 2
// Orientations of the six faces, with opposite pairs summing to seven.
const faces = [[0,0], [0,half], [half,0], [-half,0], [0,-half], [0,Math.PI]]
  .map(([x,y]) => new Quaternion().setFromEuler(new Euler(x,y,0)))
let frame: number

function drawDie(ctx: CanvasRenderingContext2D, value: number, index: number, progress: number) {
  const turn = (1 - progress) ** 2 * Math.PI * 2
  const rotation = new Quaternion().setFromEuler(new Euler(.31 + turn, -.36 + (index ? -turn : turn), 0))
    .multiply(faces[value - 1].clone().invert())
  const x = 100 + (index - (props.dice.length - 1) / 2) * 80
  const y = 53 - 15 * Math.sin(progress * Math.PI)
  faces.forEach((face, i) => {
    const orientation = rotation.clone().multiply(face)
    const normal = new Vector3(0,0,1).applyQuaternion(orientation)
    if (normal.z <= 0) return
    const u = new Vector3(1,0,0).applyQuaternion(orientation)
    const v = new Vector3(0,1,0).applyQuaternion(orientation)
    ctx.save()
    ctx.translate(x + normal.x * 21, y + normal.y * 21)
    ctx.transform(u.x, u.y, v.x, v.y, 0, 0)
    ctx.fillStyle = normal.z > .7 ? '#b1ffde' : normal.y < 0 ? '#70dfb0' : '#419f80'
    ctx.beginPath()
    ctx.roundRect(-21,-21,42,42,4)
    ctx.fill()
    ctx.fillStyle = '#08332a'
    for (const point of pips[i]) {
      ctx.beginPath()
      ctx.arc((point % 3 - 1) * 12, (Math.floor(point / 3) - 1) * 12, 3.6, 0, 2 * Math.PI)
      ctx.fill()
    }
    ctx.restore()
  })
}

function render(animate: boolean) {
  cancelAnimationFrame(frame)
  const ctx = canvas.value?.getContext('2d')
  if (!ctx) return
  const start = performance.now()
  const tick = () => {
    const progress = animate ? Math.min(1, (performance.now() - start) / 680) : 1
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0,0,200,90)
    props.dice.forEach((value,i) => drawDie(ctx, value, i, progress))
    if (progress < 1) frame = requestAnimationFrame(tick)
    else if (animate && props.dice[0] === props.dice[1] && !document.hidden) {
      celebrate({ particleCount: 48, spread: 72, ticks: 110, disableForReducedMotion: true,
        colors: ['#61e6b2','#ffe1a1','#f3f8f6'], origin: { y: .65 } })
    }
  }
  tick()
}

function update() {
  render(props.eventId !== props.initialId && reduced.value !== 'reduce' && !document.hidden)
}
onMounted(update)
watch(() => props.eventId, update)
watch(reduced, () => render(false))
onUnmounted(() => {
  cancelAnimationFrame(frame)
  celebrate.reset()
})
</script>

<template>
  <canvas ref="canvas" width="400" height="180" class="mx-auto w-[200px] max-w-full" aria-hidden="true" />
</template>
