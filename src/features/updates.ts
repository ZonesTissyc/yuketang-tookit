import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { latestRelease, newer, releaseVersion, updateChannel } from '../shared/releases'

export const useUpdates = defineStore('updates', () => {
  const version = chrome.runtime.getManifest().version
  const channel = ref<ReturnType<typeof updateChannel>>()
  const available = ref('')
  const dismissed = ref('')
  const prompt = ref('')
  const highlight = computed(() => !!available.value && available.value !== dismissed.value)
  async function read() {
    const state = await chrome.storage.local.get(['releasePrompt', 'releaseLatest', 'releaseDismissed'])
    prompt.value =
      state.releasePrompt === 'welcome' || state.releasePrompt === version ? state.releasePrompt : ''
    dismissed.value = typeof state.releaseDismissed === 'string' ? state.releaseDismissed : ''
    const latest = state.releaseLatest
    available.value =
      channel.value?.manual && typeof latest === 'string' && newer(latest, version) ? latest : ''
  }
  function changed(changes: Record<string, chrome.storage.StorageChange>) {
    if (changes.releasePrompt || changes.releaseLatest || changes.releaseDismissed) void read()
  }
  async function start() {
    chrome.storage.local.onChanged.addListener(changed)
    const info = await chrome.management.getSelf()
    channel.value = updateChannel(info.installType, info.id)
    await read()
    if (!channel.value.manual) return
    try {
      await navigator.locks.request('release-check', async () => {
        const { releaseChecked } = await chrome.storage.local.get('releaseChecked')
        const now = Date.now()
        if (
          typeof releaseChecked === 'number' &&
          releaseChecked <= now &&
          now - releaseChecked < 86400000
        )
          return
        await chrome.storage.local.set({ releaseChecked: now })
        const response = await fetch(latestRelease, {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(6000),
        })
        if (response.ok)
          await chrome.storage.local.set({ releaseLatest: releaseVersion(await response.json()) })
      })
    } catch {
      // 离线或 API 限流时保留上次的有效结果。
    }
  }
  function close() {
    prompt.value = ''
    void chrome.storage.local.remove('releasePrompt')
  }
  function dismiss() {
    dismissed.value = available.value
    void chrome.storage.local.set({ releaseDismissed: available.value })
  }
  return {
    version,
    channel,
    prompt,
    available,
    highlight,
    start,
    close,
    dismiss,
    stop: () => chrome.storage.local.onChanged.removeListener(changed),
  }
})
