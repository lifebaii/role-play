// 仅在本次页面内保存尺寸，不记录输入内容，也不上传。
import { ref } from 'vue'

export const keyboardReport = ref('')

export function watchFallbackGeometry(onClosed: () => void) {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100dvh;padding-bottom:env(keyboard-inset-height,0px);visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)
  const read = () => {
    const viewport = window.visualViewport
    return [
      Math.round(viewport?.height || window.innerHeight), window.innerHeight,
      probe.offsetHeight, Math.round(parseFloat(getComputedStyle(probe).paddingBottom) || 0),
      Math.round(viewport?.pageTop ?? window.scrollY),
    ]
  }
  const initial = read()
  const samples = [initial.join('/')]
  let opened = false
  let returnedAt = 0
  const timer = window.setInterval(() => {
    const values = read()
    const sample = values.join('/')
    if (samples[samples.length - 1] !== sample) {
      if (samples.length === 6) samples.splice(1, 1)
      samples.push(sample)
    }
    const shift = Math.max(initial[2] - values[2], values[3], values[4] - initial[4])
    if (shift > 80) opened = true
    if (!opened || shift > 16) returnedAt = 0
    else if (!returnedAt) returnedAt = performance.now()
    else if (performance.now() - returnedAt >= 100) onClosed()
  }, 120)
  return () => {
    clearInterval(timer)
    probe.remove()
    keyboardReport.value = `可视高度/窗口高度/动态高度/键盘高度/页面偏移（px）\n${samples.join('\n')}\n${samples.length === 1 ? '未检测到尺寸变化' : '已记录尺寸变化'}`
  }
}
