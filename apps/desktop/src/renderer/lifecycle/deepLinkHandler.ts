import { extractGroupLink, extractJoinCode, offerGroupLink, offerJoinCode } from '@bitdrop/domain'
import { bridgeApi, hasBridge } from '../api/bridgeApi'

let started = false
let unsubscribe: (() => void) | null = null

export function startDeepLinkHandler(): () => void {
  if (started) return teardown
  if (!hasBridge()) return teardown
  started = true

  unsubscribe = bridgeApi.onDeepLink((url: string) => {
    if (!url.startsWith('bitdrop://')) return
    const groupLink = extractGroupLink(url)
    if (groupLink) {
      offerGroupLink(groupLink)
      return
    }
    const code = extractJoinCode(url)
    if (!code) return
    if (!offerJoinCode(code)) {
      console.warn('deepLinkHandler: ignoring incoming URL — session already active')
    }
  })

  return teardown
}

function teardown(): void {
  if (!started) return
  started = false
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
}
