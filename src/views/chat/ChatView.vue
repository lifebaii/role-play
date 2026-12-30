<template>
  <div class="chat-container flex bg-[var(--theme-bg-start)]">
    <div
      v-if="backgroundImageUrl"
      class="chat-background-image"
      :style="{ backgroundImage: `url(${backgroundImageUrl})` }"
    ></div>
    <div
      v-if="backgroundImageUrl"
      class="chat-background-overlay"
    ></div>

    <div
      class="fixed inset-0 bg-black/40 backdrop-blur-sm z-20 lg:hidden"
      :class="sidebarOpen ? 'block' : 'hidden'"
      @click="sidebarOpen = false"
    ></div>

    <ChatSidebar
      v-model="sidebarOpen"
      @apply-update="requestUpdate"
      :friend-characters="friendCharacters"
      :avatar-update-trigger="avatarUpdateTrigger"
      @open-create-character="openCreateCharacterModal"
      @open-friend-selector="handleOpenFriendSelector"
      @open-user-settings="handleOpenUserSettings"
      @open-user-data-settings="showUserDataSettings = true"
      @edit-character="handleEditUserCharacterWithErrorHandling"
      @select-character="selectCharacter"
      @import-character="onImportCharacter"
      @open-about="showAbout = true"
      @friend-characters-updated="handleFriendCharactersUpdated"
      @new-chat-session="handleCreateSession"
      @switch-chat-session="handleSwitchSession"
      @duplicate-chat-session="handleDuplicateSession"
    />

    <div class="flex-1 flex flex-col min-w-0 relative overflow-hidden" style="height: 100%">
      <div v-if="offlineState === 'update' && !sidebarOpen && !showMenuDropdown && !updateDismissed"
        class="absolute z-30 self-center chat-card rounded-full flex items-center text-sm shadow-md"
        style="top: calc(4rem + env(safe-area-inset-top, 0px))">
        <button class="pl-4 pr-2 py-3 text-theme-text-accent" @click="requestUpdate">新版已就绪 · 立即更新</button>
        <button class="pl-2 pr-4 py-3 text-theme-text-secondary" @click="updateDismissed = true">稍后</button>
      </div>
      <div v-if="restoringChat || chatStore.isLoading" class="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
        <div class="flex flex-col items-center gap-3 bg-[var(--theme-card-bg)] p-8 rounded-2xl shadow-xl border border-theme-border">
          <div class="w-12 h-12 border-4 border-[var(--theme-primary)] border-t-transparent rounded-full animate-spin shadow-lg shadow-[var(--theme-primary)]/30"></div>
          <span class="text-theme-text-secondary font-medium">{{ t('common.loading') }}</span>
        </div>
      </div>

      <div v-if="!chatStore.currentCharacter" v-show="!restoringChat && !chatStore.isLoading" class="flex-1 flex items-center justify-center">
        <div class="text-center px-4">
          <p class="text-theme-text-secondary mb-6">{{ t('chat.selectCharacter') }}</p>
          <button
            @click="sidebarOpen = !sidebarOpen"
            class="px-6 py-2.5 bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] hover:from-[var(--theme-primary-dark)] hover:to-[var(--theme-secondary-dark)] text-white rounded-xl font-semibold shadow-lg shadow-[var(--theme-primary)]/25 hover:shadow-xl hover:shadow-[var(--theme-primary)]/30 transition-all duration-200 transform hover:-translate-y-0.5"
          >
            {{ sidebarOpen ? t('chat.hideCharacters') : t('chat.viewCharacters') }}
          </button>
        </div>
      </div>

      <template v-else>
        <div class="absolute top-0 left-0 right-0 z-20 overflow-hidden chat-header bg-white/10 dark:bg-black/10" style="padding-top: env(safe-area-inset-top, 0px);">
          <div class="h-14 px-2 sm:px-4 flex items-center justify-between">
            <div class="flex items-center gap-2 sm:gap-3 flex-shrink-0">
              <button
                @click="sidebarOpen = !sidebarOpen"
                class="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-theme-text-primary dark:text-gray-200 flex-shrink-0 rounded-xl transition-all bg-white/70 dark:bg-black/50 border border-white/30 dark:border-white/10 hover:bg-white/85 dark:hover:bg-black/70"
                style="backdrop-filter: blur(1px); -webkit-backdrop-filter: blur(1px);"
                :title="sidebarOpen ? t('sidebar.close') : t('sidebar.openSidebar')"
              >
                <svg v-if="sidebarOpen" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"></path>
                </svg>
                <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path>
                </svg>
              </button>
            </div>
            <div class="flex items-center gap-1 sm:gap-2 min-w-0 mx-1 sm:mx-2">
              <div class="flex flex-col items-center min-w-0 px-2 sm:px-3 py-1 rounded-2xl bg-white/70 dark:bg-black/50 border border-white/30 dark:border-white/10 cursor-pointer hover:bg-white/85 dark:hover:bg-black/70 transition-all" @click="openCharacterInfoFromCurrent" style="backdrop-filter: blur(1px); -webkit-backdrop-filter: blur(1px);">
                <div class="flex items-center gap-1 sm:gap-2 min-w-0 max-w-full">
                  <div v-if="chatStore.isUpdatingInBackground" class="w-4 h-4 flex-shrink-0">
                    <div class="w-4 h-4 border-2 border-[var(--theme-primary)] border-t-transparent rounded-full animate-spin"></div>
                  </div>
                  <span
                    class="text-base sm:text-lg font-semibold text-theme-text-primary dark:text-gray-200 truncate transition-colors"
                  >
                    {{ chatStore.currentCharacter?.name || t('chat.unknownCharacter') }}
                  </span>
                </div>
                <button
                  type="button"
                  class="flex max-w-full items-center gap-1 truncate text-[10px] sm:text-xs text-theme-text-secondary transition-colors hover:text-theme-text-accent"
                  :title="t('chat.sessions.manageSessions')"
                  @click.stop="showSessionModal = true"
                >
                  <svg class="h-3 w-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z" />
                  </svg>
                  <span class="truncate">
                    {{ chatStore.currentSession?.title || t('chat.sessions.defaultTitle') }}
                    <span v-if="chatStore.sessions.length > 1">· {{ chatStore.sessions.length }}</span>
                  </span>
                  <svg class="h-3 w-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              </div>
            </div>
            <div class="flex items-center gap-1 sm:gap-2 flex-shrink-0">
              <button
                type="button"
                :aria-label="t('chat.search.title')"
                :title="t('chat.search.title')"
                @click="openChatSearch"
                class="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-theme-text-primary dark:text-gray-200 rounded-xl flex-shrink-0 transition-all bg-white/70 dark:bg-black/50 border border-white/30 dark:border-white/10 hover:bg-white/85 dark:hover:bg-black/70"
                style="backdrop-filter: blur(1px); -webkit-backdrop-filter: blur(1px);"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="11" cy="11" r="7"/>
                  <path d="m20 20-3.5-3.5"/>
                </svg>
              </button>
              <button
                ref="menuButtonRef"
                :aria-expanded="showMenuDropdown"
                :aria-label="t('common.more')"
                @click="showMenuDropdown = !showMenuDropdown"
                class="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-theme-text-primary dark:text-gray-200 rounded-xl flex-shrink-0 transition-all bg-white/70 dark:bg-black/50 border border-white/30 dark:border-white/10 hover:bg-white/85 dark:hover:bg-black/70"
                style="backdrop-filter: blur(1px); -webkit-backdrop-filter: blur(1px);"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="1"/>
                  <circle cx="12" cy="5" r="1"/>
                  <circle cx="12" cy="19" r="1"/>
                </svg>
              </button>
            </div>
            </div>
        </div>

        <div
          v-if="showMenuDropdown"
          class="absolute right-2 sm:right-4 w-56 sm:w-60 menu-dropdown rounded-2xl shadow-xl shadow-[var(--theme-shadow)] border border-theme-border py-2 z-50"
          @click="showMenuDropdown = false"
        >
          <button
            role="switch"
            :aria-checked="showSuggestionButton"
            @click.stop="toggleSuggestionButton"
            class="w-full px-4 py-2.5 text-left text-sm menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div :class="showSuggestionButton
              ? 'w-7 h-7 rounded-lg bg-gradient-to-r from-[var(--theme-success)] to-[var(--theme-success-light)] flex items-center justify-center text-white shadow-lg shadow-[var(--theme-success)]/25' 
              : 'w-7 h-7 rounded-lg bg-[var(--theme-card-hover)] flex items-center justify-center text-theme-text-secondary'">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
              </svg>
            </div>
            <span :class="showSuggestionButton ? 'text-theme-text-primary' : 'text-theme-text-secondary'">
              {{ t('chat.suggestions') }}
            </span>
            <div class="ml-auto flex items-center">
              <div class="w-10 h-5 rounded-full relative" :class="showSuggestionButton ? 'bg-[var(--theme-success)]' : 'bg-[var(--theme-card-hover)]'">
                <div class="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full shadow-md transition-transform" :class="{ 'translate-x-5': showSuggestionButton }"></div>
              </div>
            </div>
          </button>
          <button
            role="switch"
            :aria-checked="showQuickSwitchButton"
            :title="t('chat.quickSwitchButtonHint')"
            @click.stop="toggleQuickSwitchButton"
            class="w-full px-4 py-2.5 text-left text-sm menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div :class="showQuickSwitchButton
              ? 'w-7 h-7 rounded-lg bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] flex items-center justify-center text-white shadow-lg shadow-[var(--theme-primary)]/25'
              : 'w-7 h-7 rounded-lg bg-[var(--theme-card-hover)] flex items-center justify-center text-theme-text-secondary'">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 7h13l-3-3m3 3-3 3M20 17H7l3-3m-3 3 3 3" />
              </svg>
            </div>
            <span :class="showQuickSwitchButton ? 'text-theme-text-primary' : 'text-theme-text-secondary'">
              {{ t('chat.quickSwitchButton') }}
            </span>
            <div class="ml-auto flex items-center">
              <div class="w-10 h-5 rounded-full relative" :class="showQuickSwitchButton ? 'bg-[var(--theme-success)]' : 'bg-[var(--theme-card-hover)]'">
                <div class="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full shadow-md transition-transform" :class="{ 'translate-x-5': showQuickSwitchButton }"></div>
              </div>
            </div>
          </button>
          <button
            role="switch"
            :aria-checked="autoSwitchAfterSend"
            :title="t('chat.autoSwitchAfterSendHint')"
            @click.stop="toggleAutoSwitchAfterSend"
            class="w-full px-4 py-2.5 text-left text-sm menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div :class="autoSwitchAfterSend
              ? 'w-7 h-7 rounded-lg bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] flex items-center justify-center text-white shadow-lg shadow-[var(--theme-primary)]/25'
              : 'w-7 h-7 rounded-lg bg-[var(--theme-card-hover)] flex items-center justify-center text-theme-text-secondary'">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 7h13l-3-3m3 3-3 3M20 17H7l3-3m-3 3 3 3" />
              </svg>
            </div>
            <span :class="autoSwitchAfterSend ? 'text-theme-text-primary' : 'text-theme-text-secondary'">
              {{ t('chat.autoSwitchAfterSend') }}
            </span>
            <div class="ml-auto flex items-center">
              <div class="w-10 h-5 rounded-full relative" :class="autoSwitchAfterSend ? 'bg-[var(--theme-success)]' : 'bg-[var(--theme-card-hover)]'">
                <div class="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full shadow-md transition-transform" :class="{ 'translate-x-5': autoSwitchAfterSend }"></div>
              </div>
            </div>
          </button>
          <button
            v-if="chatStore.currentCharacter"
            @click.stop="openCharacterInfoFromCurrent(); showMenuDropdown = false"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-primary)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7m-1.586-9.586a2 2 0 112.828 2.828L11.828 13.657 8 14l.343-3.828 8.071-8.071z" />
              </svg>
            </div>
            <span>{{ t('character.editCharacter') }}</span>
          </button>
          <button
            @click.stop="showBackgroundSelector = true; showMenuDropdown = false"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-secondary)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <span>切换聊天背景</span>
          </button>
          <button
            v-if="chatStore.currentCharacter"
            @click.stop="handleNewChatFromMenu"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-primary)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
              </svg>
            </div>
            <span>{{ t('chat.menu.newChat') }}</span>
          </button>
          <button
            v-if="chatStore.currentCharacter"
            @click.stop="handleDuplicateChatFromMenu"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-secondary)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V5a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-2M5 8h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z" />
              </svg>
            </div>
            <span>{{ t('chat.menu.duplicateChat') }}</span>
          </button>
          <button
            v-if="chatStore.currentCharacter"
            @click.stop="showSessionModal = true; showMenuDropdown = false"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-accent)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h7" />
              </svg>
            </div>
            <span>{{ t('chat.menu.manageChats') }}</span>
          </button>
          <div class="border-t border-theme-border my-1"></div>
          <label class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item cursor-pointer block flex items-center gap-3 transition-all">
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-secondary)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path>
              </svg>
            </div>
            <span>{{ t('chat.menu.import') }}</span>
            <input type="file" accept=".jsonl,.json" class="hidden" @change="handleImportChat" />
          </label>
          <button
            @click="handleExportChat"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-accent)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
              </svg>
            </div>
            <span>{{ t('chat.menu.export') }}</span>
          </button>
          <button
            @click="handleExportChatAsText"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-accent)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
              </svg>
            </div>
            <span>导出纯文本（TXT）</span>
          </button>
          <button
            v-if="backendEnabled && !userStore.isAnonymous"
            @click="showChatSync = true; showMenuDropdown = false"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-primary)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path>
              </svg>
            </div>
            <span>{{ t('sync.title') }}</span>
          </button>
          <div class="border-t border-theme-border my-1"></div>
          <button
            @click="showChatStats = true; showMenuDropdown = false"
            class="w-full px-4 py-2.5 text-left text-sm text-theme-text-primary menu-dropdown-item flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-accent)]/10 flex items-center justify-center text-theme-text-accent">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <span>{{ t('chat.menu.stats') }}</span>
          </button>
          <button
            @click="confirmClearHistory"
            class="w-full px-4 py-2.5 text-left text-sm text-[var(--theme-danger)] hover:bg-[var(--theme-danger-bg)] flex items-center gap-3 transition-all"
          >
            <div class="w-7 h-7 rounded-lg bg-[var(--theme-danger-bg)] flex items-center justify-center text-[var(--theme-danger)]">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
              </svg>
            </div>
            <span>{{ t('chat.menu.clear') }}</span>
          </button>
        </div>

        <ChatMessages
          ref="chatMessagesRef"
          :messages="messages"
          :has-more-messages="chatStore.hasMoreMessages"
          :is-loading-more="isLoadingMore"
          :editingIndex="editingIndex >= 0 ? editingIndex - chatStore.displayOffset : -1"
          :editContent="editContent"
          :compiledRegexScripts="compiledRegexScripts"
          :showSuggestions="showSuggestionButton && chatStore.showSuggestions"
          :suggestions="chatStore.suggestions"
          :isGeneratingSuggestions="showSuggestionButton && chatStore.isGeneratingSuggestions"
          @click="showMenuDropdown = false"
          @load-more="handleLoadMore"
          @copy="copyMessage"
          @edit="startEdit"
          @delete="deleteMessage"
          @branch-from-message="branchFromMessage"
          @regenerate-greeting="regenerateGreeting"
          @regenerate-from-assistant="regenerateFromAssistant"
          @regenerate-user="regenerateUserMessage"
          @save-edit="saveEdit"
          @send-edit="sendEdit"
          @cancel-edit="cancelEdit"
          @update:editContent="editContent = $event"
          @refresh-suggestions="fetchSuggestions({ autoShow: true, force: true })"
          @close-suggestions="chatStore.cancelSuggestions"
          @send-suggestion="sendSuggestion"
        />

        <ChatInput
          :key="`${chatStore.currentCharacter?.id || ''}:${chatStore.currentSessionId}`"
          :is-streaming="chatStore.isStreaming"
          :show-suggestions="chatStore.showSuggestions"
          :suggestions="chatStore.suggestions"
          :is-generating-suggestions="showSuggestionButton && chatStore.isGeneratingSuggestions"
          :show-suggestion-button="showSuggestionButton"
          :show-quick-switch-button="showQuickSwitchButton"
          :quick-switch-label="quickSwitchLabel"
          :quick-switch-disabled="quickSwitchDisabled"
          :quick-switch-unread="quickSwitchTargetUnread"
          :quick-switch-replying="quickSwitchTargetReplying"
          @focus="showMenuDropdown = false"
          :current-model="currentPickerModel"
          :model-options="modelPickerOptions"
          :active-config-id="chatStore.useCustomModel ? activeCustomModelConfigId : ''"
          :active-config-name="chatStore.useCustomModel ? activePickerConfigName : t('chat.builtinService')"
          :current-config="currentModelVerificationConfig"
          @selectModel="handlePickerSelectModel"
          @manageModel="handlePickerManageModel"
          @submit="handleSubmit"
          @stop="chatStore.abortStream()"
          @fetch-suggestions="fetchSuggestions"
          @cancel-suggestions="chatStore.cancelSuggestions"
          @toggle-suggestions="handleToggleSuggestions"
          @refresh-suggestions="fetchSuggestions({ autoShow: true, force: true })"
          @send-suggestion="sendSuggestion"
          @quick-switch="handleQuickSwitch"
        />
      </template>
    </div>

    <div v-if="showUserNameDialog" class="fixed inset-0 bg-black/50 backdrop-blur-xl flex items-center justify-center z-[9999] p-4">
      <div class="chat-card rounded-3xl max-w-md w-full p-4 sm:p-8 shadow-2xl border border-theme-border">
        <div class="text-center mb-4 sm:mb-6">
          <div class="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-[var(--theme-primary)] to-[var(--theme-secondary)] rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-4 shadow-lg">
            <svg class="w-6 h-6 sm:w-8 sm:h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <h2 class="text-lg sm:text-xl font-bold text-theme-text-primary mb-1 sm:mb-2">{{ t('auth.welcomeBack') }}</h2>
          <p class="text-theme-text-secondary text-xs sm:text-sm">{{ t('user.editName') }}</p>
        </div>
        <input
          v-model="editingUserName"
          type="text"
          placeholder="..."
          class="w-full px-3 py-2 sm:px-4 sm:py-3 border-2 border-theme-border rounded-xl chat-input-field mb-4 sm:mb-6 text-center text-base sm:text-lg"
          @keyup.enter="saveUserName"
          autofocus
        />
        <button
          @click="saveUserName"
          class="w-full px-4 py-2 sm:px-6 sm:py-3 text-white bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] hover:from-[var(--theme-primary-dark)] hover:to-[var(--theme-secondary-dark)] rounded-xl font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 text-sm sm:text-base"
          :disabled="!editingUserName.trim()"
        >
            {{ t('common.save') }}
          </button>
      </div>
    </div>

    <div v-if="showRemoveFriendConfirm" class="fixed inset-0 bg-black/50 backdrop-blur-xl flex items-center justify-center z-[9999] p-4" @click.self="showRemoveFriendConfirm = false">
      <div class="chat-card rounded-2xl p-3 sm:p-6 max-w-md w-full shadow-2xl border border-theme-border">
        <h3 class="text-base sm:text-lg font-bold text-theme-text-primary mb-1 sm:mb-2">确认删除角色</h3>
        <p class="text-theme-text-secondary text-sm sm:text-base mb-4 sm:mb-6">确定要删除这个角色吗？删除后聊天记录也会一并删除。</p>
        <div class="flex gap-3">
          <button
            @click="showRemoveFriendConfirm = false"
            class="flex-1 px-4 py-2 chat-card text-theme-text-primary rounded-xl hover:bg-[var(--theme-card-hover)] transition-all"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            @click="handleRemoveFriend"
            :disabled="isRemovingFriend"
            class="flex-1 px-4 py-2 bg-gradient-to-r from-[var(--theme-danger)] to-[var(--theme-danger-light)] text-white rounded-xl hover:opacity-90 transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <svg v-if="isRemovingFriend" class="animate-spin h-4 w-4" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span>{{ isRemovingFriend ? t('common.loading') : t('common.confirm') }}</span>
          </button>
        </div>
      </div>
    </div>

    <div v-if="showErrorDialog" class="fixed inset-0 bg-black/50 backdrop-blur-xl flex items-center justify-center z-[9999] p-4" @click.self="showErrorDialog = false">
      <div class="chat-card rounded-2xl p-3 sm:p-6 max-w-lg w-full shadow-2xl border border-theme-border">
        <div class="flex items-center gap-2 sm:gap-3 mb-3 sm:mb-4">
          <div class="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-[var(--theme-danger)] to-[var(--theme-danger-light)] rounded-lg flex items-center justify-center text-white flex-shrink-0 shadow-lg">
            <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
            </svg>
          </div>
          <h3 class="text-base sm:text-lg font-bold text-theme-text-primary">{{ t('error.generic') }}</h3>
        </div>
        <div class="mb-4 sm:mb-6">
          <p class="text-theme-text-secondary text-sm sm:text-base mb-2">{{ t('error.generic') }}:</p>
          <div class="bg-[var(--theme-danger-bg)] border border-[var(--theme-danger)]/30 rounded-xl p-3 sm:p-4 max-h-60 overflow-y-auto cursor-pointer select-text" @click="copyErrorMessage" :title="t('common.copy')">
            <p class="text-[var(--theme-danger)] text-xs sm:text-sm whitespace-pre-wrap break-words">{{ errorMessage }}</p>
            <p class="text-[10px] text-theme-text-secondary mt-1">{{ errorCopied ? t('common.copied') : t('common.copy') }}</p>
          </div>
        </div>
        <div class="flex justify-end">
          <button
            @click="showErrorDialog = false; chatStore.error = null;"
            class="px-6 py-2 bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] text-white rounded-xl hover:from-[var(--theme-primary-dark)] hover:to-[var(--theme-secondary-dark)] transition-all shadow-lg hover:shadow-xl"
          >
            {{ t('common.close') }}
          </button>
        </div>
      </div>
    </div>

    <UserSettingsModal
      v-if="showUserSettings"
      v-model:visible="showUserSettings"
      :user="userStore.user"
      :user-name="chatStore.userName"
      :can-signin-today="userStore.canSigninToday()"
      :signin-message="userStore.signinMessage"
      :character-limit="characterLimit"
      @signin="handleSignin"
      @edit-user-name="editingUserName = chatStore.userName || ''; showUserNameDialog = true; showUserSettings = false;"
    />

    <UserDataSettingsModal
      v-if="showUserDataSettings"
      v-model:visible="showUserDataSettings"
    />

    <BackgroundSelectorModal
      v-if="showBackgroundSelector"
      v-model:visible="showBackgroundSelector"
      :current-mode="backgroundMode"
      :selected-background="selectedBackgroundName"
      :character-preview-url="characterBackgroundUrl"
      @background-changed="loadBackground"
    />

    <FriendSelector v-if="backendEnabled && showFriendSelector" v-model:visible="showFriendSelector" @view-character="handleViewCharacterWithErrorHandling" />

    <ChatSessionModal
      v-if="showSessionModal"
      v-model:visible="showSessionModal"
      :sessions="chatStore.sessions"
      :current-session-id="chatStore.currentSessionId"
      :character-name="chatStore.currentCharacter?.name || ''"
      :busy="isSessionBusy"
      @create="handleCreateSession"
      @duplicate="handleDuplicateSession"
      @rename="handleRenameSession"
      @remove="handleDeleteSession"
      @switch="handleSwitchSession"
      @clearAll="handleClearAllSessions"
    />

    <ChatSearchModal
      v-model:visible="showSearchModal"
      :characters="searchCharacters"
      :current-character-id="chatStore.currentCharacter?.id || ''"
      :current-session-id="chatStore.currentSessionId"
      :user-name="chatStore.userName || ''"
      @select="handleSearchResultSelect"
    />

    <ChatSyncModal
      v-if="backendEnabled && showChatSync"
      :show="showChatSync"
      :character-name="chatStore.currentCharacter?.name || ''"
      @close="showChatSync = false"
    />

    <CharacterModal
      v-if="showCreateCharacterModal"
      v-model:visible="showCreateCharacterModal"
      :editing-character="editingCharacter"
      :editing-character-meta="editingCharacterMeta"
      :display-meta="displayMeta"
      :is-view-only-mode="isViewOnlyMode"
      :is-loading-character-detail="isLoadingCharacterDetail"
      :is-loading-meta="isLoadingMeta"
      :is-saving-character="isSavingCharacter"
      :is-loading-original="isLoadingOriginal"
      :is-loading-source="isLoadingSource"
      :is-loading-view-data="isLoadingViewData"
      :is-liking-in-edit="isLikingInEdit"
      :exists-on-server="existsOnServer"
      :is-owner-of-character="isOwnerOfCharacter"
      :show-comment-section="showCommentSection"
      :character-data="newCharacterData"
      :is-uploading-to-server="isUploadingToServer"
      :is-updating-to-server="isUpdatingToServer"
      :is-updating-from-server="isUpdatingFromServer"
      :is-deleting-character="isDeletingCharacter"
      :thumbnail-url="editingCharacterMeta.thumbnailUrl"
      :source-url="editingCharacterMeta.sourceUrl"
      @save="handleSaveCharacter"
      @delete="handleDeleteFromEdit"
      @load-original="handleLoadOriginalCharacterData"
      @toggle-like="handleToggleLikeInEdit"
      @update:shared="handleUpdateSharedFromModal"
      @avatar-updated="handleAvatarUpdated"
      @upload-to-server="handleUploadToServer"
      @update-to-server="handleUpdateToServer"
      @update-from-server="handleUpdateFromServer"
    />

    <div v-if="isImportingCharacter" class="fixed inset-0 bg-black/50 backdrop-blur-xl flex items-center justify-center z-[9999] p-4">
      <div class="chat-card rounded-2xl p-4 sm:p-8 flex flex-col items-center shadow-2xl border border-theme-border">
        <div class="w-10 h-10 sm:w-12 sm:h-12 border-4 border-[var(--theme-primary)] border-t-transparent rounded-full animate-spin shadow-lg shadow-[var(--theme-primary)]/30 mb-3 sm:mb-4"></div>
        <h3 class="text-base sm:text-lg font-semibold text-theme-text-primary mb-1 sm:mb-2">{{ t('character.importCharacter') }}...</h3>
        <p class="text-xs sm:text-sm text-theme-text-secondary">{{ t('common.loading') }}</p>
      </div>
    </div>

    <div v-if="showAbout" class="fixed inset-0 bg-black/50 backdrop-blur-xl flex items-center justify-center z-[9999] p-4" @click="showAbout = false">
      <div class="chat-card rounded-3xl p-4 sm:p-6 max-w-md w-full shadow-2xl border border-theme-border" @click.stop>
        <div class="text-center">
          <div class="mx-auto mb-3 sm:mb-4 flex items-center justify-center">
            <img src="/pwa-512x512.png" alt="ROLE PLAY" class="w-20 h-20 sm:w-24 sm:h-24 object-contain" />
          </div>
          <h2 class="text-xl sm:text-2xl font-bold gradient-text mb-1 sm:mb-2">{{ t('sidebar.title') }}</h2>
          <p class="text-xs sm:text-sm text-theme-text-secondary mb-4 sm:mb-6">{{ t('about.description') }}</p>
          
          <div class="text-left space-y-2 sm:space-y-3 text-xs sm:text-sm text-theme-text-primary mb-4 sm:mb-6">
            <p>🎭 与各种角色进行沉浸式对话</p>
            <p>✨ 支持自定义角色创建</p>
            <p v-if="backendEnabled">🌐 在线分享角色</p>
            <p>🎨 支持亮色/暗色主题切换</p>
          </div>
          
          <div class="text-xs text-theme-text-secondary mb-3 sm:mb-4">
            {{ t('about.version') }} 1.0.0 ({{ buildTime }})
          </div>
          
          <a
            href="https://github.com/lifebaii/role-play"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center justify-center gap-2 w-full py-2 sm:py-3 rounded-2xl font-semibold transition-all duration-200 bg-[var(--theme-card-hover)] text-theme-text-primary hover:bg-[var(--theme-primary)]/10 mb-2 sm:mb-3 text-sm sm:text-base"
          >
            <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.304.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
            </svg>
            {{ t('about.githubRepo') }}
          </a>
          
          <button
            @click="showAbout = false"
            class="w-full py-2 sm:py-3 rounded-2xl font-semibold transition-all duration-200 bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] text-white hover:shadow-lg hover:shadow-[var(--theme-primary)]/30 text-sm sm:text-base"
          >
            {{ t('common.close') }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showChatStats" class="fixed inset-0 bg-black/50 backdrop-blur-xl flex items-center justify-center z-[9999] p-4" @click="showChatStats = false">
      <div class="chat-card rounded-2xl p-4 sm:p-6 max-w-md w-full shadow-2xl border border-theme-border" @click.stop>
        <div class="flex items-center justify-between mb-4 sm:mb-6">
          <div class="flex items-center gap-2 sm:gap-3">
            <div class="w-10 h-10 rounded-xl bg-gradient-to-r from-[var(--theme-accent)] to-[var(--theme-secondary)] flex items-center justify-center">
              <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <h3 class="text-base sm:text-lg font-semibold text-theme-text-primary">{{ t('chat.menu.stats') }}</h3>
              <p class="text-xs sm:text-sm text-theme-text-secondary">{{ chatStore.currentCharacter?.name || t('chat.unknownCharacter') }}</p>
            </div>
          </div>
          <button @click="showChatStats = false" class="p-2 rounded-xl hover:bg-[var(--theme-card-hover)] transition-all">
            <svg class="w-5 h-5 text-theme-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div class="space-y-3 sm:space-y-4">
          <div class="flex items-center justify-between p-3 sm:p-4 rounded-xl bg-[var(--theme-card-hover)]">
            <div class="flex items-center gap-2 sm:gap-3">
              <div class="w-8 h-8 rounded-lg bg-[var(--theme-primary)]/10 flex items-center justify-center">
                <svg class="w-4 h-4 text-[var(--theme-primary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                </svg>
              </div>
              <span class="text-sm text-theme-text-secondary">{{ t('chat.stats.messages') }}</span>
            </div>
            <span class="text-lg sm:text-xl font-bold text-theme-text-primary">{{ chatStore.totalMessagesCount }}</span>
          </div>

          <div class="flex items-center justify-between p-3 sm:p-4 rounded-xl bg-[var(--theme-card-hover)]">
            <div class="flex items-center gap-2 sm:gap-3">
              <div class="w-8 h-8 rounded-lg bg-[var(--theme-secondary)]/10 flex items-center justify-center">
                <svg class="w-4 h-4 text-[var(--theme-secondary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <span class="text-sm text-theme-text-secondary">{{ t('chat.stats.characters') }}</span>
            </div>
            <span class="text-lg sm:text-xl font-bold text-theme-text-primary">{{ formatNumber(chatStore.totalCharactersCount) }}</span>
          </div>

          <div class="flex items-center justify-between p-3 sm:p-4 rounded-xl bg-[var(--theme-card-hover)]">
            <div class="flex items-center gap-2 sm:gap-3">
              <div class="w-8 h-8 rounded-lg bg-[var(--theme-accent)]/10 flex items-center justify-center">
                <svg class="w-4 h-4 text-[var(--theme-accent)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <span class="text-sm text-theme-text-secondary">{{ t('chat.stats.tokens') }}</span>
            </div>
            <span class="text-lg sm:text-xl font-bold text-theme-text-primary">{{ formatNumber(chatStore.totalTokensCount) }}</span>
          </div>
        </div>

        <div class="mt-4 sm:mt-6 pt-4 sm:pt-6 border-t border-theme-border">
          <p class="text-xs sm:text-sm text-theme-text-secondary text-center">
            {{ t('chat.stats.estimateNote') }}
          </p>
        </div>
      </div>
    </div>

    <CustomModelConfigModal
      v-if="showCustomModelConfig"
      v-model:visible="showCustomModelConfig"
      v-model:selected-config-id="selectedConfigId"
      :use-custom-model="chatStore.useCustomModel"
      :config="activeCustomModelConfig"
      :config-list="customModelConfigs"
      :active-config-id="activeCustomModelConfigId"
      :available-models="availableCustomModels"
      :is-fetching-models="isFetchingModels"
      :fetch-models-error="fetchModelsError"
      @toggle-use-custom-model="chatStore.setUseCustomModel(!chatStore.useCustomModel)"
      @update-config="updateCustomModelConfig"
      @create-config="createCustomModelConfig"
      @select-config="selectCustomModelConfig"
      @delete-config="handleDeleteCustomModelConfig"
      @fetch-models="fetchCustomModels"
    />

    <LoginModal
      v-if="userStore.showLoginModal"
      :visible="userStore.showLoginModal"
      @update:visible="(val: boolean) => val ? userStore.requireLogin() : userStore.closeLoginModal()"
    />

    <div v-if="isDev" 
         :style="{ left: devMarkerPosition.x + 'px', top: devMarkerPosition.y + 'px' }"
         class="hidden lg:block fixed z-50 cursor-move select-none"
         @mousedown="startDragDevMarker"
         @touchstart="startDragDevMarker">
      <div class="w-8 h-8 rounded-full shadow-lg flex items-center justify-center font-bold text-xs
                  bg-gradient-to-br from-theme-primary to-theme-secondary text-white
                  hover:scale-110 transition-transform">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"></path>
        </svg>
      </div>
    </div>

    <div
      v-if="toastMessage"
      ref="toastRef"
      class="absolute bottom-24 left-1/2 -translate-x-1/2 z-[10000] max-w-[calc(100vw-1.5rem)] px-4 py-2 rounded-lg shadow-lg transition-all duration-300 border backdrop-blur-xl"
      :class="[
        toastType === 'success'
          ? 'bg-[var(--theme-success-bg)] border-[var(--theme-success)]/50 text-[var(--theme-success)] pointer-events-none'
          : 'bg-[var(--theme-danger-bg)] border-[var(--theme-danger)]/50 text-[var(--theme-danger)] pointer-events-auto cursor-pointer select-text',
      ]"
      :role="toastType === 'error' ? 'button' : 'status'"
      :tabindex="toastType === 'error' ? 0 : undefined"
      :aria-label="toastType === 'error' ? `${t('chat.tapToCopyError')}: ${toastMessage}` : undefined"
      @click="toastType === 'error' && copyErrorToast()"
      @keydown.enter="toastType === 'error' && copyErrorToast()"
      @keydown.space.prevent="toastType === 'error' && copyErrorToast()"
    >
      <div class="whitespace-pre-wrap break-words text-sm">{{ toastMessage }}</div>
      <div v-if="toastType === 'error'" class="mt-1 text-right text-[11px] font-medium opacity-80">
        {{ toastCopied ? t('common.copied') : t('chat.tapToCopyError') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useChatStore } from '@/stores/chat'
import { applyUpdate, offlineState } from '@/offline'
import { useUserStore } from '@/stores/user'
import { useUserDataStore } from '@/stores/userData'
import { loadTheme } from '@/utils/theme'
import { characterGet } from '@/utils/db'
import { suggestionButtonKey } from '@/stores/sessionSuggestions'
import type { CustomModelConfig } from '@/types'
import type { CompiledRegexScript } from '@/composables/useChat'
import { compileRegexScripts } from '@/utils/regexUtils'
import { userApi } from '@/api'
import { eventBus } from '@/utils/eventBus'
import type { ChatSearchResult, SearchCharacter } from '@/utils/chatSearch'

import ChatSidebar from './components/ChatSidebar.vue'
import ChatMessages from './components/ChatMessages.vue'
import ChatInput from './components/ChatInput.vue'
import type { ModelPickerOption } from './components/ModelPickerChip.vue'
import AvatarImage from '@/components/AvatarImage.vue'

const CharacterModal = defineAsyncComponent(() => import('./components/CharacterModal.vue'))
const UserSettingsModal = defineAsyncComponent(() => import('./components/UserSettingsModal.vue'))
const UserDataSettingsModal = defineAsyncComponent(() => import('./components/UserDataSettingsModal.vue'))
const CustomModelConfigModal = defineAsyncComponent(() => import('./components/CustomModelConfigModal.vue'))
const BackgroundSelectorModal = defineAsyncComponent(() => import('./components/BackgroundSelectorModal.vue'))
const ChatSyncModal = defineAsyncComponent(() => import('./components/ChatSyncModal.vue'))
const ChatSessionModal = defineAsyncComponent(() => import('./components/ChatSessionModal.vue'))
const ChatSearchModal = defineAsyncComponent(() => import('./components/ChatSearchModal.vue'))
const FriendSelector = defineAsyncComponent(() => import('@/components/FriendSelector.vue'))
const LoginModal = defineAsyncComponent(() => import('@/components/LoginModal.vue'))

import { useCharacter } from '@/composables/useCharacter'
import { useCustomModel } from '@/composables/useCustomModel'
import { useDialog } from '@/composables/useDialog'
import { useI18n } from '@/composables/useI18n'
import { getLocalFriend, getFriendAvatar, clearCharacterAvatarCache } from '@/utils/localFriendStorage'
import {
  getBackgroundUrl,
  loadSettings as loadBackgroundSettings,
  selectBackgroundMode,
  type BackgroundMode,
} from '@/utils/backgroundService'
import { config } from '@/utils/config'

const isDev = import.meta.env.DEV
const backendEnabled = config.backendEnabled
const showAuthEntry = config.showAuthEntry
const devMarkerPosition = ref({ x: window.innerWidth - 50, y: window.innerHeight - 50 })
let isDragging = false
let dragOffset = { x: 0, y: 0 }
const { showDangerConfirm, showPrompt } = useDialog()
const { t } = useI18n()

function startDragDevMarker(e: MouseEvent | TouchEvent) {
  isDragging = true
  const clientX = 'touches' in e ? e.touches[0].clientX : (e as MouseEvent).clientX
  const clientY = 'touches' in e ? e.touches[0].clientY : (e as MouseEvent).clientY
  
  dragOffset.x = clientX - devMarkerPosition.value.x
  dragOffset.y = clientY - devMarkerPosition.value.y
  
  window.addEventListener('mousemove', onDragDevMarker)
  window.addEventListener('mouseup', stopDragDevMarker)
  window.addEventListener('touchmove', onDragDevMarker, { passive: false })
  window.addEventListener('touchend', stopDragDevMarker)
}

function onDragDevMarker(e: MouseEvent | TouchEvent) {
  if (!isDragging) return
  e.preventDefault()
  
  const clientX = 'touches' in e ? e.touches[0].clientX : (e as MouseEvent).clientX
  const clientY = 'touches' in e ? e.touches[0].clientY : (e as MouseEvent).clientY
  
  let newX = clientX - dragOffset.x
  let newY = clientY - dragOffset.y
  
  newX = Math.max(0, Math.min(newX, window.innerWidth - 32))
  newY = Math.max(0, Math.min(newY, window.innerHeight - 32))
  
  devMarkerPosition.value = { x: newX, y: newY }
}

function stopDragDevMarker() {
  isDragging = false
  window.removeEventListener('mousemove', onDragDevMarker)
  window.removeEventListener('mouseup', stopDragDevMarker)
  window.removeEventListener('touchmove', onDragDevMarker)
  window.removeEventListener('touchend', stopDragDevMarker)
}

const chatStore = useChatStore()
const userStore = useUserStore()
const userDataStore = useUserDataStore()

watch(
  () => userStore.user?.id,
  (newUserId) => {
    if (newUserId) {
      const cachedKey = `user_characters_${newUserId}`
      const cachedCharacters = localStorage.getItem(cachedKey)
      if (cachedCharacters) {
        try {
          const parsed = JSON.parse(cachedCharacters)
          chatStore.userCharacters = parsed.characters || []
        } catch (e) {
          console.error(t('chat.parseCachedUserCharactersFailed') + ':', e)
        }
      }
      chatStore.loadUserCharacters(newUserId)
    }
  },
  { immediate: true }
)

const globalRegex = ref<any[]>([])

const compiledRegexScripts = computed<CompiledRegexScript[]>(() => {
  const globalRegexList = globalRegex.value || []
  const charRegexList = chatStore.currentCharacter?.regex_scripts || []
  const userRegexList = userDataStore.enabledRegexScripts || []
  return compileRegexScripts(globalRegexList, charRegexList, userRegexList)
})

// 判断是否为PC端
const isPc = () => window.innerWidth >= 1024

// 从 localStorage 读取侧边栏状态，手机端默认关闭，PC端读取保存的状态
const savedSidebarState = localStorage.getItem('sidebarOpen')
const sidebarOpen = ref(isPc() ? (savedSidebarState !== null ? savedSidebarState === 'true' : true) : false)
const route = useRoute()
watch(() => route.query.import, mode => {
  if (mode === 'card') sidebarOpen.value = true
}, { immediate: true })

// 监听侧边栏状态变化，只有PC端才保存到 localStorage
watch(sidebarOpen, (newValue) => {
  if (isPc()) {
    localStorage.setItem('sidebarOpen', newValue.toString())
  }
})
const showMenuDropdown = ref(false)
watch(showMenuDropdown, open => {
  if (open && !isPc()) sidebarOpen.value = false
})
watch(sidebarOpen, open => {
  if (open && !isPc()) showMenuDropdown.value = false
})
const restoringChat = ref(!chatStore.currentCharacter)
const updateDismissed = ref(false)
function requestUpdate() {
  if (chatStore.backgroundStreams.size || chatStore.hasPendingSuggestions ||
      editingIndex.value >= 0 || document.querySelector<HTMLInputElement>('.chat-input-area input')?.value) {
    updateDismissed.value = true
    window.alert('还有未发送的内容、编辑或生成任务。请先处理，再从角色列表底部更新。')
    return
  }
  applyUpdate()
}
const showUserNameDialog = ref(false)
const editingUserName = ref('')
const showRemoveFriendConfirm = ref(false)
const isRemovingFriend = ref(false)
const showErrorDialog = ref(false)
const errorMessage = ref('')
const showFriendSelector = ref(false)
const showUserSettings = ref(false)
const showUserDataSettings = ref(false)
const showBackgroundSelector = ref(false)
const showChatSync = ref(false)
const showSessionModal = ref(false)
const showSearchModal = ref(false)
const isSessionBusy = ref(false)
const showChatStats = ref(false)
const showAbout = ref(false)
const buildTime = __APP_BUILD_TIME__
const backgroundImageUrl = ref<string | null>(null)
const characterBackgroundUrl = ref<string | null>(null)
const backgroundMode = ref<BackgroundMode>('character')
const selectedBackgroundName = ref<string | null>(null)
let currentCharacterBgObjectUrl: string | null = null
let currentCustomBgObjectUrl: string | null = null
let backgroundLoadVersion = 0
const characterLimit = ref<{ currentCount: number; baseLimit: number; bonusSlots: number; totalLikes: number; maxLimit: number } | null>(null)

const {
  showCreateCharacterModal,
  isLoadingCharacterDetail,
  isSavingCharacter,
  isImportingCharacter,
  editingCharacter,
  editingCharacterMeta,
  displayMeta,
  isLoadingMeta,
  isViewOnlyMode,
  newCharacterData,
  likedCharacterIds,
  isLikingInEdit,
  isLoadingOriginal,
  isLoadingSource,
  isLoadingViewData,
  existsOnServer,
  isOwnerOfCharacter,
  showCommentSection,
  friendCharacters,
  isCurrentCharacterFriend,
  isCurrentCharacterUserOwned,
  isUpdatingToServer,
  isUploadingToServer,
  isUpdatingFromServer,
  isDeletingCharacter,
  selectCharacter,
  openCreateCharacterModal,
  closeCreateCharacterModal,
  saveCharacter,
  editUserCharacter,
  handleViewCharacter,
  handleDeleteFromEdit,
  handleToggleLikeInEdit,
  loadOriginalCharacterData: originalLoadOriginalCharacterData,
  loadLikedCharacters,
  handleImportUserCharacter,
  updateToServer,
  handleUploadToServer,
  updateFromServer
} = useCharacter()

async function handleLoadOriginalCharacterData() {
  try {
    const message = await originalLoadOriginalCharacterData()
    if (message) {
      showToast(message, 'success')
    }
  } catch (e: any) {
    showToast(e.message || t('chat.loadOriginalCharacterFailed'), 'error')
  }
}

async function handleUpdateToServer(data: any) {
  try {
    await updateToServer(data)
    showToast(t('chat.updateToServerSuccess'), 'success')
  } catch (e: any) {
    showToast(e.message || t('chat.updateToServerFailed'), 'error')
  }
}

async function handleUpdateFromServer() {
  try {
    const result = await updateFromServer()
    if (result.success && result.message) {
      showToast(result.message, 'success')
    }
  } catch (e: any) {
    showToast(e.message || t('chat.updateFromServerFailed'), 'error')
  }
}

async function handleSaveCharacter(data: any) {
  try {
    const result = await saveCharacter(data)
    if (result.success && result.message) {
      showToast(result.message, 'success')
    }
  } catch (e: any) {
    showToast(e.message || t('chat.saveFailed'), 'error')
  }
}

// 同源窗口只共享导入完成标记；角色内容仍从当前浏览器的 IndexedDB 读取。
const importMarker = 'role_play_character_imported_at'
let lastImport = localStorage.getItem(importMarker)
async function refreshImportedCards() {
  const marker = localStorage.getItem(importMarker)
  if (document.hidden || !marker || marker === lastImport) return
  lastImport = marker
  await userStore.waitForInitialFriends()
  await userStore.loadLocalFriends()
}
function handleImportStorage(event: StorageEvent) {
  if (event.key === importMarker) void refreshImportedCards()
}

async function onImportCharacter(files: File[], onSuccess?: () => void) {
  try {
    const result = await handleImportUserCharacter(files)
    if (result) {
      if (!result.successCount) {
        showToast(`${t('chat.importCharactersFailed')}：请选择有效的 JSON 或 PNG 角色卡`, 'error')
        return
      }
      onSuccess?.()
      lastImport = String(Date.now())
      try {
        localStorage.setItem(importMarker, lastImport)
      } catch {
        // 通知其他窗口失败时，已写入的角色仍然有效。
      }
      let message = t('chat.importCharactersSuccess', { successCount: result.successCount })
      if (result.failCount > 0) {
        message += t('chat.importCharactersPartialFail', { failCount: result.failCount })
      }
      showToast(message, 'success')
    }
  } catch (e: any) {
    showToast(e.message || t('chat.importCharactersFailed'), 'error')
  }
}

async function handleFriendCharactersUpdated(characters: any[]) {
  // 角色列表已经通过 localFriendStorage 更新，这里不需要额外处理
  // 保持 friendCharacters 的响应性即可
}

function handleFriendDataUpdated(friend: any) {
  const id = friend?.role_play?.id || friend?.id
  const currentId = chatStore.currentCharacter?.role_play?.id || chatStore.currentCharacter?.id
  if (!id || id !== currentId) return
  void chatStore.selectCharacter(friend)
}

async function handleViewCharacterWithErrorHandling(character: any) {
  try {
    await handleViewCharacter(character)
  } catch (e: any) {
    showToast(e.message || t('chat.viewCharacterDetailFailed'), 'error')
  }
}

async function handleEditUserCharacterWithErrorHandling(character: any) {
  try {
    await editUserCharacter(character)
  } catch (e: any) {
    showToast(e.message || t('chat.loadCharacterInfoFailed'), 'error')
  }
}

const {
  showCustomModelConfig,
  customModelConfigs,
  activeCustomModelConfig,
  activeCustomModelConfigId,
  isFetchingModels,
  availableCustomModels,
  fetchModelsError,
  isLoadingBuiltinModels,
  pendingSwitchToBuiltin,
  modelConfigStore,
  selectedConfigId,
  fetchCustomModels,
  updateCustomModelConfig,
  createCustomModelConfig,
  selectCustomModelConfig,
  deleteCustomModelConfig,
  switchToBuiltinModel,
  promptForIncompleteConfig,
  loadCustomModelsFromStorage
} = useCustomModel()

/**
 * 输入框胶囊用的扁平模型列表（跨所有自定义配置）。
 *
 * 不能只取 `availableCustomModels`（它只含当前激活配置、且只含「已刷新过的
 * model 列表」）。用户没点过「获取模型」时 config.models 是空数组，胶囊会
 * 显示「暂无模型」。这里额外把每个配置的 default_model 合并进来，保证至少
 * 能看到当前在用/每个配置各自的默认模型。
 */
const modelPickerOptions = computed<ModelPickerOption[]>(() => {
  const result: ModelPickerOption[] = []
  // 内置服务没有自定义配置 ID；未登录时保留登录入口。
  if (showAuthEntry) {
    const service = t('chat.builtinService')
    if (userStore.isLoggedIn() && chatStore.uniqueModels.length) {
      for (const model of chatStore.uniqueModels) {
        result.push({ configId: '', configName: service, value: model.id, label: model.name })
      }
    } else {
      const label = isLoadingBuiltinModels.value ? t('chat.loadingModels') : service
      result.push({ configId: '', configName: '', value: '', label })
    }
  }
  const seen = new Set<string>()
  for (const cfg of modelConfigStore.configs) {
    const configName = cfg.name || cfg.default_model || cfg.api_url || t('chat.unnamedConfig')
    const ids = new Set<string>()
    for (const m of cfg.models || []) {
      if (m?.id) ids.add(m.id)
    }
    if (cfg.default_model) ids.add(cfg.default_model)
    for (const id of ids) {
      const key = `${cfg.id}:${id}`
      if (seen.has(key)) continue
      seen.add(key)
      result.push({
        value: id,
        label: id,
        configId: cfg.id,
        configName,
      })
    }
  }
  return result
})

/** 胶囊上显示的当前模型名 */
const currentPickerModel = computed(() => {
  if (chatStore.useCustomModel) return chatStore.customModelConfig?.default_model || ''
  return chatStore.selectedModel || ''
})

/** 胶囊上用于提示的当前配置名 */
const activePickerConfigName = computed(() => {
  const cfg = modelConfigStore.activeConfig
  if (!cfg) return ''
  return cfg.name || cfg.default_model || cfg.api_url || t('chat.unnamedConfig')
})

/** 当前对话正在使用的自定义模型配置（含生效模型），供模型胶囊内的快速验证使用 */
const currentModelVerificationConfig = computed<CustomModelConfig | null>(() => {
  if (!chatStore.useCustomModel) return null
  const cfg = chatStore.customModelConfig
  if (!cfg) return null
  return {
    provider: cfg.provider,
    api_url: cfg.api_url,
    api_key: cfg.api_key,
    default_model: chatStore.customModelConfig?.default_model || '',
  }
})

/** 选择模型：写入当前会话的模型绑定，整会话生效 */
async function handlePickerSelectModel(option: ModelPickerOption) {
  if (!option.configId) {
    if (isLoadingBuiltinModels.value) return
    if (!userStore.isLoggedIn()) {
      pendingSwitchToBuiltin.value = true
      userStore.requireLogin()
      return
    }
    if (chatStore.useCustomModel || !option.value) await switchToBuiltinModel()
    if (option.value) chatStore.setSelectedModel(option.value)
    return
  }
  pendingSwitchToBuiltin.value = false
  if (!chatStore.useCustomModel || option.configId !== modelConfigStore.activeConfigId) {
    await selectCustomModelConfig(option.configId)
  }
  await updateCustomModelConfig('default_model', option.value)
}

function handlePickerManageModel() {
  showCustomModelConfig.value = true
}

const messages = computed(() => chatStore.displayedMessages)

const editingIndex = ref(-1)
  const editContent = ref('')
const showSuggestionButton = ref(localStorage.getItem(suggestionButtonKey) !== 'false')
const autoSwitchAfterSendKey = 'role_play_auto_switch_after_send'
const autoSwitchAfterSend = ref(localStorage.getItem(autoSwitchAfterSendKey) === 'true')
const showQuickSwitchButtonKey = 'role_play_show_quick_switch_button'
const showQuickSwitchButton = ref(localStorage.getItem(showQuickSwitchButtonKey) !== 'false')
  const isLoadingMore = ref(false)

const quickSwitchTarget = computed(() => chatStore.quickSwitchTarget)
const quickSwitchTargetUnread = computed(() => {
  const target = quickSwitchTarget.value
  return !!target && chatStore.isConversationUnread(target.characterId, target.sessionId)
})
const quickSwitchTargetReplying = computed(() => {
  const target = quickSwitchTarget.value
  return !!target && chatStore.isConversationStreaming(target.characterId, target.sessionId)
})
const quickSwitchLabel = computed(() => {
  const target = quickSwitchTarget.value
  if (!target) return t('chat.quickSwitchUnavailable')
  const sameCharacter = target.characterId === chatStore.currentCharacter?.id
  const name = sameCharacter
    ? (target.sessionTitle || t('chat.sessions.untitled'))
    : (target.characterName || t('chat.unknownCharacter'))
  let label = t('chat.quickSwitchTo', { name })
  if (quickSwitchTargetUnread.value) label += ` · ${t('chat.newReply')}`
  else if (quickSwitchTargetReplying.value) label += ` · ${t('chat.replying')}`
  return label
})
const quickSwitchDisabled = computed(() =>
  !quickSwitchTarget.value || chatStore.isLoading || chatStore.isQuickSwitching || isSessionBusy.value
)

function toggleAutoSwitchAfterSend() {
  autoSwitchAfterSend.value = !autoSwitchAfterSend.value
  localStorage.setItem(autoSwitchAfterSendKey, String(autoSwitchAfterSend.value))
}

function toggleQuickSwitchButton() {
  showQuickSwitchButton.value = !showQuickSwitchButton.value
  localStorage.setItem(showQuickSwitchButtonKey, String(showQuickSwitchButton.value))
}

async function handleQuickSwitch() {
  showMenuDropdown.value = false
  await chatStore.switchToQuickConversation()
}

const toastMessage = ref('')
const toastType = ref<'success' | 'error'>('success')
const toastCopied = ref(false)
const toastRef = ref<HTMLElement | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined

function formatNumber(num: number): string {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
  return String(num)
}

function dismissToast() {
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = undefined
  toastMessage.value = ''
  toastCopied.value = false
}

function showToast(message: string, type: 'success' | 'error' = 'success') {
  dismissToast()
  toastMessage.value = message
  toastType.value = type
  // 错误提示 10 秒后自动消失，也可点击其他位置或按 Esc 立即关闭
  toastTimer = setTimeout(dismissToast, type === 'error' ? 10000 : 3000)
}

function handleToastOutsidePointer(event: PointerEvent) {
  if (!toastMessage.value || toastType.value !== 'error') return
  if (toastRef.value && event.target instanceof Node && toastRef.value.contains(event.target)) return
  dismissToast()
}

function handleToastEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && toastMessage.value) dismissToast()
}

