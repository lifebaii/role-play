<template>
  <div class="relative" style="height: 100%;">
    <div
      ref="messagesContainer"
      data-scrollable="true"
      class="absolute inset-0 overflow-y-auto overflow-x-hidden px-2 sm:px-4 space-y-4 overscroll-contain"
      style="padding-top: calc(3.5rem + env(safe-area-inset-top, 0px)); padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px)); -webkit-overflow-scrolling: touch;"
      @click="$emit('click')"
    >
      <div class="h-0"></div>
      <div ref="messageList" class="relative max-w-4xl mx-auto">
        <!-- 加载更多历史消息指示器 -->
        <div v-if="hasMoreMessages" class="flex justify-center py-3">
          <div v-if="isLoadingMore" class="flex items-center gap-2 text-theme-text-secondary text-sm">
            <div class="w-4 h-4 border-2 border-[var(--theme-primary)] border-t-transparent rounded-full animate-spin"></div>
            {{ t('common.loading') }}
          </div>
          <button v-else @click="$emit('loadMore')" class="text-sm text-[var(--theme-primary)] hover:underline px-4 py-2">
            ↑ {{ t('chat.menu.loadMore') }}
          </button>
        </div>

      <ChatMessage
        v-for="(message, index) in messages"
        :key="message.id"
        :data-message-id="message.id"
        v-memo="[message.content, message.id, editingIndex === index, index === messages.length - 1 && chatStore.isStreaming, index === messages.length - 1 && chatStore.streamingContent, chatStore.currentWaitTime]"
        :message="message"
        :index="index"
        :messages="messages"
        :editing-index="editingIndex"
        :edit-content="editContent"
        :compiled-regex-scripts="compiledRegexScripts"
        :is-last-message="index === messages.length - 1"
        :is-streaming="chatStore.isStreaming"
        :streaming-content="chatStore.streamingContent"
        :current-wait-time="chatStore.currentWaitTime"
        @copy="$emit('copy', $event)"
        @edit="$emit('edit', $event)"
        @delete="$emit('delete', $event)"
        @branch-from-message="$emit('branch-from-message', $event)"
        @regenerate-greeting="$emit('regenerate-greeting')"
        @regenerate-from-assistant="$emit('regenerate-from-assistant', $event)"
        @regenerate-user="$emit('regenerate-user', $event)"
        @save-edit="$emit('save-edit', $event)"
        @send-edit="$emit('send-edit', $event)"
        @cancel-edit="$emit('cancel-edit')"
        @update:editContent="$emit('update:editContent', $event)"
      />

      <!-- 建议回复区域 - 流式输出时不显示 -->
      <Transition name="suggestions-panel">
        <div v-if="(showSuggestions || isGeneratingSuggestions) && !chatStore.isStreaming" class="mt-4 flex justify-end">
          <div class="w-full max-w-[95%] sm:max-w-[95%] p-2 sm:p-4 rounded-2xl border border-theme-border bubble-assistant overflow-hidden">
            <div class="text-xs font-semibold text-theme-text-secondary mb-2 sm:mb-3 uppercase tracking-wider flex items-center justify-between">
            <div class="flex items-center gap-1.5 sm:gap-2">
              <svg class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-theme-text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 1 1-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
              </svg>
              {{ t('chat.suggestions') }}
            </div>
            <div class="flex items-center gap-2">
              <button
                @click.stop="$emit('refreshSuggestions')"
                :disabled="isGeneratingSuggestions"
                class="px-3 py-2 rounded-xl hover:bg-[var(--theme-primary)]/10 transition-all text-theme-text-accent disabled:opacity-50"
                :title="t('chat.refreshSuggestions')"
              >
                <div v-if="isGeneratingSuggestions" class="w-3.5 h-3.5 sm:w-4 sm:h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                <svg v-else class="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                </svg>
              </button>
              <button
                @click.stop="$emit('closeSuggestions')"
                class="px-3 py-2 rounded-xl hover:bg-[var(--theme-danger)]/10 transition-all text-theme-text-secondary"
                :title="t('common.close')"
              >
                <svg class="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
          </div>

          <Transition name="suggestions-content" mode="out-in">
            <!-- 加载状态 -->
            <div v-if="isGeneratingSuggestions" key="loading" class="flex items-center justify-center gap-3 py-4">
              <div class="typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
              <span class="text-sm text-theme-text-secondary font-mono">{{ chatStore.suggestionsWaitTime }}s</span>
            </div>

            <!-- 建议列表 -->
            <div v-else-if="suggestions.length > 0" key="list" class="space-y-1 sm:space-y-2">
              <button
                v-for="(suggestion, index) in suggestions"
                :key="index"
                @click="$emit('sendSuggestion', suggestion)"
                class="w-full px-3 py-2 sm:px-4 sm:py-3 text-left text-sm text-theme-text-primary hover:bg-[var(--theme-primary)]/10 rounded-xl transition-all duration-200 flex items-center gap-2 sm:gap-3 group"
              >
                <svg class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-theme-text-accent opacity-0 group-hover:opacity-100 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
                {{ suggestion }}
              </button>
            </div>
          </Transition>
          </div>
        </div>
      </Transition>
    </div>
    </div>

    <!-- 滚动按钮 -->
    <Transition name="scroll-buttons">
      <div v-if="showScrollButtons && isButtonsVisible" class="fixed right-4 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-2">
        <button
          @click="scrollToTop"
          class="w-10 h-10 rounded-full bg-white/50 dark:bg-gray-800/50 shadow-lg border border-gray-200/50 dark:border-gray-700/50 flex items-center justify-center hover:bg-white/80 dark:hover:bg-gray-700/80 transition-all"
          title="滚动到顶部"
        >
          <svg class="w-5 h-5 text-gray-600 dark:text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 10l7-7m0 0l7 7m-7-7v18"/>
          </svg>
        </button>
        <button
          @click="scrollToBottom"
          class="w-10 h-10 rounded-full bg-white/50 dark:bg-gray-800/50 shadow-lg border border-gray-200/50 dark:border-gray-700/50 flex items-center justify-center hover:bg-white/80 dark:hover:bg-gray-700/80 transition-all"
          title="滚动到底部"
        >
          <svg class="w-5 h-5 text-gray-600 dark:text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"/>
          </svg>
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick, onMounted, onUnmounted, computed } from 'vue'
import { useChatStore } from '@/stores/chat'
import { useI18n } from '@/composables/useI18n'
import type { CompiledRegexScript } from '@/composables/useChat'
import ChatMessage from './ChatMessage.vue'

