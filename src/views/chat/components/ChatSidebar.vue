<template>
  <div
    class="fixed lg:relative w-72 chat-sidebar border-r border-theme-border flex flex-col z-30 transition-all duration-300 shadow-2xl"
    style="height: var(--app-height, 100vh); height: calc(var(--vh, 1vh) * 100);"
    :class="modelValue ? 'translate-x-0' : '-translate-x-full lg:-translate-x-full lg:w-0 lg:overflow-hidden'"
  >
    <div class="border-b border-theme-border bg-gradient-to-r from-[var(--theme-gradient-start)]/10 to-[var(--theme-gradient-end)]/10 flex-shrink-0" style="padding-top: var(--safe-area-inset-top);">
      <div class="px-2 sm:px-4 h-14 flex items-center justify-between">
        <button type="button" aria-label="关于" class="p-2 rounded-xl text-theme-text-secondary" @click="$emit('openAbout')">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
            <circle cx="12" cy="12" r="9"/><path stroke-linecap="round" d="M12 11v5m0-9v.2"/>
          </svg>
        </button>
        <div class="flex items-center gap-1 sm:gap-2">
          <LanguageSelector />
          <button type="button" @click="handleToggleColorMode" class="p-2 rounded-xl hover:bg-[var(--theme-primary)]/10 transition-all text-theme-text-accent">
            <span class="sr-only dark:hidden">{{ t('sidebar.colorMode.dark') }}</span>
            <span class="sr-only hidden dark:block">{{ t('sidebar.colorMode.light') }}</span>
            <svg class="hidden dark:block w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/>
            </svg>
            <svg class="dark:hidden w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/>
            </svg>
          </button>
          <button @click="$emit('update:modelValue', false)" class="hidden lg:flex p-1.5 sm:p-2 text-theme-text-secondary hover:bg-[var(--theme-primary)]/10 rounded-full transition-all" :title="t('sidebar.collapse')">
            <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"></path>
            </svg>
          </button>
          <button @click="$emit('update:modelValue', false)" class="lg:hidden p-1.5 sm:p-2 text-theme-text-secondary hover:bg-[var(--theme-primary)]/10 rounded-full transition-all" :title="t('sidebar.close')">
            <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
      </div>
    </div>

    <div class="flex-1 overflow-y-auto p-3 overscroll-contain" data-scrollable="true" style="-webkit-overflow-scrolling: touch;">
      <div>
        <div class="flex items-center justify-between px-1 mb-3 min-w-0 w-full overflow-x-auto scrollbar-hide">
          <div class="flex items-center gap-2">
            <button 
              @click="router.push('/friends')" 
              :disabled="userStore.isLoadingFriends"
              class="text-xs font-semibold text-theme-text-secondary uppercase tracking-wider hover:text-theme-text-accent transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-1"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              角色列表
            </button>
            <div v-if="userStore.isLoadingFriends" class="w-3 h-3">
              <div class="w-3 h-3 border-2 border-[var(--theme-primary)] border-t-transparent rounded-full animate-spin"></div>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <button type="button" class="min-h-11 text-xs font-medium text-theme-text-accent hover:text-[var(--theme-primary-dark)] flex items-center gap-1 px-2 py-1 rounded-lg active:bg-[var(--theme-card-hover)]" @click="openFilePicker">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              {{ t('sidebar.import') }}
            </button>
            <button type="button" class="min-h-11 px-1 text-xs font-medium text-theme-text-accent" :aria-expanded="pasteOpen" @click="pasteOpen = !pasteOpen">粘贴</button>
            <button
              @click="$emit('openCreateCharacter')"
              class="text-xs font-medium text-theme-text-accent hover:text-[var(--theme-primary-dark)] flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--theme-primary)]/10 transition-all"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
              </svg>
              {{ t('sidebar.create') }}
            </button>
            <button
              v-if="showAuthEntry"
              @click="$emit('openFriendSelector')"
              class="text-xs font-medium text-theme-text-accent hover:text-[var(--theme-primary-dark)] flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--theme-primary)]/10 transition-all"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
              </svg>
              {{ t('sidebar.add') }}
            </button>
          </div>
        </div>
        
        <div ref="filePanel" hidden class="mb-3 p-3 rounded-xl chat-card text-sm text-theme-text-primary">
          <div class="flex items-center justify-between">
            <span>导入 JSON / PNG 角色卡</span>
            <button type="button" class="p-2 text-theme-text-accent" @click="closeFilePicker">关闭</button>
          </div>
          <input ref="fileInput" type="file" :multiple="!singleFilePicker" aria-label="选择角色卡文件"
            class="block w-full py-2 file:mr-2 file:rounded-lg file:border-0 file:px-3 file:py-2 file:bg-[var(--theme-primary)] file:text-white"
            @cancel="closeFilePicker" @change="handleImportUserCharacter" />
          <p class="text-xs text-theme-text-secondary">如果没有弹出文件管理器，请点上方“选择文件”。</p>
        </div>
        <div v-if="pasteOpen" class="mb-2 px-2 text-xs text-theme-text-secondary">
          <textarea v-model="cardText" aria-label="角色卡 JSON" placeholder="长按粘贴角色卡 JSON" rows="4" class="w-full p-2 rounded-xl chat-input-field text-base"></textarea>
          <div class="flex">
            <button type="button" class="flex-1 p-3" @click="closePaste">取消</button>
            <button type="button" class="flex-1 p-3 text-theme-text-accent disabled:opacity-50" :disabled="!cardText.trim()" @click="importPastedCard">确认导入</button>
          </div>
        </div>
        <draggable
          v-if="friendCharacters.length > 0"
          v-model="localFriendCharacters"
          item-key="id"
          class="space-y-2"
          ghost-class="sortable-ghost"
          drag-class="sortable-drag"
          handle=".drag-handle"
          @end="handleDragEnd"
        >
          <template #item="{ element: character, index }">
            <div
              class="p-3 rounded-xl cursor-pointer transition-all duration-200 relative"
              :class="chatStore.currentCharacter?.role_play?.id === character.role_play?.id 
                ? 'bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] shadow-lg shadow-[var(--theme-primary)]/25 scale-[1.02] active' 
                : 'character-item hover:shadow-md hover:scale-[1.01]'"
              @click="selectCharacter(character)"
            >
              <div class="flex items-center gap-3">
                <div class="relative flex-shrink-0 drag-handle cursor-grab active:cursor-grabbing">
                  <AvatarImage
                    :src="getCharacterAvatar(character)"
                    :name="getCharacterName(character)"
                    size="md"
                    rounded="lg"
                    :gradient="character.isUserCreated ? 'primary' : 'secondary'"
                    class="shadow-lg"
                  />
                  <span
                      v-if="chatStore.isCharacterStreaming(character.role_play?.id || character.id)"
                      class="absolute -bottom-1 -right-1 w-4 h-4 bg-gradient-to-r from-[var(--theme-success-light)] to-[var(--theme-success)] rounded-full border-2 border-[var(--theme-card-bg)] animate-ping"
                    ></span>
                    <span
                      v-if="chatStore.isCharacterStreaming(character.role_play?.id || character.id)"
                      class="absolute -bottom-1 -right-1 w-4 h-4 bg-gradient-to-r from-[var(--theme-success-light)] to-[var(--theme-success)] rounded-full border-2 border-[var(--theme-card-bg)] animate-pulse"
                    ></span>
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-1.5">
                    <div :class="['font-semibold truncate', chatStore.currentCharacter?.role_play?.id === character.role_play?.id ? 'text-white' : 'text-theme-text-primary']">{{ getCharacterName(character) }}</div>
                    <svg v-if="getFriendMeta(character)?.addType === 'add'" :class="['w-3.5 h-3.5 flex-shrink-0', chatStore.currentCharacter?.role_play?.id === character.role_play?.id ? 'text-white/80' : 'text-[var(--theme-primary)]']" fill="currentColor" viewBox="0 0 20 20" title="来自分享"><path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z"/></svg>
                    <svg v-else-if="getFriendMeta(character)?.shared" :class="['w-3.5 h-3.5 flex-shrink-0', chatStore.currentCharacter?.role_play?.id === character.role_play?.id ? 'text-white/80' : 'text-[var(--theme-primary)]']" fill="none" stroke="currentColor" viewBox="0 0 24 24" title="已分享"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>
                  </div>
                  <div :class="['text-xs truncate', chatStore.currentCharacter?.role_play?.id === character.role_play?.id ? 'text-white/80' : 'text-theme-text-secondary']">
                    <template v-if="chatStore.isCharacterStreaming(character.role_play?.id || character.id)">
                      <span class="text-[var(--theme-success-light)]">{{ t('chat.replying') }}</span>
                    </template>
                    <template v-else>{{ getCharacterDescription(character) || t('chat.noDescription') }}</template>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </draggable>
        
        <div v-else-if="!userStore.defaultsPending && !userStore.defaultsFailed" class="px-2 mb-3">
          <div class="text-center py-6 text-sm text-theme-text-secondary chat-card rounded-xl border border-dashed border-theme-border p-4">
            <svg class="w-8 h-8 mx-auto mb-2 text-theme-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
            </svg>
            暂无角色，点击上方导入按钮添加
          </div>
        </div>
        <p v-if="userStore.defaultsPending" class="p-3 text-xs text-theme-text-secondary" role="status">正在后台加载默认角色…</p>
        <button v-else-if="userStore.defaultsFailed" type="button" class="w-full py-3 text-sm text-theme-text-accent" @click="userStore.loadDefaults()">
          默认角色未下载完成，点击重试
        </button>

        <!-- 当前角色下的多对话列表 -->
        <div v-if="chatStore.currentCharacter" class="mt-4 pt-3 border-t border-theme-border">
          <div class="flex items-center justify-between px-1 mb-2">
            <span class="text-xs font-semibold text-theme-text-secondary uppercase tracking-wider">
              {{ t('chat.sessions.title') }} ({{ chatStore.sessions.length }})
            </span>
            <button
              type="button"
              class="flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium text-theme-text-accent transition-colors hover:bg-[var(--theme-primary)]/10 disabled:opacity-50"
              :disabled="chatStore.isStreaming"
              :title="t('chat.sessions.newSession')"
              @click="$emit('newChatSession')"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
              </svg>
              {{ t('chat.sessions.newSession') }}
            </button>
          </div>

          <div class="space-y-1">
            <div
              v-for="session in sidebarSessions"
              :key="session.id"
              class="group flex items-center gap-2 rounded-lg px-2 py-1.5 cursor-pointer transition-all"
              :class="session.id === chatStore.currentSessionId
                ? 'bg-[var(--theme-primary)]/10 border border-[var(--theme-primary)]/40'
                : 'hover:bg-[var(--theme-card-hover)] border border-transparent'"
              @click="handleSwitchSession(session.id)"
            >
              <svg class="w-3.5 h-3.5 flex-shrink-0" :class="session.id === chatStore.currentSessionId ? 'text-[var(--theme-primary)]' : 'text-theme-text-secondary'" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-medium" :class="session.id === chatStore.currentSessionId ? 'text-theme-text-primary' : 'text-theme-text-secondary'">
                  {{ session.title || t('chat.sessions.untitled') }}
                </div>
                <div class="truncate text-[10px] text-theme-text-secondary">
                  {{ t('chat.sessions.messagesCount', { count: session.messageCount || 0 }) }}
                </div>
              </div>
              <button
                type="button"
                class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-theme-text-secondary opacity-0 transition-all hover:bg-[var(--theme-secondary)]/10 hover:text-[var(--theme-secondary)] group-hover:opacity-100"
                :title="t('chat.sessions.duplicate')"
                @click.stop="$emit('duplicateChatSession', session.id)"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V5a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-2M5 8h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    
    <div class="border-t border-theme-border flex-shrink-0 text-center px-2 py-1 text-xs text-theme-text-secondary" role="status">
      <button v-if="offlineState === 'failed'" type="button" class="py-2 text-theme-text-accent" @click="prepareOffline(true)">离线缓存未完成，点击重试</button>
      <template v-else-if="offlineState === 'ready'">
        <span>聊天页可离线打开 · </span>
        <button type="button" class="py-2 text-theme-text-accent" :disabled="checking" @click="prepareOffline(true)">
          {{ checking ? '检查中…' : checkResult || '检查更新' }}
        </button>
      </template>
      <button v-else-if="offlineState === 'update'" type="button" class="py-2 font-semibold text-theme-text-accent" @click="$emit('applyUpdate')">新版已就绪 · 立即更新</button>
      <span v-else-if="offlineState === 'applying'">正在切换版本…</span>
      <span v-else-if="offlineState === 'unsupported'">当前环境不支持离线缓存</span>
      <span v-else>正在准备离线聊天页面…</span>
    </div>
    
    <div v-if="userStore.user" class="p-3 bg-gradient-to-r from-[var(--theme-gradient-start)]/10 to-[var(--theme-gradient-end)]/10 flex-shrink-0" style="padding-bottom: calc(var(--safe-area-inset-bottom, 0px) + 0.75rem);">
      <div class="flex items-center gap-3">
        <div class="relative">
          <img
            :src="userStore.user.avatarUrl"
            :alt="userStore.user.name"
            class="w-12 h-12 rounded-full bg-gradient-to-br from-[var(--theme-primary)] to-[var(--theme-secondary)] shadow-lg cursor-pointer hover:ring-2 hover:ring-[var(--theme-primary)] hover:ring-offset-2 transition-all duration-300 hover:scale-105"
            @click="$emit('openUserSettings')"
          />
          <div class="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-[var(--theme-success)] rounded-full border-2 border-[var(--theme-card-bg)]"></div>
        </div>
        <div class="flex-1 min-w-0 cursor-pointer" @click="$emit('openUserSettings')">
          <div class="font-semibold text-theme-text-primary truncate hover:text-theme-text-accent transition-colors">
            {{ chatStore.userName || userStore.user.name }}
          </div>
          <div class="text-xs text-theme-text-secondary">
            {{ userStore.user.name }}
          </div>
        </div>
        <button
          @click="handleLogout"
          class="p-2 text-theme-text-secondary hover:text-[var(--theme-danger)] hover:bg-[var(--theme-danger-bg)] rounded-xl transition-all duration-200"
          :title="t('auth.logout')"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path>
          </svg>
        </button>
        <button
          @click="$emit('openUserDataSettings')"
          class="p-2 text-theme-text-secondary hover:text-[var(--theme-primary)] hover:bg-[var(--theme-primary)]/10 rounded-xl transition-all duration-200"
          :title="t('settings.title')"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
          </svg>
        </button>
      </div>
    </div>
    
    <div v-else class="p-3 bg-gradient-to-r from-[var(--theme-gradient-start)]/10 to-[var(--theme-gradient-end)]/10 flex-shrink-0" style="padding-bottom: calc(var(--safe-area-inset-bottom, 0px) + 0.75rem);">
      <div class="flex items-center gap-3">
        <div class="relative">
          <div class="w-12 h-12 rounded-full bg-gradient-to-br from-[var(--theme-secondary)] to-[var(--theme-accent)] shadow-lg flex items-center justify-center">
            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
        </div>
        <div class="flex-1 min-w-0 cursor-pointer" @click="$emit('openUserSettings')">
          <div class="font-semibold text-theme-text-primary truncate">
            <template v-if="chatStore.userName">
              {{ chatStore.userName }}
            </template>
            <template v-else>
              <span class="text-theme-text-accent">{{ t('user.editName') }}</span>
            </template>
          </div>
          <div class="text-xs text-theme-text-secondary">
            {{ backendEnabled ? '未登录' : '本地模式' }}
          </div>
        </div>
        <button
          v-if="showAuthEntry"
          @click="userStore.requireLogin()"
          class="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] hover:from-[var(--theme-primary-dark)] hover:to-[var(--theme-secondary-dark)] rounded-xl shadow-lg hover:shadow-xl transition-all duration-200"
        >
          {{ t('auth.login') }}
        </button>
        <button
          @click="$emit('openUserDataSettings')"
          class="p-2 text-theme-text-secondary hover:text-[var(--theme-primary)] hover:bg-[var(--theme-primary)]/10 rounded-xl transition-all duration-200"
          :title="t('settings.title')"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { watch, ref, onMounted, onUnmounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useChatStore } from '@/stores/chat'