async function handleDeleteCustomModelConfig(id: string) {
  if (!id) return

  const confirmed = await showDangerConfirm('确定要删除当前自定义模型配置吗？')
  if (!confirmed) return

  await deleteCustomModelConfig(id)
  showToast('已删除自定义模型配置', 'success')
}

function toggleSuggestionButton() {
  showSuggestionButton.value = !showSuggestionButton.value
  if (!showSuggestionButton.value) chatStore.cancelAllSuggestions()
  localStorage.setItem(suggestionButtonKey, String(showSuggestionButton.value))
}

watch(() => chatStore.currentSessionId, () => {
  cancelEdit()
})

function handleLoadMore() {
  if (isLoadingMore.value || !chatStore.hasMoreMessages) return
  isLoadingMore.value = true

  // 记录当前 scrollHeight，用于加载后恢复滚动位置
  const container = chatMessagesRef.value?.messagesContainer
  const previousScrollHeight = container?.scrollHeight || 0

  chatStore.loadMoreMessages()

  nextTick(() => {
    if (container) {
      const newScrollHeight = container.scrollHeight
      container.scrollTop = newScrollHeight - previousScrollHeight
    }
    isLoadingMore.value = false
  })
}

const chatMessagesRef = ref<InstanceType<typeof ChatMessages> | null>(null)

