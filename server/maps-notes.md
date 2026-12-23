# Streets and place search

The host can search for a public landmark, postcode, road or full address. Including the city and country helps disambiguate results. To skip address search, enter decimal coordinates in latitude, longitude order. The example is a bundled map of Covent Garden, London. It works even when both map services are offline.

## What the game builds

The server reads [OpenFreeMap](https://openfreemap.org/) vector tiles at zoom 14. It clips each tile to its own bounds and projects the results into local metres relative to the pin. The usual map is a 440 m square. The server tries 560 m if a nearby junction could connect more of the neighbourhood. Very dense centres can shrink to 340 m across. Sparsely mapped areas can expand to 700 m or 1,040 m across. At high latitudes the maximum varies with tile size.

The game follows mapped street and path centre lines in either direction. It splits same-level crossings, joins vertices within 55 cm to compensate for tile rounding and allows turns onto bridge approaches. It removes short entrance spurs and narrow loops along parallel pavements where an alternative route exists. The selected streets form one connected course near the pin. The 3D town shows only the playable lanes. Very sparse places may require a nearby town. Tags, stars, sweets and snacks use distance along the network.

The optional street plan uses [MapLibre GL JS](https://maplibre.org/) with the [OpenFreeMap Liberty style](https://openfreemap.org/quick_start/), flat footprints, additional local labels, and an orange overlay drawn from the race network. The origin and scale of the tile grid keep the map and characters aligned. Only the highlighted network is playable. The crown starts near the pin with equal approach distances for both players where possible. If WebGL or the map service is unavailable, a simplified plan uses the geometry already in the game.

The default 3D model extrudes individual building footprints, courtyards and elevated parts. It uses height estimates and facade colours from the [OpenMapTiles building layer](https://openmaptiles.org/docs/schema/#building) where present. Missing heights default to 2.5 metres. Heights above 25 metres are compressed. Buildings retain 70% of their display height during races. Roofs, windows, colours, park trees and lane widths are stylised. The map can omit features, particularly where the source is incomplete, underground or split across a tile boundary. Use this map only for play.

## Services and privacy

- Only an explicit text search sends a query to [Photon](https://github.com/komoot/photon#demo-server). The online client contacts Photon directly. Photon can see the device's network address. The game server receives the coordinates of the chosen place. The local HTTP version uses its Node.js server for the search. The game limits demo searches to one per 1.5 seconds and 40 per hour per browser tab online or per local server. The demo is for occasional use. For a larger audience set `VITE_PHOTON_URL` when building the client and `PHOTON_URL` on the server to your own Photon endpoint, including the `/api/` path.
- OpenFreeMap receives the requested tile IDs, which identify an area. The server reuses up to 16 complete tiles in memory and limits concurrent tile requests to four. Review the [OpenFreeMap terms](https://openfreemap.org/tos/) and [privacy information](https://openfreemap.org/privacy/) before hosting. The operator must be an adult. Players can be any age.
- The game server does not save searches to disk. The game sends both players the exact map centre in tile coordinates, local street names and geometry. The browser requests tiles and labels from OpenFreeMap to display the surrounding area. For privacy, consider playing around a public place. The game does not need GPS permission.

## Data licence

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via [OpenFreeMap](https://openfreemap.org/) and © [OpenMapTiles](https://openmaptiles.org/). The derived street and scenery data, including `maps-example.json`, are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep these credits and links with redistributed maps. The example uses the 20 December 2026 OpenFreeMap planet release, centred at 51.5117363, −0.1226769. Rebuilding from newer tiles may change the layout.
