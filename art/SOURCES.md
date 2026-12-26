# Sweet Street art

Three new backgrounds for portrait, unfolded and wide displays were made with ChatGPT Image Generation using the original Sweet Street scenes and the supplied character illustrations as references. The illustrations are excluded from the game files. The town, characters and icons are original Three.js models. The title adapts the Star Scoop lettering script. Some short interface sounds also come from that game.

The four bosses are original animated models in `src/boss-figures.ts` and `src/boss-treats.ts`. After changing them, run `node art/boss-portraits.mjs` from the game root with Chrome installed to refresh `public/icons/bosses.webp`. The game uses these frames for the instructional cards, alerts and canvas renderer.

## Audio

The recordings in `public/sound` were made for Sweet Street with OpenAI Sound. They include three original race scores, four outdoor ambiences, an arcade effects and musical cue reel, eight loading lines and earlier catalogue voice recordings. The files play locally in the browser. No game data, names or locations go to a sound generation service.

The commentary combines a continuation of the original Sweet Street session, reactions from the game's earlier recordings and remastered performances of the newer scripts. The double-splat calls draw on complete reactions and stand-alone phrases from the archive. The game stores the remaining double-splat choices and last choice on the device.

Berry Bonkers uses 28 practice and race calls in `berry-booth.mp3`, edited from the original Sweet Street commentary and lessons. The 24 exploration calls in `explore.mp3` include excerpts from the same recordings. Each voice slot starts on a four-second boundary. The seven effects in `berries.mp3` include two lengths of the cartoon giggle and bounce, a sparkle, a swoosh, a smoothie glug, scattering pops and the original shield sound.

The offsets in `src/booth.ts` and `src/arcade.ts` refer to the edited MP3s in seconds. Speech is levelled to about −15 LUFS. Gameplay, scenery and music use separate gain controls that automatically dip under speech. Practice retains the instructional recordings in `stadium.mp3`, `teammates.mp3` and `royal-mic.mp3`. The eight comedy effects in `mischief.mp3` were also created with Sound.

Source downloads from the free ElevenLabs Sound Effects library. Each collection's FAQ requests attribution to elevenlabs.io. In this project they are included only as in-game sound effects. Editing included a high-pass filter, volume reduction, trailing silence removal and fade-out, followed by mono MP3 conversion using FFmpeg.

- [Chiptune collection](https://elevenlabs.io/sound-effects/chiptune). [Pickup](https://eleven-public-cdn.elevenlabs.io/payloadcms/5h50eiyw5jo.mp3) and [victory](https://eleven-public-cdn.elevenlabs.io/payloadcms/fn26a9lo2bu.mp3).
- [8-bit collection](https://elevenlabs.io/sound-effects/8bit). [Impact](https://eleven-public-cdn.elevenlabs.io/payloadcms/7qq3zuio3pi.mp3) and [loss](https://eleven-public-cdn.elevenlabs.io/payloadcms/h0g5gpln96.mp3).

No runtime requests to these services are required.