import { useUserStore } from '@/stores/user'
import { offlineState, prepareOffline, checking, checkResult } from '@/offline'
import type { Character } from '@/types'
import { getAvatarUrl, preloadAvatars, getCharacterDisplayName, getCharacterDisplayDescription, useAvatar } from '@/composables/useAvatar'
import { clearCharacterAvatarCache, getFriendAvatar, getFriendMetaList, reorderLocalFriendsByIds } from '@/utils/localFriendStorage'
import { eventBus } from '@/utils/eventBus'
import { config } from '@/utils/config'
import AvatarImage from '@/components/AvatarImage.vue'
import { isDarkMode, setColorMode } from '@/utils/theme'
import { useDialog } from '@/composables/useDialog'
import { useI18n } from '@/composables/useI18n'
import draggable from 'vuedraggable'
import LanguageSelector from '@/components/LanguageSelector.vue'

const { showConfirm } = useDialog()
const { t } = useI18n()

const props = defineProps<{
  modelValue: boolean
  friendCharacters: any[]
  avatarUpdateTrigger?: string
}>()

const router = useRouter()

const emit = defineEmits<{
  (e: 'applyUpdate'): void
  (e: 'update:modelValue', value: boolean): void
  (e: 'openCreateCharacter'): void
  (e: 'openFriendSelector'): void
  (e: 'openUserSettings'): void
  (e: 'openUserDataSettings'): void
  (e: 'editCharacter', character: Character): void
  (e: 'selectCharacter', character: any): void
  (e: 'importCharacter', files: File[], onSuccess?: () => void): void
  (e: 'openAbout'): void
  (e: 'friendCharactersUpdated', characters: any[]): void
  (e: 'newChatSession'): void
  (e: 'switchChatSession', sessionId: string): void
  (e: 'duplicateChatSession', sessionId: string): void
}>()

