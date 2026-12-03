import './styles.css'
import { DEMO } from './demo.ts'
import { H, W } from './draw.ts'
import { exportVideo } from './export.ts'
import { fetchProfile, parseUsername, type Profile } from './github.ts'
import { createWarp, type Warp } from './warp.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const form = $<HTMLFormElement>('form')
const input = $<HTMLInputElement>('user')
const status = $('status')
const stage = $('stage')
const download = $<HTMLButtonElement>('download')
const replay = $<HTMLButtonElement>('replay')
const demo = $<HTMLButtonElement>('demo')
const go = $<HTMLButtonElement>('go')

let warp: Warp | null = null
let current: { profile: Profile; avatar: ImageBitmap | null } | null = null
let started = 0
let frame = 0
let exporting: AbortController | null = null
let request = 0

function say(text: string, bad = false) {
  status.textContent = text
  status.classList.toggle('bad', bad)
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

function play() {
  cancelAnimationFrame(frame)
  started = performance.now()
  const loop = (now: number) => {
    if (!warp) return
    const t = Math.max(0, (now - started) / 1000)
    warp.render(t % (warp.duration + 1.5)) // hold the stats, then start over
    frame = requestAnimationFrame(loop)
  }
  frame = requestAnimationFrame(loop)
}

function show(profile: Profile, avatar: ImageBitmap | null) {
  cancelAnimationFrame(frame)
  warp?.dispose()
  warp = null
  // A fresh canvas each time: a disposed WebGL context is not reused.
  const canvas = document.createElement('canvas')
  canvas.width = W / 2
  canvas.height = H / 2
  stage.replaceChildren(canvas)
  warp = createWarp(canvas, profile, avatar)
  current = { profile, avatar }
  download.disabled = replay.disabled = false
  play()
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
    show(profile, avatar)
    history.replaceState(null, '', `?user=${encodeURIComponent(profile.login)}`)
    say(profile.truncated ? 'Showing the most recently pushed 300 repositories.' : '')
  } catch (err) {
    if (mine === request) say((err as Error).message, true)
  } finally {
    if (mine === request) go.disabled = false
  }
}

function showDemo() {
  request++
  go.disabled = false
  show(DEMO, null)
  history.replaceState(null, '', '?demo')
  say('This is a made-up account. Type a username to fly through a real one.')
}

async function save() {
  if (exporting) return exporting.abort()
  if (!current) return
  exporting = new AbortController()
  cancelAnimationFrame(frame)
  form.inert = true
  demo.disabled = replay.disabled = true
  download.textContent = 'Cancel'
  try {
    const { profile, avatar } = current
    const video = await exportVideo(profile, avatar, (done) => say(`Rendering video… ${Math.round(done * 100)}%`), exporting.signal)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(video.blob)
    link.download = `repo-warp-${profile.login}.${video.extension}`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    say(`Saved ${link.download} (${(video.blob.size / 1e6).toFixed(1)} MB).`)
  } catch (err) {
    if ((err as Error).name === 'AbortError') say('Cancelled.')
    else say((err as Error).message, true)
  } finally {
    exporting = null
    form.inert = false
    demo.disabled = replay.disabled = false
    download.textContent = 'Download video'
    play()
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault()
  void load(input.value)
})
demo.addEventListener('click', showDemo)
replay.addEventListener('click', play)
download.addEventListener('click', () => void save())

const params = new URLSearchParams(location.search)
const asked = params.get('user')
if (asked) {
  input.value = asked
  void load(asked)
} else {
  showDemo()
}