const searchCharacters = computed<SearchCharacter[]>(() => {
  const names = new Map<string, string>()
  const add = (id: any, name: any) => {
    if (typeof id !== 'string' || !id || names.has(id)) return
    names.set(id, typeof name === 'string' && name ? name : t('chat.unknownCharacter'))
  }
  for (const friend of friendCharacters.value || []) {
    const data: any = (friend as any).data || friend
    add((friend as any).role_play?.id || (friend as any).id, data?.name || (friend as any).name)
  }
  const extraCharacters = [
    chatStore.currentCharacter,
    ...chatStore.userCharacters,
    ...chatStore.localCharacters,
    ...chatStore.characters,
    ...chatStore.sharedCharacters,
  ]
  for (const character of extraCharacters) {
    add((character as any)?.role_play?.id || (character as any)?.id, (character as any)?.name || (character as any)?.data?.name)
  }
  return Array.from(names, ([id, name]) => ({ id, name }))
})

function openChatSearch() {
  showMenuDropdown.value = false
  showSearchModal.value = true
}

async function handleSearchResultSelect(result: ChatSearchResult) {
  showSearchModal.value = false
  const switched = await chatStore.switchToConversation(result.characterId, result.sessionId)
  if (!switched) {
    showToast(t('chat.search.messageMissing'), 'error')
    return
  }
  while (chatStore.displayOffset > 0) chatStore.loadMoreMessages()
  await nextTick()
  let found = false
  for (let i = 0; i < 12 && !found; i++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await nextTick()
    found = (await chatMessagesRef.value?.scrollToMessage(result.messageId)) ?? false
  }
  if (!found) showToast(t('chat.search.messageMissing'), 'error')
}

