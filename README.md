# Sweet Street

[**Play Sweet Street**](https://fabroover.github.io/sweet-street/)

A two-player crown chase through real neighbourhoods. Choose a public landmark, postcode, address or coordinates, or use the bundled Covent Garden map. Preview the board, pick Poppy or Pip, then invite a friend by link, QR code or room code. Each player needs a separate browser. The online version works across different networks. The free match server may take a minute to wake up.

## Play online

The first player chooses a map and taps **Invite a friend**. Share the link privately, or have the other player open the game and tap **Join with a code**. Both players press **I’m ready**. The room has two seats and no public listing. Anyone who has the code can take the second seat while it's open. Your friend sees the map and the centre marker, so choose a public place you are happy to share.

GitHub Pages serves the browser game. A separate Render Free web service in Frankfurt runs the map lookup and the shared match simulation. No sign-in, trial, payment, permanent database or AI service is required. If the free allowance runs out, online play can be suspended. Use the local setup below to play on one network.

## Play on this PC

Open **Play Sweet Street.cmd** in the Windows game folder. Keep the PC awake. Both players use their own browsers on the same home network. Once both players are ready, the three-second countdown begins. A disconnected player has 18 seconds to reconnect automatically. Refreshing or leaving ends the session. Both players can request a rematch.

* Hold the crown for the most time in 90 seconds. Tag the wearer when the gold ring fades to steal it. Each new owner gets a few seconds of protection from tags. After 12 seconds of possession the crown jumps to the rival. Reclaiming your own dropped crown keeps that countdown.
* Fruit gives four seconds of speed. A carrot or broccoli protects you from one sweet. A hit stuns you and knocks the crown loose. Chocolates follow and wrapped sweets try to intercept you.
* Tap the street or the small map to route along roads, or swipe to steer. Use the arrow keys or WASD on a keyboard. You keep running after a turn. Tap the goal under the clock to aim for the crown’s current position. Use Dash or Space for a burst every five seconds.

## Run from source

Use Node.js 22.19 or later. Run `npm ci`, `npm run build`, `npm test` and `npm start`. The default source server binds to [loopback](http://127.0.0.1:2589/) for testing. To play on the home network, set `HOST` to the PC’s private IPv4 address and open that address at port 2589 on both devices. The packaged Windows launcher selects a local address and uses port 2588. Run `node package-windows.mjs` after building to generate that folder under `output/windows`.

In local mode the client and server share a single origin. The packaged build uses an existing Node.js runtime. It requires no npm install, service account, GPS permission or paid key. The optional launcher flag `--temporary` shuts the server down after four idle hours.

## Free deployment

Use the Node 22 runtime and a single Render Free instance with `HOST=0.0.0.0`, `ALLOWED_ORIGIN=https://fabroover.github.io`, health path `/health`, build command `npm ci --include=dev && npm run build`, and start command `node build/server/main.js`. Keep automatic deploys off and leave the workspace without a payment method. To publish the separate client, set `VITE_RACE_URL` to the HTTPS origin of the game server when building and publish `dist/` with an empty `.nojekyll` file to the root of the `gh-pages` branch. Never put credentials in the client or build settings prefixed with VITE_.

## Design and tests

The project adapts Star Scoop’s TypeScript, Vite, Phaser 4 loop and audio, Three.js renderer, Colyseus networking, fonts, title generator and sound assets. It has its own room server. A server-side street graph handles movement and contact at 40 steps per second. The server sends shared positions, scores and events at 20 updates per second. It keeps room state in memory. There is no persistent leaderboard. No data goes to the Star Scoop service.

Three.js uses WebGL 2. The Canvas fallback uses sprite renders of the same models. Append `?flat` to the URL to try it. The art script for the logo runs with `node art/title.mjs`. See [assets](art/SOURCES.md), [software notices](public/notices.txt) and [map services and data licence](server/maps-notes.md).

After building, `npm test` checks map generation, crown timing, food effects, enemy behaviour, connectivity and actual two-client matches including reconnection. With the server running, `node playtest.mjs` checks two browser contexts. Set `GAME_URL` to the game URL if needed. Use `FULL=1` for the complete match and rematch. Use `LINK=1` for the invitation link instead of code entry. The script uses installed Chromium or Chrome.

## Map privacy

Only submitted text searches go to Photon. Map tiles come from OpenFreeMap. An invitation contains a random six-character room code. Players in the room see the neighbourhood, street names and centre marker. Choose a public landmark if you prefer. Use a trusted home network as local play uses HTTP. Very sparse places may need a nearby town. Mint-coloured paths are extra connections added when a location has few loops. The public search endpoint is for occasional use. For a larger deployment, configure an appropriate Photon provider and review the [map notes](server/maps-notes.md).

