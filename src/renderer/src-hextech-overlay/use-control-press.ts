import type { HextechRenderer } from '@renderer-shared/shards/hextech'
import { useEventListener } from '@vueuse/core'

interface Press {
  source: 'mouse' | 'windows'
  button: HTMLButtonElement
  at: number
  x: number
  y: number
}

function control(target: EventTarget | null) {
  const button = target instanceof Element ? target.closest('button') : null
  if (!button || button.disabled || !button.closest('[data-interactive]')) return null
  return button
}

export function useControlPress(api: HextechRenderer, enabled: () => boolean) {
  let recent: Press[] = []

  const activate = (press: Press) => {
    if (!enabled() || document.hidden) return
    // Pair the two reports of a press one-to-one, in either delivery order.
    // Consecutive presses from the same source must still advance separate pages.
    recent = recent.filter((item) => Math.abs(press.at - item.at) <= 60)
    const other = recent.findIndex(
      (item) =>
        item.source !== press.source &&
        (item.button === press.button ||
          (Math.abs(item.x - press.x) <= 4 && Math.abs(item.y - press.y) <= 4))
    )
    if (other !== -1) {
      recent.splice(other, 1)
      return
    }

    recent.push(press)
    press.button.click()
  }

  // The game can take the release away from a non-activating window. mousedown
  // also fires when the player is already holding a different mouse button.
  useEventListener(
    document,
    'mousedown',
    (event) => {
      if (event.button !== 0) return
      const button = control(event.target)
      if (!button) return
      event.preventDefault()
      activate({
        source: 'mouse',
        button,
        at: performance.timeOrigin + event.timeStamp,
        x: event.clientX,
        y: event.clientY
      })
    },
    true
  )

  useEventListener(
    document,
    'click',
    (event) => {
      // Ignore the corresponding mouse release. Preserve keyboard and .click() activation.
      if (!event.isTrusted || !event.detail || !control(event.target)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true
  )

  api.onControlPress((press) => {
    const { at } = press
    if (!Number.isFinite(at) || Math.abs(Date.now() - at) > 350) return
    const x = press.x * innerWidth
    const y = press.y * innerHeight
    const button = control(document.elementFromPoint(x, y))
    if (button) activate({ source: 'windows', button, at, x, y })
  })

  useEventListener(document, 'visibilitychange', () => {
    recent = []
  })
}