const props = defineProps<{
  messages: any[]
  hasMoreMessages: boolean
  isLoadingMore: boolean
  editingIndex: number
  editContent: string
  compiledRegexScripts: CompiledRegexScript[]
  showSuggestions: boolean
  suggestions: string[]
  isGeneratingSuggestions: boolean
}>()

const chatStore = useChatStore()

const showScrollButtons = computed(() => {
  return props.messages.length > 3 * chatStore.PAGE_SIZE
})

const emit = defineEmits<{
  (e: 'click'): void
  (e: 'loadMore'): void
  (e: 'copy', content: string): void
  (e: 'edit', data: { index: number; content: string }): void
  (e: 'delete', index: number): void
  (e: 'branch-from-message', index: number): void
  (e: 'regenerate-greeting'): void
  (e: 'regenerate-from-assistant', index: number): void
  (e: 'regenerate-user', index: number): void
  (e: 'save-edit', index: number): void
  (e: 'send-edit', index: number): void
  (e: 'cancel-edit'): void
  (e: 'update:editContent', content: string): void
  (e: 'refreshSuggestions'): void
  (e: 'closeSuggestions'): void
  (e: 'sendSuggestion', suggestion: string): void
}>()

const { t } = useI18n()
const messagesContainer = ref<HTMLElement | null>(null)
const messageList = ref<HTMLElement | null>(null)
const turnId = ref('')
let viewportObserver: ResizeObserver | undefined
let scrollTimeout: ReturnType<typeof setTimeout> | null = null
let pendingScroll: { key: string; top: number } | null = null
let scrollEpoch = 0
const scrollKey = computed(() => {
  const characterId = chatStore.currentCharacter?.id
  const sessionId = chatStore.currentSessionId
  return characterId && sessionId ? JSON.stringify([characterId, sessionId]) : ''
})

function flushScrollPosition() {
  if (scrollTimeout) clearTimeout(scrollTimeout)
  scrollTimeout = null
  if (pendingScroll) chatStore.saveScrollPosition(pendingScroll.key, pendingScroll.top)
  pendingScroll = null
}

let hideButtonsTimeout: ReturnType<typeof setTimeout> | null = null
let isRestoringScroll = false
const isButtonsVisible = ref(true)

