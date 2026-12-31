# ApexPark — First-Person Cockpit Parking Simulator

A 100% static, zero-backend, browser-based 3D parking simulator played from the driver's seat. Built with pure HTML5, CSS3, ES Module JavaScript, and Three.js (via ES module importmap), with procedural canvas textures and Web Audio API sound synthesis.

## Features
- **First-person interior cockpit view** with RHD (default) and toggleable LHD layouts, rotating steering wheel, live instrument cluster (speed, RPM, gear, blinkers, handbrake), live center and side mirrors, and front hood reference. The F2-style displays in the top corners also show the live left and right views.
- **Secondary camera & glance views**: left/right/rear shoulder checks, hood/bumper cam, free mouse/touch glance drag, and toggleable top-down PIP parking sensor radar (hidden in **Hardcore / Realistic** mode).
- **Ackermann steering physics**: automatic transmission creep in `D`/`R`, smooth braking & handbrake, speed-sensitive self-centering steering, turning radius limits, 2D SAT collision with gentle bounce/damage meter (no instant freeze), and 8-zone ultrasonic parking sensors with audio beep cadence + dynamic reversing guidelines in `R`.
- **6 progressive parking scenarios**:
  1. Plaza Forward Bay (90°)
  2. Deck Reverse Bay (90°)
  3. 45° Angled Echelon Bay
  4. Parallel Park — Left Curb (RHD Classic)
  5. Underground Pillar Entry
  6. Hong Kong Narrow Congested Lot (`B2-08`, bilingual signage & HK red taxis)
- **Mobile & desktop controls**: keyboard + interactive on-screen steering wheel, pedals, shifter, and glance pills.
- **Web Audio API sound effects**: engine idle/rev, turn-signal relay tick, ultrasonic sensor beeps, collision thud, gear shift click, and win chime (with mute toggle).
- **Local progress persistence**: saves earned stars and best times per level in `localStorage`.
- **Truck & Trailer Series**: scroll below the sports-car levels for four freight-yard challenges (straight reverse, offset dock, angled dock, and 90° perpendicular dock), each with a playable parking demo. Truck mode shares the detailed first-person car cockpit and uses the trailer-tail feed for the center mirror. The trailer pivots independently, and both bodies must fit in the bay before shifting to `P`. Use `C` for exterior views and select `R` to see the trailer-tail camera in Assist mode.

## Controls
| Action | Key / Control |
| --- | --- |
| Accelerate / Brake | `W`/`S` or `ArrowUp`/`ArrowDown` (or on-screen pedals) |
| Steer Left / Right | `A`/`D` or `ArrowLeft`/`ArrowRight` (or drag steering wheel) |
| Handbrake | `Space` (or `HB` button) |
| Gears (`P`/`R`/`N`/`D`) | `1`/`2`/`3`/`4`, `P`, or `Shift` (quick `D`↔`R`) |
| Turn Signals | `Q` (left) / `E` (right) |
| Cycle Camera / Glance | `C` (or hold `Z`/`X` for shoulder checks, or drag windshield) |
| Toggle RHD / LHD | `H` |
| Toggle Hardcore Mode | `M` |
| Reset Level | `R` |

## Local Preview
No Node.js or build step is required. Serve the directory with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in a modern browser.

## Deployment (GitHub Pages)
Push to the `main` branch. The included workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) stages `index.html`, `styles.css`, `src/`, `assets/`, and `.nojekyll` and deploys directly to GitHub Pages using relative paths.

## Asset Credits
- **3D Car Model (`assets/models/ferrari.glb`)**: Ferrari 458 Italia by *vicent091036* (CC BY 4.0), sourced from the official Three.js examples repository.
- **Truck and trailer exterior (`src/truck.js`)**: original procedural meshes and textures, with a curved cab, PBR materials, ribbed trailer panels, and animated wheels. No third-party vehicle model is required.
- **360° HDRIs & PBR Ground Textures (`assets/env/`, `assets/textures/`)**: `parking_garage`, `kloofendal_48d_partly_cloudy_puresky`, `asphalt_02`, and `concrete_floor_worn_001` from [Poly Haven](https://polyhaven.com/) (CC0 Public Domain).
