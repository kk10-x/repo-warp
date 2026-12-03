// The tunnel. `render(t)` draws the frame for time t and nothing else changes,
// so the preview can scrub and the exporter can render frame by frame.
import * as THREE from 'three'
import { pickFlight, summarize, type Profile } from './github.ts'
import { CARD_H, CARD_W, H, SHADE, W, backdrop, caption, languageColor, repoCard, statsCard, titleCard } from './draw.ts'
import { PER_REPO, SPACING, camera, duration, ease, introReveal, outroReveal } from './timeline.ts'

const STARS = 1400
const FIELD = 160 // depth over which stars repeat
const TILE_COLUMNS = 8
const TILE_RINGS = 14
const TILE_GAP = 11
const RADIUS = 11

/** Small seeded generator: the same user always gets the same sky. */
function random(seed: string) {
  let a = 2166136261
  for (const ch of seed) a = Math.imul(a ^ ch.charCodeAt(0), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const streakVertex = /* glsl */ `
uniform float uTravel;
uniform float uStretch;
attribute vec3 home;
attribute vec2 corner; // x: which side (-1, 1), y: 0 head, 1 tail
attribute vec3 tint;
varying vec3 vTint;
void main() {
  float z = mod(home.z + uTravel, ${FIELD.toFixed(1)}) - ${(FIELD - 8).toFixed(1)};
  // A thin ribbon, widened across the line of flight so it shows in the video.
  vec2 across = normalize(vec2(-home.y, home.x));
  vec3 p = vec3(home.xy + across * corner.x * 0.035, z - corner.y * uStretch);
  vTint = tint * clamp(1.0 + z / ${(FIELD * 0.9).toFixed(1)}, 0.0, 1.0) * (1.0 - corner.y * 0.85);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`
const streakFragment = /* glsl */ `
varying vec3 vTint;
void main() { gl_FragColor = vec4(vTint, 1.0); }
`

export interface Warp {
  duration: number
  render(t: number): void
  /** The empty tunnel drifting, for behind the search box. */
  drift(t: number): void
  /** Fit a screen of any shape. The video is always W by H. */
  resize(width: number, height: number): void
  dispose(): void
}

export function createWarp(target: HTMLCanvasElement, profile: Profile, avatar: CanvasImageSource | null): Warp {
  const flight = pickFlight(profile.repos)
  const stats = summarize(profile)
  const rand = random(profile.login.toLowerCase())

  const renderer = new THREE.WebGLRenderer({ canvas: target, antialias: true })
  renderer.setPixelRatio(1)
  renderer.setSize(target.width, target.height, false)
  renderer.autoClear = false

  const owned: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => { owned.push(x); return x }
  const texture = (source: HTMLCanvasElement) => {
    const t = keep(new THREE.CanvasTexture(source))
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = renderer.capabilities.getMaxAnisotropy()
    return t
  }

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#07060d')
  scene.fog = new THREE.Fog('#07060d', 30, 120)
  const view = new THREE.PerspectiveCamera(70, W / H, 0.1, 220)

  // --- light streaks ---
  const colors = (flight.length ? flight.map((r) => languageColor(r.language)) : ['#8b87a8'])
    .map((c) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace))
  const home = new Float32Array(STARS * 12)
  const corner = new Float32Array(STARS * 8)
  const tint = new Float32Array(STARS * 12)
  const index = new Uint32Array(STARS * 6)
  for (let i = 0; i < STARS; i++) {
    const angle = rand() * Math.PI * 2
    const r = 3.5 + rand() * 20
    const point = [Math.cos(angle) * r, Math.sin(angle) * r, rand() * FIELD]
    const color = rand() < 0.45 ? new THREE.Color(0.8, 0.82, 1) : colors[Math.floor(rand() * colors.length)]
    for (let v = 0; v < 4; v++) {
      home.set(point, i * 12 + v * 3)
      tint.set([color.r, color.g, color.b], i * 12 + v * 3)
      corner.set([v % 2 ? 1 : -1, v < 2 ? 0 : 1], i * 8 + v * 2)
    }
    index.set([0, 1, 2, 2, 1, 3].map((v) => i * 4 + v), i * 6)
  }
  const streaks = keep(new THREE.BufferGeometry())
  streaks.setIndex(new THREE.BufferAttribute(index, 1))
  streaks.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STARS * 12), 3))
  streaks.setAttribute('home', new THREE.BufferAttribute(home, 3))
  streaks.setAttribute('corner', new THREE.BufferAttribute(corner, 2))
  streaks.setAttribute('tint', new THREE.BufferAttribute(tint, 3))
  const streakMaterial = keep(new THREE.ShaderMaterial({
    vertexShader: streakVertex,
    fragmentShader: streakFragment,
    uniforms: { uTravel: { value: 0 }, uStretch: { value: 1 } },
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
  }))
  const lines = new THREE.Mesh(streaks, streakMaterial)
  lines.frustumCulled = false
  scene.add(lines)

  // --- repository cards ---
  const cardTextures = flight.map((r) => texture(repoCard(r)))
  const cardGeometry = keep(new THREE.PlaneGeometry(8.6, (8.6 * CARD_H) / CARD_W))
  const cards = cardTextures.map((map, i) => {
    const material = keep(new THREE.MeshBasicMaterial({ map, transparent: true, fog: true }))
    const mesh = new THREE.Mesh(cardGeometry, material)
    const side = i % 2 ? 1 : -1
    mesh.userData = { side, lift: (rand() - 0.5) * 2.4, depth: (i + 1) * SPACING }
    scene.add(mesh)
    return mesh
  })

  // --- tunnel walls: dim copies of the cards, stretched by speed ---
  const tileGeometry = keep(new THREE.PlaneGeometry(1, 1))
  const tiles: THREE.Mesh[] = []
  const tileMaterials = cardTextures.map((map) => keep(new THREE.MeshBasicMaterial({
    map, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false,
  })))
  for (let ring = 0; ring < TILE_RINGS && tileMaterials.length; ring++) {
    for (let column = 0; column < TILE_COLUMNS; column++) {
      const angle = ((column + (ring % 2) * 0.5) / TILE_COLUMNS) * Math.PI * 2
      const tile = new THREE.Mesh(tileGeometry, tileMaterials[Math.floor(rand() * tileMaterials.length)])
      const inward = new THREE.Vector3(-Math.cos(angle), -Math.sin(angle), 0)
      // Width of the card runs along the tunnel, so it reads as a wall panel.
      const along = new THREE.Vector3(0, 0, -1)
      const up = new THREE.Vector3().crossVectors(inward, along)
      tile.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, inward))
      tile.position.set(Math.cos(angle) * RADIUS, Math.sin(angle) * RADIUS, 0)
      tile.userData = { depth: ring * TILE_GAP }
      tiles.push(tile)
      scene.add(tile)
    }
  }

  // --- flat layer in video pixels: title, caption, stats ---
  const flat = new THREE.Scene()
  const screen = new THREE.OrthographicCamera(0, W, H, 0, -1, 1)
  const sheet = (source: HTMLCanvasElement, y: number) => {
    // Sheets are drawn in the order they are made.
    const material = keep(new THREE.MeshBasicMaterial({ map: texture(source), transparent: true, depthTest: false }))
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(source.width, source.height)), material)
    mesh.position.set(W / 2, y, 0)
    mesh.renderOrder = flat.children.length / 100
    flat.add(mesh)
    return mesh
  }
  const shade = sheet(backdrop(), H / 2) // stretched to the screen in resize()
  const title = sheet(titleCard(profile, stats, avatar), H / 2)
  const footer = sheet(caption(profile), 130)
  const closing = sheet(statsCard(profile, stats, avatar), H / 2)
  const edgeMaterial = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }))
  const edgeGeometry = keep(new THREE.PlaneGeometry(W, 5))
  const edges = [-1, 1].map(() => {
    const mesh = new THREE.Mesh(edgeGeometry, edgeMaterial)
    mesh.renderOrder = 1
    flat.add(mesh)
    return mesh
  })

  const only = (...visible: THREE.Mesh[]) => {
    for (const m of [shade, title, footer, closing, ...edges]) m.visible = visible.includes(m)
  }

  // The visible area in video pixels: the W by H frame, centred, plus margins.
  let shownW = W
  let shownH = H
  function resize(width: number, height: number) {
    renderer.setSize(width, height, false)
    const aspect = width / height
    view.aspect = aspect
    // Wide screens get a longer lens; very narrow ones widen it so a card fits.
    view.fov = aspect > 1 ? 56 : Math.max(70, (2 * Math.atan(4.8 / (SPACING * aspect)) * 180) / Math.PI)
    view.updateProjectionMatrix()
    const scale = Math.min(width / W, height / H)
    shownW = width / scale
    shownH = height / scale
    screen.left = (W - shownW) / 2
    screen.right = (W + shownW) / 2
    screen.bottom = (H - shownH) / 2
    screen.top = (H + shownH) / 2
    screen.updateProjectionMatrix()
    shade.scale.set(shownW / SHADE, shownH / SHADE, 1)
    for (const edge of edges) edge.scale.x = shownW / W
  }
  resize(target.width, target.height)

  /** Limits drawing to a centred horizontal band: the clip-path reveal. */
  const band = (amount: number) => {
    const scale = target.height / shownH
    const half = Math.max(3, (amount * shownH) / 2)
    renderer.setScissorTest(true)
    renderer.setScissor(0, (shownH / 2 - half) * scale, target.width, half * 2 * scale)
    edges[0].position.set(W / 2, H / 2 - half, 0)
    edges[1].position.set(W / 2, H / 2 + half, 0)
  }
  const unband = () => renderer.setScissorTest(false)

  const total = duration(flight.length)

  /** Puts the camera, streaks and walls at a point along the tunnel. */
  function travel(t: number, distance: number, speed: number) {
    view.position.set(Math.sin(t * 0.7) * 0.25, Math.cos(t * 0.9) * 0.2, -distance)
    view.rotation.z = Math.sin(t * 0.45) * 0.045
    streakMaterial.uniforms.uTravel.value = distance
    streakMaterial.uniforms.uStretch.value = 0.15 + speed * speed * 0.02
    lines.position.z = -distance

    const loop = TILE_RINGS * TILE_GAP
    for (const tile of tiles) {
      const ahead = ((((tile.userData.depth - distance) % loop) + loop) % loop) - 6
      tile.position.z = -(distance + ahead)
      tile.scale.set(5.2 + speed * 0.42, 3.4, 1)
    }
  }

  function drift(t: number) {
    const speed = (SPACING / PER_REPO) * 0.3
    travel(t, t * speed, speed)
    for (const card of cards) card.visible = false
    renderer.setScissorTest(false)
    renderer.setClearColor('#000000')
    renderer.clear()
    renderer.render(scene, view)
  }

  function render(t: number) {
    const { distance, speed } = camera(t, flight.length)
    travel(t, distance, speed)
    cards.forEach((card) => {
      const { side, lift, depth } = card.userData
      const ahead = depth - distance // how far in front of the camera
      // Cards sit near the middle while read, then swing out of the way.
      const swerve = 1 - ease((ahead - 3) / (SPACING - 3))
      card.position.set(side * (0.35 + swerve * 7), lift * (0.4 + swerve * 1.6), -depth)
      card.rotation.y = -side * (0.1 + swerve * 0.7)
      const material = card.material as THREE.MeshBasicMaterial
      material.opacity = ease((SPACING * 2.1 - ahead) / (SPACING * 0.9)) * ease((ahead - 1.5) / 3)
      card.visible = material.opacity > 0.01
    })

    unband()
    renderer.setClearColor('#000000')
    renderer.clear()

    const open = introReveal(t)
    if (t < 2.7) {
      if (open > 0 || t > 1.4) {
        band(open)
        renderer.render(scene, view)
        unband()
      }
      only(title, ...(t > 1.4 && open < 1 ? edges : []))
      const material = title.material as THREE.MeshBasicMaterial
      material.opacity = ease(t / 0.5) * (1 - ease((t - 1.9) / 0.6))
      renderer.render(flat, screen)
      return
    }

    renderer.render(scene, view)
    const close = outroReveal(t, flight.length)
    only(footer)
    // The caption fades out as the numbers arrive, or it would show through them.
    ;(footer.material as THREE.MeshBasicMaterial).opacity = ease((t - 2.7) / 0.4) * (1 - close)
    renderer.clearDepth()
    renderer.render(flat, screen)
    if (close <= 0) return
    band(close)
    only(shade, closing, ...(close < 1 ? edges : []))
    renderer.render(flat, screen)
    unband()
  }

  return {
    duration: total,
    render,
    drift,
    resize,
    dispose() {
      owned.forEach((x) => x.dispose())
      renderer.dispose()
      renderer.forceContextLoss() // browsers cap how many may be alive
    },
  }
}
