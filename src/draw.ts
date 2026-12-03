// Everything with text is painted on 2D canvases and handed to WebGL, because
// only what is on the WebGL canvas ends up in the video.
import type { Profile, Repo, Stats } from './github.ts'

export const W = 1080
export const H = 1920
const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif'
const MONO = 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace'

const KNOWN: Record<string, string> = {
  JavaScript: '#f1e05a', TypeScript: '#4a90ff', Python: '#4fa3e0', 'C++': '#f34b7d', C: '#9aa4b2',
  'C#': '#4cc95a', Java: '#e8923a', Go: '#29d3e8', Rust: '#e8a27a', Ruby: '#e0475b', PHP: '#8c93d9',
  Swift: '#ff6a45', Kotlin: '#a97bff', HTML: '#ff6a3d', CSS: '#9b6bff', Shell: '#89e051',
  Dart: '#2fd6c3', Lua: '#6c7cff', 'Jupyter Notebook': '#ff9f45', Vue: '#41d696', Svelte: '#ff5a36',
}

export function languageColor(name: string): string {
  if (!name) return '#8b87a8'
  if (KNOWN[name]) return KNOWN[name]
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${hash} 70% 62%)`
}

function canvas(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  return { el, g: el.getContext('2d')! }
}

/** Shortens text with an ellipsis until it fits. */
function fit(g: CanvasRenderingContext2D, text: string, max: number) {
  if (g.measureText(text).width <= max) return text
  let s = text
  while (s && g.measureText(`${s}…`).width > max) s = s.slice(0, -1)
  return `${s.trimEnd()}…`
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number, lines: number) {
  const out: string[] = []
  const words = text.split(/\s+/).filter(Boolean)
  while (words.length && out.length < lines) {
    let line = words.shift()!
    while (words.length && g.measureText(`${line} ${words[0]}`).width <= max) line += ` ${words.shift()}`
    if (out.length === lines - 1 && words.length) line += ` ${words.join(' ')}`
    out.push(fit(g, line, max))
  }
  return out
}

export const CARD_W = 1024
export const CARD_H = 660

export function repoCard(repo: Repo): HTMLCanvasElement {
  const { el, g } = canvas(CARD_W, CARD_H)
  const color = languageColor(repo.language)
  g.beginPath()
  g.roundRect(8, 8, CARD_W - 16, CARD_H - 16, 40)
  g.fillStyle = 'rgba(14, 11, 30, 0.94)'
  g.fill()
  g.lineWidth = 6
  g.strokeStyle = color
  g.stroke()

  g.textBaseline = 'alphabetic'
  g.fillStyle = color
  g.font = `600 40px ${MONO}`
  g.fillText(String(new Date(repo.created).getUTCFullYear()), 64, 100)
  g.fillStyle = '#ffffff'
  g.font = `800 92px ${FONT}`
  g.fillText(fit(g, repo.name, CARD_W - 128), 64, 220)
  g.fillStyle = '#c3bddd'
  g.font = `400 48px ${FONT}`
  wrap(g, repo.description || 'No description.', CARD_W - 128, 4)
    .forEach((line, i) => g.fillText(line, 64, 316 + i * 62))

  g.fillStyle = color
  g.beginPath()
  g.arc(82, 584, 18, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#ffffff'
  g.font = `600 44px ${FONT}`
  g.fillText(repo.language || 'Other', 118, 600)
  g.textAlign = 'right'
  g.fillText(`★ ${repo.stars.toLocaleString('en-US')}    ⑂ ${repo.forks.toLocaleString('en-US')}`, CARD_W - 64, 600)
  return el
}

function avatarCircle(g: CanvasRenderingContext2D, avatar: CanvasImageSource | null, x: number, y: number, r: number, initial: string) {
  g.save()
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.clip()
  if (avatar) g.drawImage(avatar, x - r, y - r, r * 2, r * 2)
  else {
    g.fillStyle = '#3b2f7a'
    g.fillRect(x - r, y - r, r * 2, r * 2)
    g.fillStyle = '#ffffff'
    g.font = `800 ${r}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(initial.toUpperCase(), x, y)
  }
  g.restore()
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.lineWidth = 6
  g.strokeStyle = '#ffffff'
  g.stroke()
}

