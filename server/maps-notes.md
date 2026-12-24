# Streets and place search

The host can search for a public landmark, postcode, road or full address. Including the city and country helps disambiguate results. To skip address search, enter decimal coordinates in latitude, longitude order. The example is a bundled map of Covent Garden, London. It works even when the map and imagery services are offline.

## What the game builds

The server reads [OpenFreeMap](https://openfreemap.org/) vector tiles at zoom 14. It clips each tile to its own bounds and projects the results into local metres relative to the pin. The usual map is a 440 m square. The server tries 560 m if a nearby junction could connect more of the neighbourhood. Very dense centres can shrink to 340 m across. Sparsely mapped areas can expand to 700 m or 1,040 m across. At high latitudes the maximum varies with tile size.

The game follows mapped street and path centre lines in either direction. It splits same-level crossings, joins vertices within 55 cm to compensate for tile rounding and allows turns onto bridge approaches. It removes short entrance spurs and narrow loops along parallel pavements where an alternative route exists. The selected streets form one connected course near the pin. The 3D town shows only the playable lanes. Very sparse places may require a nearby town. Sweets and snacks use distance along the network.

Blue no-through-road signs mark the turn into a dead end on the playable network. A street can end at the edge of the course even if it continues in real life. The crown starts near the pin with equal approach distances for both players where possible. Without WebGL, the game draws the same isometric neighbourhood using Canvas.

The 3D model extrudes individual building footprints, courtyards and elevated parts. It uses height estimates and facade colours from the [OpenMapTiles building layer](https://openmaptiles.org/docs/schema/#building) where present. Mapped outlines and points of interest link building parts to landmarks. Custom models include the Eiffel Tower, Sydney Opera House and Palais Garnier. Normal races preserve tall silhouettes. Small areas of scenery fade over the runners, nearby lanes, pickups and moving pieces. Roof shapes, windows, colours, trees and lane widths are stylised. The map can omit features, particularly where the source is incomplete, underground or split across a tile boundary. Use this map only for play.

## How the scenery is estimated

Once the course is fixed, the server reads small windows of public imagery for the same ground area. Extra sources run in parallel with a 6.7 second budget. Missing sources drop out independently. Both players receive the same scenery and street graph. WebGL and the Canvas fallback share the tree positions, vegetation polygons, roof colours and roof survey estimates. No images are supplied to the players.

- The 2021 Sentinel-2 annual composite gives red, green, blue and near-infrared reflectance. Vegetation indices become smoothed contour polygons. At 10 m resolution several small roofs can share a colour. Where available, finer IGN or USGS aerial photos refine roof samples and vegetation edges. We omit deep shadows, tree crowns and courtyard holes and keep mapped roof colours and materials.
- The Meta/WRI tree canopy model supplies local height peaks. The game thins crowded trees, caps the count at 470 and avoids planting on running lanes, buildings and water. It falls back to decorative park trees without this layer.
- In England the server aligns Environment Agency LiDAR data with the street map using the bundled OSTN15 grid. Subtracting the terrain model from the surface model gives a height above ground for each valid pixel. Samples inside each building help estimate its height and roof structure. Landmark models and mapped building parts keep their own shapes. Survey dates, shadows, foliage and alignment errors can affect the results. The game cannot infer an exact façade.

- In France, matching IGN BD TOPO building records can supply heights, materials and storey counts. Ambiguous matches are left out.
- Ground elevations come from the English terrain survey when available and otherwise from Mapzen Terrain Tiles. The game filters the height grid, limits steep slopes and projects scenery, roads, runners and touch targets onto a common surface. The street graph and the distances used for gameplay stay in plan metres. Existing saved maps without this layer remain level.

## Automated landmark rendering

The tile containing the pin is read first. One dense tile may use up to 2 MiB of the 4 MiB range budget, with an 8 MiB decoded tile limit and a 16 MiB total decoded tile limit. The attribution indicates which sources contributed somewhere in the map. It does not imply complete coverage of the pin. A uniquely matched parent outline may contribute the building use when a venue has only a generic attraction label. It cannot supply heights or roofs to its individual parts.

Some buildings have a visible parent outline and independent towers or roofs. The renderer checks the part outlines, heights, courtyards, competing parents and conflicting building uses before grouping them on a copy of the map. It distinguishes tall pointed shafts from domes by their height above their support. A default-height base beneath several widely separated spires can get an estimated hall, bounded by their spring lines. Openings, roof ribs, colours and finials are stylised. Paired high flues on supports, observation masts and narrow unlabelled shafts have separate rules to avoid office windows. Street geometry and saved data are unchanged.

On fresh map builds the server reads small parts of the [Overture Maps Foundation Buildings archive](https://docs.overturemaps.org/examples/overture-tiles/). Only OpenStreetMap-sourced attributes are used. A match must agree with the existing outline in both directions and, for a part, the mapped base and top. Conflicting candidates, cropped features and custom models are skipped. Requests use the archive version and tile byte ranges. They contain no player names or address text. The optional lookup runs within the scenery timeout. At most four tiles are sampled, with a 6 MiB in-memory byte cache.

For each neighbourhood the renderer checks for compatible parts on opposite sides of a tile seam. It joins only unambiguous multi-level matches. It uses measured walls, heights and roof tags first, then looks for patterns such as a round raised cap over a drum, or a tall shaft with a square chamber, dial panels and a series of narrower roofs. A clock face is decorative. A repeated oval ring can form an amphitheatre, while four matching piers supporting a raised stone block can form a triumphal arch. The renderer leaves uncertain features in their ordinary form. These decisions are made on the display geometry and leave street distances and steering intact.

The dedicated models such as Rome's Pantheon take priority. Saved maps get the new shape rules whenever they are drawn and keep the original data. Rebuilding the same location can add new roof records. The lightweight Canvas view uses simpler buildings for complex arenas and arches.

## Services and privacy

- **Drop a pin** opens [Leaflet](https://leafletjs.com/) with [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) map tiles. The browser sends the tile coordinates of the areas viewed and the game origin to the [tile service](https://operations.osmfoundation.org/policies/tiles/). It respects browser caching. No GPS, address search or reverse lookup is used. Confirming with **Play here** sends latitude and longitude to the server. The map is limited to the playable range of 85 degrees north or south. For a different tile service, configure `VITE_PIN_TILES` and update attribution before publishing.

- Address search runs only when you submit the form. It tries [Photon](https://github.com/komoot/photon#demo-server) first. If Photon fails, takes over 3.5 seconds or returns no usable results, the game automatically checks [OpenGeocoder](https://opengeocoder.net/api/), powered by [Geoapify](https://www.geoapify.com/). Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). House-level coverage varies. A nearby match can be adjusted with **Move pin**.
- The online browser contacts the search services directly. They receive your submitted query and network address. [OpenGeocoder](https://opengeocoder.net/privacy/) can log queries, forward them to its provider and cache answers for up to seven days. The game server receives the selected coordinates and a provider credit identifier. The local HTTP version searches through its Node.js server.
- The game keeps up to 12 successful searches in memory for ten minutes and limits new public searches to one per 1.5 seconds, 30 per minute and 40 per hour per online tab or local server. It observes provider cooldowns and skips Photon briefly after an outage. The public services are for occasional use. For a larger audience set `VITE_PHOTON_URL` when building the client and `PHOTON_URL` on the server to your own Photon endpoint including the `/api/` path. A custom endpoint disables public fallback.
- Choosing **Find area** in **More places** sends only the UK postcode directly to [Postcodes.io](https://postcodes.io/). A returned point represents the postcode area. The rest of a street address is never sent to this service. This lookup is optional. The three landmark shortcuts use preset centres.
- OpenFreeMap receives the requested tile IDs, which identify an area. The server reuses up to 16 complete tiles in memory and limits concurrent tile requests to four. Review the [OpenFreeMap terms](https://openfreemap.org/tos/) and [privacy information](https://openfreemap.org/privacy/) before hosting. The operator must be an adult. Players can be any age.
- The server reads imagery tiles from AWS Open Data, IGN and USGS as available. In England it also reads small parts of [Rebalance Earth’s National LiDAR Programme tiles](https://source.coop/rebalance-earth/ea-dem) on Source Cooperative, matched to the British National Grid. These requests identify the area but exclude search text, room codes and player identities. Up to 24 decoded aerial tiles are reused in memory for up to one day. Satellite image windows are discarded after sampling.
- The game server does not save searches to disk. The game sends both players the exact map centre in tile coordinates, local street names and geometry. For privacy, consider playing around a public place. The game does not need GPS permission.

## Data licence

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via [OpenFreeMap](https://openfreemap.org/) and © [OpenMapTiles](https://openmaptiles.org/). The derived street database and building geometry, including those in `maps-example.json`, are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep these credits and links with redistributed maps. The example uses the 20 December 2026 OpenFreeMap planet release, centred at 51.5117363, −0.1226769. Rebuilding from newer tiles may change the layout.

The additional scenery layers have separate [imagery acknowledgements and licences](../public/imagery.html) (also available from the bottom of the game and in `dist/imagery.html` for Windows). Retain those with any copies of the map. The bundled Covent Garden example uses ESA WorldCover 2021, Meta/WRI CHMv2 and Environment Agency composite LiDAR, accessed 24 December 2026. The OSTN15 grid licence is in `server/OSTN15-LICENSE.txt`.

UK postcode data via [Postcodes.io](https://postcodes.io/docs/licences/). The game is non-commercial. Check Northern Ireland licensing before any commercial use.

- Contains Ordnance Survey data © Crown copyright and database right 2025.
- Contains Royal Mail data © Royal Mail copyright and database right 2025.
- Contains National Statistics data © Crown copyright and database right 2025.
- Contains NRS data © Crown copyright and database right 2025.
