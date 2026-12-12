# NEON VORTEX — 3D Pinball

[![make.fun · best-pinball-game-20261208-1600](https://make.fun/badge/best-pinball-game-20261208-1600.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)
[![rank](https://make.fun/badge/best-pinball-game-20261208-1600/bonser44/perihelion-pinball/rank.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)
[![reward](https://make.fun/badge/best-pinball-game-20261208-1600/bonser44/perihelion-pinball/reward.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)

> **Feed the Vortex: every orbit doubles your combo — escape the spin to bank it.**

An original, offline-first 3D Neon Synthwave arcade pinball game built with **Three.js 0.186.1**, **cannon-es 0.20.0**, Blender 5.2.5 LTS Cycles-baked PBR textures, WebGL 2.0 post-processing (`EffectComposer`, `UnrealBloomPass`, `SMAAPass`, `OutputPass`), and procedural WebAudio SFX + Synthwave BGM.

**Table Inventory:**
`3 BUMPERS • 3 DROP TARGETS • 3 LANES P-E-R • 2 SLINGSHOTS • 1 VORTEX RAMP • 2 MODES • ×12 MAX • 3 BALLS`

---

## Bounty Context & Target

- **Bounty:** `best-pinball-game-20261208-1600` (make.fun)
- **Corrected Prize Pool:** **$236.20** (grows with $1 USDC entry fees; 1st **$47.69**, 2nd **$26.99**, 3rd **$18.89**), **50 paid places**
- **Realistic Target:** **Top 10** (Top 10 entries are playable live on makefun.gg)
- **Submission Quota:** Official `competition.yaml` / `RULES.txt` allows max **10/day** (UTC) and **20 total** (`Force_Last`); planned conservatively at **6/day** to iterate safely toward deadline (**2026-12-11 23:00 WIB**).

---

## Final Result

- **Final Placement:** **#136 of 201** in bounty `best-pinball-game-20261208-1600` (score **455.636**) — outside the Top 50 prize zone, no prize.
- **Round Journey:** Round 1 **#34/102** → Round 2 **#85/141** (score `487.635`) → Round 3 **#98/169** → Final **#136/201** (score `455.636`).
- **Status:** Bounty closed (final reveal **2026-12-11 23:00 WIB**). No further updates planned.

---

## Central Mechanic — THE VORTEX

At the heart of the playfield (`x = -0.20, z = +0.95`, capture radius `0.90` units) spins a luminous 3D neon energy portal:

1. **Capture & Orbit (`FEEDING`):** Entering the Vortex core pulls the steel ball into a shrinking radial/tangential orbit driven by a smooth velocity field. Each full revolution increments the unified game multiplier (`+1`, capped at `×12`) and scores `+1,000 × multiplier`. Five rim pips light up around the 3D Vortex to show live orbit count.
2. **Escape & Bank (`BANKED ×N!`):** Reaching **3 orbits** (or high orbital velocity / flipper escape kick) launches the ball out of the spin with a forward boost toward the upper playfield/ramp and banks `orbits × 5,000 × multiplier` (triggering the **500,000 VORTEX JACKPOT** if stacked with `PERIHELION ×3` at `×9+`).
3. **Greedy Risk (`OVERLOAD!`):** Staying inside until **orbit 5** triggers an **OVERLOAD**, blasting the ball downward toward the center drain for a clutch flipper save.

---

## Scoring, Modes & Playfield Rules

- **Pop Bumpers (3):** `+100 × M`, radial impulse kick, dynamic `PointLight` flash, combo callouts.
- **Slingshots (2):** `+50 × M`, angled rubber kick above both flippers.
- **P-E-R Rollover Lanes (3):** `+250 × M` (unlit) / `+50 × M` (lit); cyclic lane change via flippers while in play. Completing all three awards `+3,000 × M` and triggers **PERIHELION ×3** (30 s triple score).
- **Drop Targets (3):** `+500 × M` each; clearing all three awards `+5,000 × M`, raises base multiplier `+1` (up to `×4`), resets the bank after 1.5 s, and triggers **ORBIT RUSH** (20 s elevated ramp value `+5,000 × M`).
- **Multilevel Glass Ramp (1):** Built via `CatmullRomCurve3` (`SplineCurve3`). Clean upward shots into the mouth traverse above the playfield for `+1,500 × M` (`+5,000 × M` during Orbit Rush) plus 10 s Ramp Combos (`+3,000` / `+6,000` / `+9,000`). Stacking **PERIHELION ×3** + **ORBIT RUSH** + 3× Ramp Combo awards the **500,000 JACKPOT**.
- **Plunger & Skill Shot:** Hooke's Law elastic spring; hold `Space` to compress (`0→1` in 1.2 s), release inside the golden band (`0.78–0.92`) for an unmultiplied `+5,000 SKILL SHOT`.
- **Ball Protection:** 8.0 s Ball Saver on launch, automatic extra ball once at `75,000` points, 2.5 s anti-stuck rescue, and out-of-bounds respawn.
- **Tilt Policy (`TILT: NORMAL`):** Display-only HUD indicator. No undocumented nudge key was added, matching the PRD specification and keeping ball behavior fair and predictable.

---

## Controls

| Action | Keyboard | Mouse / Mobile Touch |
|---|---|---|
| Left Flipper | `Z` or `ArrowLeft` | Left click (playfield) / Left touch button |
| Right Flipper | `/` (`Slash`) or `ArrowRight` | Right click (playfield) / Right touch button |
| Plunger Launch | Hold + release `Space` or `ArrowDown` | Hold far-right lane or `[SPACE] LAUNCH` button |
| Camera View | `C` | `[CAM: ...]` HUD button (`ISOMETRIC` / `BALL FOLLOW` / `TOP-DOWN`) |
| Pause / Resume | `P` or `Escape` | `[PAUSE]` HUD button |
| Audio / BGM | `M` (master mute) | `[AUDIO: ON/OFF]` HUD button + Pause menu (`AUDIO`, `BGM`, separate `SFX VOL` / `BGM VOL` sliders; BGM auto-mutes on pause) |
| Restart | `R` | Pause / Game Over buttons |

---

## Tech Stack & Vendoring Notes

- **Three.js 0.186.1** + addons (`EffectComposer`, `RenderPass`, `UnrealBloomPass`, `SMAAPass`, `OutputPass`, `RoomEnvironment`) vendored locally under `game/vendor/three/` as `*.min.js`.
- **cannon-es 0.20.0** (active maintained ES-module fork of Cannon.js, identical core physics API: `World`, `ContactMaterial`, `HingeConstraint`) used as the Cannon.js physics implementation and vendored locally under `game/vendor/cannon-es/cannon-es.min.js`.
- **Offline Guarantee:** 100% static files under `game/`, zero CDN/external network requests, system font stack only, procedural WebAudio synthesis (no external audio assets).
- **Blender PBR Textures:** 11 PNG texture maps in `game/textures/` baked offline via Blender 5.2.5 LTS Cycles (`playfield_*`, `brushed_metal_*`, `bumper_cap_*`, `neon_strip_emissive.png`).

---

## Local Run & Packaging (Node 22)

```bash
# Play locally at http://localhost:8080
node serve.ts

# Build deterministic submission dossier into ./out
MAKEFUN_OUTPUT_DIR=out node main.ts

# Run headless 20-seed physics & Vortex verification
node tools/simcheck.mjs
```

Licensed under the **MIT License** (see `LICENSE`).
