# Run the Block

An online turf war for up to 64 players. Two gangs fight over a city, business by business, while the police try to shut both of them down. AI crews, officers and bystanders fill the streets around the players. It runs in a browser; players install nothing.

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
| `RTB_MODE` | the last one picked, or `front` | Which game runs: `front` or `turf` (see below) |
| `DATA_DIR` | `./data` | Where ranks, bans and the current war are saved |
| `ADMIN_PASSWORD` | none | Password for the admin tool, if it is not in `admin.txt` |

## Two games

One server runs one of two games at a time. Each has its own map and its own saved war. The admin tool switches between them, which restarts the server; players' games follow by themselves.

- **Total Domination** (`front`, the default): two armies, the Kommandant's and the Bloodhounds, fight over a valley called the Divide, with a river down the middle and a town on both banks of it. See [Total Domination](#total-domination).
- **Turf Wars** (`turf`): the city, with two gangs and the police. The rest of this page is about it.

## Admin tool

Press `~` in the game and enter the password. It lists everyone who is connected and where they are, can kick them, ban them or lift a ban, and has the only button that restarts the server. The war and ranks are saved first, so **a restart or an update does not reset the war**. To do that, press **Start a new war**: businesses, money, guns and items go back to the start for everyone, and levels stay.

- **Set the password:** put it in `admin.txt` in the data folder (`/var/lib/rtb` on a VPS). It takes effect at once. Never put it in this repository, which is public. Without one, nobody can get in.
- **Experience speed:** 1× is the normal pace. The other settings make levels come slower or faster for everyone, and stay set after a restart. The normal pace itself is `XP_RATE` in `shared/classes.js`.
- **Wipe all progress** puts every character back to level 1, also those who are not connected: levels, classes, wins and titles. Names and looks stay. The old progress is first saved beside the other files as `profiles-before-wipe-….json`. To bring it back, stop the server and rename that file to `profiles.json`.
- Five wrong guesses lock that address out for an hour.
- **Trying things out:** *Max level and $9,999* gives your own character level 129 with everything unlocked. *Reset my character* puts only yours back to level 1 with $200. *Mamba*, *Cinder* and *Police* each add one armed AI person near you.
- A ban covers the player's saved identity and their internet address, so others in the same home are kept out too. If an admin is playing from the same address, only the identity is banned.

## Giving it to players

Players get `RunTheBlock.zip`, about 14 KB. Its launcher downloads the game (about 160 MB the first time), checks every file against a fingerprint, keeps it up to date and starts it in its own window. Windows only for now. Browsers can still join at the server's address.

- **Build the launcher zip** (only when `launcher/` changes): `powershell -ExecutionPolicy Bypass -File launcher\build.ps1`. It lands in `dist/`.
- **Publish a version:** `npm run release -- 0.3.0`, then commit and push. Launchers and the server both pick it up within a few minutes. The server restarts, so everyone online is disconnected and has to reopen the launcher.
- Client and server must be the same version; the server turns others away with a message to update.

The launcher reads `release/latest.json` from this repository's `main` branch, then asks the game server which version it runs. If they differ, it gets `release/<version>.json` instead, because GitHub can serve an old `latest.json` for about five minutes after a push. The one before is kept for the minute until the server updates. So the repository has to stay public.

### Hosting on Vultr

1. In Vultr, add [`deploy/setup.sh`](deploy/setup.sh) as a Startup Script of type *Boot*.
2. Deploy a Cloud Compute server: Ubuntu 24.04, at least 1 GB of memory, a location near your players, and that startup script.
3. After a few minutes, open `http://<its IP address>/health`. It should show the version.
4. Point the game at it and publish: `npm run release -- 0.2.1 http://<its IP address>`, then commit and push.

On the server, `journalctl -u rtb -f` shows the game's log and `/var/log/rtb-setup.log` the installation. Ranks and the war are in `/var/lib/rtb`.

The connection is not encrypted. For that you need a domain name and a proxy on the same machine that adds HTTPS, such as Caddy; give the release an `https://` address then.

A full server sends 11-14 KB/s to each player on average, 16 KB/s at most, so allow about 8 Mbit/s of upload for 64 players.

## Total Domination

