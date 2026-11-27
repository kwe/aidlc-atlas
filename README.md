# AI-DLC Atlas

A 3D flythrough that turns the AI-Driven Development Lifecycle (AI-DLC) into a landscape. One continuous flight carries you from a single Intent, through Construction, to a running estate in Operations, and back round again.

**[Watch it live → kwevans.dev/aidlc-atlas](https://kwevans.dev/aidlc-atlas/)**

[![Title card over a crater lake drawn in glowing contour lines](docs/screenshots/01-title.jpg)](https://kwevans.dev/aidlc-atlas/)

The flight lasts 1 minute 46 seconds and loops. It runs in any browser with WebGL 2. Press **M** or click **Sound** for the soundtrack.

## The journey

Every landmark stands for a part of the methodology, and the terrain itself is shaped by the three phases.

### 01 Inception

| | |
|---|---|
| ![Standing stones around a beam of light](docs/screenshots/02-mob-elaboration.jpg) | ![Five hexagonal mesas fed by streams of light](docs/screenshots/03-units.jpg) |
| **Intent and Mob Elaboration.** A single beam on an island in a crater lake. Nine standing stones gather round it; the mint one is the AI in the circle. | **Units.** The river of light fans into five streams, each crossing its own mesa, ringed by the smaller stories it contains. |

### 02 Construction

| | | |
|---|---|---|
| ![Pulses of light racing down lanes in a canyon](docs/screenshots/04-bolts.jpg) | ![A tower labelled domain design, logical design, code and tests](docs/screenshots/05-design-then-code.jpg) | ![A gyroscope of rings above the canyon](docs/screenshots/06-mob-construction.jpg) |
| **Bolts.** Bright pulses race down five parallel lanes, faster than the camera. | **Design, then code.** Towers build themselves in four layers as you approach: domain design, logical design, code, tests. | **Mob Construction.** A gyroscope of rings hovers over the lanes, tethered to each one. |

### 03 Operations

| | |
|---|---|
| ![A city of light under an aurora, circled by rings](docs/screenshots/07-operations.jpg) | ![An arc of light rising over the whole landscape](docs/screenshots/08-loop.jpg) |
| **Deployment and observation.** Units rise from the bay as running systems around a spire, circled by telemetry rings. | **The loop closes.** An arc of light carries what Operations learns back over the whole landscape to the next Intent. |

Between the phases the camera flies through a hexagonal **validation gate**: AI plans, people decide.

## Controls

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `←` `→` | Seek five seconds |
| `1` `2` `3` | Jump to a phase |
| `M` | Soundtrack on or off |
| `H` | Hide the interface, for clean screen recording |
| `F` | Fullscreen |

You can also drag the timeline to scrub. Moving the pointer nudges the camera slightly.

URL options: `?t=60` starts at a given second, `?paused` starts paused, `?clean` starts without the interface, and `?dpr=2` forces full retina resolution.

## Run it locally

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`.

## How it is made

- **[three.js](https://threejs.org/) and [Vite](https://vite.dev/)**, with no other runtime dependencies beyond two fonts.
- **Terrain** is one procedural height function (`src/world/terrain.js`), so the camera path and every landmark can be placed against it. Contour lines, the survey grid and the "charted so far" reveal are drawn in the fragment shader.
- **Landmarks** are merged into a single mesh whose shader draws the glowing edges and lets each block build upward as the camera approaches (`src/world/blocks.js`, `src/world/landmarks.js`).
- **Camera** follows a keyframed spline with eased timing. Its position depends only on the timeline time, so scrubbing is exact (`src/flight.js`).
- **Soundtrack** is synthesised live with the Web Audio API, with no audio files. Harmony and texture change with each phase (`src/audio.js`).
- **Narrative** text and timings live in one place: `src/story.js`.
- **Post-processing** is bloom plus a grading pass. Resolution drops automatically on slower GPUs.

## Deployment

Every push to `main` builds the site and publishes it to GitHub Pages through `.github/workflows/deploy.yml`.

## About AI-DLC

AI-DLC is a methodology introduced by AWS in 2025. This project is an independent visual interpretation of it and is not affiliated with or endorsed by AWS. The captions are a summary; for the method itself, see:

- [AI-Driven Development Life Cycle: Reimagining Software Engineering](https://aws.amazon.com/blogs/devops/ai-driven-development-life-cycle) (AWS DevOps Blog)
- [Open-sourcing adaptive workflows for AI-DLC](https://aws.amazon.com/blogs/devops/open-sourcing-adaptive-workflows-for-ai-driven-development-life-cycle-ai-dlc) (AWS DevOps Blog)
- [awslabs/aidlc-workflows](https://github.com/awslabs/aidlc-workflows)