const errorCopied = ref(false)
let errorCopiedTimer: ReturnType<typeof setTimeout> | undefined

async function copyText(content: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(content)
      return true
    } catch {
      // 权限被拒时回退到文本域复制
    }
  }
  const textarea = document.createElement('textarea')
  textarea.value = content
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.top = '0'
  document.body.appendChild(textarea)
  try {
    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, content.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}

async function copyErrorToast() {
  if (toastType.value !== 'error' || !toastMessage.value) return
  toastCopied.value = await copyText(toastMessage.value)
}

async function copyErrorMessage() {
  if (!errorMessage.value) return
  errorCopied.value = await copyText(errorMessage.value)
  if (errorCopied.value) {
    if (errorCopiedTimer) clearTimeout(errorCopiedTimer)
    errorCopiedTimer = setTimeout(() => {
      errorCopied.value = false
    }, 2000)
  }
}

function copyMessage(content: string) {
  void copyText(content)
}

function startEdit(data: { index: number; content: string }) {
  editingIndex.value = data.index + chatStore.displayOffset
  editContent.value = data.content
}

function cancelEdit() {
  editingIndex.value = -1
  editContent.value = ''
}

function saveEdit(index: number) {
  chatStore.editMessage(index + chatStore.displayOffset, editContent.value)
  cancelEdit()
  chatStore.suggestions = []
  chatStore.lastSuggestionsMessagesSnapshot = ''
  chatStore.showSuggestions = false
}

