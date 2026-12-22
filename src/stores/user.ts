import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { setLocalUserName, getLocalUserName } from '@/utils/anonymousUser';
import { getLocalFriends, addLocalFriend, addOnlineFriendFromBlob, removeLocalFriend, clearFriendsCache, type LocalFriend, sortFriendsByMeta } from '@/utils/localFriendStorage';
import { userApi, charactersApi } from '@/api';
import { eventBus } from '@/utils/eventBus';
import { config } from '@/utils/config';
import { i18n } from '@/locales';
import { initializeDefaultCharacters } from '@/utils/defaultCharacters';

export interface User {
  id: string;
  login: string;
  name: string;
  avatarUrl: string;
  quota: number;
  totalChats: number;
  lastSigninDate: string | null;
  userName: string;
}

export const useUserStore = defineStore('user', () => {
  const user = ref<User | null>(null);
  const token = ref<string | null>(config.backendEnabled ? localStorage.getItem('user_token') || null : null);
  const isAuthenticating = ref(false);
  const signinMessage = ref('');
  const friendCharacters = ref<LocalFriend[]>([]);
  const isLoadingFriends = ref(false);
  const showLoginModal = ref(false);
  const localUserName = ref<string | null>(null);
  
  if (typeof localStorage !== 'undefined') {
    const savedUserData = config.backendEnabled ? localStorage.getItem('user_data') : null;
    if (savedUserData) {
      try {
        user.value = JSON.parse(savedUserData);
      } catch {
      }
    }
    localUserName.value = getLocalUserName();
  }

  // 监听用户登录过期事件
  let isLogoutListenerInitialized = false;
  
  const handleUserLogout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('role_play_unique_models');
  };

  const handleFriendOrderChanged = () => {
    const sortedFriends = sortFriendsByMeta([...friendCharacters.value]);
    friendCharacters.value = sortedFriends;
  };

  const initEventListeners = () => {
    if (isLogoutListenerInitialized) return;
    isLogoutListenerInitialized = true;
    eventBus.on('user-logout', handleUserLogout);
    eventBus.on('friend-order-changed', handleFriendOrderChanged);
  };

  // 确保 store 初始化时注册监听器
  initEventListeners();

  const loadLocalFriends = async () => {
    clearFriendsCache();
    const localFriends = await getLocalFriends();
    const sortedFriends = sortFriendsByMeta(localFriends);
    friendCharacters.value = [...sortedFriends];
  };

  // 复用首次加载，避免聊天页在角色列表就绪前查找上次对话。
  const initialFriends = typeof localStorage !== 'undefined'
    ? loadLocalFriends().catch(error => console.error('Failed to load local friends:', error))
    : Promise.resolve();

  const defaultsPending = ref(false);
  const defaultsFailed = ref(false);
  async function loadDefaults() {
    if (defaultsPending.value) return;
    defaultsPending.value = true;
    defaultsFailed.value = false;
    try {
      await initialFriends;
      await initializeDefaultCharacters(friend => {
        const id = friend.role_play?.id || friend.id;
        const index = friendCharacters.value.findIndex(item => (item.role_play?.id || item.id) === id);
        if (index === -1) {
          friendCharacters.value = sortFriendsByMeta([friend, ...friendCharacters.value]);
        } else {
          friendCharacters.value[index] = friend;
          eventBus.emit('friend-data-updated', friend);
        }
      });
    } catch (error) {
      defaultsFailed.value = true;
      console.warn('默认角色未完全下载，可继续使用本地角色', error);
    } finally {
      defaultsPending.value = false;
    }
  }

  const isLoggedIn = () => {
    return config.backendEnabled && !!token.value && !!user.value;
  };
  
  const isLoggedInValue = computed(() => {
    return config.backendEnabled && !!token.value && !!user.value;
  });

  const isAnonymous = computed(() => {
    return !config.backendEnabled || !token.value || !user.value;
  });

  const hasQuota = () => {
    return user.value?.quota ?? 0 > 0;
  };

  const effectiveUserName = computed(() => {
    if (user.value?.userName) {
      return user.value.userName;
    }
    if (user.value?.name) {
      return user.value.name;
    }
    if (localUserName.value) {
      return localUserName.value;
    }
    return '';
  });

  const setToken = (newToken: string | null) => {
    if (!config.backendEnabled && newToken) return;
    token.value = newToken;
    if (newToken) {
      localStorage.setItem('user_token', newToken);
    } else {
      localStorage.removeItem('user_token');
    }
  };

  const setUser = (newUser: User | null) => {
    if (!config.backendEnabled && newUser) return;
    user.value = newUser;
    if (newUser) {
      localStorage.setItem('user_data', JSON.stringify(newUser));
    } else {
      localStorage.removeItem('user_data');
    }
  };

  const clearSigninMessage = () => {
    signinMessage.value = '';
  };

  const loginWithToken = async (newToken: string, isNewUser: boolean = false) => {
    if (!config.backendEnabled) {
      throw new Error('纯前端模式不支持登录');
    }

    try {
      isAuthenticating.value = true;
      setToken(newToken);
      const result = await userApi.verify();
      setUser(result.user);
      
      if (isNewUser) {
        // 新用户特殊处理，通过 eventBus 发送事件
        eventBus.emit('new-user-welcome');
      }
      
      return result;
    } catch (error) {
      setToken(null);
      setUser(null);
      throw error;
    } finally {
      isAuthenticating.value = false;
    }
  };

  const verify = async () => {
    if (!config.backendEnabled) {
      return { user: null };
    }

    if (!token.value) {
      return { user: null };
    }
    
    if (user.value) {
      userApi.verify()
        .then(result => {
          setUser(result.user);
        })
        .catch(error => {
          // 检查错误处理逻辑和 API 层已经处理了 401 的情况
          // 这里不需要再清除 token，因为 API 层已经处理了
          console.log('[UserStore] verify failed:', error.message);
        });
      return { user: user.value };
    }
    
    try {
      isAuthenticating.value = true;
      const result = await userApi.verify();
      setUser(result.user);
      return result;
    } catch (error) {
      // 错误处理逻辑和 API 层已经处理了 401 的情况
      // 其他错误不清除 token
      console.log('[UserStore] verify failed:', error);
      isAuthenticating.value = false;
      throw error;
    } finally {
      isAuthenticating.value = false;
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    signinMessage.value = '';
    localStorage.removeItem('role_play_unique_models');
  };

  const requireLogin = () => {
    if (!config.backendEnabled) return;
    showLoginModal.value = true;
  };

  const closeLoginModal = () => {
    showLoginModal.value = false;
  };

  const signin = async () => {
    if (!config.backendEnabled) {
      throw new Error('纯前端模式不支持签到');
    }

    try {
      const result = await userApi.signin();
      setUser(result.user);
      signinMessage.value = i18n.global.t('user.signinSuccess', { count: result.bonusQuota });
      setTimeout(() => {
        signinMessage.value = '';
      }, 3000);
      return result;
    } catch (error: any) {
      signinMessage.value = error.message;
      setTimeout(() => {
        signinMessage.value = '';
      }, 3000);
      throw error;
    }
  };

  const canSigninToday = () => {
    if (!user.value?.lastSigninDate) {
      return true;
    }
    const today = new Date().toISOString().split('T')[0];
    return user.value.lastSigninDate !== today;
  };

  const addFriend = async (character: any) => {
    const newFriend = await addLocalFriend(character);
    const exists = friendCharacters.value.some(f => 
      f.role_play?.id === newFriend.role_play?.id || 
      (f.role_play?.originalId && f.role_play.originalId === newFriend.role_play?.originalId)
    );
    if (!exists) {
      friendCharacters.value.unshift(newFriend);
    }
    return newFriend;
  };

  const addOnlineFriendCharacter = async (characterId: string, sourceUrl?: string, addType: 'add' | 'import' = 'import') => {
    try {
      let blob: Blob
      let contentType: string;
      
      if (sourceUrl) {
        // 添加时间戳禁用缓存
        const url = new URL(sourceUrl, window.location.origin)
        url.searchParams.set('t', Date.now().toString())
        
        const response = await fetch(url.toString(), { cache: 'no-store' });
        if (!response.ok) {
          throw new Error(i18n.global.t('error.fetchCharacterFailed'));
        }
        blob = await response.blob();
        contentType = response.headers.get('Content-Type') || 'application/octet-stream';
      } else {
        const result = await charactersApi.getRaw(characterId);
        blob = result.blob;
        contentType = result.contentType;
      }
      
      const newFriend = await addOnlineFriendFromBlob(blob, contentType, characterId, characterId, addType);
      
      const exists = friendCharacters.value.some(f => 
        f.role_play?.id === newFriend.role_play?.id
      );
      if (!exists) {
        friendCharacters.value.unshift(newFriend);
      }
      
      console.log(`[UserStore] Added online friend: ${characterId}, addType: ${addType}`);
      return newFriend;
    } catch (error) {
      console.error('[UserStore] Failed to add online friend:', error);
      throw error;
    }
  };

  const addLocalFriendCharacter = async (character: any) => {
    const newFriend = await addLocalFriend(character);
    const exists = friendCharacters.value.some(f => 
      f.role_play?.id === newFriend.role_play?.id || 
      (f.role_play?.originalId && f.role_play.originalId === newFriend.role_play?.originalId)
    );
    if (!exists) {
      friendCharacters.value.unshift(newFriend);
    }
    return newFriend;
  };

  const removeFriend = async (characterId: string) => {
    await removeLocalFriend(characterId);
    friendCharacters.value = friendCharacters.value.filter(f => f.role_play?.id !== characterId);
    
    if (isLoggedIn()) {
      try {
        await userApi.removeFriend(characterId);
      } catch (error) {
        console.error('[UserStore] Failed to delete character from server:', error);
      }
    }
    
    return { user: user.value };
  };

  const updateUserName = async (userName: string) => {
    setLocalUserName(userName);
    localUserName.value = userName;
    
    if (isLoggedIn()) {
      try {
        const result = await userApi.updateUserName(userName);
        if (result.user) {
          setUser(result.user);
        }
        return { user: user.value };
      } catch (error) {
        console.error('Failed to update userName on server:', error);
        return { user: user.value };
      }
    }
    
    return { user: user.value };
  };

  const loadFriends = async () => {
    const localFriends = await getLocalFriends();
    friendCharacters.value = localFriends;
  };

  return {
    user,
    token,
    isAuthenticating,
    signinMessage,
    friendCharacters,
    isLoadingFriends,
    showLoginModal,
    isAnonymous,
    effectiveUserName,
    isLoggedIn,
    hasQuota,
    setToken,
    setUser,
    clearSigninMessage,
    loginWithToken,
    verify,
    logout,
    requireLogin,
    closeLoginModal,
    signin,
    canSigninToday,
    addFriend,
    addOnlineFriendCharacter,
    addLocalFriendCharacter,
    removeFriend,
    updateUserName,
    loadFriends,
    waitForInitialFriends: () => initialFriends,
    defaultsPending,
    defaultsFailed,
    loadDefaults,
    loadLocalFriends
  };
});
