import { ref } from 'vue'

const AudioEngine = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
let audio: AudioContext | undefined
export const soundAvailable = !!AudioEngine
export const vibrationAvailable = 'vibrate' in navigator
export const sound = ref(false)
export const vibration = ref(false)
export const alertError = ref('')

function loadAlerts() {
  sound.value = soundAvailable && localStorage.getItem('alerts-sound') !== 'off'
  vibration.value = vibrationAvailable && localStorage.getItem('alerts-vibration') !== 'off'
}

export function toggleAlert(key: 'sound' | 'vibration', enabled: boolean) {
  localStorage.setItem('alerts-' + key, enabled ? 'on' : 'off')
  loadAlerts()
  if (sound.value) prepareAudio()
}

async function prepareAudio() {
  if (!sound.value || audio?.state === 'running') return;
  try {
    audio ??= new AudioEngine();
    await audio.resume();
    alertError.value = '';
  } catch (error) {
    console.warn('Не удалось включить звук', error);
    alertError.value = 'Не удалось включить звук. Проверьте разрешения браузера.';
  }
}

loadAlerts();
window.addEventListener('storage', loadAlerts);
document.addEventListener('click', prepareAudio);
document.addEventListener('keydown', prepareAudio);
export function signalReceipt() {
  if (vibration.value) navigator.vibrate(100);
  if (!sound.value || audio?.state !== 'running') return;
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