function sendEdit(index: number) {
  const content = editContent.value.trim()
  if (!content) return

  const realIndex = index + chatStore.displayOffset
  chatStore.editMessage(realIndex, content)
  cancelEdit()
  chatStore.suggestions = []
  chatStore.lastSuggestionsMessagesSnapshot = ''
  chatStore.showSuggestions = false

  chatStore.regenerateFrom(realIndex)
}

async function branchFromMessage(index: number) {
  const realIndex = index + chatStore.displayOffset
  const session = await chatStore.branchChatSessionFromMessage(realIndex)
  if (session) {
    showToast(t('chat.sessions.createSuccess'), 'success')
  } else if (chatStore.error) {
    showToast(chatStore.error, 'error')
    chatStore.error = null
  }
}

async function deleteMessage(index: number) {
  const confirmed = await showDangerConfirm(t('chat.deleteMessageConfirm'))
  if (confirmed) {
    chatStore.deleteMessage(index + chatStore.displayOffset)
    chatStore.suggestions = []
    chatStore.lastSuggestionsMessagesSnapshot = ''
    chatStore.showSuggestions = false
  }
}

function regenerateFromAssistant(index: number) {
  const realIndex = index + chatStore.displayOffset
  if (realIndex > 0 && chatStore.messages[realIndex - 1].role === 'user') {
    chatStore.regenerateFrom(realIndex - 1)
    chatStore.suggestions = []
    chatStore.lastSuggestionsMessagesSnapshot = ''
    chatStore.showSuggestions = false
  }
}

