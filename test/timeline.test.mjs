import { test } from 'node:test'
import assert from 'node:assert/strict'
import { camera, duration, introReveal, outroReveal, INTRO, PER_REPO, SPACING } from '../src/timeline.ts'

const reading = (k) => INTRO + PER_REPO / 2 + k * PER_REPO

test('the camera slows at each card and surges between', () => {
  for (const k of [0, 1, 4]) assert.ok(Math.abs(camera(reading(k), 6).distance - k * SPACING) < 1e-9)
  assert.ok(camera(reading(2), 6).speed < camera(reading(2.5), 6).speed / 5)
})

test('the camera never goes backwards or jumps', () => {
  for (const cards of [0, 1, 7]) {
    let last = camera(0, cards).distance
    for (let t = 1 / 60; t < duration(cards); t += 1 / 60) {
      const now = camera(t, cards).distance
      assert.ok(now > last && now - last < 1, `cards ${cards} at ${t}`)
      last = now
    }
  }
})

test('the masks open at the start and at the end', () => {
  assert.equal(introReveal(0), 0)
  assert.equal(introReveal(INTRO), 1)
  assert.equal(outroReveal(INTRO, 5), 0)
  assert.equal(outroReveal(duration(5), 5), 1)
})
