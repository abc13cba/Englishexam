export type UsageEvent = 'home_view' | 'review_start' | 'theme_switch' | 'meaning_use'
export type Theme = 'light' | 'dark'
export type ReviewButtonVariant = 'solid' | 'outline'
export type UsageCount = { event: UsageEvent; theme: Theme; variant: ReviewButtonVariant; total: number }

const variantKey = 'readon-review-button-v1'
const consentKey = 'readon-disable-usage'
const recorded = new Set<string>()

export function readReviewButtonVariant(): ReviewButtonVariant {
  let variant: ReviewButtonVariant = Math.random() < 0.5 ? 'solid' : 'outline'
  try {
    const stored = localStorage.getItem(variantKey)
    if (stored === 'solid' || stored === 'outline') return stored
    localStorage.setItem(variantKey, variant)
  } catch {
    variant = 'solid'
  }
  return variant
}

export function readUsageEnabled() {
  try {
    return localStorage.getItem(consentKey) !== '1'
  } catch {
    return false
  }
}

export function writeUsageEnabled(enabled: boolean) {
  try {
    localStorage.setItem(consentKey, enabled ? '0' : '1')
  } catch {
    // The in-memory choice still applies to this page.
  }
}

export function recordUsage(
  event: UsageEvent,
  theme: Theme,
  variant: ReviewButtonVariant,
  options?: { isAdmin?: boolean },
) {
  const key = `readon-usage-v1:${event}:${theme}:${variant}`
  if (recorded.has(key)) return
  try {
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
  } catch {
    // Deduplicate for the lifetime of this page when session storage is unavailable.
  }
  recorded.add(key)
  void fetch('/api/usage', {
    method: 'POST',
    credentials: options?.isAdmin ? 'same-origin' : 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, theme, variant }),
    keepalive: true,
  }).catch(() => {})
}