/** Opening title, drawn on the black frame before the tunnel is revealed. */
export function titleCard(profile: Profile, stats: Stats, avatar: CanvasImageSource | null): HTMLCanvasElement {
  const { el, g } = canvas(W, H)
  avatarCircle(g, avatar, W / 2, 620, 190, profile.login[0])
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#ffffff'
  g.font = `800 88px ${FONT}`
  g.fillText(fit(g, profile.name, 960), W / 2, 1300)
  g.fillStyle = '#a99fd6'
  g.font = `500 48px ${MONO}`
  g.fillText(fit(g, `@${profile.login}`, 960), W / 2, 1390)
  g.fillText(`${stats.repos} repositories since ${stats.since}`, W / 2, 1470)
  return el
}

export function statsCard(profile: Profile, stats: Stats, avatar: CanvasImageSource | null): HTMLCanvasElement {
  const { el, g } = canvas(W, H)
  g.shadowColor = 'rgba(0, 0, 0, 0.9)'
  g.shadowBlur = 24
  avatarCircle(g, avatar, W / 2, 290, 140, profile.login[0])
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#ffffff'
  g.font = `800 72px ${FONT}`
  g.fillText(fit(g, `@${profile.login}`, 960), W / 2, 540)

  const numbers: [string, string][] = [
    [stats.repos.toLocaleString('en-US') + (profile.truncated ? '+' : ''), 'repositories'],
    [stats.stars.toLocaleString('en-US'), 'stars earned'],
    [String(stats.since), 'on GitHub since'],
  ]
  numbers.forEach(([value, label], i) => {
    const y = 720 + i * 190
    g.fillStyle = '#ffffff'
    g.font = `800 120px ${FONT}`
    g.fillText(value, W / 2, y)
    g.fillStyle = '#a99fd6'
    g.font = `500 40px ${FONT}`
    g.fillText(label, W / 2, y + 60)
  })

  stats.languages.forEach((lang, i) => {
    const y = 1300 + i * 90
    g.fillStyle = '#ffffff'
    g.font = `600 40px ${FONT}`
    g.textAlign = 'left'
    g.fillText(fit(g, lang.name, 620), 140, y)
    g.textAlign = 'right'
    g.fillText(`${Math.round(lang.share * 100)}%`, W - 140, y)
    g.fillStyle = '#2a2250'
    g.fillRect(140, y + 18, W - 280, 14)
    g.fillStyle = languageColor(lang.name)
    g.fillRect(140, y + 18, (W - 280) * lang.share, 14)
  })

  g.textAlign = 'center'
  g.fillStyle = '#6f66a0'
  g.font = `500 34px ${MONO}`
  g.fillText('repo warp', W / 2, 90)
  return el
}

export const SHADE = 256

/** Dims the tunnel behind the closing numbers, most in the middle. */
export function backdrop(): HTMLCanvasElement {
  const { el, g } = canvas(SHADE, SHADE)
  const shade = g.createRadialGradient(SHADE / 2, SHADE / 2, 0, SHADE / 2, SHADE / 2, SHADE * 0.62)
  shade.addColorStop(0, 'rgba(7, 6, 13, 0.82)')
  shade.addColorStop(0.55, 'rgba(7, 6, 13, 0.66)')
  shade.addColorStop(1, 'rgba(7, 6, 13, 0.2)')
  g.fillStyle = shade
  g.fillRect(0, 0, SHADE, SHADE)
  return el
}

/** Small caption that stays on screen during the flight. */
export function caption(profile: Profile): HTMLCanvasElement {
  const { el, g } = canvas(W, 120)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#ffffff'
  g.shadowColor = '#000000'
  g.shadowBlur = 16
  g.font = `600 42px ${MONO}`
  g.fillText(fit(g, `@${profile.login}`, 960), W / 2, 60)
  return el
}