function regenerateUserMessage(index: number) {
  const realIndex = index + chatStore.displayOffset
  const msg = chatStore.messages[realIndex]
  if (!msg || msg.role !== 'user') return
  chatStore.regenerateFrom(realIndex)
}

async function regenerateGreeting() {
  if (!backendEnabled) return
  if (!chatStore.currentCharacter) return
  
  try {
    const response = await fetch('/api/chat/greeting', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ character_id: chatStore.currentCharacter.id })
    }).then(r => r.json())
    
    const greetingIndex = chatStore.messages.findIndex(m => m.isGreeting)
    
    if (greetingIndex !== -1) {
      chatStore.editMessage(greetingIndex, response.first_mes)
    }
  } catch (e: any) {
    showToast(t('chat.generateGreetingFailed') + ': ' + e.message, 'error')
  }
}

async function handleCreateSession() {
  if (isSessionBusy.value) return
  isSessionBusy.value = true
  try {
    const session = await chatStore.createNewChatSession()
    if (session) {
      showToast(t('chat.sessions.createSuccess'), 'success')
      showSessionModal.value = false
    }
  } catch (e: any) {
    showToast(e.message || t('chat.sessions.switchFailed'), 'error')
  } finally {
    isSessionBusy.value = false
  }
}

async function handleDuplicateSession(sessionId: string) {
  if (isSessionBusy.value || !sessionId) return
  isSessionBusy.value = true
  try {
    const source = chatStore.sessions.find(s => s.id === sessionId)
    const copyTitle = `${source?.title || t('chat.sessions.defaultTitle')} (${t('chat.sessions.copySuffix')})`
    const session = await chatStore.duplicateChatSessionById(sessionId, copyTitle)
    if (session) {
      showToast(t('chat.sessions.duplicateSuccess'), 'success')
      showSessionModal.value = false
    } else if (chatStore.error) {
      showToast(chatStore.error, 'error')
      chatStore.error = null
    }
  } catch (e: any) {
    showToast(e.message || t('chat.sessions.switchFailed'), 'error')
  } finally {
    isSessionBusy.value = false
  }
}

