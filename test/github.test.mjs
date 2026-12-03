import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchProfile, parseUsername, pickFlight, summarize, PAGE_SIZE, MAX_PAGES } from '../src/github.ts'

const repo = (over) => ({ name: 'a', description: '', language: '', stars: 0, forks: 0, fork: false, created: '2020-01-01', pushed: '2020-01-01', ...over })

test('usernames are accepted in the forms people paste', () => {
  for (const s of ['octocat', ' @octocat ', 'https://github.com/octocat', 'github.com/octocat/repo?tab=x']) assert.equal(parseUsername(s), 'octocat')
  for (const s of ['', '-x', 'a--b', 'x'.repeat(40), 'has space', '../etc']) assert.equal(parseUsername(s), null, s)
})

test('the flight takes the best own repositories, oldest first', () => {
  const repos = [
    repo({ name: 'fork', fork: true, stars: 999 }),
    repo({ name: 'new-star', stars: 5, created: '2024-01-01' }),
    repo({ name: 'old-star', stars: 4, created: '2018-01-01' }),
    repo({ name: 'dull', created: '2019-01-01' }),
  ]
  assert.deepEqual(pickFlight(repos, 2).map((r) => r.name), ['old-star', 'new-star'])
  assert.deepEqual(pickFlight([repos[0]]).map((r) => r.name), ['fork'])
})

test('stats leave forks out', () => {
  const s = summarize({ joined: '2019-05-01T00:00:00Z', repos: [
    repo({ language: 'Go', stars: 2 }), repo({ language: 'Go' }), repo({ language: 'C', stars: 1 }), repo({}),
    repo({ language: 'PHP', stars: 50, fork: true }),
  ] })
  assert.deepEqual([s.repos, s.forked, s.stars, s.since], [4, 1, 3, 2019])
  assert.deepEqual(s.languages.map((l) => l.name), ['Go', 'C'])
  assert.ok(Math.abs(s.languages[0].share - 2 / 3) < 1e-9)
})

const answer = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers })
const apiRepo = { name: 'r', description: null, language: null, stargazers_count: 1, forks_count: 0, fork: false, created_at: 'x', pushed_at: 'y' }

test('repository pages are followed up to the limit', async () => {
  let pages = 0
  const profile = await fetchProfile('x', async (url) => {
    if (!url.includes('/repos')) return answer({ login: 'X', name: null, avatar_url: '', created_at: '2020' })
    pages++
    return answer(Array(PAGE_SIZE).fill(apiRepo))
  })
  assert.equal(pages, MAX_PAGES)
  assert.equal(profile.repos.length, PAGE_SIZE * MAX_PAGES)
  assert.equal(profile.truncated, true)
  assert.equal(profile.name, 'X')
})

test('GitHub errors become readable messages', async () => {
  await assert.rejects(fetchProfile('x', async () => answer({}, 404)), /No GitHub user/)
  const reset = String(Math.floor(Date.now() / 1000) + 600)
  await assert.rejects(fetchProfile('x', async () => answer({}, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset })), /Try again in (9|10) min/)
  await assert.rejects(fetchProfile('x', async () => { throw new TypeError('offline') }), /Could not reach/)
})