- **Ground.** 27 pieces, each with a flag. Clear the enemy out and stand by the flag: theirs comes down and yours goes up. It has to touch ground you hold. The two headquarters cannot be taken. Take all 25 of the others, or hold 20 for ten minutes, to win.
- **The land.** A river runs through the middle with the town on both banks and five bridges over it. The ground climbs away from the water on each side: bluffs, then a line of trenches and bunkers that bends round the town and is joined from the rear to the front, bunkers on knolls behind it, and at the back of each side a stone fortress on a hill 45 metres above the town, in opposite corners. Each side's guns and factory are between its fortress and the river. Mountains close the valley in. The whole map is the same turned half way round, so neither side has the better ground. Every building in it can be entered, with stairs between its floors. Windows are real openings: their panes and frames break piece by piece.
- **Valor and rank.** Valor buys gear, and rank replaces level. Classes work as in the city, with their own names and unlocks.
- **Supplies.** Dumps make crates of supplies. The factory turns them into storm rifles, machine guns, rocket tubes and artillery shells. Everything is moved by hand or in a truck, and a flag's stores are what people there rearm, repair and start from.
- **Artillery.** Stand at one of your guns, open the map and click. It reaches the enemy trenches only.
- **Helmets** protect the part of the head that they cover, and get weaker with every hit.
- **First person.** Total Domination is played through your own eyes, on foot and in vehicles, and there is no cover system: Ctrl or V, held, crouches. Turf Wars stays third person with cover. The view is built in `eyes` in `client/main.js`, and `fpGun` in `shared/rig.js` places the gun.
- **Sights and bullet drop.** Aim, and the front post, level in the back sight, is where the shot goes. Bullets fall as they fly: `v` in `shared/config.js` is a gun's bullet speed and `zero` is the distance its sights are set for. The rifle drops 18 cm at 100 metres, the submachine gun 1.6 metres and the pistol 2.3. The AI allows for it too.
- **Each army has a director** that sends its soldiers to attack, hold, haul, build and man the guns.

The layout is in `shared/frontmap.js`, the land in `shared/land.js` and `shared/trench.js`, buildings in `shared/rooms.js`, the numbers in `shared/frontgame.js`, and the rules and directors in `server/front.js`.

## How a war works

