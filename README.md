# Sweet Street

[**Play Sweet Street**](https://fabroover.github.io/sweet-street/)

Race for the crown or team up against the sweets in real neighbourhoods. Choose a public landmark, postcode, address or coordinates, or try the built-in Covent Garden map.

## Choose a game

Choose **Classic**, **Chaos** or **Sweet Apocalypse**. Pick **Solo** for a computer player or **2**, **3** or **4** for that many people, including you. Pick your character, enter a nickname and press the gold button to play or invite friends.

If you join by link, QR code or room code, enter your name in the lobby before tapping **I’m ready**. Everyone can change their name there until they are ready. Use one nickname of up to 14 characters. The game remembers it on this device. Friends see your nickname during the game and in replays. Posting it to the global leaderboard is optional.

- **Classic** is the original two-minute race. Hold the crown the longest to win.
- **Chaos** adds seven powers, four special sweets, a royal procession and two surprise events to each crown race. Watch for the warning before chocolate starts falling or a giant rubber duck crosses the road.
- **Sweet Apocalypse** puts everyone on one team. Survive four 30-second waves with six shared hearts plus one per runner. An unshielded hit costs one heart. Collect fruit and veg for one point each or dash through a sweet for two. Eight points restore a heart. Lose your last heart and the round ends early. In solo play the computer joins your team.

Tap **How to play** to see what each power and sweet does. Buildings fade in a small circle around power-ups, sweets, fruit and vegetables. The opening follows each moving character and closes when it leaves. Tap a power-up icon or its location on the street to run there. Streets look 15% wider on new and saved maps. Distances and junctions stay the same.

Every round closes with a short celebration, a comment about the finish and a half-speed replay. Choose **Results** at either stage to skip straight to the scores or **Watch replay** to see the highlight again. With reduced motion enabled the celebration stays still and the replay waits for you to start it. Use **Settings** to switch the commentator on or off independently of the music and fanfare. The speaker button mutes all game audio.

**Drop a pin** opens the world map with no address lookup. Tap a region, pinch or use **Zoom here** to get closer, then tap or slide a street under the pin and choose **Play here**. You can also start from a city shortcut. If there are too few roads, move the pin and try again. The picker uses [Leaflet](https://leafletjs.com/) with [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) tiles. Your browser requests the areas you view. Only the selected point goes to the game server when you confirm it.

**More places** includes Tokyo Station, The Rocks in Sydney and Copacabana in Rio, alongside the three Quick picks. It also offers a UK postcode lookup via Postcodes.io. Select **Find area** to send just the postcode. The pin starts near the centre of that postcode. This works independently of the usual address search.

## Explore your neighbourhood

Choose **Explore 3D** to inspect the neighbourhood before racing. Drag to pan, pinch or scroll to zoom, and use the target button to return to your pin. On a keyboard, use the arrows, +, −, 0 and Escape. To correct an approximate search result, choose **Move pin**, tap the building or junction, then choose **Use this pin**. This builds a fresh race around that spot.

Golden roads show where you can run. Blue no-through-road signs mark turns leading into dead ends, including where the course stops at its outer edge. Zoom in for street names and landmarks. Tap **Back** to pick your runner. The buildings follow mapped footprints. Selected landmarks have distinctive architectural details. The source link along the bottom shows which layers loaded for this map.

The server samples [open satellite, aerial and elevation data](public/imagery.html) to estimate roof colours, garden outlines and tree positions. In England, one-metre surface and ground surveys also help estimate building heights and roof shapes. Coverage and survey dates vary. Windows, tree shapes and lane widths remain stylised. If imagery is missing, you can still race on mapped streets. The offline Covent Garden example includes the same scenery for both players.

## Play solo

Tap **Play solo** and the computer takes the other runner. It plays for the crown in competitive games and helps you recover hearts in Sweet Apocalypse. You can steer during the countdown to get a head start. Pause with the pause button or Escape. Choose **Change runner** to use the same map with a different runner. **Race again** starts a fresh round with your current runner.

Solo races run entirely in the browser once the map is ready. Covent Garden is included with the game. Custom maps and multiplayer use the free server, which can take a minute to wake up.

## Play with friends online

Choose **2**, **3** or **4** on the map preview, including yourself. Tap the gold **Invite** button. Share the same invitation link, QR code or six-character code privately with everyone. Each guest uses a separate device and can tap **Join with a code**. Anyone with the code can take an open seat. Everyone sees the map and its exact centre. When all seats are filled and everyone has pressed **I’m ready**, the countdown begins. Play again when everyone accepts the rematch.

Pick **Choose character** before tapping **I’m ready**. Each character is available once per room. In larger rooms Pip the cat and Sunny the fox join Clara, Eloise and your saved characters. Where the street layout allows, starting positions are equally far from the crown. Narrow networks can use staggered starts with random assignment.

## Make a character

Choose **Create a character** on the home screen or **Create with AI** when setting up your game. Describe your character and ask for edits such as “keep the eyes, make the hoodie green and add headphones”. Use **Customise** to adjust individual parts and colours. **Save for later** keeps a copy on this device. **Use now** selects the character. The character name stays private. Your nickname is the name others see.

A small on-device text classifier learns from examples for 26 styles. It combines a suggested style with the specific features and colours in the prompt. It works best in English and fits designs to eight cartoon character types and the available model parts. Design text and saved character names stay in the browser. Other players receive the chosen visual settings and see your game nickname.

## Save a map

Choose **Save map** on a preview. **My maps** lists snapshots in this browser, including the precise centre. You can play, rename, favourite and delete them. A loaded snapshot supports solo races without rebuilding the map. To invite friends, the server checks the saved copy and shares the course. Clearing browser storage removes saved maps and runners.

## Scores and music

Each race ends with a different title for every runner, including the computer in solo play. The results show everyone's title and what earned it. Smash several sweets in one dash or scoop up a loose crown in the final five seconds. Titles stay in the race and reset for a rematch.

Open **Leaderboard** from home. Choose Classic, Chaos or Sweet Apocalypse and the number of human players. Each board shows the top 25 results in each category. Equal scores share a rank.

**Classic** and **Chaos** rank individual crown times to the hundredth of a second. Tap **Post score** at the finish to share the score under your game nickname.

**Sweet Apocalypse** ranks teams by the total sweets smashed by everyone in the round. At the finish, each player taps **Join team** on their screen. The counter shows how many players have joined. Once everyone opts in, one score appears with all the names in runner order. In solo play, **Post score** includes the computer's smashes and labels its name with **CPU**. A team can post a score even if it ran out of hearts.

Posting is optional. The server checks solo moves and movement settings against the map, simulation and computer runner. Multiplayer scores come from the shared simulation. Incomplete team entries stay on the game server for up to an hour. Supabase stores the public nicknames, score, game, player count, submission date and an opaque run ID. No map coordinates, room codes, prompts or contact details are needed in the ranking database.

**Crown Hop** is an original instrumental race loop created with Sound. **Settings** also has a **Race music** switch. Turning it off leaves sound effects on. The speaker button mutes both.

GitHub Pages serves the browser game. A separate Render Free web service in Frankfurt runs map lookup, multiplayer and score verification. The online leaderboard uses a separate free Supabase project. No player sign-in is required. Free services can sleep or become unavailable if their allowance runs out.

## Play on this PC

Open **Play Sweet Street.cmd** in the Windows game folder. Keep the PC awake. Choose **Play solo** or use up to four browsers on the same home network to play together. In multiplayer, a disconnected player has 18 seconds to reconnect automatically. Refreshing or leaving ends the session. Everyone can request a rematch. The standalone PC server has its own leaderboard for connected devices. It resets when the server exits.

## How to race

Select **Settings** on the home screen or tap the gear when choosing your runner. The slider changes how fast the runners, sweets, fruit and vegetables move. It goes from 0.5× to 1.5× and defaults to 0.8×. Every race has a three-second countdown and two minutes of play. Crown time, jumps, bonus durations and cooldowns always use real seconds. You can adjust movement while paused in solo. Your device remembers your choice. In multiplayer the host chooses before sending an invitation. All players see the speed in the lobby and use it for the whole match and any rematch.

* Wear the crown for the most time in two minutes to win. Race to the loose crown after a jump or an unprotected sweet hit. In Chaos, Royal Vacuum can also pull in a loose crown.
* In Classic and Chaos, **Dash** into the wearer to steal the crown. Bumping normally is safe. A successful steal prevents another steal for three seconds, shown on the countdown. Sweets and scheduled crown jumps can still dislodge it. A veg shield breaks to stop one steal, even if the dash continues through the wearer.
* The crown jumps to a nearby street after 30, 60 and 90 seconds. The gold target appears five seconds before it lands. Tap the target to run there.
* Tap a road or the mini-map to run to that spot. Change direction with a swipe, the arrow keys or WASD. You choose where to go even when the crown moves.
* Chocolates follow you and wrapped sweets try to cut you off. An unprotected hit stuns you and knocks the crown loose.
* Keep steering and tap **Dash** on the right or press Space just before contact. For 1.5 seconds you smash through sweets at 2.25 times your usual speed. Each sweet you hit disappears for four seconds. You keep your shield and any crown you are wearing.
* Dash is ready five seconds after you start it. A press in the last fifth of a second before the start, recharge or recovery from a stun queues one sprint.
* Fruit speeds you up for four seconds. Each carrot or broccoli gives a fresh eight-second shield. The thin blue ring drains and turns orange in its final two seconds. A shield absorbs one sweet hit or one attempted crown theft.
* In Chaos and Sweet Apocalypse, pick up a special power to save it. Tap its picture above **Dash** or press **E** when you want to use it. The oldest pickup goes first. The number shows how many you have, and the smaller picture shows what comes next. Fruit and veg take effect immediately.
* Open **How to play** before the race or during a solo pause to practise Dash. The practice run does not affect your score.

## Run from source

Use Node.js 22.19 or later. Run `npm ci`, `npm run build`, `npm test` and `npm start`. The default source server binds to [loopback](http://127.0.0.1:2589/) for testing. To play on the home network, set `HOST` to the PC’s private IPv4 address and open that address at port 2589 on both devices. The packaged Windows launcher selects a local address and uses port 2588. Run `node package-windows.mjs` after building to generate that folder under `output/windows`.

In local mode the client and server share a single origin. The packaged build uses an existing Node.js runtime. It requires no npm install, service account, GPS permission or paid key. The optional launcher flag `--temporary` shuts the server down after four idle hours.

## Free deployment

Use the Node 22 runtime and a single Render Free instance with `HOST=0.0.0.0`, `ALLOWED_ORIGIN=https://fabroover.github.io`, health path `/health`, build command `npm ci --include=dev && npm run build`, and start command `node build/server/main.js`. Keep automatic deploys off and leave the workspace without a payment method. To publish the separate client, set `VITE_RACE_URL` to the HTTPS origin of the game server when building and publish `dist/` with an empty `.nojekyll` file to the root of the `gh-pages` branch. Never put credentials in the client or build settings prefixed with VITE_.

For durable online scores, provision a dedicated Supabase database with [the leaderboard schema](server/leaderboard.sql). Set a long random `STREET_KEY` once as a server-only environment variable. Put its SHA-256 digest in the private settings table as a bytea value. Keep this key stable to let the server recognise saved maps. Set server-only `STREET_DB` to the project URL and `STREET_PUBLISHABLE` to its publishable key. Only the game server should submit verified results. The private score and key tables deny direct access. Offline LAN rooms use a session leaderboard instead.

## Design and tests

The project adapts Star Scoop’s TypeScript, Vite, Phaser 4 loop and audio, Three.js renderer, Colyseus networking, fonts, title generator and sound assets. Both modes run the same street simulation at 40 steps per second. Solo runs it in the browser with a computer opponent that sends movement and dash inputs. Multiplayer runs it on a dedicated room server that sends shared positions, scores and events at 20 updates per second. It keeps room state in memory. There is no persistent leaderboard. No data goes to the Star Scoop service.

Three.js uses WebGL 2. The Canvas fallback uses sprite renders of the same models. Append `?flat` to the URL to try it. The art script for the logo runs with `node art/title.mjs`. See [assets](art/SOURCES.md), [software notices](public/notices.txt) and [map services and data licence](server/maps-notes.md).

With Chrome and the server running, `node pace-playtest.mjs` checks the speed slider, pause menu and a two-device lobby with different local speed preferences. The script `node touch-playtest.mjs` checks both orders of simultaneous steering and Dash in solo and multiplayer.

After building, `npm test` checks map generation, the computer opponent, crown timing, food effects, enemy behaviour, connectivity and actual two-, three- and four-client matches including reconnection. With the server running, `node solo-playtest.mjs` exercises both runner choices, pause, scoring and controls. Set `INVITE=1` to switch to multiplayer afterwards. Run `node playtest.mjs` to check a two-player game, optionally setting `LINK=1` to join via an invitation link. Both scripts support `GAME_URL` and `FULL=1` for a complete match and rematch. They use installed Chromium or Chrome.

## Map privacy

Submit a street address with its city and country for the best match. If Photon is unavailable or finds no usable match, the game automatically checks OpenGeocoder (powered by Geoapify). Only submitted text is sent. OpenGeocoder may log the query and cache results for up to seven days. The game server requests OpenFreeMap tiles, imagery tiles and sometimes elevation tiles around the chosen point. These requests identify the area. An invitation contains a random six-character room code. Players in the room receive the exact map centre and see the neighbourhood. Choose a public landmark if you prefer. Use a trusted home network as local play uses HTTP. Very sparse places may need a nearby town. The public search endpoint is for occasional use. For a larger deployment, configure an appropriate Photon provider and review the [map notes](server/maps-notes.md).
