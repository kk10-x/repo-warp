// The whole flight as pure functions of time, so the preview and the exported
// video are the same thing and any frame can be drawn on its own.

export const INTRO = 2.8
export const PER_REPO = 1.25
export const OUTRO = 4.5
/** World distance between two repository cards. */
export const SPACING = 14
/** 0 = constant speed, close to 1 = nearly stopping at each card. */
const SURGE = 0.82

export const duration = (cards: number) => INTRO + cards * PER_REPO + OUTRO

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const ease = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t) }

/**
 * Camera distance travelled at time t, and its speed. While card k is being
 * read the camera is at k * SPACING, one spacing short of it; between cards it
 * surges.
 */
export function camera(t: number, cards: number): { distance: number; speed: number } {
  const cruise = SPACING / PER_REPO
  // Time measured in cards, with 0 at the moment the first card is read.
  const k = (t - INTRO - PER_REPO / 2) / PER_REPO
  const last = cards - 1
  if (k < 0) return { distance: k * SPACING, speed: cruise }
  if (k >= last) return { distance: (Math.max(0, last) + (k - Math.max(0, last))) * SPACING, speed: cruise }
  const whole = Math.floor(k)
  const u = k - whole
  const turn = 2 * Math.PI * u
  return {
    distance: (whole + u - (SURGE * Math.sin(turn)) / (2 * Math.PI)) * SPACING,
    speed: cruise * (1 - SURGE * Math.cos(turn)),
  }
}

/** Opening mask: 0 = a hairline, 1 = the whole frame. */
export const introReveal = (t: number) => ease((t - 1.7) / 0.9)

/** Mask that grows over the tunnel to show the closing stats card. */
export const outroReveal = (t: number, cards: number) => ease((t - (INTRO + cards * PER_REPO)) / 0.9)
