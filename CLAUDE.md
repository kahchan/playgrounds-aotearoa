# Playgrounds Aotearoa — CLAUDE.md

## What it is

Multi-city playground explorer for Aotearoa NZ. Pick a city, browse playgrounds on a
map, optionally generate a road-driving tour. A port of
[tour-de-playground](../tour-de-playground) with the social layer deliberately
stripped: **exploration over completion** — no check-ins, no names, no worker, no
shared state. See [PLAN.md](PLAN.md) for the port intent and per-city data sources.

**Repo:** https://github.com/kahchan/playgrounds-aotearoa
**Live:** https://kahchan.github.io/playgrounds-aotearoa/

## Stack

- React + Vite + TypeScript (strict), functional components + hooks only
- `maplibre-gl` + MapTiler tiles; `@phosphor-icons/react` for icons
- OpenRouteService for driving-tour routing
- CSS modules per component; dark mode is the default
- Fonts: Red Hat Display (UI), Caveat (wordmark only)
- Hash routing, all cities in one bundle, deploy via `gh-pages` (`base: '/playgrounds-aotearoa/'`)

Env (`.env.local`, see `.env.example`): `VITE_MAPTILER_KEY`, `VITE_ORS_KEY`.

## Commands

- `npm run dev` / `npm run build` / `npm run preview`
- `npm run lint` / `npm run lint:fix`
- `npm run deploy` — build + push to `gh-pages`
- `npm run refresh-<city>` / `refresh-all` — regenerate city data (see below)

`bash scripts/check.sh` is the verification gate (lint + build, which runs tsc); CI runs the same script on every PR and push to `main`. There are no tests.

## Structure

```
src/
├── App.tsx
├── cities/index.ts    # CITIES registry: slug, label, center, zoom, dataPath
├── components/        # MapView, Sidebar, CitySwitcher, PinControl, Landing, Wordmark
├── hooks/             # useCity, useRoute, useDarkMode
└── lib/               # geo.ts, tsp.ts (tour ordering), kml.ts (route export)
scripts/               # refresh-*.mjs + dedup.mjs (offline data pipeline)
public/*.json          # committed per-city playground data
```

## Data pipeline

Playground data is fetched **offline** from council ArcGIS open-data portals by
`scripts/refresh-*.mjs`, deduped, and committed as `public/<city>.json` — never
fetched at runtime. Not every city has its own refresh script yet; some datasets were
produced manually.

Adding a city = refresh script (if the council has open data) → `public/<city>.json`
→ entry in `src/cities/index.ts` (kept in north-to-south order).

Gotchas:

- Some councils publish point-per-equipment, not point-per-site (Auckland) —
  `dedup.mjs` merges by proximity; run it on any suspiciously dense dataset.
- Suburb data doesn't exist for every city; the UI hides suburb controls when absent.
- ORS free tier has request limits — inherited from tour-de-playground, where >50
  jobs gets a 413.

## Conventions

- Global defaults apply (Conventional Commits, ask before new deps, blur-not-keystroke inputs)
- Pure logic in `lib/` and `hooks/`; components stay presentational
- This project has its own visual language (Red Hat Display, dark-first, hand-drawn
  wordmark) — don't apply the mire·studio 25px-radius defaults wholesale
