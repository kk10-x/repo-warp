// Renders the flight frame by frame into a video file, entirely in the browser.
// Nothing is screen-recorded, so a slow machine takes longer but drops nothing.
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat, getFirstEncodableVideoCodec } from 'mediabunny'
import type { Profile } from './github.ts'
import { H, W } from './draw.ts'
import { createWarp } from './warp.ts'

export const FPS = 60

export interface Video { blob: Blob; extension: 'mp4' | 'webm' }

export async function exportVideo(
  profile: Profile,
  avatar: CanvasImageSource | null,
  onProgress: (done: number) => void,
  signal: AbortSignal,
): Promise<Video> {
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot encode video. Try a current Chrome, Edge, Safari or Firefox.')
  // H.264 in MP4 is what social apps accept; WebM is the fallback.
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], { width: W, height: H })
  if (!codec) throw new Error('This browser cannot encode a 1080 × 1920 video.')
  const extension = codec === 'avc' ? 'mp4' : 'webm'

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const warp = createWarp(canvas, profile, avatar)
  const output = new Output({
    format: extension === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const source = new CanvasSource(canvas, { codec, bitrate: QUALITY_HIGH })
  try {
    output.addVideoTrack(source, { frameRate: FPS })
    await output.start()
    const frames = Math.round(warp.duration * FPS)
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted()
      warp.render(i / FPS)
      await source.add(i / FPS, 1 / FPS) // captures the canvas before yielding
      if (i % 15 === 0) {
        onProgress(i / frames)
        await new Promise((r) => setTimeout(r)) // let the page repaint
      }
    }
    await output.finalize()
  } catch (err) {
    await output.cancel().catch(() => {})
    throw err
  } finally {
    warp.dispose()
  }
  onProgress(1)
  return { blob: new Blob([output.target.buffer!], { type: `video/${extension}` }), extension }
}
