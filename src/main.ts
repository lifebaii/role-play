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

const keyboard = (navigator as Navigator & {
  virtualKeyboard?: EventTarget & { boundingRect: DOMRectReadOnly }
}).virtualKeyboard

// 部分安卓桌面快捷方式覆盖式显示输入法，但不报告任何视口变化。
let chatFocusHeight = 0
let chatFocusedAt = 0
let fallbackTimer: number | undefined
function clearChatKeyboardFallback() {
  window.clearTimeout(fallbackTimer)
  chatFocusHeight = 0
  document.documentElement.style.removeProperty('--chat-height-limit')
  delete document.documentElement.dataset.chatKeyboardFallback
}

function dismissChatKeyboard() {
  const input = document.activeElement
  if (input instanceof HTMLInputElement && input.matches('.chat-input-area input')) input.blur()
  clearChatKeyboardFallback()
}

function checkChatKeyboard(input: HTMLElement) {
  if (!/Android|MiuiBrowser/i.test(navigator.userAgent)) return
  clearChatKeyboardFallback()
  const chat = input.closest<HTMLElement>('.chat-container')
  if (!chat) return
  chatFocusHeight = chat.clientHeight
  chatFocusedAt = performance.now()
  fallbackTimer = window.setTimeout(() => {
    if (document.activeElement !== input || !chatFocusHeight) return
    setViewportHeight()
    if (!chatFocusHeight) return
    // 只限制聊天区域，不改系统测量值；一旦拿到真实高度立即撤销。
    const reserve = Math.min(chatFocusHeight * 0.48, 420)
    document.documentElement.style.setProperty('--chat-height-limit', `${Math.max(160, chatFocusHeight - reserve)}px`)
    document.documentElement.dataset.chatKeyboardFallback = 'true'
  }, 90)
}

function setViewportHeight() {
  // 独立窗口有时只更新布局视口；键盘覆盖页面时则单独上报遮挡区域。
  const viewport = window.visualViewport
  const layoutHeight = Math.min(window.innerHeight, document.documentElement.clientHeight || window.innerHeight)
  const bounds = keyboard?.boundingRect
  const bottom = bounds && bounds.height > 0 && bounds.top > 0
    ? Math.min(layoutHeight, bounds.top)
    : layoutHeight
  const height = Math.min(viewport?.height || bottom, bottom)
  if (height <= 0) return
  if (chatFocusHeight && (height < chatFocusHeight - 80 || bounds?.height)) {
    clearChatKeyboardFallback()
  }
  // 系统已缩小窗口时，不再叠加键盘动画期间遗留的偏移。
  const top = Math.max(0, Math.min(viewport?.offsetTop ?? 0, bottom - height))
  const style = document.documentElement.style
  style.setProperty('--vh', `${height * 0.01}px`)
  style.setProperty('--app-height', `${height}px`)
  style.setProperty('--viewport-top', `${top}px`)
}

setViewportHeight()
function handleViewportResize() {
  setViewportHeight()
  // 部分浏览器收起键盘时只发送 resize，不改变可读高度或输入焦点。
  if (performance.now() - chatFocusedAt > 500 && document.documentElement.hasAttribute('data-chat-keyboard-fallback') &&
      (window.visualViewport?.height ?? window.innerHeight) >= chatFocusHeight - 2) {
    dismissChatKeyboard()
  }
}
window.addEventListener('resize', handleViewportResize)
window.visualViewport?.addEventListener('resize', handleViewportResize)
window.visualViewport?.addEventListener('scroll', setViewportHeight)
keyboard?.addEventListener('geometrychange', () => {
  if (chatFocusHeight && !keyboard.boundingRect.height) dismissChatKeyboard()
  setViewportHeight()
})

// 部分桌面启动的 PWA 在焦点切换或回到前台时只发一次事件，最终尺寸稍后才可读。
let viewportTimer: number | undefined
function syncAfterKeyboardTransition() {
  setViewportHeight()
  window.clearTimeout(viewportTimer)
  viewportTimer = window.setTimeout(setViewportHeight, 400)
}
window.addEventListener('pageshow', syncAfterKeyboardTransition)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearChatKeyboardFallback()
  else syncAfterKeyboardTransition()
})
// 有些安卓浏览器收起输入法时保留焦点，甚至不发送 resize。
document.addEventListener('keydown', event => {
  if (chatFocusHeight && !event.isComposing && ['Escape', 'GoBack', 'BrowserBack'].includes(event.key)) {
    dismissChatKeyboard()
  }
})
document.addEventListener('pointerdown', event => {
  if (!chatFocusHeight || !(event.target instanceof Element)) return
  // 点击消息或键盘收起后露出的空白区域。不要在发送按钮触发 click 前移动它。
  if (!event.target.closest('.chat-input-area, button, a, input, textarea, select, [role="button"]')) {
    dismissChatKeyboard()
  }
}, true)
document.addEventListener('click', event => {
  if (event.target instanceof Element && event.target.closest('[data-dismiss-chat-keyboard]')) {
    dismissChatKeyboard()
  }
})
document.addEventListener('focusout', syncAfterKeyboardTransition)
document.addEventListener('focusout', e => {
  if (!(e.target instanceof Element) || !e.target.matches('.chat-input-area input')) return
  window.clearTimeout(fallbackTimer)
  if (e.relatedTarget instanceof Element && e.relatedTarget.closest('.chat-input-area button')) {
    fallbackTimer = window.setTimeout(clearChatKeyboardFallback, 100)
  } else {
    clearChatKeyboardFallback()
  }
})
window.addEventListener('pagehide', clearChatKeyboardFallback)
window.addEventListener('orientationchange', clearChatKeyboardFallback)

// 其他表单仍可滚动到焦点；聊天输入栏直接跟随可视视口。
document.addEventListener('focusin', (e) => {
  syncAfterKeyboardTransition()
  const target = e.target as HTMLElement
  if (target.matches('.chat-input-area input')) checkChatKeyboard(target)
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