const chatStore = useChatStore()
const userStore = useUserStore()
const avatarMap = ref(new Map<string, string>())
const showAuthEntry = config.showAuthEntry
const backendEnabled = config.backendEnabled
const localFriendCharacters = ref<any[]>([])

const sidebarSessions = computed(() =>
  [...chatStore.sessions].sort((a, b) => b.updatedAt - a.updatedAt)
)

function handleSwitchSession(sessionId: string) {
  if (sessionId === chatStore.currentSessionId) return
  emit('switchChatSession', sessionId)
  if (window.innerWidth < 1024) {
    emit('update:modelValue', false)
  }
}

function handleToggleColorMode() {
  setColorMode(isDarkMode() ? 'light' : 'dark')
}

async function loadAvatarForCharacter(character: any) {
  const key = character.role_play?.id || character.id
  if (!key) return
  
  if (character.role_play?.id) {
    try {
      const url = await getFriendAvatar(character)
      if (url) {
        avatarMap.value.set(key, url)
      }
    } catch (e) {
      console.error('Failed to load avatar:', e)
    }
  } else if (character.avatar) {
    avatarMap.value.set(key, character.avatar)
  }
}

watch(() => props.friendCharacters, (friends) => {
  if (friends && friends.length > 0) {
    localFriendCharacters.value = [...friends]
    for (const friend of friends) {
      loadAvatarForCharacter(friend)
    }
  } else {
    localFriendCharacters.value = []
  }
}, { immediate: true })