// 短回复也要有足够的滚动范围，让本轮消息从导航栏下方开始。
// 回复增长时仅缩小留白，不移动用户正在阅读的位置。
function layoutTurn(align = false) {
  const container = messagesContainer.value
  const list = messageList.value
  if (!container || !list) return
  if (!turnId.value) {
    list.style.removeProperty('min-height')
    return
  }
  const start = list.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(turnId.value)}"]`)
  if (!start) return
  // 百分比随键盘收起同步变大，避免浏览器先截断 scrollTop 再补留白。
  const offset = start.offsetTop
  list.style.minHeight = `calc(100% + ${offset}px - 1rem)`
  if (align) container.scrollTop = offset
}

watch(turnId, id => layoutTurn(!!id), { flush: 'post' })

// 使旧会话的 nextTick、延时滚动和重绘失效，包括快速切回同一会话的情况。
watch([scrollKey, () => chatStore.isLoading], ([key, loading]) => {
  scrollEpoch++
  flushScrollPosition()
  turnId.value = ''
  isRestoringScroll = true
  if (key && !loading) restoreScrollPosition()
})

// 滚动到顶部
function scrollToTop() {
  const epoch = scrollEpoch
  nextTick(() => {
    if (epoch === scrollEpoch && messagesContainer.value) {
      messagesContainer.value.scrollTo({
        top: 0,
        behavior: 'smooth'
      })
    }
  })
}

// 滚动到最底部，使用平滑滚动
function scrollToBottom(time = 0) {
  const epoch = scrollEpoch
  const executeScroll = () => {
    nextTick(() => {
      if (epoch === scrollEpoch && messagesContainer.value) {
        messagesContainer.value.scrollTo({
          top: messagesContainer.value.scrollHeight,
          behavior: 'smooth'
        })
      }
    })
  }
  
  setTimeout(executeScroll, time)
}

// 保存滚动位置（防抖）+ 检测滚动到顶部 + 控制按钮可见性
function handleScroll() {
  const key = scrollKey.value
  if (!messagesContainer.value || !key || isRestoringScroll || chatStore.isLoading) return

  // 显示滚动按钮
  isButtonsVisible.value = true
  
  // 清除之前的隐藏定时器
  if (hideButtonsTimeout) {
    clearTimeout(hideButtonsTimeout)
  }
  
  // 滚动停止后3秒隐藏按钮
  hideButtonsTimeout = setTimeout(() => {
    isButtonsVisible.value = false
  }, 3000)

  // 检测滚动到顶部，自动加载更多历史消息
  if (messagesContainer.value.scrollTop < 50 && props.hasMoreMessages && !props.isLoadingMore) {
    emit('loadMore')
  }

  // 检测滚动到底部，自动折叠回最新 PAGE_SIZE 条消息
  const { scrollTop, scrollHeight, clientHeight } = messagesContainer.value
  if (
    scrollTop + clientHeight >= scrollHeight - 100 &&
    props.messages.length > 3 * chatStore.PAGE_SIZE &&
    !props.isLoadingMore &&
    !chatStore.isStreaming
  ) {
    const epoch = scrollEpoch
    flushScrollPosition()
    chatStore.resetPagination()
    chatStore.saveScrollPosition(key, 0)
    
    // 修复iOS设备聊天气泡空白问题：使用requestAnimationFrame和多次重绘
    // 第一次：重绘
    nextTick(() => {
      requestAnimationFrame(() => {
        if (epoch !== scrollEpoch || !messagesContainer.value) return
        
        // 强制重绘 - iOS WebKit需要额外的布局触发
        messagesContainer.value.style.display = 'none'
        // 使用offsetHeight强制重排
        void messagesContainer.value.offsetHeight
        messagesContainer.value.style.display = ''
        
        // 第二次：滚动到底部
        requestAnimationFrame(() => {
          if (epoch === scrollEpoch && messagesContainer.value) {
            messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
          }
          
          // 第三次：确保滚动完成后再强制重绘
          requestAnimationFrame(() => {
            if (epoch === scrollEpoch && messagesContainer.value) {
              // 再次强制重绘以确保所有内容可见
              void messagesContainer.value.offsetHeight
            }
          })
        })
      })
    })
    return
  }

  if (scrollTimeout) clearTimeout(scrollTimeout)
  pendingScroll = { key, top: scrollTop }
  scrollTimeout = setTimeout(flushScrollPosition, 300)
}

