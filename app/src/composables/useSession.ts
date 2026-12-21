import { computed, reactive, ref, watch } from 'vue'
import { useEventListener, useLocalStorage } from '@vueuse/core'
import type { Address } from 'viem'
import { queryClient } from '@/queries/queryClient'

function getTokenExpiry(token: string): number | undefined {
  try {
    const payload = token.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    if (!payload) return
    const { exp } = JSON.parse(atob(payload))
    if (typeof exp === 'number' && Number.isFinite(exp)) return exp * 1000
  } catch {
    // Only the server can validate a token; decoding schedules local expiry.
  }
}

function createSession() {
  const address = useLocalStorage<Address>('ownerAddress', '', {
    flush: 'sync',
    writeDefaults: false,
    listenToStorageChanges: false
  })
  const options = {
    flush: 'sync' as const,
    writeDefaults: false,
    listenToStorageChanges: false,
    serializer: { read: (value: string) => value, write: (value: string | null) => value ?? '' }
  }
  const token = useLocalStorage<string | null>('authToken', null, options)
  const legacyName = useLocalStorage<string | null>('name', null, options)
  const legacyNonce = useLocalStorage<string | null>('nonce', null, options)
  const legacyImage = useLocalStorage<string | null>('imageUrl', null, options)
  const verifiedToken = ref<string | null>(null)
  const isAuth = computed(() => verifiedToken.value !== null && verifiedToken.value === token.value)
  let expiryTimer: ReturnType<typeof setTimeout> | undefined

  watch(
    token,
    (nextToken, previousToken) => {
      verifiedToken.value = null
      clearTimeout(expiryTimer)
      if (previousToken && nextToken !== previousToken) queryClient.removeQueries()
    },
    { flush: 'sync' }
  )

  watch(
    address,
    () => {
      verifiedToken.value = null
      clearTimeout(expiryTimer)
    },
    { flush: 'sync' }
  )

  useEventListener(window, 'storage', (event) => {
    if (event.storageArea !== window.localStorage) return
    if (event.key === 'authToken' || event.key === null) token.value = event.newValue
    if (event.key === 'ownerAddress' || event.key === null) address.value = event.newValue || ''
  })

  function setSessionToken(value: string | null) {
    token.value = value
  }

  function setAddress(value: Address) {
    address.value = value
  }

  function clearSession() {
    setSessionToken(null)
    setAddress('')
    // Remove legacy profile copies left by earlier versions.
    legacyName.value = null
    legacyNonce.value = null
    legacyImage.value = null
  }

  function confirmSession(checkedToken: string) {
    if (!checkedToken || checkedToken !== token.value || !address.value) return false
    const expiresAt = getTokenExpiry(checkedToken)
    clearTimeout(expiryTimer)
    if (expiresAt !== undefined) {
      const remaining = expiresAt - Date.now()
      if (remaining <= 0) {
        clearSession()
        return false
      }
      expiryTimer = setTimeout(() => {
        if (token.value === checkedToken) clearSession()
      }, remaining)
    }
    verifiedToken.value = checkedToken
    return true
  }

  return reactive({
    address,
    token,
    isAuth,
    setAddress,
    setSessionToken,
    clearSession,
    confirmSession
  })
}

let session: ReturnType<typeof createSession> | undefined

/** Shared browser session; a stored token is not authenticated until verified. */
export function useSession() {
  return (session ??= createSession())
}
