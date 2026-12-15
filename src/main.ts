import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'
import './style.css'
import { loadTheme } from './utils/theme'
import { migrateFromLocalStorage } from './utils/storageService'
import { installBackendRequestGuard } from './utils/backendMode'
import { i18n } from './locales'

installBackendRequestGuard()

function setViewportHeight() {
  // 键盘弹出时，浏览器可能只平移或缩小可视视口，布局视口不变。
  const viewport = window.visualViewport
  const height = viewport?.height ?? window.innerHeight
  const style = document.documentElement.style
  style.setProperty('--vh', `${height * 0.01}px`)
  style.setProperty('--app-height', `${height}px`)
  style.setProperty('--viewport-top', `${viewport?.offsetTop ?? 0}px`)
}

setViewportHeight()
window.addEventListener('resize', setViewportHeight)
window.visualViewport?.addEventListener('resize', setViewportHeight)
window.visualViewport?.addEventListener('scroll', setViewportHeight)

// 其他表单仍可滚动到焦点；聊天输入栏直接跟随可视视口。
document.addEventListener('focusin', (e) => {
  const target = e.target as HTMLElement
  if (target.matches('input:not(.chat-input-field), textarea')) {
    setTimeout(() => {
      if (document.activeElement === target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      }
    }, 300)
  }
})

let touchStartY = 0
document.addEventListener('touchstart', (e) => {
  touchStartY = e.touches[0].clientY
}, { passive: true })

function findScrollableElement(target: EventTarget | null): HTMLElement | null {
  let element = target instanceof Element ? target : null

  while (element) {
    if (element instanceof HTMLElement) {
      const overflowY = window.getComputedStyle(element).overflowY
      const hasScrollableOverflow = (overflowY === 'auto' || overflowY === 'scroll')
        && element.scrollHeight > element.clientHeight

      if (element.dataset.scrollable === 'true' || hasScrollableOverflow) {
        return element
      }
    }

    element = element.parentElement
  }

  return null
}

document.addEventListener('touchmove', (e) => {
  const touchY = e.touches[0].clientY
  const touchDiff = touchY - touchStartY
  
  const scrollableElement = findScrollableElement(e.target)
  
  if (!scrollableElement) {
    if (document.scrollingElement && document.scrollingElement.scrollTop === 0 && touchDiff > 0) {
      e.preventDefault()
    }
  }
}, { passive: false })

loadTheme()

migrateFromLocalStorage().catch(e => console.warn('Storage migration failed:', e))

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.use(i18n)
app.mount('#app')

function removeLoading() {
  const loading = document.getElementById('app-loading')
  if (loading) {
    loading.classList.add('hidden')
    setTimeout(() => {
      loading.remove()
    }, 300)
  }
}

removeLoading()

const isDev = import.meta.env.DEV
if (!isDev || true) {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {})
    })
  }
}