// 恢复滚动位置
function restoreScrollPosition() {
  const epoch = scrollEpoch
  const key = scrollKey.value
  nextTick(() => {
    if (epoch !== scrollEpoch || key !== scrollKey.value || chatStore.isLoading) return
    const container = messagesContainer.value
    if (container && key) {
      // 进入后台仍在回复的会话时，直接显示最新内容，不沿用离开前的位置。
      container.scrollTop = chatStore.isSessionStreaming(chatStore.currentSessionId)
        ? container.scrollHeight
        : chatStore.getScrollPosition(key) ?? (props.messages.length > 1 ? container.scrollHeight : 0)
    }
    isRestoringScroll = false
  })
}

// 发送时同时追加用户消息和空的回复；恢复历史、切换会话时不置顶。
watch(() => props.messages.length, (newLen, oldLen) => {
  if (isRestoringScroll || chatStore.isLoading) return
  const user = props.messages[newLen - 2]
  const reply = props.messages[newLen - 1]
  if (turnId.value && user?.id !== turnId.value) turnId.value = ''
  if (!props.isLoadingMore && newLen === oldLen + 2 &&
      user?.role === 'user' && reply?.role === 'assistant' && !reply.content) {
    turnId.value = user.id
    return
  }
  if (newLen > oldLen) {
    // 加载更多历史消息时不自动滚底（由 handleLoadMore 负责保持位置）
    if (props.isLoadingMore) return

    // 只有用户已经在底部附近时才自动滚到底部
    if (messagesContainer.value) {
      const { scrollTop, scrollHeight, clientHeight } = messagesContainer.value
      if (scrollTop + clientHeight >= scrollHeight - 50) {
        scrollToBottom()
      }
    }
  }
})

// 监听 streamingContent 变化，流式输出时保持在底部
watch(() => chatStore.streamingContent, () => {
  if (turnId.value || isRestoringScroll) return
  if (chatStore.isStreaming && messagesContainer.value) {
    const { scrollTop, scrollHeight, clientHeight } = messagesContainer.value
    // 如果已经接近底部，就自动滚动到底部
    if (scrollTop + clientHeight >= scrollHeight - 20) {
      scrollToBottom()
    }
  }
})

// 监听 isStreaming 变化，流式输出结束时强制重绘确保内容完整显示
watch(() => chatStore.isStreaming, (isStreaming, wasStreaming) => {
  if (turnId.value || isRestoringScroll) return
  if (!isStreaming && wasStreaming && messagesContainer.value) {
    const epoch = scrollEpoch
    requestAnimationFrame(() => {
      const container = messagesContainer.value
      if (epoch !== scrollEpoch || !container) return
      
      // 强制触发重绘
      container.style.display = 'none'
      void container.offsetHeight
      container.style.display = ''
      
      // 只有当用户已经在底部附近时才滚动到底部
      // 这样当自动触发建议回复时，如果用户正在查看历史消息，不会被强制滚动
      requestAnimationFrame(() => {
        if (epoch === scrollEpoch && messagesContainer.value) {
          const { scrollTop, scrollHeight, clientHeight } = messagesContainer.value
          if (scrollTop + clientHeight >= scrollHeight - 50) {
            messagesContainer.value.scrollTo({
              top: messagesContainer.value.scrollHeight,
              behavior: 'smooth'
            })
          }
        }
      })
    })
  }
})

onMounted(() => {
  const container = messagesContainer.value
  if (container) {
    container.addEventListener('scroll', handleScroll, { passive: true })
    let previousHeight = container.clientHeight
    viewportObserver = new ResizeObserver(() => {
      const { clientHeight, scrollHeight, scrollTop } = container
      const oldHeight = previousHeight
      previousHeight = clientHeight
      if (turnId.value) {
        layoutTurn()
        return
      }
      // 用缩小前的高度判断是否贴底。视口扩大时浏览器会自动限制 scrollTop。
      if (!clientHeight || clientHeight >= oldHeight || props.isLoadingMore || chatStore.isLoading) return
      if (scrollHeight - scrollTop - oldHeight <= 20) {
        container.scrollTop = scrollHeight - clientHeight
      }
    })
    viewportObserver.observe(container)
    if (messageList.value) viewportObserver.observe(messageList.value)
  }
  // 如果角色已加载且不在加载中，立即恢复滚动位置
  // （正常流程由 isLoading watcher 处理，此处处理组件重建等边界情况）
  if (chatStore.currentCharacter && !chatStore.isLoading && props.messages.length > 0) {
    isRestoringScroll = true
    restoreScrollPosition()
  }
  // 初始时显示按钮，3秒后隐藏
  hideButtonsTimeout = setTimeout(() => {
    isButtonsVisible.value = false
  }, 3000)
})

