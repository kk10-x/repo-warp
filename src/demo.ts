// A made-up account, so the flight can be tried without calling GitHub.
import type { Profile } from './github.ts'

const repo = (name: string, language: string, year: number, stars: number, description: string) => ({
  name, language, stars, description, forks: Math.round(stars / 6), fork: false,
  created: `${year}-0${(name.length % 8) + 1}-15T00:00:00Z`,
  pushed: `${year + 1}-01-10T00:00:00Z`,
})

export const DEMO: Profile = {
  login: 'demo-pilot',
  name: 'Demo Pilot',
  avatar: '',
  joined: '2019-03-02T00:00:00Z',
  truncated: false,
  repos: [
    repo('hello-orbit', 'HTML', 2019, 2, 'My very first page, now floating in space.'),
    repo('dotfiles', 'Shell', 2020, 7, 'The settings I cannot live without.'),
    repo('pocket-synth', 'JavaScript', 2020, 41, 'A tiny synthesizer that runs in a browser tab.'),
    repo('maze-runner', 'Python', 2021, 18, 'Generates mazes, then solves them faster than I can.'),
    repo('ray-garden', 'C++', 2022, 96, 'A weekend ray tracer that grew into a garden.'),
    repo('tide-clock', 'Rust', 2023, 153, 'A command line clock that follows the tides.'),
    repo('signal-flare', 'Go', 2024, 64, 'Small, loud alerts for small services.'),
    repo('particle-post', 'TypeScript', 2025, 212, 'Postcards that fall apart when you touch them.'),
  ],
}
