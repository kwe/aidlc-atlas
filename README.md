# AI-DLC Atlas

Two ways of picturing the AI-Driven Development Lifecycle (AI-DLC): one continuous journey from a single Intent, through Construction, to Operations, and back round again.

| | |
|---|---|
| [![Title card over a crater lake drawn in glowing contour lines](docs/screenshots/01-title.jpg)](https://kwevans.dev/aidlc-atlas/) | [![Cartoon title card over a street outside a car workshop](docs/screenshots/workshop-01-title.jpg)](https://kwevans.dev/aidlc-atlas/workshop/) |
| **[The landscape edition →](https://kwevans.dev/aidlc-atlas/)**<br>A 3D flight across a luminous night landscape. | **[The workshop edition →](https://kwevans.dev/aidlc-atlas/workshop/)**<br>A 2D cartoon of a custom car workshop. |

Both loop, both have captions and a timeline you can scrub, and both have a soundtrack: press **M** or click **Sound**.

## The landscape edition

A flythrough lasting 1 minute 46 seconds. Every landmark stands for a part of the methodology, and the terrain itself is shaped by the three phases. It needs WebGL 2.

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

## The workshop edition

The same lifecycle as a cutaway of Bolt & Co., a workshop that builds one-off cars to order. It lasts 1 minute 36 seconds, and every lap builds a different car: a camper van, then a racing car, then an ice-cream truck.

Robots and people are separate characters here, so the house rule is something you watch rather than read: robots propose, people decide.

| | |
|---|---|
| ![People and a robot around a table under a board of sticky notes](docs/screenshots/workshop-02-mob-elaboration.jpg) | ![Five stacked conveyor lanes passing four labelled stations](docs/screenshots/workshop-03-bolts.jpg) |
| **Mob Elaboration.** The Intent is a napkin sketch handed in at the hatch. The robot fires out ideas by the dozen; the team bins some and pins the rest, and what survives is sorted into five Units. | **Bolts.** Each Unit has its own lane and passes the same four stations: domain design, logical design, code, tests. The shop clock counts hours, not weeks. |
| ![A finished camper van under falling confetti](docs/screenshots/workshop-04-mob-construction.jpg) | ![The camper van driving out past bunting](docs/screenshots/workshop-05-deployment.jpg) |
| **Mob Construction.** The parts come together and so does the crew. | **Deployment.** After a second human sign-off the doors go up and the car rolls out, sending signals back to the tower. |

![A paper plane flying back over the factory roof](docs/screenshots/workshop-06-loop.jpg)

**The loop closes.** What the tower learns flies home as a paper plane and becomes the next napkin.

## Controls

The same in both editions.

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `←` `→` | Seek five seconds |
| `1` `2` `3` | Jump to a phase |
| `M` | Soundtrack on or off |
| `H` | Hide the interface, for clean screen recording |
| `F` | Fullscreen |

You can also drag the timeline to scrub.

URL options: `?t=60` starts at a given second, `?paused` starts paused, `?clean` starts without the interface, and `?dpr=2` sets the maximum rendering resolution.

## Run it locally

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

The landscape edition is served at `/` and the workshop edition at `/workshop/`. `npm run build` writes both to `dist/`.

## How it is made

The only runtime dependency is [three.js](https://threejs.org/), plus fonts. [Vite](https://vite.dev/) builds the two pages.

**Shared**

- `src/hud.js` runs the captions, pinned labels, readouts and timeline for both editions. It knows nothing about how a scene is drawn, only how to turn an anchor into a screen position.
- Both soundtracks are synthesised live with the Web Audio API, with no audio files.
- In both, everything on screen depends only on the timeline time, so scrubbing is exact.

**Landscape** (`src/`, `src/world/`)

- The terrain is one procedural height function (`world/terrain.js`), so the camera path and every landmark can be placed against it. Contour lines and the "charted so far" reveal are drawn in the fragment shader.
- Landmarks are merged into a single mesh whose shader draws the glowing edges and lets each block build upward as the camera approaches.
- The camera follows a keyframed spline (`flight.js`). Post-processing is bloom plus a grading pass, and resolution drops automatically on slower GPUs.
- The narrative is in `story.js`.

**Workshop** (`src/workshop/`)

- Plain Canvas 2D, drawn with a small toolkit of flat fills and inked outlines (`draw.js`).
- `script.js` is the choreography: where every crate, part, car and person is at any second, and the camera move.
- `world.js` draws the scenery, `acts.js` the action, `characters.js` and `cars.js` the cast.
- The narrative is in `story.js`.

## Deployment

Every push to `main` builds the site and publishes it to GitHub Pages through `.github/workflows/deploy.yml`.

## About AI-DLC

AI-DLC is a methodology introduced by AWS in 2025. This project is an independent visual interpretation of it and is not affiliated with or endorsed by AWS. The captions are a summary; for the method itself, see:

- [AI-Driven Development Life Cycle: Reimagining Software Engineering](https://aws.amazon.com/blogs/devops/ai-driven-development-life-cycle) (AWS DevOps Blog)
- [Open-sourcing adaptive workflows for AI-DLC](https://aws.amazon.com/blogs/devops/open-sourcing-adaptive-workflows-for-ai-driven-development-life-cycle-ai-dlc) (AWS DevOps Blog)
- [awslabs/aidlc-workflows](https://github.com/awslabs/aidlc-workflows)
