# Sweet Street

[**Play Sweet Street**](https://fabroover.github.io/sweet-street/)

A crown chase through real neighbourhoods for one or two players. Choose a public landmark, postcode, address or coordinates, or try the built-in Covent Garden map. Preview the streets and pick Poppy or Pip.

## Explore your neighbourhood

The race starts in a 3D version of the neighbourhood. **Explore map** opens the north-up map for checking the location. Drag to pan, pinch or scroll to zoom, and use the target button to return to your pin. On a keyboard, use the arrows, +, −, 0 and Escape. To correct an approximate search result, choose **Move pin**, tap the building or junction, then choose **Use this pin**. This builds a fresh race around that spot.

Golden roads show where you can run. The course favours connected streets, squares and park paths, skipping small entrance stubs and duplicate pavements. In **Explore map**, tap **Hide race routes** to inspect the underlying street map. Zoom in for landmarks, businesses and house numbers where mapped. Tap **Back** to pick your runner. During a race the **3D** and **Map** buttons let each player change views independently. The buildings follow mapped footprints. Heights, windows, colours, trees and road widths are illustrative.

## Play solo

Tap **Play solo** and the computer takes the other runner. It chases the crown, dodges sweets, grabs snacks and dashes using the same rules as you. You can steer during the countdown to get a head start. Pause with the pause button or Escape. Choose **Change runner** to use the same map with a different girl. **Race again** starts a fresh round with your current runner.

Solo races run entirely in the browser once the map is ready. Covent Garden is included with the game. Custom maps and multiplayer use the free server, which can take a minute to wake up.

## Play with a friend online

The first player chooses a map and taps **Invite a friend**. Share the link privately, or have the other player open the game and tap **Join with a code**. Both players press **I’m ready**. The room has two seats and no public listing. Anyone who has the code can take the second seat while it's open. Your friend sees the map and the centre marker, so choose a public place you are happy to share.

GitHub Pages serves the browser game. A separate Render Free web service in Frankfurt runs the map lookup and the shared match simulation. No sign-in, trial, payment, permanent database or AI service is required. If the free allowance runs out, online play can be suspended. Use the local setup below to play on one network.

## Play on this PC

Open **Play Sweet Street.cmd** in the Windows game folder. Keep the PC awake. Choose **Play solo** or use two browsers on the same home network to play together. In two-player games, a disconnected player has 18 seconds to reconnect automatically. Refreshing or leaving ends the session. Both players can request a rematch.

## How to race

* Hold the crown for the most time in 60 seconds. Tag the wearer when the gold ring fades to steal it. Each new owner gets a short head start and a few seconds of protection from tags. After 12 seconds of possession the crown jumps to the rival. Reclaiming your own dropped crown keeps that countdown.
* Fruit gives four seconds of speed. A carrot or broccoli protects you from one sweet. A hit stuns you and knocks the crown loose. Chocolates follow and wrapped sweets try to intercept you.
* Tap a street or the small map to run there. Swipe or use the arrow keys or WASD to steer. Tap the crown or the goal under the clock to follow it for four seconds. Steer to take over. You get a little extra speed when running towards a distant rival with the crown.
* Press **Dash** or Space for a burst every five seconds. Collect five blue stars to recharge immediately. Your next dash is a **Super Dash** that smashes through sweets. Stars come back after seven seconds.
* If the crown lies untouched for three seconds, stars turn gold. Grab one to claim the crown from anywhere on the course.

## Run from source

Use Node.js 22.19 or later. Run `npm ci`, `npm run build`, `npm test` and `npm start`. The default source server binds to [loopback](http://127.0.0.1:2589/) for testing. To play on the home network, set `HOST` to the PC’s private IPv4 address and open that address at port 2589 on both devices. The packaged Windows launcher selects a local address and uses port 2588. Run `node package-windows.mjs` after building to generate that folder under `output/windows`.

In local mode the client and server share a single origin. The packaged build uses an existing Node.js runtime. It requires no npm install, service account, GPS permission or paid key. The optional launcher flag `--temporary` shuts the server down after four idle hours.

## Free deployment

Use the Node 22 runtime and a single Render Free instance with `HOST=0.0.0.0`, `ALLOWED_ORIGIN=https://fabroover.github.io`, health path `/health`, build command `npm ci --include=dev && npm run build`, and start command `node build/server/main.js`. Keep automatic deploys off and leave the workspace without a payment method. To publish the separate client, set `VITE_RACE_URL` to the HTTPS origin of the game server when building and publish `dist/` with an empty `.nojekyll` file to the root of the `gh-pages` branch. Never put credentials in the client or build settings prefixed with VITE_.

## Design and tests

The project adapts Star Scoop’s TypeScript, Vite, Phaser 4 loop and audio, Three.js renderer, Colyseus networking, fonts, title generator and sound assets. Both modes run the same street simulation at 40 steps per second. Solo runs it in the browser with a computer opponent that sends movement and dash inputs. Multiplayer runs it on a dedicated room server that sends shared positions, scores and events at 20 updates per second. It keeps room state in memory. There is no persistent leaderboard. No data goes to the Star Scoop service.

Three.js uses WebGL 2. The Canvas fallback uses sprite renders of the same models. Append `?flat` to the URL to try it. The art script for the logo runs with `node art/title.mjs`. See [assets](art/SOURCES.md), [software notices](public/notices.txt) and [map services and data licence](server/maps-notes.md).

After building, `npm test` checks map generation, the computer opponent, crown timing, food effects, enemy behaviour, connectivity and actual two-client matches including reconnection. With the server running, `node solo-playtest.mjs` exercises both runner choices, pause, scoring and controls. Set `INVITE=1` to switch to multiplayer afterwards. Run `node playtest.mjs` to check a two-player game, optionally setting `LINK=1` to join via an invitation link. Both scripts support `GAME_URL` and `FULL=1` for a complete match and rematch. They use installed Chromium or Chrome.

## Map privacy

Only submitted text searches go to Photon. The game server and browser request area tiles from OpenFreeMap. An invitation contains a random six-character room code. Players in the room receive the exact map centre and see the neighbourhood. Choose a public landmark if you prefer. Use a trusted home network as local play uses HTTP. Very sparse places may need a nearby town. The public search endpoint is for occasional use. For a larger deployment, configure an appropriate Photon provider and review the [map notes](server/maps-notes.md).