async function handleRenameSession(sessionId: string) {
  if (isSessionBusy.value || !sessionId) return
  const session = chatStore.sessions.find(s => s.id === sessionId)
  const nextTitle = await showPrompt(
    t('chat.sessions.renamePlaceholder'),
    session?.title || '',
    t('chat.sessions.renameTitle')
  )
  if (nextTitle === null) return
  const trimmed = nextTitle.trim()
  if (!trimmed) return
  isSessionBusy.value = true
  try {
    await chatStore.renameChatSessionById(sessionId, trimmed)
    showToast(t('chat.sessions.renameSuccess'), 'success')
  } catch (e: any) {
    showToast(e.message || t('chat.sessions.renameSuccess'), 'error')
  } finally {
    isSessionBusy.value = false
  }
}

async function handleDeleteSession(sessionId: string) {
  if (isSessionBusy.value || !sessionId) return
  const confirmed = await showDangerConfirm(t('chat.sessions.deleteConfirm'))
  if (!confirmed) return
  isSessionBusy.value = true
  try {
    const ok = await chatStore.deleteChatSessionById(sessionId)
    if (ok) {
      showToast(t('chat.sessions.deleteSuccess'), 'success')
    } else if (chatStore.error) {
      showToast(chatStore.error, 'error')
      chatStore.error = null
    }
  } catch (e: any) {
    showToast(e.message || t('chat.sessions.deleteSuccess'), 'error')
  } finally {
    isSessionBusy.value = false
  }
}

async function handleSwitchSession(sessionId: string) {
  const ok = await chatStore.switchChatSession(sessionId)
  if (ok) {
    showSessionModal.value = false
  } else if (chatStore.error) {
    showToast(chatStore.error, 'error')
    chatStore.error = null
  }
}

async function handleClearAllSessions() {
  if (isSessionBusy.value) return
  const confirmed = await showDangerConfirm(t('chat.sessions.clearAllConfirm'))
  if (!confirmed) return
  isSessionBusy.value = true
  try {
    await chatStore.clearAllHistoryOfCharacter()
    showToast(t('chat.sessions.clearAllSuccess'), 'success')
    showSessionModal.value = false
  } catch (e: any) {
    showToast(e.message || t('chat.sessions.clearAllSuccess'), 'error')
  } finally {
    isSessionBusy.value = false
  }
}

async function handleNewChatFromMenu() {
  showMenuDropdown.value = false
  await handleCreateSession()
}

async function handleDuplicateChatFromMenu() {
  showMenuDropdown.value = false
  if (!chatStore.currentSessionId) {
    await handleCreateSession()
    return
  }
  await handleDuplicateSession(chatStore.currentSessionId)
}

async function confirmClearHistory() {
  const confirmed = await showDangerConfirm(t('chat.clearChatConfirm'))
  if (confirmed) {
    chatStore.clearHistory()
  }
}

async function handleExportChat() {
  try {
    await chatStore.exportChat()
  } catch (e: any) {
    showToast(t('chat.exportChatFailed') + ': ' + e.message, 'error')
  }
}

async function handleExportChatAsText() {
  try {
    await chatStore.exportChatAsText()
  } catch (e: any) {
    showToast('导出失败: ' + e.message, 'error')
  }
}

async function handleImportChat(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  
  try {
    const count = await chatStore.importChat(file)
    showToast(t('chat.importChatSuccess', { count: count }), 'success')
  } catch (e: any) {
    showToast(t('chat.importChatFailed') + ': ' + e.message, 'error')
  }
  
  ;(event.target as HTMLInputElement).value = ''
}

function fetchSuggestions(options: { autoShow?: boolean, force?: boolean } = {}) {
  if (!showSuggestionButton.value || chatStore.isStreaming) return
  return chatStore.generateSuggestions(!!options.force)
}

function handleToggleSuggestions() {
  if (chatStore.showSuggestions) {
    // 如果已经显示，则隐藏
    chatStore.showSuggestions = false
  } else {
    // 仅复用与当前上下文匹配的建议。
    void fetchSuggestions({ autoShow: true })
  }
}

