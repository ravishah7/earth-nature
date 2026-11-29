# EarthExplorer — Earth Change Intelligence

An interactive 3D globe for exploring how Earth's air temperature has changed
year by year, built for the **NASA Space Apps Challenge 2026**.

Pick a country on the globe (or search for it), watch an animated anomaly
heatmap play through 2001–2025, read a synchronised graph and statistics, and
ask an **AI Copilot** questions about exactly the data you are looking at.

> **Project status**
>
> | Area | State |
> |---|---|
> | Country boundaries, search, click-to-select, camera zoom | Implemented |
> | NASA POWER temperature pipeline, anomaly heatmap, timeline animation | Implemented (build verified on a full-globe dataset) |
> | Recharts graph, regional statistics, region / parent / global comparison | Implemented |
> | Responsive layout: phone, iPad, laptop, desktop | Implemented — checked with automated render tests, **not yet tried on real devices** |
> | AI Copilot reading the data currently in view | Implemented (needs a Gemini API key) |
> | State / province selection (list, search, click on the globe), outlines, per-state statistics and comparison | Implemented |
>
> Server logic has automated tests (33, synthetic data only), and the selection logic has been exercised against a mocked server. Browser behaviour
> (Cesium rendering, touch, the live Gemini call) is not covered by automated
> tests — please report anything that misbehaves.

---

## Contents