watch(() => props.avatarUpdateTrigger, (characterId) => {
  if (characterId) {
    clearCharacterAvatarCache(characterId)
    avatarMap.value.delete(characterId)
    const character = props.friendCharacters.find(c => 
      c.role_play?.id === characterId || c.id === characterId
    )
    if (character) {
      loadAvatarForCharacter(character)
    }
  }
})

function getCharacterAvatar(character: any): string | undefined {
  if (character.thumbnailUrl) {
    return character.thumbnailUrl
  }
  const key = character.role_play?.id || character.id
  if (key && avatarMap.value.has(key)) {
    return avatarMap.value.get(key)
  }
  return character.avatar
}

function getCharacterName(character: any): string {
  return getCharacterDisplayName(character)
}

function getCharacterDescription(character: any): string {
  return getCharacterDisplayDescription(character)
}

function getFriendMeta(character: any) {
  const charId = character.role_play?.id || character.id
  if (!charId) return null
  const metaList = getFriendMetaList()
  return metaList.find(m => m.id === charId)
}

function selectCharacter(character: any) {
  emit('selectCharacter', character)
  // 只在移动端自动关闭侧边栏，桌面端保持打开状态
  if (window.innerWidth < 1024) {
    emit('update:modelValue', false)
  }
}

async function handleDragEnd() {
  // 保存排序
  const orderedIds = localFriendCharacters.value.map(c => c.role_play?.id || c.id).filter(Boolean) as string[]
  await reorderLocalFriendsByIds(orderedIds)
  emit('friendCharactersUpdated', localFriendCharacters.value)
}