onUnmounted(() => {
  viewportObserver?.disconnect()
  if (messagesContainer.value) {
    messagesContainer.value.removeEventListener('scroll', handleScroll)
  }
  scrollEpoch++
  flushScrollPosition()
  if (hideButtonsTimeout) {
    clearTimeout(hideButtonsTimeout)
  }
})

// 加载更多消息后保持滚动位置（避免跳动）
function preserveScrollOnLoadMore() {
  if (!messagesContainer.value) return
  const epoch = scrollEpoch
  const previousScrollHeight = messagesContainer.value.scrollHeight
  nextTick(() => {
    if (epoch === scrollEpoch && messagesContainer.value) {
      const newScrollHeight = messagesContainer.value.scrollHeight
      messagesContainer.value.scrollTop = newScrollHeight - previousScrollHeight
    }
  })
}

let searchHighlightTimer: ReturnType<typeof setTimeout> | null = null
let searchHighlightElement: HTMLElement | null = null

async function scrollToMessage(messageId: string): Promise<boolean> {
  await nextTick()
  const container = messagesContainer.value
  const list = messageList.value
  if (!container || !list) return false
  const target = Array.from(list.querySelectorAll<HTMLElement>('[data-message-id]'))
    .find(element => element.dataset.messageId === messageId)
  if (!target) return false

  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  const containerRect = container.getBoundingClientRect()
  const targetRect = target.getBoundingClientRect()
  const targetTop = container.scrollTop + (targetRect.top - containerRect.top) - Math.max(80, container.clientHeight * 0.26)
  container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' })

  if (searchHighlightTimer) clearTimeout(searchHighlightTimer)
  if (searchHighlightElement) {
    searchHighlightElement.style.backgroundColor = ''
    searchHighlightElement.style.boxShadow = ''
    searchHighlightElement.style.borderRadius = ''
  }
  searchHighlightElement = target
  target.style.transition = 'background-color 320ms ease, box-shadow 320ms ease'
  target.style.backgroundColor = 'rgba(196,154,108,0.20)'
  target.style.boxShadow = '0 0 0 3px rgba(196,154,108,0.30)'
  target.style.borderRadius = '16px'
  searchHighlightTimer = setTimeout(() => {
    if (searchHighlightElement === target) {
      target.style.backgroundColor = ''
      target.style.boxShadow = ''
      target.style.borderRadius = ''
      searchHighlightElement = null
    }
    searchHighlightTimer = null
  }, 2400)
  return true
}

defineExpose({
  messagesContainer,
  scrollToBottom,
  preserveScrollOnLoadMore,
  scrollToMessage
})
</script>

<style scoped>
.suggestions-panel-enter-active,
.suggestions-panel-leave-active {
  max-height: 420px;
  opacity: 1;
  transform: translateY(0);
  transition: max-height 260ms ease, opacity 220ms ease, transform 260ms ease, margin-top 260ms ease, padding-top 260ms ease, padding-bottom 260ms ease, border-width 260ms ease;
}

.suggestions-panel-enter-from,
.suggestions-panel-leave-to {
  max-height: 0;
  opacity: 0;
  transform: translateY(8px);
  margin-top: 0;
  padding-top: 0;
  padding-bottom: 0;
  border-width: 0;
}

.suggestions-content-enter-active,
.suggestions-content-leave-active {
  max-height: 280px;
  opacity: 1;
  transform: translateY(0);
  transition: max-height 220ms ease, opacity 180ms ease, transform 220ms ease;
  overflow: hidden;
}

.suggestions-content-enter-from,
.suggestions-content-leave-to {
  max-height: 0;
  opacity: 0;
  transform: translateY(6px);
}

.scroll-buttons-enter-active,
.scroll-buttons-leave-active {
  opacity: 1;
  transform: translateY(-50%) translateX(0);
  transition: opacity 300ms ease, transform 300ms ease;
}

.scroll-buttons-enter-from,
.scroll-buttons-leave-to {
  opacity: 0;
  transform: translateY(-50%) translateX(20px);
}
</style>
