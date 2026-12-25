# Sweet Street worldwide map review

From the workspace root, start with `node work/release/street.mjs plan`. Review the working tree before editing. The project uses its existing Node installation, dependencies and Chrome. The review never starts a room, contacts the hosted game or writes a score.

## Run a review on demand

```powershell
node work/game/tests/audit/run.mjs --report outputs/Sweet-Street-World-Audit.html
```

The review runs only when requested. The first 60 coordinates cover known landmarks, islands, waterways, hills, dense centres and high latitudes. Another 120 fixed city pins act as controls. Each successful online run advances to 120 other towns, cycling through 16 batches. The catalogue has 2,100 distinct locations. The 2,040 city and town positions in places.txt come from [Natural Earth Populated Places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/) at 1:10m, using the point geometry, dataset territory codes and a range of population sizes. A city point may land on a park, industrial estate or water. Keep unavailable cases in the denominator.

The broad scan runs the current server's map selection and street graph against [OpenFreeMap](https://openfreemap.org/) vector tiles. It substitutes an identity function for optional imagery and survey work. A second pass invokes the actual enrichment code on 24 selected sites, including a mix of controls, new locations and possible defects. A successful survey may have only some of its layers. Never assume that the remaining street-only scenes represent every roof, tree or slope of a fully enriched map. There are no private addresses, external image analysis services or paid API calls.

The browser renders the actual 3D view locally without pins or labels. The self-contained HTML includes selectable photos and links to the corresponding open street map. The details show the layers actually received. Machine-readable results live in `work/game/output/world/latest.json`. This directory also holds each generated town under maps, enhanced copies under survey, the current images, the last comparable views and tile cache. Generated files are ignored by Git.

## Decide what to fix

1. Inspect all errors and group warnings by code. Compare suspicious screenshots with source geometry, other examples and at least a few unflagged controls. Check the prior view when available. Colour differences in 16 × 16 block averages over 4% and large losses of streets or buildings trigger review on comparable inputs. New surveys and changed coordinates are excluded from those comparisons.
2. Use the original tile shapes and the game's data layers to verify a repeated error. For example, a pier, a stilt village or a covered market can explain an overlap. Missing footprints or absent supplementary data can reflect source coverage. Avoid guesses based on a city name. Preserve navigation, recognisable landmarks and measured geometry.
3. Fix the shared cause locally, add a focused positive test and a counterexample, and re-run the same cohort. Compare the affected area, unaffected controls and counts. Keep changes only when the evidence supports them. Use the project guide to test the game. Summarise new fixes, remaining limitations and whether publication is pending. Publication needs a separate request.

## Repeat or recover

```powershell
node work/game/tests/audit/run.mjs --offline --report work/game/output/world/replay.html
node work/release/street.mjs check
```

Offline mode regenerates base maps from the cached tile version and reuses only survey snapshots whose base map still matches. It does not contact providers or replace the online comparison baseline. When changing the enrichment code, re-run the same zero-based `--round N` online. Use `--layers 0` for a vector-only diagnostic or choose up to 40 enriched maps. The `--report-only` switch rebuilds the most recent HTML without a scan. Default output is `work/game/output/world/report.html`. Keep the first report until the replay has been reviewed.

The job stops on concurrent runs. If interrupted, check that the PID recorded in `work/game/output/world/busy` is no longer the active review before removing that lock file. A source outage, failed geometry or render check, fewer than 90% of sites rendered or fewer than half the requested surveys returned produces a nonzero exit and leaves the baseline and rotation unchanged. Review flags alone do not block the next batch. Old numbered tiles expire after three weeks, excluding the current version.

Maps contain data from [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The game preserves the optional survey attributions per map.
