import { ref } from 'vue'

type OfflineState = 'unsupported' | 'installing' | 'ready' | 'update' | 'failed' | 'applying'
const supported = import.meta.env.PROD && 'serviceWorker' in navigator
export const offlineState = ref<OfflineState>(supported ? 'installing' : 'unsupported')
export const checking = ref(false)
export const checkResult = ref('')
let registration: ServiceWorkerRegistration | undefined
let lastCheck = 0
let applying = false

function sync() {
  if (!registration || applying) return
  if (registration.waiting && registration.active) offlineState.value = 'update'
  else if (registration.installing) offlineState.value = 'installing'
  else if (registration.active?.state === 'activated') offlineState.value = 'ready'
  else if (registration.active || registration.waiting) offlineState.value = 'installing'
  else offlineState.value = 'failed'
}

function observe() {
  const worker = registration?.installing || registration?.waiting || registration?.active
  if (!worker) return
  worker.onstatechange = () => {
    if (worker.state === 'redundant' && !registration?.waiting && !applying) checkResult.value = '下载失败，稍后重试'
    sync()
  }
  sync()
}

// Workbox 完成全部核心资源的预缓存后才会激活。更新不强制刷新正在编辑的聊天。
export async function prepareOffline(manual = false) {
  if (!supported || checking.value || applying) return
  checking.value = true
  lastCheck = Date.now()
  checkResult.value = ''
  const sw = navigator.serviceWorker
  if (!sw.controller) offlineState.value = 'installing'
  try {
    const base = import.meta.env.BASE_URL
    if (!registration || !registration.active) {
      registration = await sw.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
      registration.onupdatefound = observe
      observe()
    }
    if (registration.active && !registration.installing && !registration.waiting) {
      if (navigator.onLine) {
        await registration.update()
        if (manual && !registration.installing && !registration.waiting) checkResult.value = '已是最新版本'
      } else if (manual) {
        checkResult.value = '离线中，联网后重试'
      }
    }
    sync()
  } catch (error) {
    offlineState.value = sw.controller ? 'ready' : 'failed'
    if (manual) checkResult.value = '检查失败，请重试'
    console.warn('离线资源注册失败', error)
  } finally {
    checking.value = false
  }
}

export function applyUpdate() {
  const waiting = registration?.waiting
  if (!waiting || applying) return
  applying = true
  offlineState.value = 'applying'
  // 只刷新主动确认的窗口；其他正在聊天的窗口不自动刷新。
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
  waiting.postMessage({ type: 'SKIP_WAITING' })
}

if (supported) {
  navigator.serviceWorker.addEventListener('controllerchange', sync)
  const checkWhileVisible = () => {
    if (!document.hidden && Date.now() - lastCheck > 60000) void prepareOffline()
  }
  window.setInterval(checkWhileVisible, 30 * 60 * 1000)
  document.addEventListener('visibilitychange', checkWhileVisible)
}
