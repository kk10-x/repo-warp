# Repo Warp

Type a GitHub username, fly down a hyperspace tunnel past their repositories, and download the ride as a 1080 × 1920 video made entirely in your browser.

**[Live demo](https://bella.taile86535.ts.net:10000/repo-warp/)** · [watch the made-up account fly](https://bella.taile86535.ts.net:10000/repo-warp/?demo)

*Served from a home server, so it is only up while that machine is.*

![Four frames from a demo flight: the title, a repository card, the tunnel, and the closing stats card](assets/flight.png)

*Frames from the built-in demo account, which is made up.*

## Features

- Full-screen: after you enter a username the page clears and only the flight plays, then offers download, replay, demo or a new search (tap to skip, Esc to go back)
- Flies past up to 18 repositories (own repositories ranked by stars, then by latest push), replayed oldest to newest
- Light streaks and tunnel walls coloured by language, stretching as the camera surges between cards
- Ends on a stats card: repositories, stars, year joined and top languages by repository count
- One button renders an MP4 (H.264) at 60 fps, with a WebM fallback where H.264 encoding is missing
- No sign-in, no token and no backend; `?user=<name>` links straight to a flight and `?demo` needs no network

## Tech stack

- TypeScript and Vite
- three.js for the tunnel, with a custom shader for the light streaks
- [Mediabunny](https://mediabunny.dev) over WebCodecs for video encoding
- GitHub REST API, called from the browser
- Node's built-in test runner

## Architecture

```
username ──► GitHub REST API ──► profile + repositories
                                        │
                      timeline (pure functions of time t)
                                        │
                               warp.render(t) on WebGL
                                  ┌─────┴─────┐
                          live preview     export: t = frame / 60
                                           WebCodecs ──► MP4 file
```

- **Every frame is a function of time.** The preview and the export call the same `render(t)`. The export steps through frames instead of recording the screen, so a slow machine takes longer but drops no frames.
- **Everything visible is on the WebGL canvas.** Cards, titles and stats are painted on 2D canvases and used as textures, so the video matches the preview.
- **No server.** The app is static files. Each visitor spends their own anonymous GitHub rate limit (60 requests an hour; one flight uses 2 to 4).

The tunnel and the opening reveal take their cue from two effects on [joshpuckett.me](https://joshpuckett.me) and [metalab.com](https://www.metalab.com).

## Run it

Needs Node 24 or newer.

```bash
npm install
npm run dev      # http://localhost:5190
npm test
npm run build    # static site in dist/
```

## Host it

```bash
docker compose up -d --build   # serves on 127.0.0.1:8220
```

`deploy/Caddyfile.snippet` mounts it under a path on an existing Caddy server.

## Limits

- Public repositories only, and at most 300 of the most recently pushed are read.
- The video has no sound.
- Video download needs a browser with WebCodecs. It has been tried in a Chromium-based browser only.

## Related work

[GitHub Unwrapped](https://github.com/remotion-dev/github-unwrapped-2023) makes year-in-review videos and [Git City](https://github.com/srizzon/git-city) turns profiles into a 3D city. Repo Warp is narrower: a flight through someone's repositories, rendered on the viewer's own device.
