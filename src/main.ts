import './styles.css'
import { DEMO } from './demo.ts'
import { exportVideo } from './export.ts'
import { fetchProfile, parseUsername, type Profile } from './github.ts'
import { createWarp, type Warp } from './warp.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const form = $<HTMLFormElement>('form')
const input = $<HTMLInputElement>('user')
const go = $<HTMLButtonElement>('go')
const stage = $('stage')
const home = $('home')
const end = $('end')
const download = $<HTMLButtonElement>('download')
const replay = $<HTMLButtonElement>('replay')
const demo = $<HTMLButtonElement>('demo')
const again = $<HTMLButtonElement>('again')

/** home: search box over a drifting tunnel. playing: only the film. ended: its choices. */
type State = 'home' | 'playing' | 'ended'

let state: State = 'home'
let warp: Warp | null = null
let current: { profile: Profile; avatar: ImageBitmap | null } = { profile: DEMO, avatar: null }
let started = 0
let frame = 0
let exporting: AbortController | null = null
let request = 0

function say(text: string, bad = false) {
  for (const el of [$('status'), $('end-status')]) {
    el.textContent = text
    el.classList.toggle('bad', bad)
  }
}

function enter(next: State) {
  state = next
  document.body.dataset.state = next
  home.hidden = next !== 'home'
  end.hidden = next !== 'ended'
}

/** The avatar as pixels WebGL may read; the film works without it. */
async function loadAvatar(url: string) {
  if (!url) return null
  try {
    const res = await fetch(url)
    return res.ok ? await createImageBitmap(await res.blob()) : null
  } catch {
    return null
  }
}

function screenSize() {
  const ratio = Math.min(devicePixelRatio, 1.5, 2400 / Math.max(innerWidth, innerHeight))
  return [Math.max(1, Math.round(innerWidth * ratio)), Math.max(1, Math.round(innerHeight * ratio))] as const
}

function mount(profile: Profile, avatar: ImageBitmap | null) {
  cancelAnimationFrame(frame)
  warp?.dispose()
  // A fresh canvas each time: a disposed WebGL context is not reused.
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = screenSize()
  stage.replaceChildren(canvas)
  warp = createWarp(canvas, profile, avatar)
  current = { profile, avatar }
}

function loop(now: number) {
  if (!warp) return
  const t = Math.max(0, (now - started) / 1000)
  if (state === 'home') warp.drift(t)
  else warp.render(t) // past the end, the tunnel keeps rushing behind the numbers
  if (state === 'playing' && t >= warp.duration) arrive()
  frame = requestAnimationFrame(loop)
}

function run() {
  cancelAnimationFrame(frame)
  started = performance.now()
  frame = requestAnimationFrame(loop)
}

function play() {
  say('')
  enter('playing')
  ;(document.activeElement as HTMLElement | null)?.blur()
  run()
}

function arrive() {
  enter('ended')
  download.focus({ preventScroll: true })
}

/** Jumps straight to the closing card. */
function skip() {
  if (!warp) return
  started = performance.now() - warp.duration * 1000
  arrive()
}

function goHome() {
  request++
  exporting?.abort()
  go.disabled = false
  say('')
  mount(DEMO, null)
  enter('home')
  history.replaceState(null, '', location.pathname)
  run()
}

async function load(raw: string) {
  const login = parseUsername(raw)
  if (!login) return say('That does not look like a GitHub username.', true)
  const mine = ++request
  say(`Fetching @${login}…`)
  go.disabled = true
  try {
    const profile = await fetchProfile(login)
    const avatar = await loadAvatar(profile.avatar)
    if (mine !== request) return
    if (!profile.repos.length) return say(`@${profile.login} has no public repositories to fly past.`, true)
    mount(profile, avatar)
    history.replaceState(null, '', `?user=${encodeURIComponent(profile.login)}`)
    play()
    if (profile.truncated) say('Showing the most recently pushed 300 repositories.')
  } catch (err) {
    if (mine === request) say((err as Error).message, true)
  } finally {
    if (mine === request) go.disabled = false
  }
}

function showDemo() {
  request++
  go.disabled = false
  mount(DEMO, null)
  history.replaceState(null, '', '?demo')
  play()
}

async function save() {
  if (exporting) return exporting.abort()
  const controller = (exporting = new AbortController())
  replay.disabled = demo.disabled = true
  download.textContent = 'Cancel'
  try {
    const { profile, avatar } = current
    const video = await exportVideo(profile, avatar, (done) => say(`Rendering video… ${Math.round(done * 100)}%`), controller.signal)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(video.blob)
    link.download = `repo-warp-${profile.login}.${video.extension}`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    say(`Saved ${link.download} (${(video.blob.size / 1e6).toFixed(1)} MB).`)
  } catch (err) {
    if ((err as Error).name !== 'AbortError') say((err as Error).message, true)
    else if (state === 'ended') say('Cancelled.')
  } finally {
    exporting = null
    replay.disabled = demo.disabled = false
    download.textContent = 'Download video'
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault()
  void load(input.value)
})
$('try').addEventListener('click', showDemo)
demo.addEventListener('click', showDemo)
replay.addEventListener('click', () => { exporting?.abort(); play() })
again.addEventListener('click', () => { goHome(); input.select() })
download.addEventListener('click', () => void save())
// While the film plays there is nothing on screen: a tap skips to the end.
stage.addEventListener('click', () => { if (state === 'playing') skip() })
addEventListener('keydown', (e) => { if (e.key === 'Escape' && state !== 'home') goHome() })
addEventListener('resize', () => warp?.resize(...screenSize()))

const params = new URLSearchParams(location.search)
const asked = params.get('user')
if (params.has('demo')) {
  showDemo()
} else {
  goHome()
  if (asked) {
    input.value = asked
    history.replaceState(null, '', `?user=${encodeURIComponent(asked)}`)
    void load(asked)
  }
}
