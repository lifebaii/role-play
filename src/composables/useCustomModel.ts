import { computed, ref, watch } from 'vue'
import { useChatStore } from '@/stores/chat'
import { useUserStore } from '@/stores/user'
import { isUnusedPreset, useModelConfigStore, type ModelConfig } from '@/stores/modelConfig'
import type { CustomModelConfig } from '@/types'

export function useCustomModel() {
  const chatStore = useChatStore()
  const userStore = useUserStore()
  const modelConfigStore = useModelConfigStore()

  const showCustomModelConfig = ref(false)
  const selectedConfigId = ref<string | null>(null)
  const isFetchingModels = ref(false)
  const fetchModelsError = ref('')
  const isLoadingBuiltinModels = ref(false)
  const pendingSwitchToBuiltin = ref(false)
  let initializePromise: Promise<void> | null = null

  const customModelConfigs = computed(() => modelConfigStore.configList)
  const activeCustomModelConfig = computed(() => modelConfigStore.activeConfig)
  const activeCustomModelConfigId = computed(() => modelConfigStore.activeConfigId || '')
  const availableCustomModels = computed(() => {
    const activeId = modelConfigStore.activeConfigId
    if (!activeId) return []
    return (modelConfigStore.modelLists[activeId] || []).map(model => model.id)
  })

  function toChatConfig(config: ModelConfig | null): CustomModelConfig | null {
    if (!config) return null
    return {
      provider: config.provider,
      api_url: config.api_url,
      api_key: config.api_key,
      default_model: config.default_model,
    }
  }

  /**
   * 把当前激活的自定义配置同步到 chat store（API 凭据 + 当前生效模型）。
   *
   * - 不传 modelOverride 时：保留 chatStore 当前已生效的模型，只更新凭据。
   *   这样切换/恢复会话时由 applySessionModelBinding 设置的模型不会被覆盖，
   *   编辑配置里的 API Key / 地址也不会意外改动当前对话的模型。
   * - 传入 modelOverride 时：显式把生效模型改成该值（用户主动选模型、
   *   切换配置、初始化等场景）。
   *
   * 注意：绝不能无条件用 currentSession.modelBinding.customModel 覆盖生效模型。
   * 旧实现每次 sync 都读对话绑定、而 sync 自身又通过 setCustomModelConfig →
   * persistSessionModelBinding 把结果写回该绑定，形成自锁：用户一旦选了新模型，
   * 旧绑定值就会立刻把新选择顶回去，表现为「选择模型时不能切换」。
   */
  function syncActiveConfigToChat(modelOverride?: string) {
    const config = toChatConfig(modelConfigStore.activeConfig)
    if (!config) {
      chatStore.setCustomModelConfig(null)
      return
    }
    const model = modelOverride !== undefined
      ? modelOverride
      : (chatStore.customModelConfig?.default_model || config.default_model)
    chatStore.setCustomModelConfig(
      model !== config.default_model
        ? { ...config, default_model: model }
        : config,
    )
  }

  function isConfigComplete(config: ModelConfig | null) {
    return Boolean(config?.api_url && config?.api_key && config?.default_model)
  }

  function createEmptyConfig(name?: string) {
    const config = modelConfigStore.addConfig(name ? { name } : undefined)
    modelConfigStore.setActive(config.id)
    selectedConfigId.value = config.id
    syncActiveConfigToChat(config.default_model)
    return config
  }

  async function initializeCustomModelConfigs() {
    if (!initializePromise) {
      initializePromise = (async () => {
        await modelConfigStore.load()

        if (modelConfigStore.configs.length === 0) {
          const legacyConfig = chatStore.customModelConfig
          if (legacyConfig && !isUnusedPreset(legacyConfig) && (legacyConfig.api_url || legacyConfig.api_key || legacyConfig.default_model)) {
            const migrated = modelConfigStore.addConfig({
              name: legacyConfig.default_model || legacyConfig.api_url || '默认配置',
              provider: legacyConfig.provider === 'anthropic' || legacyConfig.provider === 'kobold'
                ? legacyConfig.provider
                : 'openai',
              api_url: legacyConfig.api_url || '',
              api_key: legacyConfig.api_key || '',
              default_model: legacyConfig.default_model || '',
            })
            modelConfigStore.setActive(migrated.id)
          } else {
            createEmptyConfig()
          }
        } else if (!modelConfigStore.activeConfigId && modelConfigStore.activeConfig) {
          modelConfigStore.setActive(modelConfigStore.activeConfig.id)
        }

        // 当前对话若已绑定某个配置，恢复该配置与它绑定的模型
        const binding = chatStore.currentSession?.modelBinding
        const boundConfigId = binding?.customConfigId
        if (boundConfigId && modelConfigStore.configs.some(c => c.id === boundConfigId)) {
          modelConfigStore.setActive(boundConfigId)
          selectedConfigId.value = boundConfigId
        } else {
          selectedConfigId.value = modelConfigStore.activeConfigId
        }
        const initialModel = binding?.customModel
          ?? modelConfigStore.activeConfig?.default_model
          ?? ''
        syncActiveConfigToChat(initialModel)
        // 未选中角色/对话时这里不会落库，仅作为默认绑定的来源
        chatStore.setCustomConfigId(modelConfigStore.activeConfigId || '')
      })()
    }
    return initializePromise
  }

  async function promptForIncompleteConfig() {
    await initializeCustomModelConfigs()
    if (!isConfigComplete(modelConfigStore.activeConfig)) {
      selectedConfigId.value = modelConfigStore.activeConfigId
      showCustomModelConfig.value = true
    }
  }

  async function ensureActiveConfig() {
    await initializeCustomModelConfigs()
    return modelConfigStore.activeConfig || createEmptyConfig()
  }

  async function updateCustomModelConfig(field: string, value: string) {
    const activeConfig = await ensureActiveConfig()
    const update: Partial<ModelConfig> = { [field]: value }
    modelConfigStore.updateConfig(activeConfig.id, update)
    // 用户主动选择模型时把新模型设为当前生效模型；改其它字段则保留生效模型
    syncActiveConfigToChat(field === 'default_model' ? value : undefined)
    fetchModelsError.value = ''
  }

  async function createCustomModelConfig() {
    await initializeCustomModelConfigs()
    const config = createEmptyConfig(`配置 ${modelConfigStore.configs.length + 1}`)
    fetchModelsError.value = ''
    return config
  }

  async function selectCustomModelConfig(id: string) {
    await initializeCustomModelConfigs()
    if (!modelConfigStore.configs.some(config => config.id === id)) return
    setActiveConfig(id)
  }

  async function deleteCustomModelConfig(id: string) {
    await initializeCustomModelConfigs()
    if (!modelConfigStore.removeConfig(id)) return
    if (modelConfigStore.configs.length === 0) createEmptyConfig()
    selectedConfigId.value = modelConfigStore.activeConfigId
    syncActiveConfigToChat(modelConfigStore.activeConfig?.default_model || '')
    fetchModelsError.value = ''
  }

  async function fetchCustomModels(configId?: string) {
    await initializeCustomModelConfigs()
    const targetId = configId || modelConfigStore.activeConfigId
    const targetConfig = modelConfigStore.configs.find(config => config.id === targetId)
    if (!targetConfig?.api_url || !targetConfig.api_key) {
      fetchModelsError.value = '请先填写 API 地址和 API Key'
      return
    }

    isFetchingModels.value = true
    fetchModelsError.value = ''
    try {
      const models = await modelConfigStore.refreshModelList(targetConfig.id)
      let autoSelectedModel: string | undefined
      if (!targetConfig.default_model && models[0]) {
        modelConfigStore.updateConfig(targetConfig.id, { default_model: models[0].id })
        autoSelectedModel = models[0].id
      }
      if (targetConfig.id === modelConfigStore.activeConfigId) {
        syncActiveConfigToChat(autoSelectedModel)
      }
    } catch (error: any) {
      fetchModelsError.value = error?.message || '获取模型列表失败，请检查配置'
    } finally {
      isFetchingModels.value = false
    }
  }

  function setActiveConfig(configId: string) {
    if (!modelConfigStore.configs.some(config => config.id === configId)) return
    modelConfigStore.setActive(configId)
    selectedConfigId.value = configId
    chatStore.setUseCustomModel(true)
    // 记录到当前对话，实现「每个对话独立模型」
    chatStore.setCustomConfigId(configId)
    fetchModelsError.value = ''
    // 切换配置时，当前对话改用新配置自身的默认模型
    syncActiveConfigToChat(modelConfigStore.activeConfig?.default_model || '')
  }

  async function switchToBuiltinModel() {
    chatStore.setUseCustomModel(false)
    isLoadingBuiltinModels.value = true
    try {
      await chatStore.loadModels(true)
    } finally {
      isLoadingBuiltinModels.value = false
    }
  }

  async function handleServiceSelect(event: Event) {
    const target = event.target as HTMLSelectElement
    if (target.value === 'custom') {
      chatStore.setUseCustomModel(true)
      pendingSwitchToBuiltin.value = false
      if (!isConfigComplete(modelConfigStore.activeConfig)) showCustomModelConfig.value = true
      return
    }
    if (!userStore.isLoggedIn()) {
      pendingSwitchToBuiltin.value = true
      userStore.requireLogin()
      target.value = 'custom'
      return
    }
    await switchToBuiltinModel()
  }

  watch(() => userStore.user, async newUser => {
    if (newUser && pendingSwitchToBuiltin.value) {
      pendingSwitchToBuiltin.value = false
      await switchToBuiltinModel()
    }
  })

  // 激活配置的凭据（或模型定义）变化时同步凭据，保留当前对话已生效的模型
  watch(
    () => modelConfigStore.activeConfig,
    () => syncActiveConfigToChat(),
    { deep: true },
  )

  // 会话绑定的配置 ID 变化时（切换/恢复对话），激活对应配置并同步；
  // 这里保留 applySessionModelBinding 已设置的、该对话自己的模型
  watch(
    () => chatStore.customConfigId,
    (configId) => {
      if (!configId) return
      if (!modelConfigStore.configs.some(config => config.id === configId)) return

      const isSwitch = configId !== modelConfigStore.activeConfigId
      if (isSwitch) {
        modelConfigStore.setActive(configId)
        selectedConfigId.value = configId
        fetchModelsError.value = ''
      }
      syncActiveConfigToChat()
    },
  )

  return {
    showCustomModelConfig,
    selectedConfigId,
    customModelConfigs,
    activeCustomModelConfig,
    activeCustomModelConfigId,
    availableCustomModels,
    isFetchingModels,
    fetchModelsError,
    isLoadingBuiltinModels,
    pendingSwitchToBuiltin,
    modelConfigStore,
    fetchCustomModels,
    updateCustomModelConfig,
    createCustomModelConfig,
    selectCustomModelConfig,
    deleteCustomModelConfig,
    handleServiceSelect,
    switchToBuiltinModel,
    setActiveConfig,
    initializeCustomModelConfigs,
    promptForIncompleteConfig,
    loadCustomModelsFromStorage: initializeCustomModelConfigs,
  }
}
