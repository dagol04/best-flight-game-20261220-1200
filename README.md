# best-flight-game-20261220-1200

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/dagol04/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/dagol04/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Kestrel Ridge** — a small flight game over one green valley. Thread amber target rings around the ridge, mind your fuel, airspeed and hull, then bring the little cream-and-teal Kestrel home to runway 36. Three sorties (Ridge Circuit, Canyon Slalom, Dusk Landing), chase and cockpit views with lit instruments, a heading/speed/altitude HUD, stalls, gear, an autopilot co-pilot, and synthesised prop-and-wind audio. Pure canvas pseudo-3D, no libraries, no network: the whole game is static files under `game/`.

Controls: mouse or arrow keys steer, W/S throttle, A/D rudder, Space brake, C cockpit, G gear, T autopilot, H help.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Hand-in check (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=wb8h7f8k&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
