<div align="center">

<img src="docs/banner.svg" alt="AimLabs Pro - 3D FPS aim trainer" width="100%" />

<br/>

[![Download .exe](https://img.shields.io/github/v/release/jeaxwdd/AimLabsPro?label=Download%20.exe&style=for-the-badge&color=00f0ff&labelColor=0b1220&logo=windows)](https://github.com/jeaxwdd/AimLabsPro/releases/latest)
[![Play in browser](https://img.shields.io/badge/Also%20runs%20in-any%20browser-00ff66?style=for-the-badge&labelColor=0b1220&logo=googlechrome&logoColor=white)](#-play-in-the-browser-no-install)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffcc00?style=for-the-badge&labelColor=0b1220)](LICENSE)

**Warm up before ranked in 60 seconds.** Seven drills, nine weapons, six arenas and a sensitivity
converter that makes the trainer turn *exactly* like your game.

<img src="docs/gameplay.gif" alt="Gameplay: Gridshot, AD Strafe Tracker and Spidershot" width="88%" />

</div>

---

## ⬇️ Download & play

| | How | Needs |
|---|---|---|
| 🖥️ **Windows app** *(recommended)* | Download **`AimLabsPro-x.y.z-Portable.exe`** from [**Releases**](https://github.com/jeaxwdd/AimLabsPro/releases/latest) and double-click it. | Nothing. No install, no admin rights. |
| 🌐 **Browser** | Clone / download this repo and double-click **`PLAY AIMLABS.bat`** — or open `dist/index.html` directly. | Chrome, Edge, Firefox, Opera, Brave |

> [!TIP]
> The `.exe` runs **without browser vsync / frame caps**, so 144 / 240 / 360 Hz monitors get their full refresh rate.
> Cap it any time in **Graphics & FPS**. Menus are capped at 60 FPS to keep your GPU cool.

> [!NOTE]
> The exe is not code-signed, so Windows SmartScreen may show *"Windows protected your PC"* the first time →
> **More info → Run anyway**. The full source is in this repo and the exe is built from it with `npm run dist:exe`.

---

## 🎯 Drills

<img src="docs/arenas.jpg" alt="Six arenas" width="100%" />

| Drill | Trains | How it scores |
|---|---|---|
| **Gridshot** | Flick speed & consistency | 3 static targets, instant respawn |
| **Spidershot** | Center ↔ outer flicks | Alternates center / random edge |
| **Microshot** | Micro-adjustments, headshot placement | Tiny targets, big points |
| **Sphere Tracking** | Smooth tracking | Score per second the crosshair stays on the sphere |
| **Reflex 360** | Wide turns & awareness | Targets spawn all around you |
| **Strafe Targets** | Leading moving targets | Targets strafe left / right |
| **AD Strafe Tracker** | Tracking a human-like enemy | Humanoid bot with erratic A-D counter-strafes, headshot crit zone |

Every drill keeps your **personal best**, and the results screen tells you when you beat it.

## 🔫 Weapons

<img src="docs/menu-weapons.png" alt="Weapon armory" width="100%" />

AK-47 · M4A1-S · Vandal · Phantom · AWP · MP9 · Desert Eagle · USP-S · Glock-18 — each with its own fire rate,
magazine, reload time, recoil and **procedurally synthesized sound** (transient crack + muzzle body + low thump + room
reverb, with per-shot pitch variation and synced reload foley). Swap weapons mid-drill with **1 – 9**.

## 🖱️ Sensitivity that actually matches your game

<img src="docs/menu-sensitivity.png" alt="Mouse & sensitivity settings" width="100%" />

Pick **CS2, Valorant, Apex or Overwatch 2**, type your DPI and your in-game sensitivity — the trainer uses that game's
exact yaw value, so your **cm / 360°** is identical. Live converter for all four games, scoped multiplier, invert Y,
and **raw input** (bypasses Windows mouse acceleration). Need to tweak mid-session? The **pause menu** has a
sensitivity box with ±10 % buttons.

## ✛ Crosshair lab

<img src="docs/menu-crosshair.png" alt="Crosshair lab" width="100%" />

Cross / dot / circle styles, color, length, thickness, gap, center dot and outline, plus quick presets.

<details>
<summary><b>📸 More screenshots</b></summary>
<br/>

| | |
|---|---|
| <img src="docs/menu-training.png" alt="Drill select" /> | <img src="docs/menu-arenas.png" alt="Arenas" /> |
| <img src="docs/play-strafe-tracker.png" alt="AD Strafe Tracker" /> | <img src="docs/gameover.png" alt="Results screen" /> |

</details>

---

## ⌨️ Controls

| Key | Action |
|---|---|
| **Left click** | Shoot (hold for full-auto) |
| **Right click** | Aim down sights / sniper scope |
| **1 – 9** | Switch weapon mid-drill |
| **R** | Reload |
| **C** | Infinite ammo on / off |
| **M** | Mute / unmute |
| **ESC** | Pause (sensitivity, restart, menu) |
| **F11** | Fullscreen |

## 🛠️ Build from source

```bash
npm install
npm run dev        # live dev server on http://localhost:3000
npm run build      # single-file build -> dist/index.html
npm run app        # run the desktop (Electron) version
npm run dist:exe   # portable Windows exe -> release/
npm test           # sensitivity math checks
```

Stack: [three.js](https://threejs.org) for rendering, Web Audio API for all sound (no audio files),
[Vite](https://vitejs.dev) + `vite-plugin-singlefile` to bundle everything into one HTML file, and
[Electron](https://www.electronjs.org) for the `.exe`.

```
src/
├─ main.js                  game loop, input, UI wiring
├─ audio/SoundEngine.js     procedural gun / hit / UI sounds
├─ core/                    settings (+ sensitivity math), particles
├─ environment/MapManager   arenas (shared room builder + per-theme props)
├─ gamemodes/               drill configs, target spawning, scoring
├─ weapons/                 weapon stats, viewmodels, recoil & firing
└─ ui/CrosshairRenderer.js
electron/main.cjs           desktop wrapper
```

## 📝 What's new

**v2.0.1 — performance**
- Fixed the ~200 ms freeze when shooting: particle / tracer / target materials were disposed after each use, which made three.js delete and **recompile the shader on the next shot**. Materials are now pooled and shaders pre-warmed at startup.
- Particle motion moved to the GPU (vertex shader): no more per-frame buffer uploads stalling the pipeline. Frame rate while spraying went from ~840 to ~3300 FPS on the test machine; worst frame 225 ms → 16 ms.
- The muzzle-flash light no longer toggles the scene's light count (which forced shader variant switches).

**v2.0**

<details>
<summary><b>Bug fixes</b></summary>

- **Pausing with ESC** didn't work while the mouse was locked (browsers swallow that key) — losing mouse lock now pauses the drill, alt-tab too.
- **Shots used last frame's aim**: moving and clicking in the same frame fired where you *were* aiming. Shots and tracking now use the newest mouse input.
- **Sphere Tracking was broken**: the target disappeared on the first hit and never came back.
- **Apex sensitivity was 3.3× too slow** (used Overwatch's yaw); the converter and the camera now share one table.
- **Volume and crosshair settings weren't restored** on launch — and changing one crosshair value overwrote your saved crosshair with defaults.
- **Center hits never counted as crits** on sphere targets.
- Crosshair got **clipped** at large size / gap values; crosshair and gun were drawn **over the menus**.
- Targets could **spawn on top of each other**; Reflex 360 had **no back wall** (shots behind you hit nothing).
- Restarting from pause could leave the old run's timer / trigger running; the timer drifted and kept counting KPS during pauses.
- Memory leaks: target rings and arena textures were never freed; particle bursts disposed a *shared* material (shader recompile stutter).
- Gunshots allocated a new noise buffer and a 44 100-point distortion curve **every shot** (audio hitching on full-auto).
- Muzzle flash floated in the air on the Glock and MP9; tracking summary assumed every drill lasts 60 s; tracking HUD briefly showed `0.1958000000002841925s`.
</details>

<details>
<summary><b>Improvements</b></summary>

- Windows **portable .exe** (no browser frame cap), app icon, F11 fullscreen.
- Rebuilt weapon audio, dry-fire click, reload foley timed to each gun's reload.
- Raw mouse input option, sensitivity in the pause menu, sensitivity range up to 20.
- Personal bests per drill, "new record" results screen, low-time timer pulse, reload indicator.
- Shaded targets, gridded side walls and depth fog in every arena, crates / containers now stop bullets.
</details>

---

<div align="center">

Made by **jeaxwd** · MIT License · Not affiliated with Aim Lab, Valve or Riot Games.

</div>