1. [What it does](#what-it-does)
2. [Tech stack](#tech-stack)
3. [Quick start](#quick-start)
4. [Build the temperature data](#4-build-the-temperature-data)
5. [Screen layout and responsive design](#screen-layout-and-responsive-design)
6. [AI Copilot](#ai-copilot)
7. [Project structure](#project-structure)
8. [Configuration](#configuration)
9. [API reference](#api-reference)
10. [Scientific method](#scientific-method)
11. [Limitations](#limitations)
12. [Testing](#testing)
13. [Troubleshooting](#troubleshooting)
14. [Roadmap](#roadmap)
15. [Data sources and attribution](#data-sources-and-attribution)

---

## What it does

- **3D Earth** (CesiumJS): rotate, zoom, pan; click anywhere to select the
  country under the cursor.
- **Geography**: Global → Continent → Country → **State / Province**. Pick from the
  drop-downs, search (countries *and* states/provinces), or click the globe.
  Selecting a region highlights its boundary and flies the camera to it (the main
  landmass: France frames Europe, not French Guiana). Works for any country in the
  dataset — nothing is hard-coded per country.
- **Temperature heatmap**: annual air-temperature **anomaly** on a 1° grid, drawn
  as one image layer per year (not thousands of Cesium entities).
- **Timeline animation**: year slider, Play / Pause / Reset, speed control
  (0.5×–4×), large selected-year display, smooth cross-fade between years.
- **Historical graph** (Recharts): annual anomaly or annual mean temperature, a
  baseline line, a selected-year marker, a descriptive linear trend, and optional
  comparison with the parent region and the global mean. Gaps show where data is
  insufficient — nothing is estimated.
- **State / province analysis**: its own statistics and graph, compared with its
  parent country and the global mean.
- **Regional statistics**: anomaly for the selected year, annual mean, baseline
  mean, historical and recent averages, trend per decade (± standard error).
- **AI Copilot**: a chat panel that explains the region and year you are
  studying, using server-computed evidence (see [AI Copilot](#ai-copilot)).

The globe, graph, statistics and Copilot always read the same dataset, region and
year.

## Tech stack

| Layer | Technology |
|---|---|
| Client | React 19, Vite, Tailwind CSS 4, CesiumJS, Recharts, React Markdown, lucide-react |
| Server | Node.js ≥ 20.12, Express 5 (ES modules) |
| AI | Google Gemini via `@google/genai` (server-side only) |
| Boundaries | Natural Earth 1:10m Admin-0 / Admin-1 (v5.1.2, public domain) |
| Temperature | NASA POWER Monthly & Annual API, parameter `T2M` (MERRA-2) |

No database. Processed data lives in files under `Server/data/` (git-ignored).

## Quick start

**Prerequisites:** Node.js 20.12 or newer, a free
[Cesium ion](https://ion.cesium.com/tokens) token, and (for the Copilot) a
[Gemini API key](https://aistudio.google.com/apikey).

### 1. Server

```bash
cd Server
npm install
cp .env.example .env            # Windows: copy .env.example .env  — then add GEMINI_API_KEY
npm run data:geo                # one-off: boundaries (needs internet)
npm run data:temperature        # one-off: NASA temperature grid (see below)
npm test                        # optional
npm run dev                     # http://localhost:4000
```

### 2. Client

```bash
cd Client
npm install
cp .env.example .env.local      # Windows: copy .env.example .env.local
```

Edit `Client/.env.local` so it contains **exactly one line** — no quotes, no
spaces, and the value starts with `eyJ`:

```
VITE_CESIUM_ION_TOKEN=eyJhbGciOi...your_whole_token...
```

Then `npm run dev` (<http://localhost:5173>, proxies `/api` to `:4000`). Vite only
reads `.env.local` at startup — restart it after any change.

---

## 4. Build the temperature data

A one-off step. The browser never calls NASA; the server serves a pre-built grid.

```bash
cd Server
npm run data:temperature -- --probe              # 1 request: print the real response structure
npm run data:temperature -- --bbox 68,6,98,38    # small test build first (India region)
npm run data:temperature                         # full globe (thousands of requests)
npm run dev                                      # restart so the server loads the data
```

- **Resumable.** Every tile is cached in `Server/data/raw/power/`; nothing is
  requested twice.
- **Long.** A full globe is thousands of regional requests. Failures retry with
  back-off (including HTTP 429).
- **POWER's regional endpoint needs at least a 2° latitude range.** The build
  script widens thin tiles for the request and then keeps only the points that
  belong to the original tile.
- **A `--bbox` build is partial.** The heatmap fills only that box and global
  statistics are reported as missing (the Copilot will refuse to analyse "global"
  in that case rather than invent a value).
- The build refuses to publish obviously broken data (no valid baseline cells,
  implausible temperatures).

| Option | Default | Meaning |
|---|---|---|
| `--probe` | off | Fetch one tile, print its structure, exit |
| `--bbox w,s,e,n` | `-180,-90,180,90` | Limit the area |
| `--start`, `--end` | `2001`, `2025` | Years to fetch |
| `--baseline a-b` | `2001-2020` | Baseline period (must lie inside the fetched years) |
| `--tile deg` | `4.5` | Tile size in degrees |
| `--concurrency n` | `2` | Parallel requests |

For the WMO-standard normal use
`npm run data:temperature -- --start 1991 --baseline 1991-2020` (larger download).

---

## Screen layout and responsive design

**Rule: nothing floats over the globe except small corner overlays.** The screen
is a grid and every panel has its own cell, so the graph, the Copilot and the
globe can never cover each other. (Earlier versions used absolutely positioned
panels, which is what caused the overlaps.)

### Wide layout — width ≥ 1024 px (desktops, laptops, iPad landscape / iPad Pro)

```
┌────────────────────────────────────────────────────────────┐
│ Navbar                                                      │
├───────────────┬────────────────────────────────────────────┤
│ Side panel    │  Globe        [region chip]     [legend]    │
│  tabs:        │                                             │
│  Explore      ├────────────────────────────────────────────┤
│  Copilot      │  Timeline bar: ▶ Play ↺  2014  ──●──  1×  Chart ▾│
│               ├────────────────────────────────────────────┤
│ (scrolls)     │  Chart dock (collapsible) + comparison table│
└───────────────┴────────────────────────────────────────────┘
```

- **Explore** tab: search, continent / country / state-province selectors, the
  selected-region card with a clickable breadcrumb, temperature statistics, clicked
  coordinates.
- **Copilot** tab: the chat (a conversation survives switching tabs).
- The chart dock opens by default on screens at least 780 px tall and collapses
  on shorter ones (use the **Chart** button in the timeline bar).

### Stacked layout — width < 1024 px (phones, iPad portrait)

```
┌──────────────────────────┐
│ Navbar                   │
│ Globe  [chip]   [legend] │
│ Timeline bar             │
├──────────────────────────┤
│ Tabs: Explore Chart Copilot  ⌄ │
│ Bottom sheet (scrolls)   │
└──────────────────────────┘
```

- The **timeline bar always stays under the globe**, so you can play the
  animation while reading any tab.
- Tap the active tab or the chevron to collapse the sheet and give the globe the
  full screen. The sheet starts collapsed on screens shorter than 700 px.
- The timeline wraps to two rows below 700 px; the legend shrinks and can be
  collapsed to a colour bar.

### Details

- The same Cesium viewer is used in both layouts (the globe never moves in the
  React tree), so resizing a window or rotating an iPad does **not** rebuild it.
- Touch devices: controls are at least 42 px tall and inputs use 16 px text so
  iOS does not zoom when focusing them. Safe-area insets (notches, home bar) are
  respected; the page uses `100dvh` so mobile browser toolbars don't clip it.
- Text sizes were raised (labels ≥ 10 px, body 12–13.5 px) and share one set of
  colour and size tokens in `Client/src/App.css`.

---

## AI Copilot

The Copilot explains temperature patterns for **the region and year you are
studying**, using only evidence computed on the server from the same dataset that
draws the globe and the graph. It uses Google's Gemini API and never sees raw
data you didn't select.

### Features

- Natural-language questions about regional patterns, anomalies and trends —
  including the **global** view (no region selected).
- **Evidence-grounded**: every question is sent together with server-built
  evidence; the model is instructed never to invent numbers.
- **Aware of what is on screen**: the selected year, the chart view
  (anomaly / annual mean) and whether comparison lines are shown.
- **Transparent**: chips show the data in view, **"What the Copilot sees"**
  expands the exact digest, and every answer carries a "Based on …" line.
- Conversation history for follow-ups (reset when the region changes, *not* when
  the year changes, so playing the timeline never wipes the chat).
- Scientific guard-rails: no causal claims, no statistical-significance claims,
  limitations and missing data are mentioned.
- Markdown rendering and graceful errors (not configured, busy, invalid input).

### The data pipeline

```
 Globe / timeline / chart state in the browser
   region id | null (global),  selected year,  chart mode,  compare on/off
        │   (selectors only — no numbers ever leave the browser)
        ▼
 POST /api/ai/chat   { context, message, history }          GET /api/ai/context
        │                                                          │
        ▼                                                          │
 studyContext.service.js  ◄─────────────────────────────────────────┘
   • validates selectors
   • resolves them with the SAME functions the chart uses
     (getRegionTimeline → area-weighted series, trend, periods, parent, global)
   • precomputes: rank of the selected year, change from the previous year,
     difference from global / parent, extremes, warmest & coolest grid cell
     (with coordinates) and share of area above baseline
   • attaches limitations + dataset provenance
        │
        ▼
 earthCopilot.service.js  →  Gemini (system rules + evidence JSON + question)
        │
        ▼
 { answer, basedOn: <digest> }  →  chat panel (rendered as Markdown)
```

Because the Copilot and the chart both call `getRegionTimeline`, they cannot
disagree. The language model is not asked to do arithmetic: ranks, differences
and extremes arrive precomputed.

### Endpoints

`POST /api/ai/chat`

```json
{
  "context": { "regionId": "IND", "selectedYear": 2016, "chartMode": "anomaly", "compare": true },
  "message": "Is 2016 unusual for India?",
  "history": []
}
```

- `regionId`: a region id, or `null` / `"GLOBAL"` for the whole globe.
- `selectedYear`: a year in the dataset (defaults to the latest).
- `chartMode`: `"anomaly"` or `"mean"`.
- A bare top-level `regionId` (older clients) is still accepted.
- Response: `{ answer, region, regionName, basedOn, evidence }`.

`GET /api/ai/context?regionId=&selectedYear=&chartMode=&compare=&full=true`

Returns the digest (and with `full=true` the complete evidence JSON) for a view.
**Works without an API key**, so the pipeline can be inspected and tested on its
own, for example:

```bash
curl "localhost:4000/api/ai/context?regionId=IND&selectedYear=2016"
```

### Configuration

Add to `Server/.env` (never in the client, never committed):

```
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=            # optional, default gemini-3.5-flash-lite
```

Without a key the chat explains how to configure it; the rest of the app is
unaffected.

---

## Countries, states and provinces

**Hierarchy:** Global → Continent → Country → State / Province (first-level
administrative division, e.g. Rajasthan, California, Ontario, Bavaria, Hokkaidō).

**Ways to choose**

- **Lists:** Continent, Country, then the **State / Province** list, which fills in
  for the selected country. Its label shows the local term and count (for example
  "STATE (36)"). Countries with mixed types (counties, districts…) are grouped by
  type.
- **Search:** one box searches countries and states/provinces, diacritics-insensitive
  (typing "sao paulo" finds São Paulo), including alternative names and ISO codes.
- **Globe click:** with no country selected a click picks the country. Once a
  country with division data is selected, a click picks the **state/province under
  the cursor**; a click in another country switches to that country; ocean and
  gaps show a short notice and keep the selection.
- **Breadcrumb / chip:** `Global › India › Rajasthan` in the panel is clickable; the
  × on the globe chip steps back one level (state → country → global).

**What is drawn:** faint outlines of every division of the selected country, the
country outline, and — for a selected state/province — a white outline with a dark
halo (readable on any heatmap colour) and a light fill. The camera frames the
selection.

**What changes for a state/province:** the statistics, the graph and the Copilot all
switch to that division. The graph and the comparison table show it next to its
**parent country** and the **global** mean.

**Coverage.** Boundaries come from Natural Earth admin-1. In the development build
**246 of 252 countries/territories have first-level boundaries**; for the other six
the selector is disabled and says so — no boundaries are invented. Granularity
follows Natural Earth (for example the United Kingdom has 232 units and Slovenia
193), which may not match a country's official first-level divisions.

**Small regions.** The temperature grid is 1° (~110 km), so small divisions are
dominated by the surrounding cells. The app flags them: in the development build
Delhi, Berlin, Tokyo and Osaka each cover well under one grid cell and are marked
low-resolution, and Hesse (about 2.6 cells) is flagged too. Treat those values as the
regional climate around the place, not the place itself.

---

## Project structure

```
earth-nature/
├── Client/
│   ├── .env.example
│   ├── vite.config.js                 # dev proxy: /api -> http://localhost:4000
│   └── src/
│       ├── App.jsx                    # layout grid; owns selection, timeline, chart view
│       ├── components/
│       │   ├── globe/                 # EarthGlobe, BoundaryLayer (overview/country/division), TemperatureLayer
│       │   ├── layout/                # Navbar, WorkspacePanel (tabs/sheet), RegionChip, LocationPanel
│       │   ├── geography/             # RegionSearch, RegionSelector, CountrySelector, AdministrativeDivisionSelector
│       │   ├── temperature/           # TimelineBar, Legend, Chart, Statistics, Comparison
│       │   ├── dashboard/             # RegionPanel, TemperatureDashboard (chart + comparison)
│       │   └── ai/                    # EarthCopilot (chat), CopilotContext (data in view)
│       ├── hooks/                     # useLayoutMode, useRegionSelection, useTemperatureData,
│       │                              # useTimeline, useRegionTimeline
│       ├── services/                  # apiClient, regionApi, boundaryApi, temperatureApi, aiApi
│       ├── utils/                     # geoUtils, temperatureColor, temperatureRaster, cesiumToken
│       └── styles/                    # App.css (tokens + layout), geography, temperature, copilot
└── Server/
    ├── index.js                       # boot: load data, start Express
    ├── scripts/                       # build-geodata.js, build-temperature.js
    ├── src/
    │   ├── app.js
    │   ├── config/                    # geography.config.js, nasa.config.js
    │   ├── routes/ controllers/       # region, boundary, temperature, ai
    │   ├── services/
    │   │   ├── geography/             # geoBuild, geoStore, region, boundary
    │   │   ├── nasa/nasaPower.service.js
    │   │   ├── analysis/              # temperatureBuild/Store, anomaly, aggregation, temperatureAnalysis
    │   │   └── ai/                    # studyContext.service.js (pipeline), earthCopilot.service.js (Gemini)
    │   └── utils/                     # geoProcessing, validators, response
    ├── test/                          # geography, temperature, studyContext tests
    └── data/                          # generated, git-ignored (raw/, processed/, temperature/)
```

## Configuration

| File | Variable | Purpose |
|---|---|---|
| `Client/.env.local` | `VITE_CESIUM_ION_TOKEN` | Cesium ion token (required) |
| `Client/.env.local` | `VITE_API_BASE_URL` | Absolute API origin for production builds (empty in dev) |
| `Client/.env.local` | `VITE_DEV_API_TARGET` | Override the dev proxy target (default `http://localhost:4000`) |
| `Server/.env` | `PORT` | API port (default `4000`) |
| `Server/.env` | `CLIENT_ORIGIN` | Comma-separated allowed browser origins |
| `Server/.env` | `GEMINI_API_KEY` | Gemini key for the Copilot (server only) |
| `Server/.env` | `GEMINI_MODEL` | Optional model override |

Scientific settings (baseline, grid size, coverage threshold, tile size, valid
range) are in `Server/src/config/nasa.config.js`; boundary settings in
`geography.config.js`. Never commit `.env` / `.env.local`, and don't share a zip
that contains them.

---

## API reference

Every response uses one envelope:

```json
{ "data": { }, "meta": { "source": "…", "resolution": "…", "baseline": "2001–2020 mean of each grid cell",
  "units": "°C", "missing": [ { "year": 2012, "reason": "…" } ] }, "error": null }
```

On failure `data` is `null` and `error` is `{ "code": "…", "message": "…" }`.

### Regions

| Endpoint | Description |
|---|---|
| `GET /api/health` | Status; whether geography and temperature data are loaded |
| `GET /api/regions/continents` | Continents with country counts and a camera box |
| `GET /api/regions/countries?continent=&q=` | Countries (no geometry) |
| `GET /api/regions/search?q=&level=country\|admin1\|all&limit=&parentRegionId=` | Diacritics-insensitive search |
| `GET /api/regions/locate?lat=&lon=&level=&parentRegionId=` | Region containing a point; `data: null` over ocean |
| `GET /api/regions/:regionId` | One region's metadata |
| `GET /api/regions/:regionId/boundary` | GeoJSON Feature |
| `GET /api/regions/:countryId/administrative-divisions` | First-level divisions (names, types, ids), or `available: false` with a limitation message |
| `GET /api/regions/:countryId/administrative-divisions/boundaries` | GeoJSON FeatureCollection of all divisions of a country (coordinates rounded to ~100 m; empty with a `meta.missing` reason when the dataset has none) |

Region ids: ISO 3166-1 alpha-3 for countries where it exists (else Natural Earth's
code, e.g. `KOS`); ISO 3166-2 for divisions where unique (e.g. `IN-RJ`), else
Natural Earth's `adm1_code`.

### Temperature

| Endpoint | Description |
|---|---|
| `GET /api/temperature/global?startYear=&endYear=` | All yearly grids (Int16 LE, base64), baseline grid, global series and summary |
| `GET /api/temperature/region/:regionId?selectedYear=` | One region's value for a year, plus summary |
| `GET /api/temperature/region/:regionId/timeline?startYear=&endYear=` | Yearly series, trend, period averages, parent and global series, grid coverage, notes |

Grid encoding: stored value = round(°C × 100); `-32768` = no data; row 0 is the
northernmost row; column 0 starts at longitude −180°. Anomaly = year value −
baseline value, per cell. Without a built dataset these return HTTP 503
`TEMPERATURE_DATA_NOT_BUILT` and the rest of the app keeps working.

### AI

`POST /api/ai/chat` and `GET /api/ai/context` — see [AI Copilot](#ai-copilot).

---

## Scientific method

**Variable.** NASA POWER `T2M`: air temperature at 2 metres from the MERRA-2
reanalysis, over land and ocean. It is **not** land-surface temperature.

**Annual value.** POWER's annual value, or the mean of all 12 monthly values when
all 12 are valid. Fill values (−999) and values outside −100…70 °C are invalid.
Nothing is filled or interpolated.

**Grid.** Native points (about 0.5° × 0.625°) are averaged into 1° cells. A cell is
valid for a year only if **every** native point in it is valid that year.

**Baseline and anomaly.** Each cell's baseline is its own mean over 2001–2020
(≥ 16 valid years). Anomaly = annual mean − that cell's baseline. Colours on the
globe, legend and graph show anomaly, **not** absolute temperature.

**Regional averages.** Each cell is weighted by `cos(latitude) × f`, where `f` is
the fraction of the cell inside the region polygon (5 × 5 sampling lattice, exact
scanline fill). Only cells with a valid year *and* baseline are used. A year needs
≥ 50 % valid area-weighted coverage, otherwise it is reported missing.

**Trend and periods.** Ordinary least squares through the yearly anomalies
(≥ 10 valid years), per decade with its standard error. "Recent" = last 10 years,
"historical" = earlier years in range. The trend is **descriptive** — it shows how
the series changed, not why, and no significance test is implemented.

**Colour classes (anomaly, °C).** ≤ −1.5 dark blue · −1.5…−0.75 blue ·
−0.75…−0.15 light blue · ±0.15 neutral · 0.15…0.6 yellow · 0.6…1.2 orange ·
1.2…2.0 red · ≥ 2.0 dark red (`Client/src/utils/temperatureColor.js`).

## Limitations

- **Coarse resolution.** 1° cells (~110 km) averaged from a ~50 km source. Regions
  smaller than about 3 cells are flagged; those too small to sample take their
  centre cell's value, with a warning.
- **Reanalysis, not observations.** MERRA-2 assimilates observations into a model;
  regional trends can be affected by model and observing-system changes. Check
  surprising regional results against observation-based records — for example the
  build checked during development gave **negative 2001–2025 trends for India and
  Rajasthan**, which deserves cross-checking before being interpreted.
- **"Global" is not NASA's official global temperature** (GISS); it is an
  area-weighted mean of this grid.
- **Boundaries are approximate** (Natural Earth 1:10m); disputed borders follow
  its choices. Division coverage and granularity depend on Natural Earth.
- **Continents** have no polygon, only a camera box (Europe's is wide because
  Russia is classed as Europe). **Antarctica** is outlined but not filled.
- **Click picking** uses the ellipsoid; a click on a steep mountain at a low camera
  angle can land slightly off.
- **Large archipelagos** (Canada, Indonesia) draw one entity per polygon ring.
- **The Copilot can still make mistakes.** It is constrained by rules and given
  precomputed evidence, but it is a language model; it cannot see anything the
  evidence doesn't contain, and answers are not peer-reviewed.
- **Layout is verified by render tests, not on devices.** Please test real phones,
  iPads and browsers (especially Safari) and report issues.

## Testing

```bash
cd Server && npm test
```

33 tests cover boundary building (including Natural Earth's `-99` codes), search,
the divisions overview, point-in-polygon, the NASA parser and retry logic, grid building, area-weighted
aggregation, trend recovery, missing-data handling, and the Copilot's study
context (selector validation, selected-year evidence matching the chart's series
exactly, precomputed rank / differences, spatial snapshot, refusal on partial
data). They use small **synthetic** fixtures — no test data is shipped as real
data.

Not covered automatically: Express wiring, the live NASA response, the live Gemini
call, and everything in the browser.

### Manual check list

1. `curl localhost:4000/api/health` reports geography and temperature ready.
2. `curl "localhost:4000/api/ai/context?regionId=IND&selectedYear=2016"` returns a
   digest (works without a Gemini key).
3. Search "Brazil"; click France and Australia; click the ocean (a notice, not an
   error). Then select India, choose **Rajasthan** from the list (outline + zoom, chart
   and statistics switch, the chart shows India and Global for comparison), click
   Karnataka on the globe, use the breadcrumb or × to step back, and try a country with
   no division data (the list is disabled and explains why).
4. Press Play: the heatmap cross-fades and the chart marker follows. Open the
   Copilot tab mid-animation: the chips show the current year.
5. Resize the window across 1024 px, or rotate an iPad: the globe must stay put
   and nothing may overlap.
6. Ask the Copilot "Is this year unusual?" — the answer's "Based on" line must show
   the year on the slider.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Black screen, **401** from `api.cesium.com` | Invalid or malformed Cesium token. `Client/.env.local` must be exactly one `VITE_CESIUM_ION_TOKEN=eyJ…` line; restart Vite or create a fresh token. |
| Orange box on the globe | The globe fell back to a smooth ellipsoid / built-in map; the message says what failed. |
| Copilot says it is not configured | Add `GEMINI_API_KEY` to `Server/.env` and restart the server. |
| Copilot says it is busy | Gemini returned 429/503; the server already retried — wait and ask again. |
| Copilot refuses "Global" | The temperature dataset is partial (`--bbox` build); rebuild the full globe. |
| Server exits: "Geography data not found" | Run `npm run data:geo` in `Server`. |
| Server warns "Temperature data not found" | Run `npm run data:temperature`, restart. |
| "Cannot reach the EarthExplorer server" | Start the server; keep Vite running so `/api` is proxied. |
| `data:temperature` fails with "No grid cell has a valid baseline" | Parser mismatch; run `--probe` and compare with `nasaPower.service.js`. |
| `data:temperature` slow / HTTP 429 | It backs off automatically; use `--concurrency 1` or a smaller `--bbox`. |

## Roadmap

- Optional finer-grid statistics for small states and cities.
- Test on real phones and tablets; collect layout feedback.
- Copilot: optional streaming of answers; suggested questions driven by notable
  years in the data.
- Possible: more NASA datasets, a finer grid for regional views, geoBoundaries to
  fill Natural Earth gaps.

## Data sources and attribution

- **Temperature:** NASA POWER Monthly & Annual API — MERRA-2 (NASA GMAO),
  parameter T2M. <https://power.larc.nasa.gov/> · docs:
  <https://power.larc.nasa.gov/docs/services/api/temporal/monthly/>
- **Boundaries:** Natural Earth, public domain. <https://www.naturalearthdata.com/>
- **Globe and imagery:** CesiumJS and Cesium ion. <https://cesium.com/>
- **AI:** Google Gemini API.

This is a hackathon project: the visualisations describe how a reanalysis product
changed over time. They do not, on their own, establish why.
