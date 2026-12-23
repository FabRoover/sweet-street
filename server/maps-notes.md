# Streets and place search

The host can search for a public landmark, postcode, road or full address. Including the city and country helps disambiguate results. To skip address search, enter decimal coordinates in latitude, longitude order. The example is a bundled map of Covent Garden, London. It works even when both map services are offline.

## What the game builds

The server reads [OpenFreeMap](https://openfreemap.org/) vector tiles at zoom 14. It clips each tile to its own bounds and projects the results into local metres relative to the pin. The usual map is a 440 m square. The server tries 560 m if a nearby junction could connect more of the neighbourhood. Very dense centres can shrink to 340 m across. Sparsely mapped areas can expand to 700 m or 1,040 m across. At high latitudes the maximum varies with tile size.

The game follows mapped street and path centre lines in either direction. It splits same-level crossings, joins vertices within 55 cm to compensate for tile rounding and allows turns onto bridge approaches. It preserves narrow streets, short dead ends and curves. Orange routes form a connected race network near the pin. Grey lines show other streets, some separate pavements and restricted routes. Very sparse places may require a nearby town. Tags, sweets and snacks use distance along the network.

The model extrudes individual building footprints, inner courtyards and elevated parts. It uses height estimates and facade colours from the [OpenMapTiles building layer](https://openmaptiles.org/docs/schema/#building) where present. The renderer compresses heights above 10 metres, then lowers buildings to a third of their display height for racing. Windows, roof styles, missing colours, missing heights and road widths are estimated or stylised. Street labels and selected landmarks come from the tiles. Trees decorate mapped green areas. The map can omit features, particularly where the source is incomplete, underground or split across a tile boundary. Use this map only for play.

## Services and privacy

- Only an explicit text search sends a query to [Photon](https://github.com/komoot/photon#demo-server). The online client contacts Photon directly. Photon can see the device's network address. The game server receives the coordinates of the chosen place. The local HTTP version uses its Node.js server for the search. The game limits demo searches to one per 1.5 seconds and 40 per hour per browser tab online or per local server. The demo is for occasional use. For a larger audience set `VITE_PHOTON_URL` when building the client and `PHOTON_URL` on the server to your own Photon endpoint, including the `/api/` path.
- OpenFreeMap receives the requested tile IDs, which identify an area. The server reuses up to 16 complete tiles in memory and limits concurrent tile requests to four. Review the [OpenFreeMap terms](https://openfreemap.org/tos/) and [privacy information](https://openfreemap.org/privacy/) before hosting. The operator must be an adult. Players can be any age.
- The game server does not save searches to disk. The generated game map sent to both players includes local street names and geometry. Even without the typed address, someone viewing the game may recognise the area. For privacy, consider playing around a public place. The game does not need GPS permission.

## Data licence

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via [OpenFreeMap](https://openfreemap.org/) and © [OpenMapTiles](https://openmaptiles.org/). The derived street and scenery data, including `maps-example.json`, are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep these credits and links with redistributed maps. The example uses the 20 December 2026 OpenFreeMap planet release, centred at 51.5117363, −0.1226769. Rebuilding from newer tiles may change the layout.
