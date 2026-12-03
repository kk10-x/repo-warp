// Public GitHub data, fetched straight from the visitor's browser. No token, no
// server: each visitor spends their own anonymous rate limit (60 requests/hour).

export interface Repo {
  name: string
  description: string
  language: string
  stars: number
  forks: number
  fork: boolean
  created: string // ISO date
  pushed: string // ISO date
}

export interface Profile {
  login: string
  name: string
  avatar: string
  joined: string // ISO date
  repos: Repo[]
  /** True when the account has more repositories than were fetched. */
  truncated: boolean
}

export interface Stats {
  repos: number
  forked: number
  stars: number
  since: number
  languages: { name: string; share: number }[]
}

export const PAGE_SIZE = 100
export const MAX_PAGES = 3
export const MAX_FLIGHT = 18

/** Accepts a username, @username or a profile URL; null if it cannot be one. */
export function parseUsername(input: string): string | null {
  const name = input.trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '')
  return /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name) ? name : null
}

export class GithubError extends Error {}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

async function get(fetcher: Fetch, path: string) {
  let res: Response
  try {
    res = await fetcher(`https://api.github.com${path}`, { headers: { accept: 'application/vnd.github+json' } })
  } catch {
    throw new GithubError('Could not reach GitHub. Check your connection.')
  }
  if (res.ok) return res.json()
  if (res.status === 404) throw new GithubError('No GitHub user by that name.')
  if (res.headers.get('x-ratelimit-remaining') === '0') {
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000
    const minutes = Math.max(1, Math.ceil((reset - Date.now()) / 60000))
    throw new GithubError(`GitHub's hourly limit for your network is used up. Try again in ${minutes} min.`)
  }
  throw new GithubError(`GitHub answered with an error (${res.status}).`)
}

export async function fetchProfile(login: string, fetcher: Fetch = (u, i) => fetch(u, i)): Promise<Profile> {
  const user = await get(fetcher, `/users/${encodeURIComponent(login)}`)
  const repos: Repo[] = []
  let truncated = false
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = await get(fetcher, `/users/${encodeURIComponent(login)}/repos?per_page=${PAGE_SIZE}&page=${page}&sort=pushed`)
    for (const r of batch) {
      repos.push({
        name: r.name,
        description: r.description ?? '',
        language: r.language ?? '',
        stars: r.stargazers_count,
        forks: r.forks_count,
        fork: r.fork,
        created: r.created_at,
        pushed: r.pushed_at,
      })
    }
    if (batch.length < PAGE_SIZE) break
    truncated = page === MAX_PAGES
  }
  return { login: user.login, name: user.name ?? user.login, avatar: user.avatar_url, joined: user.created_at, repos, truncated }
}

/**
 * The repositories worth flying past: the user's own (forks only if there is
 * nothing else), the most starred and most recently pushed first, then replayed
 * oldest to newest.
 */
export function pickFlight(repos: Repo[], max = MAX_FLIGHT): Repo[] {
  const own = repos.filter((r) => !r.fork)
  return [...(own.length ? own : repos)]
    .sort((a, b) => b.stars - a.stars || b.pushed.localeCompare(a.pushed))
    .slice(0, max)
    .sort((a, b) => a.created.localeCompare(b.created))
}

export function summarize(profile: Profile): Stats {
  const own = profile.repos.filter((r) => !r.fork)
  const counts = new Map<string, number>()
  for (const r of own) if (r.language) counts.set(r.language, (counts.get(r.language) ?? 0) + 1)
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  return {
    repos: own.length,
    forked: profile.repos.length - own.length,
    stars: own.reduce((a, r) => a + r.stars, 0),
    since: new Date(profile.joined).getUTCFullYear(),
    languages: [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 3)
      .map(([name, n]) => ({ name, share: n / total })),
  }
}