async function handleLogout() {
  const confirmed = await showConfirm('确定要退出登录吗？')
  if (confirmed) {
    userStore.logout()
  }
}

function handleUserLogout() {
  // store 已经处理了状态清除，这里确保 UI 同步
}

onMounted(() => {
  eventBus.on('user-logout', handleUserLogout)
  window.addEventListener('online', retryDefaults)
})

function retryDefaults() {
  if (userStore.defaultsFailed) void userStore.loadDefaults()
}

onUnmounted(() => {
  eventBus.off('user-logout', handleUserLogout)
  window.removeEventListener('online', retryDefaults)
})

// 安卓使用单选。保留可见的原生控件，兼容忽略脚本调用的桌面浏览器。
const singleFilePicker = /Android|MiuiBrowser/i.test(navigator.userAgent)
const filePanel = ref<HTMLElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const pasteOpen = ref(false)
const cardText = ref('')

function openFilePicker() {
  const input = fileInput.value
  if (!input || !filePanel.value) return
  pasteOpen.value = false
  // 必须在本次点击内同步显示并调用，不能等待 nextTick 丢失用户手势。
  filePanel.value.hidden = false
  if (typeof input.showPicker === 'function') {
    try {
      input.showPicker()
      return
    } catch {
      // 部分 WebView 暴露了 showPicker 但不支持调用。
    }
  }
  input.click()
}

function closeFilePicker() {
  if (filePanel.value) filePanel.value.hidden = true
}

function closePaste() {
  pasteOpen.value = false
  cardText.value = ''
}

function importPastedCard() {
  emit('importCharacter', [new File([cardText.value.trim()], 'character.json', { type: 'application/json' })], closePaste)
}

function handleImportUserCharacter(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  if (files.length) emit('importCharacter', files, closeFilePicker)
}
</script>

<style scoped>
.sortable-ghost {
  opacity: 0.5;
  transform: scale(0.95);
}

.sortable-drag {
  transform: scale(1.05);
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
}
</style>