async function handleOpenUserSettings() {
  if (userStore.user) {
    showUserSettings.value = true
    // 直接在这里调用 API 获取最新数据
    try {
      const result = await userApi.getCharacterLimit()
      characterLimit.value = result
    } catch (e) {
      console.error('Failed to get user data:', e)
    }
  } else {
    editingUserName.value = chatStore.userName || ''
    showUserNameDialog.value = true
  }
}

function handleOpenFriendSelector() {
  if (!backendEnabled) return
  if (userStore.isAnonymous) {
    userStore.requireLogin()
  } else {
    showFriendSelector.value = true
  }
}

async function sendSuggestion(suggestion: string) {
  if (!chatStore.userName || chatStore.userName === t('chat.guest')) {
    editingUserName.value = ''
    showUserNameDialog.value = true
    return
  }
  
  const success = await chatStore.sendMessage(suggestion)
  chatStore.showSuggestions = false
  if (success && autoSwitchAfterSend.value) {
    await chatStore.switchToQuickConversation()
  }
}

async function handleSubmit(text: string, clearInput: () => void) {
  if (!text.trim()) return
  
  if (!chatStore.userName || chatStore.userName === t('chat.guest')) {
    editingUserName.value = ''
    showUserNameDialog.value = true
    return
  }
  
  const success = await chatStore.sendMessage(text)
  if (success) {
    clearInput()
    if (autoSwitchAfterSend.value) {
      await chatStore.switchToQuickConversation()
    }
  }
}

async function saveUserName() {
  if (!editingUserName.value.trim()) return
  try {
    await userStore.updateUserName(editingUserName.value.trim())
  } catch (error) {
    console.error('Failed to save userName:', error)
  }
  showUserNameDialog.value = false
  await promptForIncompleteConfig()
}

async function handleRemoveFriend() {
  if (!chatStore.currentCharacter) return
  
  isRemovingFriend.value = true
  try {
    await userStore.removeFriend(chatStore.currentCharacter.id)
    await chatStore.clearCharacterHistory(chatStore.currentCharacter.id)
    chatStore.setCurrentCharacter(null)
    showRemoveFriendConfirm.value = false
  } catch (error) {
    console.error('Failed to remove friend:', error)
    showToast('删除角色失败', 'error')
  } finally {
    isRemovingFriend.value = false
  }
}

const currentAvatarUrl = ref<string | undefined>(undefined)
const avatarUpdateTrigger = ref<string | undefined>(undefined)

async function loadCurrentCharacterAvatar() {
  if (!chatStore.currentCharacter) {
    currentAvatarUrl.value = undefined
    return
  }
  try {
    const url = await getFriendAvatar(chatStore.currentCharacter)
    currentAvatarUrl.value = url
  } catch (e) {
    console.error('Failed to load avatar:', e)
    currentAvatarUrl.value = undefined
  }
}

function handleAvatarUpdated(characterId: string) {
  clearCharacterAvatarCache(characterId)
  avatarUpdateTrigger.value = characterId
  
  const currentId = chatStore.currentCharacter?.role_play?.id || chatStore.currentCharacter?.id
  if (currentId === characterId) {
    loadCurrentCharacterAvatar()
    loadBackground()
  }
}

function handleUpdateSharedFromModal(value: boolean) {
  editingCharacterMeta.value.shared = value
  userStore.loadLocalFriends()
}

async function openCharacterInfoFromCurrent() {
  if (chatStore.currentCharacter) {
    await handleEditUserCharacterWithErrorHandling(chatStore.currentCharacter)
  }
}

async function loadBackground() {
  const loadVersion = ++backgroundLoadVersion
  let nextCharacterUrl: string | null = null
  let nextCustomUrl: string | null = null

  try {
    const settings = await loadBackgroundSettings()
    const characterId = chatStore.currentCharacter?.role_play?.id || chatStore.currentCharacter?.id

    if (characterId) {
      const blob = await characterGet(characterId)
      if (blob && blob.type?.startsWith('image/')) {
        nextCharacterUrl = URL.createObjectURL(blob)
      }
    }

    if (settings.backgroundMode === 'custom' && settings.selectedBackground) {
      nextCustomUrl = await getBackgroundUrl(settings.selectedBackground)
    }

    if (loadVersion !== backgroundLoadVersion) {
      if (nextCharacterUrl) URL.revokeObjectURL(nextCharacterUrl)
      if (nextCustomUrl) URL.revokeObjectURL(nextCustomUrl)
      return
    }

    if (currentCharacterBgObjectUrl) URL.revokeObjectURL(currentCharacterBgObjectUrl)
    if (currentCustomBgObjectUrl) URL.revokeObjectURL(currentCustomBgObjectUrl)

    currentCharacterBgObjectUrl = nextCharacterUrl
    currentCustomBgObjectUrl = nextCustomUrl
    characterBackgroundUrl.value = nextCharacterUrl
    selectedBackgroundName.value = settings.selectedBackground

    if (settings.backgroundMode === 'custom') {
      if (nextCustomUrl) {
        backgroundMode.value = 'custom'
        backgroundImageUrl.value = nextCustomUrl
      } else {
        backgroundMode.value = 'character'
        selectedBackgroundName.value = null
        backgroundImageUrl.value = nextCharacterUrl
        await selectBackgroundMode('character')
      }
    } else if (settings.backgroundMode === 'none') {
      backgroundMode.value = 'none'
      backgroundImageUrl.value = null
    } else {
      backgroundMode.value = 'character'
      backgroundImageUrl.value = nextCharacterUrl
    }
  } catch (e) {
    if (nextCharacterUrl) URL.revokeObjectURL(nextCharacterUrl)
    if (nextCustomUrl) URL.revokeObjectURL(nextCustomUrl)
    console.error('Failed to load chat background:', e)
  }
}

async function handleSignin() {
  if (!backendEnabled) return
  try {
    await userStore.signin()
  } catch (e: any) {
    showToast(t('chat.signinFailed') + ': ' + e.message, 'error')
  }
}

watch(() => chatStore.error, (newError) => {
  if (newError) {
    showToast(newError, 'error')
    
    if (newError.includes('API Key') || 
        newError.includes(t('chat.modelConfig')) ||
        newError.includes(t('chat.apiConfig'))) {
      showMenuDropdown.value = false
      handlePickerManageModel()
    }
    
    chatStore.error = null
  }
})

watch(() => chatStore.currentCharacter?.role_play?.id || chatStore.currentCharacter?.id, () => {
  loadCurrentCharacterAvatar()
  loadBackground()
})

onMounted(async () => {
  window.addEventListener('storage', handleImportStorage)
  window.addEventListener('pageshow', refreshImportedCards)
  document.addEventListener('visibilitychange', refreshImportedCards)
  document.addEventListener('pointerdown', handleToastOutsidePointer, true)
  document.addEventListener('keydown', handleToastEscape)
  eventBus.on('friend-data-updated', handleFriendDataUpdated)
  const urlParams = new URLSearchParams(window.location.search)
  const tokenFromUrl = urlParams.get('token')
  const isNewFromUrl = urlParams.get('is_new') === 'true'

  if (backendEnabled && tokenFromUrl) {
    try {
      await userStore.loginWithToken(tokenFromUrl, isNewFromUrl)
      window.history.replaceState({}, document.title, window.location.pathname)
      
      if (isNewFromUrl) {
        // 延迟一点时间显示欢迎消息，确保用户数据已加载
        setTimeout(() => {
          showToast(t('chat.welcomeMessage'), 'success')
        }, 500)
      }
    } catch (error) {
      console.error('Failed to login with token:', error)
    }
  }

  if (backendEnabled) {
    chatStore.loadModels()
  } else {
    chatStore.setUseCustomModel(true)
  }
  if (backendEnabled && userStore.isLoggedIn()) {
    loadLikedCharacters()
  }

  try {
    // 先按 ID 读取上次角色，不等待整个角色库解析或默认角色下载。
    const id = chatStore.lastCharacterId
    const [saved] = await Promise.all([
      id && !chatStore.currentCharacter ? getLocalFriend(id).catch(() => null) : null,
      loadCustomModelsFromStorage(),
      userDataStore.load(),
    ])
    if (id && !saved && !chatStore.currentCharacter) await userStore.waitForInitialFriends()
    if (!chatStore.currentCharacter && !chatStore.isLoading) {
      const lastChar = saved || (id && friendCharacters.value.find(c => c.role_play?.id === id || c.id === id))
      if (lastChar) {
        await chatStore.selectCharacter(lastChar)
      } else {
        sidebarOpen.value = true
      }
    }
  } catch (error) {
    console.error('Failed to restore chat:', error)
    chatStore.isLoading = false
    sidebarOpen.value = true
  } finally {
    restoringChat.value = false
  }
  void userStore.loadDefaults()
  loadBackground()
  loadCurrentCharacterAvatar()
})

onUnmounted(() => {
  eventBus.off('friend-data-updated', handleFriendDataUpdated)
  window.removeEventListener('storage', handleImportStorage)
  window.removeEventListener('pageshow', refreshImportedCards)
  document.removeEventListener('visibilitychange', refreshImportedCards)
  document.removeEventListener('pointerdown', handleToastOutsidePointer, true)
  document.removeEventListener('keydown', handleToastEscape)
  dismissToast()
  showMenuDropdown.value = false
  backgroundLoadVersion++
  if (currentCharacterBgObjectUrl) URL.revokeObjectURL(currentCharacterBgObjectUrl)
  if (currentCustomBgObjectUrl) URL.revokeObjectURL(currentCustomBgObjectUrl)
  currentCharacterBgObjectUrl = null
  currentCustomBgObjectUrl = null
})

;(window as any).triggerSlash = async (text: string) => {
  console.log('triggerSlash called from UI:', text)
  if (!text) return
  await chatStore.sendMessage(text)
}
</script>
