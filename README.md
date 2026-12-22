# Run the Block

An online turf war for up to 64 players. Two gangs fight over a rainy city, business by business, while the police try to shut both of them down. AI crews, officers and bystanders fill the streets around the players. It runs in a browser; players install nothing.

This is the multiplayer rebuild of the *Limb From Limb* prototype.

> Contains graphic violence: bullet wounds, blood and dismemberment.

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm start
```

Open http://localhost:8080. The console also prints the address for other people on your network.

| Setting | Default | What it does |
| --- | --- | --- |
| `PORT` | `8080` | Port to listen on |
| `DATA_DIR` | `./data` | Where ranks and the current war are saved |

## Giving it to players

Players get `RunTheBlock.zip`, about 14 KB. Its launcher downloads the game (about 160 MB the first time), checks every file against a fingerprint, keeps it up to date and starts it in its own window. Windows only for now. Browsers can still join at the server's address.

- **Build the launcher zip** (only when `launcher/` changes): `powershell -ExecutionPolicy Bypass -File launcher\build.ps1`. It lands in `dist/`.
- **Publish a version:** `npm run release -- 0.3.0`, then commit and push. Launchers and the server both pick it up within a few minutes. The server restarts, so everyone online is disconnected and has to reopen the launcher.
- Client and server must be the same version; the server turns others away with a message to update.

The launcher reads `release/latest.json` from this repository's `main` branch, so the repository has to stay public.

### Hosting on Vultr

1. In Vultr, add [`deploy/setup.sh`](deploy/setup.sh) as a Startup Script of type *Boot*.
2. Deploy a Cloud Compute server: Ubuntu 24.04, at least 1 GB of memory, a location near your players, and that startup script.
3. After a few minutes, open `http://<its IP address>/health`. It should show the version.
4. Point the game at it and publish: `npm run release -- 0.2.1 http://<its IP address>`, then commit and push.

On the server, `journalctl -u rtb -f` shows the game's log and `/var/log/rtb-setup.log` the installation. Ranks and the war are in `/var/lib/rtb`.

The connection is not encrypted. For that you need a domain name and a proxy on the same machine that adds HTTPS, such as Caddy; give the release an `https://` address then.

A full server sends 7-11 KB/s to each player on average, 12 KB/s at most, so allow about 6 Mbit/s of upload for 64 players.

## How a war works

- There are 36 businesses. Stand in one's ring to take it. It must **border turf your gang already holds**, so there is always a front line.
- Hold **24 of the 36 for 15 minutes** without a break and your gang wins the city. After a minute, the map resets and the next war starts.
- Your **rank** carries over between wars. It lets you lead a bigger crew (2 to 6 AI members). It never makes your guns stronger.
- Businesses pay the gang. The bank arms the AI crew, and on payday half of anything above $1,500 is shared among that side's living players.
- **Police** (up to 12 players) earn by shutting down businesses where there has been shooting. A closed business pays nobody.
- Call a target on the map. The most-voted district is where your side's AI crews attack.
- Sides stay within 3 players of each other. There is no friendly fire. Shooting bystanders costs money and rank, and makes you wanted.

### Injuries

There is no health bar. Rounds hit one of 14 body parts and the organs inside them. A broken arm ruins your aim, a lost leg leaves you hopping, and two leave you crawling. Bleeding kills you unless you bandage it. Internal bleeding needs a **teammate** to patch you up. Your base can fix everything, lost limbs included.

### Controls

| Key | Action |
| --- | --- |
| WASD, Shift, C | Move, sprint, crouch |
| Right / left mouse | Aim / fire |
| 1-4 or wheel, R | Switch weapon, reload |
| E | Take a weapon; hold to patch up a teammate |
| H (hold) | Bandage yourself |
| F | Recruit or dismiss an AI crew member |
| B | Shop, at your base or a gun store |
| M / Q | Map and target vote / mark a spot |
| Enter / T | Talk to your side / everyone |
| Tab | Scoreboard |
| Esc, F11 | Pause and settings (including a frame limit) / full screen in the desktop game |
| X (hold) | Give up when you are down |

## How it is built

```
shared/   rules both sides run: config, city, movement, body and poses, wire format
server/   the authority: simulation, combat, AI, turf, players, saving, sockets
client/   Three.js renderer, prediction, HUD, sound
test/     automated tests
tools/    bot players for load testing, release packer
desktop/  the game's own window (Electron)
launcher/ the small Windows launcher
release/  what the launcher downloads
deploy/   server setup
```

- **The server decides everything.** Clients send buttons and view angles, never positions or hits. It runs 30 ticks a second and sends 15 updates a second.
- **You move instantly.** The client runs the same `shared/move.js` as the server and corrects itself when they differ.
- **Shots are fair at normal pings.** The server rewinds other people by up to 400 ms to what the shooter saw.
- **You only receive what is near you**, within about 180 m, with distant people updated less often.
- **Hits match what you see.** Client and server pose the same skeleton from `shared/rig.js`.
- **All the art is code.** There are no model, texture or sound files to download.

Tuning numbers (weapons, prices, win conditions, ranks) are in `shared/config.js`.

## Testing

```
npm test                 # rules, combat, turf, city routing, a 10-minute AI war
npm run bots -- 63 60    # 63 bot players for 60 seconds against a running server
```

Measured on a home PC, with the server, 63 bots and one browser player all on it: 1.5-2.8 ms per tick on average and 7.8 ms at worst, against a budget of 33 ms, with no late ticks. This was on one machine, so real internet latency and packet loss are untested.

## Not built yet

- Vehicles, building interiors, voice chat, cosmetics
- Accounts: a rank belongs to a random key in the player's browser, so clearing site data loses it
- Admin tools: kick, ban, chat moderation
- A signed launcher (Windows warns about unsigned ones), and Mac or Linux versions
