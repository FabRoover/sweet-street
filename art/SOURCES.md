# Sweet Street art

Three new backgrounds for portrait, unfolded and wide displays were made with ChatGPT Image Generation using the original Sweet Street scenes and the supplied character illustrations as references. The illustrations are excluded from the game files. The town, characters and icons are original Three.js models. The title adapts the Star Scoop lettering script. Some short interface sounds also come from that game.

The four bosses are original animated models in `src/boss-figures.ts` and `src/boss-treats.ts`. After changing them, run `node art/boss-portraits.mjs` from the game root with Chrome installed to refresh `public/icons/bosses.webp`. The game uses these frames for the instructional cards, alerts and canvas renderer.

## Audio

The recordings in `public/sound` were made for Sweet Street with OpenAI Sound. They include three original race scores, four outdoor ambiences, an arcade effects and musical cue reel, eight loading lines and earlier catalogue voice recordings. The files play locally in the browser. No game data, names or locations go to a sound generation service.

The commentary combines continuations of the original Sweet Street session, reactions from the game's earlier recordings and remastered performances of newer scripts. The first 24 calls in `booth.mp3` are new performances by the original announcer for Chaos, Sweet Apocalypse and replays. The game remembers the last choice for each rotating call on the device and keeps a full rotation for double splats.

Berry Bonkers uses 40 practice and race calls in `berry-booth.mp3`. The first 28 come from Sweet Street commentary and lessons. The last 12 come from “Come on, Nigel!”, a new recording with the original announcer and a cartoon raspberry effect. The 59-second story in `nigel.mp3` plays on request in the guide. The blender edit reuses a points call and countdown effects. 20 of the 24 exploration calls in `explore.mp3` remain active. The berry and exploration voice slots start on four-second boundaries. The seven effects in `berries.mp3` include two lengths of the cartoon giggle and bounce, a sparkle, a swoosh, a smoothie glug, scattering pops and the original shield sound.

The offsets in `src/booth.ts` and `src/arcade.ts` refer to the edited MP3s in seconds. Speech is levelled to about −15 LUFS. Gameplay, scenery and music use separate gain controls that automatically dip under speech. Practice retains the instructional recordings in `stadium.mp3`, `teammates.mp3` and `royal-mic.mp3`. The eight comedy effects in `mischief.mp3` were also created with Sound.

Source downloads from the free ElevenLabs Sound Effects library. Each collection's FAQ requests attribution to elevenlabs.io. In this project they are included only as in-game sound effects. Editing included a high-pass filter, volume reduction, trailing silence removal and fade-out, followed by mono MP3 conversion using FFmpeg.

- [Chiptune collection](https://elevenlabs.io/sound-effects/chiptune). [Pickup](https://eleven-public-cdn.elevenlabs.io/payloadcms/5h50eiyw5jo.mp3) and [victory](https://eleven-public-cdn.elevenlabs.io/payloadcms/fn26a9lo2bu.mp3).
- [8-bit collection](https://elevenlabs.io/sound-effects/8bit). [Impact](https://eleven-public-cdn.elevenlabs.io/payloadcms/7qq3zuio3pi.mp3) and [loss](https://eleven-public-cdn.elevenlabs.io/payloadcms/h0g5gpln96.mp3).

No runtime requests to these services are required.
