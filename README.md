# Sweet Street

[**Play Sweet Street**](https://fabroover.github.io/sweet-street/)

A crown chase through real neighbourhoods for one or two players. Choose a public landmark, postcode, address or coordinates, or try the built-in Covent Garden map. Preview the streets and pick Clara or Eloise.

**Drop a pin** opens the world map with no address lookup. Tap a region, pinch or use **Zoom here** to get closer, then tap or slide a street under the pin and choose **Play here**. You can also start from a city shortcut. If there are too few roads, move the pin and try again. The picker uses [Leaflet](https://leafletjs.com/) with [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) tiles. Your browser requests the areas you view. Only the selected point goes to the game server when you confirm it.

**More places** opens shortcuts to Covent Garden, the Eiffel Tower and Washington Square Arch. It also offers a UK postcode lookup via Postcodes.io. Select **Find area** to send just the postcode. The pin starts near the centre of that postcode. This works independently of the usual address search.

## Explore your neighbourhood

Choose **Explore 3D** to inspect the neighbourhood before racing. Drag to pan, pinch or scroll to zoom, and use the target button to return to your pin. On a keyboard, use the arrows, +, −, 0 and Escape. To correct an approximate search result, choose **Move pin**, tap the building or junction, then choose **Use this pin**. This builds a fresh race around that spot.

Golden roads show where you can run. Blue no-through-road signs mark turns leading into dead ends, including where the course stops at its outer edge. Zoom in for street names and landmarks. Tap **Back** to pick your runner. The buildings follow mapped footprints. Selected landmarks have distinctive architectural details. The source link along the bottom shows which layers loaded for this map.

The server samples [open satellite, aerial and elevation data](public/imagery.html) to estimate roof colours, garden outlines and tree positions. In England, one-metre surface and ground surveys also help estimate building heights and roof shapes. Coverage and survey dates vary. Windows, tree shapes and lane widths remain stylised. If imagery is missing, you can still race on mapped streets. The offline Covent Garden example includes the same scenery for both players.

## Play solo

Tap **Play solo** and the computer takes the other runner. It chases the crown, dodges sweets, grabs snacks and dashes using the same rules as you. You can steer during the countdown to get a head start. Pause with the pause button or Escape. Choose **Change runner** to use the same map with a different girl. **Race again** starts a fresh round with your current runner.

Solo races run entirely in the browser once the map is ready. Covent Garden is included with the game. Custom maps and multiplayer use the free server, which can take a minute to wake up.

## Play with a friend online

The first player chooses a map and taps **Invite a friend**. Share the link privately, or have the other player open the game and tap **Join with a code**. Both players press **I’m ready**. The room has two seats and no public listing. Anyone who has the code can take the second seat while it's open. Your friend sees the map and the centre marker, so choose a public place you are happy to share.

GitHub Pages serves the browser game. A separate Render Free web service in Frankfurt runs the map lookup and the shared match simulation. No sign-in, trial, payment, permanent database or AI service is required. If the free allowance runs out, online play can be suspended. Use the local setup below to play on one network.

## Play on this PC

Open **Play Sweet Street.cmd** in the Windows game folder. Keep the PC awake. Choose **Play solo** or use two browsers on the same home network to play together. In two-player games, a disconnected player has 18 seconds to reconnect automatically. Refreshing or leaving ends the session. Both players can request a rematch.

## How to race

Select **Game speed** on the home screen or use the speedometer when choosing your runner. The slider goes from 0.5× to 1.5×. You can also adjust it while paused in solo. Your device remembers your choice. In multiplayer the host chooses before sending an invitation. Both players see the speed in the lobby and use it for the whole match and any rematch. The three-second countdown stays the same. The race clock, movement and bonuses speed up or slow down together. At 0.5× a two-minute race takes four real minutes. At 1.5× it takes one minute and twenty seconds.

* Wear the crown for the most time in two minutes. Tag the wearer once her gold ring fades to steal it. Run over a dropped crown to pick it up.
* The crown jumps to the other girl after 30 seconds of possession. A drop pauses the countdown. Taking it from the other runner resets it. Watch the bar under the match timer for the next recipient and a five-second warning.
* Tap a road or the mini-map to run to that spot. Change direction with a swipe, the arrow keys or WASD. You choose where to go even when the crown moves.
* Chocolates follow you and wrapped sweets try to cut you off. An unprotected hit stuns you and knocks the crown loose.
* Keep steering and tap **Dash** on the right or press Space just before contact. For 1.5 seconds you smash through sweets at 2.25 times your usual speed. Each sweet you hit disappears for four seconds. You keep your shield and any crown you are wearing, but the other runner can still tag you if you have no protection.
* Dash is ready five seconds after you start it. A press in the last fifth of a second before the start, recharge or recovery from a stun queues one sprint.
* Fruit speeds you up for four seconds. Each carrot or broccoli gives a fresh eight-second shield. The thin blue ring drains and turns orange in its final two seconds. A shield absorbs one sweet or one tag and then disappears. When it blocks a tag you keep the crown, with a two-second gold ring to get away. A shield cannot stop the scheduled crown jump.
* Run over the snowflake marked **Freeze**. All sweets freeze for five seconds, so both runners can pass safely or smash them with Dash.
* Run over the pink **Magnet**. For eight seconds it collects fruit and vegetables up to 32 metres away along connected streets. Collected bonuses reappear after 12 seconds wherever there is room on the roads.
* Open **How to play** before the race or during a solo pause to practise Dash. The practice run does not affect your score.

## Run from source

Use Node.js 22.19 or later. Run `npm ci`, `npm run build`, `npm test` and `npm start`. The default source server binds to [loopback](http://127.0.0.1:2589/) for testing. To play on the home network, set `HOST` to the PC’s private IPv4 address and open that address at port 2589 on both devices. The packaged Windows launcher selects a local address and uses port 2588. Run `node package-windows.mjs` after building to generate that folder under `output/windows`.

In local mode the client and server share a single origin. The packaged build uses an existing Node.js runtime. It requires no npm install, service account, GPS permission or paid key. The optional launcher flag `--temporary` shuts the server down after four idle hours.

## Free deployment

Use the Node 22 runtime and a single Render Free instance with `HOST=0.0.0.0`, `ALLOWED_ORIGIN=https://fabroover.github.io`, health path `/health`, build command `npm ci --include=dev && npm run build`, and start command `node build/server/main.js`. Keep automatic deploys off and leave the workspace without a payment method. To publish the separate client, set `VITE_RACE_URL` to the HTTPS origin of the game server when building and publish `dist/` with an empty `.nojekyll` file to the root of the `gh-pages` branch. Never put credentials in the client or build settings prefixed with VITE_.

## Design and tests

The project adapts Star Scoop’s TypeScript, Vite, Phaser 4 loop and audio, Three.js renderer, Colyseus networking, fonts, title generator and sound assets. Both modes run the same street simulation at 40 steps per second. Solo runs it in the browser with a computer opponent that sends movement and dash inputs. Multiplayer runs it on a dedicated room server that sends shared positions, scores and events at 20 updates per second. It keeps room state in memory. There is no persistent leaderboard. No data goes to the Star Scoop service.

Three.js uses WebGL 2. The Canvas fallback uses sprite renders of the same models. Append `?flat` to the URL to try it. The art script for the logo runs with `node art/title.mjs`. See [assets](art/SOURCES.md), [software notices](public/notices.txt) and [map services and data licence](server/maps-notes.md).

With Chrome and the server running, `node pace-playtest.mjs` checks the speed slider, pause menu and a two-device lobby with different local speed preferences. The script `node touch-playtest.mjs` checks both orders of simultaneous steering and Dash in solo and multiplayer.

After building, `npm test` checks map generation, the computer opponent, crown timing, food effects, enemy behaviour, connectivity and actual two-client matches including reconnection. With the server running, `node solo-playtest.mjs` exercises both runner choices, pause, scoring and controls. Set `INVITE=1` to switch to multiplayer afterwards. Run `node playtest.mjs` to check a two-player game, optionally setting `LINK=1` to join via an invitation link. Both scripts support `GAME_URL` and `FULL=1` for a complete match and rematch. They use installed Chromium or Chrome.

## Map privacy

Submit a street address with its city and country for the best match. If Photon is unavailable or finds no usable match, the game automatically checks OpenGeocoder (powered by Geoapify). Only submitted text is sent. OpenGeocoder may log the query and cache results for up to seven days. The game server requests OpenFreeMap tiles, imagery tiles and sometimes a rounded survey area around the chosen point. These requests identify the area. An invitation contains a random six-character room code. Players in the room receive the exact map centre and see the neighbourhood. Choose a public landmark if you prefer. Use a trusted home network as local play uses HTTP. Very sparse places may need a nearby town. The public search endpoint is for occasional use. For a larger deployment, configure an appropriate Photon provider and review the [map notes](server/maps-notes.md).