- There are 36 businesses, and you can walk into all of them. To take one, stand in the ring **inside**, with nobody from another side in there. It must **border turf your gang already holds**, so there is always a front line.
- Hold **24 of the 36 for 15 minutes** without a break and your gang wins the city. Having $250,000 in the gang's bank first wins too. After a minute, the map resets and the next war starts. Until then the war carries on where it was, through restarts and updates, and it stands still while nobody is online.
- **Your character is permanent.** Levels, classes and looks carry over between wars, and winning a war pays a bonus. Money, guns, items and facilities do not. See [Levels and classes](#levels-and-classes).
- You can have **one AI recruit** at a time. Gang members pay $100 for theirs each time; police get theirs free.
- **Cash runs.** Each business also puts a bag of money by the safe in its back room from time to time. Carry it to your headquarters: you keep 30% to spend on weapons and upgrades, and the gang banks 70%. If you die, you drop the bag and anyone can take it.
- **Pocket and gang money.** Gang members keep 60% of what they are paid for kills, captures and patching people up; the other 40% goes to the gang. Each time a player comes back after dying it costs the gang $50, or whatever it has left.
- **Bubble craps.** Each hideout has a machine: stand at it and press E. The dice are thrown by a physics simulation on the server, and it takes line, come, odds, place, buy, lay, field, hardway, one-roll, hop, small/tall/all, fire, doubles and repeater bets, plus a $5 jackpot bet. Both hideouts share one jackpot, which grows with losing bets and carries over between wars. It is played only with money earned in the game.
- **Your street is defended.** Each headquarters has barricades to spawn behind and guards on post. The precinct has a guard house at each end of its street. The barriers in the road drop only for a car with an officer driving, so a stolen squad car will not get you in or out. Green lights mark the ways through the barricades and red lights mark what is blocked. Friends of each gang hang around the hideout. They count as civilians, so leave them alone. Each hideout has a guard house of scrap at both ends of its street, with a barricade on wheels that rolls aside only for a car driven by one of its own gang.
- Each gang keeps at least **10 AI crew** besides its guards. Losses below that are replaced for free, one every few seconds.
- Businesses pay the gang. That money buys a bigger crew and better guns. **A gang that banks $250,000 wins the war**, as does one that holds 24 of the 36 businesses for 15 minutes.
- **Police** (up to 12 players) earn by shutting down businesses. An officer who stays inside for about 12 seconds with no gang members there closes it, and it then belongs to nobody. A closed business pays nobody.
- Call a target on the map. The most-voted district is where your side's AI crews attack.
- Sides stay within 3 players of each other. There is no friendly fire. Shooting bystanders costs money and rank, and makes you wanted.

### Levels and classes

Everything you do earns XP. Your overall level opens weapons and items; you start with the pistol. What you earn also goes to the class you are wearing, and a class's own work counts double there.

There are eight classes: Runner, Medic, Driver, Chemist, Enforcer, Marksman, Thief and Boss. Each has 20 levels, every level brings something, and you can work your way up in all of them, but only the one you wear has any effect. At level 10 a class splits into two paths, each with its own outfits at 10 and 20. You can switch paths whenever you like. Changing class or path takes effect at your base.

Press **U** at any time to see your classes, every level and what it brings, and everything else that unlocks. The numbers are in `shared/perks.js`.

**Thieves** start street cars without thieves tools from level 5, gang vehicles from 10 and police cars from 15. Anybody can sell a stolen vehicle at the CHOP SHOP: it pays about a third of what one costs, less for damage and for the same kind again, and double for whatever kind it is after at the moment. The gang that holds the shop gets a share. Owners hear about it when somebody starts breaking in.

**Whose car it is.** A vehicle you buy carries your name, and so does its key. The door you walk up to picks your seat. Gangs with money buy vehicles of their own, and their crews ride in them.

### Items, trading and parties

**You carry one two-handed weapon and one sidearm.** The one you are not using hangs across your back or on your hip, where everybody can see it. Buying or picking up another of the same kind drops the old one where you stand, with whatever is loaded in it. Ammo is packs in your pockets with a limit to each stack, and reloading uses them up.

There are 12 weapons beyond the first four and more than 40 items: medicine, explosives, tools, gear and drugs (`shared/items.js`). Pockets hold 8 kinds, or 14 with a backpack, and you drop everything when you die. Hold **F** near somebody on your side to invite them to a party or open a trade. A party splits the personal share of whatever its members bring home or sell.

### Trunks and throwing

E at the back of a car lifts the trunk lid. A trunk holds five money bags or boxes, and six guns or smaller items on top. The view moves in over it and you get a mouse pointer: click something you carry to put it in, or something in the trunk to take it out. A gun you take swaps with the one you had. E shuts the trunk, Esc leaves it open. X throws your gun (or the ready item) and 3 throws your money bag; near an open trunk they fly into it. The lid slams shut when the car drives off, whoever has the car has what is in it, and a car that blows up spills it all.

### Upper floors and drug facilities

The precinct and both gang bases have two windowed floors and a roof, with cover under the windows and behind them. Across the street from each stands an open lookout: no glass, no inner walls, and a roof the width of the block that looks over the base and both ways along the avenue. The second floor of each of these buildings runs on into the buildings at both corners of its block, with windows on the avenue and on the side street. The only way up is the stairs in the middle. Nobody owns a lookout, so an attacker can take it too.

Eight businesses have a second and third floor and an open roof, reached by the stairs in the back room or, from the street, with a grappling hook. You can jump out of the windows; the higher you are, the more it hurts. Only people on the ground floor count when a business is being taken. The AI does not use the upper floors.

If your gang owns one of them, you can set up a facility at the bench on the second floor:

| Facility | Price | Who | Each box of supplies makes |
| --- | --- | --- | --- |
| Grow house | $600 | Anyone from level 4 | 4 weed, worth $180 |
| Pill press | $1,800 | Any Chemist, level 8 | 3 downers, worth $240 |
| Amphetamine lab | $4,000 | A Chemist on the Cook path, level 12 | 3 amphetamines, worth $420 |

Supplies come one box at a time and take both hands. Buy one at your base, carry it to the back of a car, load it, drive over, carry it upstairs and put it in. You cannot shoot with a box in your arms: drawing a gun puts it down. Anyone can take boxes out of a trunk. Then wait, and carry the product back to sell. The gang takes 40%. Rivals can rob a facility or shoot it to pieces, an amphetamine lab explodes when they do, and the smell or noise brings the police sooner or later. Police can close one by hand.

### Injuries

There is no health bar. Rounds hit one of 14 body parts and the organs inside them. A broken arm ruins your aim, a lost leg leaves you hopping, and two leave you crawling. Bleeding kills you unless you bandage it. Internal bleeding needs a **teammate** to patch you up. Your base can fix everything, lost limbs included.

### Cars

There are three ways to get one:

- **Steal one.** Ten small parking lots and a tow yard (P and T on the map) hold up to seven cars between them. Another turns up about every 75 seconds on an empty lot nobody is watching. They only start with **thieves tools** ($120, never used up), which take five seconds. After that anybody can drive it. Left alone for ten minutes, a stolen car is gone.
- **Buy one.** Your base has a garage on the street with a wide door. A car costs $900 and waits inside with its own key. Whoever carries the key can drive it. The key can be dropped, traded, left in a trunk, and falls to the ground when you die. Without it, thieves tools take nine seconds. A bought car stays where you leave it until it is wrecked. Each gang can have eight out.
- **Take a police car.** Only an officer can start one or turn it off (K). They keep running when an officer gets out, so one that was left on is anybody's.

**Repairs.** Any garage fixes engine, tires and body for money: your base's, or the GARAGE and the CHOP SHOP in the city. The precinct's garage is free for police. Garages also sell armor plates, nitrous, spare tires, engine parts and tools. To fix a car on the street you need a Driver's outfit, repair tools, and the part, in your pockets or in that car's trunk.

Cars are heavy: they take time to stop, lean in corners and get damaged in crashes. You can shoot out of the windows: passengers with anything, the driver with a pistol or an SMG.

AI officers drive too. They take a police car when they have more than about 110 m to go, share it when they are on the same job, and stop and get out when they meet trouble. Answering a call, they may leave it running. AI gang members and bystanders walk.

Police cars wait around the precinct. From the front seats, L switches the lights and G the siren. Both start off, and stay as you left them when you get out. AI officers use them when they answer a call.

Crashes bend the metal where the car was hit. Bumpers, doors, the hood and the trunk work loose and then fall off, windows break, headlights go out, and a bent front wheel pulls the steering to one side. A hit near a corner spins a car; a hard one from the side can roll it over. Rock it back with A and D, or get out: a car left on its roof catches fire. A badly damaged car loses power and smokes. At zero it burns for about five seconds and explodes, hurting anyone within 9 m and setting off cars beside it. The server decides hits, damage and explosions; each client works out the dents from the same list (`client/wreck.js`).

Tires can be shot out: one pistol round or two from an SMG makes a flat. A hard knock near a wheel does it too. A flat pulls the car to that side and costs speed and grip. Drive on it for about 260 m and it shreds to the bare rim, which sparks and slides; later, or after another hard hit, the wheel comes off and rolls away. A car on three wheels can only limp. AI drivers give up on a car like that. A car that goes home gets new tires.

Sprint at something low and you vault it, or slide across the hood or trunk of a car. At a jog it takes a moment of pushing against it. Space vaults or climbs whatever is in front of you, up to a shipping container, and takes you over the low cover you are behind. The rules are in `shared/move.js` (`mantle`), so the server and your own screen agree.

**G** drags anybody who is down by the back of the collar: your own side in any state, the other side once they are dead, unconscious or unarmed. You move at half speed with one hand free to shoot. A long gun fired with one hand kicks about four times as hard, throws its shots wide and swings back by itself. A dragged friend keeps his own gun and can go on firing. **E** beside a car puts a wounded friend in a passenger seat, where he stays until the driver gets out. Dragging a living rival to within a step of the curb offers **F**, the curb stomp: it takes 1.7 seconds, during which you cannot move or shoot (`server/drag.js`).

Bullets meet the car you see. Every gun shoots through the glass. Rifles also go through doors and body panels and hit the people inside, but the engine and wheels stop everything (and a hit on a wheel damages the tire, not the car). No bullet comes out of the other side, so a car always protects someone behind it.

### Cover (Turf Wars only)

In cover your whole body stays below the edge. Aim to come up and shoot properly. Fire without aiming to **blind fire**: you hold the gun over the top or round the end and stay hidden, but you'll hit very little.

### Fighting by hand

Everybody knows the jab, cross, hook and front kick. Eleven more moves are taught at the two dojos, one the same distance from each gang's hideout. Each needs a level and some money, and once learned it's yours for good. Combos come from the order you press: punch, punch, kick is the spinning back kick, and three kicks end in an axe kick. Hard hits knock people off their feet. All the moves and rules are in `shared/fight.js`.

### Day, night and weather

A full day lasts 30 minutes. The weather changes every five and goes in cycles: mostly clear, then cloud builds up, which often brings rain or a storm before it clears. Rain falls about an eighth of the time. The streets get wet, puddles fill, and they dry out afterwards. Both come from the server's clock (`shared/sky.js`), so everyone sees the same sky.

### Controls

| Key | Action |
| --- | --- |
| WASD, Shift, C | Move, sprint, crouch |
| Space | Jump; handbrake in a car |
| Ctrl or V | In Turf Wars, take cover against what you're looking at. In cover, crouch or stand up; walk away to leave it |
| Ctrl or V, held in the open | Stay crouched until you let go |
| W, A, S or D twice | Dive and roll that way |
| Right / left mouse | Aim (slows you down) / fire (doesn't) |
| 1 / 2 or wheel, R | Two-handed weapon / sidearm, reload |
| E | Get in or out of a car, take a weapon or money, use a facility; at the back of a car, open the trunk and look in, and shut it again; hold to patch up a teammate |
| X | Throw the gun in your hands. With no gun out, throw the ready item |
| 3 | Throw the money bag |
| 4 | Fists up, or your gun back out. With fists up, left mouse punches and right mouse kicks |
| Middle mouse | Kick, with or without a gun in your hands |
| G, fists up | Grab somebody close: arm break from the front, hip throw while moving back, disarm while moving sideways, neck break from behind |
| H (hold) | Bandage yourself |
| F | Recruit or dismiss your AI recruit; hold near a player to trade or invite them to a party |
| I | Inventory |
| Z / J | Use the ready item / switch to the next one |
| Y / N | Answer an invitation |
| L / G | Police car: lights / siren |
| K | At the wheel: start the car. Officers also turn police cars off |
| B | Shop, at your base or an outpost your gang holds |
| M / Q | Open or close the map (you can keep moving; hold Alt for the mouse) / mark a spot |
| Enter / T | Talk to your side / everyone |
| Tab | Scoreboard |
| Esc, F11 | Pause and settings (including a frame limit) / full screen in the desktop game |
| X (hold) | Give up when you are down |

In a browser, Ctrl+W closes the tab, so use V for cover there. The desktop game doesn't have that problem.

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
- **Nearly all the art is code.** There are no texture files, and one model file: `client/people.bin` holds the pieces that everybody is put together from (six heads, hair, beards, hats, clothes and gear). They were made in Blender from the MakeHuman base body, clothes and hair and ankle boots by MargaretToigo, all CC0. `client/wardrobe.js` decides who wears what, `client/man.js` builds them, and people far away are drawn as a few plain shapes in the same colours. Most sounds are made in code too; the recorded ones, the guns among them, are in `client/sounds`, with their credits. `tools/cut-guns.py` cuts the gun sounds from the original packs.

Tuning numbers (weapons, prices, win conditions, ranks) are in `shared/config.js`.

## Testing

```
npm test                 # rules, combat, turf, city routing, a 10-minute AI war
npm run bots -- 63 60    # 63 bot players for 60 seconds against a running server
```

Measured on a home PC, with the server, 63 bots and one browser player all on it: 2.2-4.2 ms per tick on average and 16.4 ms at worst, against a budget of 33 ms, with no late ticks. This was on one machine, so real internet latency and packet loss are untested.

## Not built yet

- Controller support, voice chat
- Accounts: a character belongs to a random key in the player's browser, so clearing site data loses it
- Chat moderation
- A signed launcher (Windows warns about unsigned ones), and Mac or Linux versions
