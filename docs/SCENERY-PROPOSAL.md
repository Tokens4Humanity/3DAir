# A flight viewer without Cesium

**Idea to test.** Should a fresh copy open with public terrain, aerial photographs and fitted buildings?
This branch implements that choice and keeps Google Photorealistic 3D Tiles as an option for installations with a restricted Map Tiles API browser key.
The default, the scope of the change and the review order are open for discussion.

**Measured here.** The open view loses facade detail, some roads and ramps remain flat, and a parked trailer can be mistaken for a container.
Outside a detailed survey, magnifying an image can leave an entire neighbourhood soft.
The photographs can show different years at a boundary.
The optional photographic renderer drew a city during development through the existing authorized access.
No one tested a direct Google key, renewal or billing.
The temporary connection has been removed.
The optional adapter uses the library's default of no automatic credential refresh.
A long session that loses coverage may require a new selection.
The [provider notes](SOURCES.md#scenery) explain the restrictions.

**Measured here.** A visitor can select a flight without a browser key or a shared allowance.
A contributor can work on the two cameras, depth and loading policy without changing a globe library's internal state.
The cost is another renderer to maintain, with real limits on data coverage and service capacity.
Open scenery needs a network connection.
See the [source register](SOURCES.md#open-scenery-sources) and [terms of this project](../LICENSE.md) before considering any deployment.

## Try the proposal

**Measured here.** Follow [Run locally](../README.md#run-locally) in a checkout of this branch.
No environment file is required.
Open [UAL441 at 348 seconds](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&weather=off&bearing=0&elevation=8) and press **T**.
Let the view settle, turn 180° and return.
Close the inset with **O** and reopen it with **360°**.
Compare with [the same approach in the official viewer](https://3dair.org/?replay=UAL441&t=348&pause=1&sun=day&weather=off&bearing=0&elevation=8).
For a city, use [the New York camera](FLYING.md#replay-the-new-york-view).
The [flight checks](VERIFICATION.md#open-scenery) distinguish scripted contacts, recorded flights and synthetic inspection cameras.

Each label below applies to its paragraph, list or table.
**Measured here** covers direct source inspection and local observations.
**Published** identifies someone else's result or a specification.
**Idea to test** identifies a proposal, including its acceptance thresholds.
No person has reviewed these results yet.

## What changed on the same seven flights

**Measured here.** Each row compares the original → open medians for one camera on a busy Apple M5 Max with Brave and Metal.
I made three cold runs per version and camera, 42 in total.
The Mac had 18 logical processors, 128 GiB of memory and macOS 27.3.1.
Brave used Chromium 159.0.8154.113 with Metal.
I ran [the original](https://github.com/Tokens4Humanity/3DAir/tree/64ccfd6) and [the open viewer](https://github.com/tupizz/3DAir/tree/304522f) in separate browser processes.
Each recording started paused with weather off, the 1× inset on, 1,280 × 720 CSS pixels and a 3,200 × 1,800 drawing buffer.
I held the view for four seconds, clicked Play and observed five more seconds.
All 21 pairs matched in azimuth, elevation, zoom, offset, eye height, aircraft scale and ellipsoid height.
Both versions returned a ground clearance in 12 of 21 pairs.
Among these the largest difference was 1.548 m.
I had no independent height survey for comparison.
Camera links use the local server.
Across the seven camera medians, the middle values were 94.7 → 18.1 MB at entry, 11.95 → 7.13 s to 95% and 33.4 → 16.8 ms for playback frame p95.

| Flight | Entry MB | 95% (s) | Frame p95 (ms) | Script (ms/draw) | Ground draws/s | Visible limit |
| --- | --- | --- | --- | --- | --- | --- |
| [Newark](http://127.0.0.1:5183/?replay=UAL441&t=348&elevation=8&bearing=0&sun=day&weather=off&pause=1) | 162.5 → 11.3 | 17.83 → 7.49 | 50.1 → 16.8 | 33.47 → 8.30 | 21.9 → 46.1 | Flat road decks and ambiguous trailers. |
| [Manhattan](http://127.0.0.1:5183/?replay=RPA5753&t=132&elevation=8&bearing=-52&sun=day&weather=off&pause=1) | 220.0 → 19.8 | 10.08 → 8.90 | 33.4 → 16.8 | 15.06 → 4.93 | 48.3 → 54.5 | Simpler towers and inferred facades. |
| [Colorado](http://127.0.0.1:5183/?replay=DAL1420&t=86&elevation=19&bearing=-48&sun=day&weather=off&pause=1) | 89.6 → 18.8 | 12.35 → 5.58 | 33.3 → 16.8 | 16.77 → 3.14 | 38.1 → 54.8 | Survey detail varies with distance. |
| [Bay](http://127.0.0.1:5183/?replay=UAL1558&t=70&elevation=22&bearing=-56&sun=day&weather=off&pause=1) | 94.7 → 11.2 | 11.95 → 10.37 | 33.4 → 16.7 | 16.57 → 4.43 | 45.0 → 55.7 | A schematic shoreline and fitted buildings. |
| [Cruise](http://127.0.0.1:5183/?replay=DAL988&t=180&elevation=15&bearing=-52&sun=day&weather=off&pause=1) | 87.8 → 22.7 | 10.51 → 5.15 | 16.8 → 16.7 | 13.08 → 3.37 | 52.2 → 55.1 | Distant imagery can soften. |
| [Wing](http://127.0.0.1:5183/?replay=DAL1420&t=86&bearing=81&elevation=24&zoom=.42&sun=day&weather=off&pause=1) | 76.3 → 12.8 | 9.64 → 5.05 | 16.8 → 16.8 | 10.82 → 3.53 | 54.7 → 53.8 | Sharpness depends on the survey. |
| [Night](http://127.0.0.1:5183/?replay=DAL2702&t=247&elevation=8&bearing=-52&sun=night&weather=off&pause=1) | 233.2 → 18.1 | 14.59 → 7.13 | 66.7 → 16.8 | 27.54 → 5.71 | 31.2 → 51.0 | Road and window lights are estimates. |

**Measured here.** Memory estimates and requests are from entry.
Draw counts are from playback.

| Camera | Both views settled (s) | Scene MiB | Page heap MiB | GL calls/draw | Ground draws/s | Entry requests |
| --- | --- | --- | --- | --- | --- | --- |
| [Newark](http://127.0.0.1:5183/?replay=UAL441&t=348&elevation=8&bearing=0&sun=day&weather=off&pause=1) | 43.11 → 9.39 | 1536 → 279 | 284 → 32 | 1706 → 341 | 21.9 → 46.1 | 5540 → 373 |
| [Manhattan](http://127.0.0.1:5183/?replay=RPA5753&t=132&elevation=8&bearing=-52&sun=day&weather=off&pause=1) | 23.18 → 15.55 | 1483 → 567 | 682 → 23 | 977 → 392 | 48.3 → 54.5 | 2839 → 538 |
| [Colorado](http://127.0.0.1:5183/?replay=DAL1420&t=86&elevation=19&bearing=-48&sun=day&weather=off&pause=1) | 21.68 → 7.06 | 681 → 151 | 348 → 19 | 781 → 197 | 38.1 → 54.8 | 3066 → 388 |
| [Bay](http://127.0.0.1:5183/?replay=UAL1558&t=70&elevation=22&bearing=-56&sun=day&weather=off&pause=1) | 22.25 → 13.18 | 705 → 333 | 570 → 37 | 813 → 296 | 45.0 → 55.7 | 2580 → 293 |
| [Cruise](http://127.0.0.1:5183/?replay=DAL988&t=180&elevation=15&bearing=-52&sun=day&weather=off&pause=1) | 19.07 → 5.19 | 647 → 142 | 379 → 22 | 800 → 311 | 52.2 → 55.1 | 2825 → 348 |
| [Wing](http://127.0.0.1:5183/?replay=DAL1420&t=86&bearing=81&elevation=24&zoom=.42&sun=day&weather=off&pause=1) | 18.83 → 5.24 | 601 → 125 | 305 → 22 | 544 → 171 | 54.7 → 53.8 | 2655 → 328 |
| [Night](http://127.0.0.1:5183/?replay=DAL2702&t=247&elevation=8&bearing=-52&sun=night&weather=off&pause=1) | 34.63 → 10.26 | 1791 → 345 | 368 → 25 | 1459 → 284 | 31.2 → 51.0 | 3922 → 395 |

**Measured here.** A user gesture can also wake the sound engine.
The next table separates the first click from later script work.
The callback marks the first observed unpaused frame, before presentation.
Script after the click subtracts the click interval and keeps the same draw count.

| Camera | Click (ms) | First playing callback (ms) | Script after click (ms/draw) | Frame p99 (ms) | Idle GL calls |
| --- | --- | --- | --- | --- | --- |
| [Newark](http://127.0.0.1:5183/?replay=UAL441&t=348&elevation=8&bearing=0&sun=day&weather=off&pause=1) | 2329 → 1586 | 2082 → 1539 | 24.33 → 3.54 | 83.3 → 16.8 | 0 → 0 |
| [Manhattan](http://127.0.0.1:5183/?replay=RPA5753&t=132&elevation=8&bearing=-52&sun=day&weather=off&pause=1) | 419 → 544 | 342 → 527 | 13.90 → 3.45 | 50.0 → 16.8 | 0 → 0 |
| [Colorado](http://127.0.0.1:5183/?replay=DAL1420&t=86&elevation=19&bearing=-48&sun=day&weather=off&pause=1) | 905 → 530 | 834 → 507 | 13.31 → 1.88 | 50.0 → 16.8 | 0 → 0 |
| [Bay](http://127.0.0.1:5183/?replay=UAL1558&t=70&elevation=22&bearing=-56&sun=day&weather=off&pause=1) | 433 → 440 | 363 → 414 | 14.20 → 2.96 | 50.0 → 16.8 | 0 → 0 |
| [Cruise](http://127.0.0.1:5183/?replay=DAL988&t=180&elevation=15&bearing=-52&sun=day&weather=off&pause=1) | 621 → 497 | 550 → 479 | 11.30 → 2.03 | 33.4 → 16.8 | 0 → 0 |
| [Wing](http://127.0.0.1:5183/?replay=DAL1420&t=86&bearing=81&elevation=24&zoom=.42&sun=day&weather=off&pause=1) | 428 → 606 | 402 → 592 | 9.70 → 1.84 | 33.3 → 16.8 | 0 → 0 |
| [Night](http://127.0.0.1:5183/?replay=DAL2702&t=247&elevation=8&bearing=-52&sun=night&weather=off&pause=1) | 595 → 889 | 489 → 875 | 24.94 → 3.12 | 83.4 → 16.8 | 0 → 0 |

**Measured here.** The 95% column measures when 95% of the final tile selection had appeared.
Tile sizes differ across sources.
The 1× inset covers less ground where only the open viewer could measure high terrain.
Starting playback took more than a second on 10 runs.
Three samples cannot separate small effects from machine load.
The minimum, median and maximum starting loads were 35.1 / 54.7 / 142.8 for the original and 36.3 / 56.9 / 133.8 for open scenery.
In 21 of 21 original pauses and 21 of 21 open pauses, the graphics counters recorded no draw calls.

**Measured here.** Both versions used the same 1× setting.
The geographic footprint can change with measured ground height.
The original viewer supplied no clearance in 9 captures.
The open viewer lacked it in 0.
Above the height threshold in the [original probe](https://github.com/Tokens4Humanity/3DAir/blob/64ccfd6/src/clearance.js), the photographic path can use ellipsoid altitude as a fallback for the globe.
The open path can sample the surface already on screen.
Over high ground that can reduce the area to load.
These medians use the [radius formula](../src/overhead.js) with recorded heights, before smoothing.
They describe the inset.
The main lens is separate.

| Camera | Pairs with missing clearance | Original radius (km) | Open radius (km) |
| --- | --- | --- | --- |
| Colorado | 3 | 41.86 | 31.63 |
| Cruise | 3 | 43.00 | 41.24 |
| Near the wing | 3 | 41.86 | 31.63 |

<details>
<summary>All 42 runs, including Mac load and first gesture</summary>

**Measured here.** Each cell shows original / open, even when the open version ran first.
Load is the one-minute operating system average at entry and exit.
Click duration includes dispatch, event handlers and the return to the observer.

| Pair | Run order | Start UTC | One-minute load from start to end | 95% (s) | Frame p95 (ms) | Play click (ms) |
| --- | --- | --- | --- | --- | --- | --- |
| Newark 1 | original first | 2026-12-31 20:13:50 / 2026-12-31 20:14:55 | 142.8 to 132.8 / 133.8 to 124.9 | 17.83 / 7.10 | 50.1 / 16.8 | 1717 / 456 |
| Newark 2 | open first | 2026-12-31 22:45:28 / 2026-12-31 22:44:51 | 130.8 to 225.3 / 104.3 to 110.0 | 25.28 / 7.49 | 66.7 / 16.8 | 2436 / 1586 |
| Newark 3 | original first | 2026-12-31 23:57:02 / 2026-12-31 23:58:03 | 37.3 to 55.2 / 64.3 to 101.2 | 17.15 / 9.38 | 50.1 / 16.8 | 2329 / 4548 |
| Manhattan 1 | original first | 2026-12-31 20:15:19 / 2026-12-31 20:15:57 | 121.3 to 115.0 / 115.0 to 110.9 | 10.08 / 14.31 | 33.4 / 16.8 | 572 / 497 |
| Manhattan 2 | open first | 2026-12-31 23:19:41 / 2026-12-31 23:19:12 | 43.4 to 37.8 / 47.4 to 41.9 | 10.05 / 8.46 | 33.4 / 16.8 | 394 / 756 |
| Manhattan 3 | original first | 2027-01-01 00:07:56 / 2027-01-01 00:08:33 | 129.9 to 94.9 / 94.9 to 69.5 | 10.43 / 8.90 | 33.3 / 16.7 | 419 / 544 |
| Colorado 1 | original first | 2026-12-31 21:58:34 / 2026-12-31 21:59:22 | 56.2 to 56.9 / 56.9 to 58.2 | 17.98 / 19.27 | 33.4 / 16.8 | 1941 / 3075 |
| Colorado 2 | open first | 2026-12-31 23:42:41 / 2026-12-31 23:42:21 | 50.9 to 41.8 / 51.4 to 52.8 | 12.35 / 5.36 | 16.8 / 16.7 | 436 / 451 |
| Colorado 3 | original first | 2027-01-01 00:35:11 / 2027-01-01 00:35:46 | 67.7 to 58.9 / 57.3 to 54.9 | 10.53 / 5.58 | 33.3 / 16.8 | 905 / 530 |
| Bay 1 | original first | 2026-12-31 21:05:30 / 2026-12-31 21:06:06 | 45.4 to 36.3 / 36.3 to 30.0 | 11.95 / 10.37 | 33.4 / 16.7 | 366 / 440 |
| Bay 2 | open first | 2026-12-31 23:41:46 / 2026-12-31 23:41:22 | 48.7 to 51.1 / 51.1 to 48.7 | 10.61 / 9.82 | 33.4 / 16.7 | 433 / 354 |
| Bay 3 | original first | 2027-01-01 00:34:05 / 2027-01-01 00:34:43 | 54.7 to 62.8 / 62.8 to 68.5 | 13.01 / 10.50 | 33.4 / 16.7 | 852 / 648 |
| Cruise 1 | original first | 2026-12-31 22:00:02 / 2026-12-31 22:00:50 | 62.7 to 65.6 / 68.6 to 70.9 | 17.39 / 8.59 | 16.8 / 16.7 | 982 / 681 |
| Cruise 2 | open first | 2026-12-31 23:43:33 / 2026-12-31 23:43:15 | 35.1 to 29.6 / 41.8 to 35.1 | 9.59 / 4.98 | 16.8 / 16.7 | 262 / 301 |
| Cruise 3 | original first | 2027-01-01 00:36:06 / 2027-01-01 00:36:39 | 53.9 to 55.5 / 55.5 to 58.8 | 10.51 / 5.15 | 16.8 / 16.8 | 621 / 497 |
| Wing 1 | original first | 2026-12-31 22:43:51 / 2026-12-31 22:44:27 | 121.2 to 109.9 / 110.1 to 104.5 | 10.13 / 7.91 | 16.8 / 16.8 | 428 / 1973 |
| Wing 2 | open first | 2026-12-31 23:56:32 / 2026-12-31 23:56:14 | 42.8 to 37.3 / 49.8 to 42.8 | 8.19 / 4.92 | 16.8 / 16.8 | 347 / 364 |
| Wing 3 | original first | 2027-01-01 01:16:36 / 2027-01-01 01:17:09 | 47.0 to 42.8 / 42.8 to 44.3 | 9.64 / 5.05 | 16.8 / 16.7 | 482 / 606 |
| Night 1 | original first | 2026-12-31 21:04:12 / 2026-12-31 21:05:06 | 64.2 to 52.4 / 52.4 to 46.3 | 17.37 / 7.13 | 50.1 / 16.8 | 566 / 473 |
| Night 2 | open first | 2026-12-31 23:20:44 / 2026-12-31 23:20:17 | 36.9 to 62.6 / 37.8 to 36.9 | 14.59 / 7.10 | 66.7 / 16.8 | 1313 / 2046 |
| Night 3 | original first | 2027-01-01 00:09:02 / 2027-01-01 00:09:51 | 69.5 to 59.5 / 59.1 to 58.9 | 11.54 / 7.40 | 66.7 / 16.7 | 595 / 889 |

</details>

**Measured here.** The two columns change both the renderer and the source.
The first time 95% of the final flight selections were seen is a proxy for refinement.
One photograph, building cell or scanned mesh can cover a very different number of pixels.
Settlement needs both views and half a second without pending scene work near the requested angle.
A missing settle time stays missing.
Entry MB counts completed scenery responses and headers, including worker traffic and local canopy and road responses.
Aborted transfers, code, aircraft and upstream reads behind the local service are outside that count.
MiB measures each engine's resident scene estimate, with different accounting boundaries.
Neither estimate is total GPU memory.
Script time is main-page script duration per actual ground draw during playback.
The frame p95 is the 95th percentile browser animation interval.
The play interval starts before the click, so a slow first gesture matters.

**Measured here.** I timed the first Play event in four separate Colorado sessions with native Web Audio in Brave.
With sound enabled, `new AudioContext()` took 489.0 and 2,257.2 ms inside the pointer handler.
The same event took 0.6 and 0.3 ms with sound muted in the viewer.
A second press took at most 0.4 ms in all four sessions.
The [audio module](../src/engine-audio.js) is unchanged from the original.
This isolates one source of delay, without attributing every slow click in the 42 runs to audio.

**Measured here.** A separate [Colorado trial](PERFORMANCE.md#why-the-open-renderer-uses-one-context) held terrain, imagery and the aircraft constant.
The grid and the general 3D Tiles renderer made 172 and 332 requests and transferred 15.92 and 33.83 MB respectively.
They chose different levels of detail.
The grid used 1.15 ms per forced draw sequence in a shared context and 2.35 ms with two contexts.
Both had a 16.7 ms frame p95.
One exploratory run per design, with different machine loads, supports the experiment but cannot predict a twofold frame-rate gain.
This branch uses a camera-specific grid for open sources and a general renderer for the optional 3D Tiles hierarchy.

### What a settled screenshot misses

**Measured here.** The open renderer can expose a blue wedge in place of distant ground as the camera tilts.
I sampled the ground depth in five separate entries, DAL988 twice and UAL441, DAL1420 and RPA5753 once each.
At 1,630 × 950 I checked an 80 × 48 grid roughly every 40 ms.
I counted only rays reaching an ellipsoid 650 m below the reference surface before 98.5% of the far distance.
With the canvas at least 98% opaque, 24,938 of 811,256 samples lacked ground.
All five settled views had zero missing samples in this test.

**Measured here.** I tried one extra level 4 parent for each currently visible branch, independent of clearance.
No exposed sample lacked ground in 811,553 tests, but a boundary between surveys was visible.
Median entry data rose from 22.76 to 23.93 MB (+5.12%).
The median time to 95% rose from 7.83 to 8.87 s (+13.23%).
Colorado alone went from 7.83 to 12.83 s.
The median starting load rose from 51.5 to 65.0.
The trial exceeded its 5% transfer and 10% time limits, so the branch excludes it.
This was a separate development check with GPU readback.

**Measured here.** The marker can also appear before ground in the inset when reduced motion skips the descent.
One compiled DAL988 replay needed 6.76 s after entry for ground to appear on both sides and below the marker.
Prioritizing the inset above fine detail at cruise reduced that wait from 2.20 to 0.31 s in a separate two-pair check.
The main view reached 95% in 4.93 s instead of 4.25 s, beyond the 10% time limit.

**Measured here.** In four further DAL988 pairs, I requested just a level 7 preview for the inset after the main base.
The wait for visible ground in the inset fell from 2.01 to 0.44 s.
Requests rose from 319 to 321 and no final tiles failed.
Main refinement took 4.66 s against 4.01 s (+16.05%).
One pair spanned a restart and the starting load medians were 80.9 for the preview and 62.8 for the control.
Refinement took 4.4% to 20.1% longer with the preview across the four pairs.
I kept the main camera first.

**Idea to test.** Keep one more distant survey available without delaying the local view.
Test the same five entries in alternating order.
Reject a change that reduces missing samples by less than 95%, increases median entry bytes by more than 5% or adds more than 10% to the time to 95%.
Keep rough geometry out of height estimates and the decision to reveal the flight.
The current request order is the fallback.

## What the reverse engineering covered

**Measured here.** I read the Apache 2.0 source of [CesiumJS 1.148.1](https://github.com/CesiumGS/cesium/tree/1.148.1/packages) and compared the behaviour of 3DAir at [64ccfd6](https://github.com/Tokens4Humanity/3DAir/tree/64ccfd6) with this branch.
I studied the published 3D Tiles and glTF formats.
I did not investigate the hosted Cesium ion service or copy CesiumJS code.
I checked the diff against my implementation notes and compared 4,377 added text fragments with 1,827 installed JavaScript and shader files from the library.
No five-line match of at least 110 non-space characters was found in that sample.
The check skipped short lines, third-party code and named provider files.
That text comparison can flag repeated passages, but cannot establish provenance by itself.

**Published.** [3D Tiles 1.1](https://github.com/CesiumGS/3d-tiles/blob/main/specification/README.adoc) (Open Geospatial Consortium, 2023, community standard 22-025r4) describes tile bounds, geometric error, refinement and content.
The link goes to the maintained specification text.
The Khronos 3D Formats Working Group's [glTF 2.0.1](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) (2021, Khronos specification) describes the assets, transforms, buffers and materials.
Neither specification prescribes a hosting service or reports a browser benchmark.
The optional layer uses [NASA AMMOS 3D Tiles Renderer 0.5.5](https://github.com/NASA-AMMOS/3DTilesRendererJS/tree/v0.5.5) (2026, Apache 2.0) and the Three.js glTF and Draco loaders.

**Measured here.** At the base I counted 39 distinct names accessed through the `C` alias and five shader built-ins.
This counts names rather than classes or features.
The table includes the delayed import and shader in the 13 directly affected files under `src`.
The supporting files matter just as much when a visitor changes flights.

| At the base | What a visitor relies on | Replacement on this branch |
| --- | --- | --- |
| `main.js` | One descent and a working selection after an edit | Load the flight world on entry, reject stale completions and keep a lost context attached to the selected flight. |
| `world.js` | The same heading, distance, depth and lighting on the aircraft and Earth | Use [local frames](../src/earth/geodesy.js), a [shared renderer](../src/earth/composite.js) and one active [open](../src/earth/open.js) or [photographic](../src/earth/photo.js) surface. |
| `atmosphere.js` | Fog, sky, sun and weather move with the lens | Supply explicit camera uniforms and scene textures for the composite pass. |
| `clearance.js` | Distinguish sea level, ellipsoid height and clearance | Prefer a matched runway, otherwise sample the independent height strip and visible triangles. |
| `landmarks.js` | Place labels on the correct bearings and elevations | Share the elevation service and project in the local metric frame. |
| `nearby.js` | Other aircraft appear at their own distance through haze and clouds | Use three local render targets, project the contacts and compare their depths. |
| `night.js` | City and road lights, with visible credit | Bind radiance and road textures and credit the active overlays. |
| `overhead.js` | A real north-up 1× or 2× view, including close and reopen | Render a second lens to an 896 × 896 target. Give the main camera first choice of work. |
| `shadow.js` | A moving shadow on approach | Draw a directional aircraft mask in the shared context and filter its edge. |
| `shore.js` | Water follows the coast and wind | Share an independent shoreline field and wind phase. |
| `sky.glsl` | The sky ends at the visible ground | Reconstruct rays from the lens, decode logarithmic depth and composite the atmospheric layers. |
| `streaming.js` | Detail follows the camera during entry and turns | Project bounds against the active lens, distance and measured screen scale. |
| `volume.js` | Three-dimensional cloud noise | Use a repeating Three.js volume texture. |

**Measured here.** The old `ground-pass.js` swapped the tree's selection history, walked private child links and marked nodes in the replacement queue.
The inset read selected and requested nodes through internal pass and traversal state.
A library change could invalidate the private frame number, child pointers or queue flags without changing a public call.
A stale selection could then keep the wrong tile, draw a gap or record a false cache hit.
The new [coverage walk](../src/earth/coverage.js) keeps separate visible selections over shared tile identities.
The overhead marker, tile activity, visible request accounting, memory targets and replay demand use those selections, generation events and resource versions.
[The camera and rendering guide](ARCHITECTURE.md) covers the full frame.

**Measured here.** The library also entered through the archive converter.
The new [converter](../tools/archive-gltf.mjs) uses glTF Transform.
The comparison of 40 public exteriors found no differing groups in the checked output.
The package manifests, Vite asset copying, local preview module, hosted preview route, environment settings and release instructions no longer require the old runtime.
The [server](../server/feed.mjs) and [Worker](../cloudflare/site.mjs) keep the traffic credential separate from the optional browser setting.

### Four problems a clean design must still solve

**Measured here.** The first column describes the installed open library, including the mechanisms the base viewer used.
The second describes this branch.

| CesiumJS 1.148.1 | Flight viewer |
| --- | --- |
| **Precision.** `EncodedCartesian3`, `UniformState` and `translateRelativeToEye` supply high and low components for camera-relative arithmetic. | Compute WGS84 positions and frame changes in double precision. Submit tile-local vertices. Keep the aircraft and camera offsets in metres. Over 4,339 m of travel, 65 fixed-attitude samples changed zero silhouette pixels at 0.42 zoom. |
| **Selection.** `Cesium3DTile`, its traversal and `QuadtreePrimitive` project geometric error, check visibility and choose refinements. | The [grid](../src/earth/coverage.js) projects cell width, tests elevation bounds, frustum planes and the inset disk. A [parent patch](../src/earth/patches.js) covers only a missing child. A worker reads elevations and imagery and builds geometry. |
| **Depth.** `View` partitions the range using distance ratios and can use logarithmic depth. | Write logarithmic eye distance for the ground, reconstruct metric distances for haze and clouds, then clear depth for the exterior's short range. Contacts have their own projected depths. A change here affects shadows, water, picking and the horizon. |
| **Memory.** `Cesium3DTilesetCache` distinguishes this frame's tiles from eviction candidates. The globe has a replacement queue of its own. | [Stores](../src/earth/tile-store.js) share in-flight reads, cancel obsolete jobs and release cold resources within device-dependent budgets. Current detail and its displayed substitutes stay protected. Empty water records have a separate cap. No invisible orbit, persistent tile archive or Google mesh sampling is needed. |

## Which research applies to a flight

**Published.** The middle column describes a reported result on the authors' equipment.
**Idea to test.** The last column is my reading of what might transfer.
An earlier GPU, a CUDA implementation or an offline scene author cannot establish the frame rate of a browser.

| Paper, authors and venue | Published result and hardware | Idea to test in 3DAir |
| --- | --- | --- |
| [SceneAnything](https://arxiv.org/pdf/2611.25340), Bowen Xue, Saeed Hadadan, Fabrice Rousselle, Zahra Montazeri, Ravi Ramamoorthi and Milos Hasan, 2026, arXiv preprint, sections 3.3 to 3.7 | A video supplies shared estimates for editable object generators. Visibility and fit affect which parts to build. The authors show [100 reconstructed scenes](https://research.nvidia.com/labs/rtr/project/sceneanything/all_results/). The comparison of original and novel views in Table 1 covers ten jointly aligned scenes. Section 4.3 reports a building-region perceptual error (LPIPS) change from 0.53 to 0.49. They describe pretrained models and Blender, with no playback hardware benchmark. | Fit parts to evidence and mark inference. A licensed aerial survey lacks the side views in a video. Keep generation independent of Google and out of the interactive loop for complex structures. |
| [Tightening the Precision of Perspective Rendering](https://www.cs.cornell.edu/~paulu/tightening.pdf), Paul Upchurch and Mathieu Desbrun, 2012, Journal of Graphics Tools 16(1) | Separating projection and using an infinite far plane can reduce transform roundoff. The Mars terrain example ran on a GeForce PC with OpenGL. | Compare eye-space transforms at the same range. A result for perspective division does not validate a fragment shader that writes logarithmic depth. |
| [Geometry Clipmaps](https://hhoppe.com/proj/geomclipmap/), Frank Losasso and Hugues Hoppe, 2004, ACM Transactions on Graphics 23(3), SIGGRAPH | Nested terrain grids update the regions exposed by motion. A Pentium 4 and Radeon 9800 XT sustained close to 60 frames/s at 640 × 480 with a compressed height pyramid in system memory. | Reuse grid topology with separate camera selections. Internet stalls, city meshes, WebGL uploads and a second camera change the cost. Preserve measured heights instead of synthesizing finer ground. |
| [View-Dependent Refinement of Progressive Meshes](https://hhoppe.com/proj/vdrpm/), Hugues Hoppe, 1997, SIGGRAPH | A frustum, orientation and projected error guide refinement. The SGI Indigo2 Extreme flythrough spent about 14% of its time adapting the mesh. | Use projected size and silhouettes to select ready-made parts. Editing mesh topology every frame in JavaScript would need its own timing. |
| [The Clipmap](https://www.graphicon.ru/oldgr/library/siggraph/98/papers/tanner/tanner.pdf), Christopher C. Tanner, Christopher J. Migdal and Michael T. Jones, 1998, SIGGRAPH | A bounded texture pyramid can display a coarser level while pages arrive. The implementation used SGI InfiniteReality and special OpenGL extensions. | Prototype an atlas and explicit page table on WebGL 2. The old hardware extensions, disk cache and paging assumptions cannot be required of a browser or an imagery provider. |
| [Hierarchical Z-Buffer Visibility](https://www.cs.cmu.edu/afs/cs/academic/class/15869-f11/www/readings/greene93_hierarchicalz.pdf), Ned Greene, Michael Kass and Gavin Miller, 1993, SIGGRAPH | An object hierarchy and depth pyramid reject hidden cells in a dense office model on an SGI Crimson Elan. | Test opaque city blocks only. Open skies provide fewer occluders. A synchronous read from a WebGL 2 depth texture could cost more than the work saved. |
| [Random-Access Neural Compression of Material Textures](https://research.nvidia.com/labs/rtr/neural_texture_compression/assets/ntc_small_size.pdf), Karthik Vaidyanathan, Marco Salvi, Bartlomiej Wronski, Tomas Akenine-Möller, Pontus Ebelin and Aaron Lefohn, 2023, ACM Transactions on Graphics 42(4), SIGGRAPH | On an RTX 4090 a 4K textured quad took 1.15 to 1.92 ms with the neural method and 0.49 ms with BC7. Correlated material channels can save storage at a sampling cost. | Ordinary survey JPEGs lack that material stack. Prefer testing conventional GPU texture formats first. WebGL 2 and WebGPU do not offer the paper's native tensor-core shader implementation as a portable primitive. |
| [Instant Neural Graphics Primitives](https://nvlabs.github.io/instant-ngp/), Thomas Müller, Alex Evans, Christoph Schied and Alexander Keller, 2022, ACM Transactions on Graphics 41(4), SIGGRAPH | Multiresolution hash features reduce the size of the learned network. The authors used fused CUDA work on an RTX 3090. | A useful offline comparison for licensed multi-view data. Training time does not measure time to first frame, memory or network cost on a WebGPU laptop. |
| [3D Gaussian Splatting](https://arxiv.org/pdf/2308.04079), Bernhard Kerbl, Georgios Kopanas, Thomas Leimkühler and George Drettakis, 2023, ACM Transactions on Graphics 42(4), SIGGRAPH | Optimized anisotropic Gaussians and a visibility-aware rasterizer yielded interactive 1080p views. Their renderer ran on an A6000. | Hold out both sides of a flight path. Sorting, overlap, memory, night lighting and a second lens matter. Splats alone cannot establish a runway elevation. |
| [A Scalable and Production Ready Sky and Atmosphere Rendering Technique](https://diglib.eg.org/server/api/core/bitstreams/f17c98cb-60c8-4a58-b459-181dd009ef4e/content), Sébastien Hillaire, 2020, Computer Graphics Forum 39(4), Eurographics Symposium on Rendering | Multiple scattering and aerial perspective use small lookup tables. The paper gives 0.31 ms for a 720p daylight example on an NVIDIA 1080 and a different setup on iPhone 6s. | Measure lookup updates separately from cloud sampling. A supersampled 4K buffer with frequent weather changes and a second view can move the bottleneck to bandwidth. |

**Published.** Three glTF extensions supply conventional controls for the compression experiment.
They are specifications and carry no reference GPU timing.

- Arseny Kapoulkine and Alexey Knyazev, [KHR_mesh_quantization](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_mesh_quantization/README.md), Khronos glTF, 2020 text. Smaller attribute components trade precision for space.
- Arseny Kapoulkine and Jasper St. Pierre, [EXT_meshopt_compression](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Vendor/EXT_meshopt_compression/README.md), glTF extension completed in 2021. Vertex and index buffers can be decoded separately.
- Mark Callow, Rich Geldreich, Gary Hsu, Arseny Kapoulkine, Alexey Knyazev and Don McCurdy, [KHR_texture_basisu](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_texture_basisu/README.md), Khronos glTF, 2020 text. A KTX2 payload is transcoded for a supported texture format at runtime.

**Published.** Kai Ninomiya, Brandon Jones and Jim Blandy edited the [WebGPU Candidate Recommendation Draft](https://www.w3.org/TR/2026/CRD-webgpu-20261116/) for the W3C GPU for the Web Working Group in 2026.
A command buffer is consumed on submission.
Render bundles allow a subset of drawing commands to be reused.
Applications learn about device loss through a promise.
The specification sets no timing or hardware target.

### What we can use from SceneAnything

**Published.** The paper fits objects to one continuous shot.
Section 3.5 uses the number of observations and the object's share of the image to decide whether to fit an individual instance.
Fitting separate parts needs more evidence, including their width in pixels.
The authors accept a candidate made of parts if the median overlap of rendered and observed silhouettes, measured as intersection divided by union, reaches 0.6.
They point out that a correct outline can hide an incorrect interior.
They report lower quality where the cameras could not see.
They also report a median of 2.4 million model output tokens for a 40-scene subset, per reconstruction.
That figure excludes vision inference, fitting and rendering.
Their novel-view comparison uses feature similarity with a reference frame.
That score cannot tell us whether a road deck has the right elevation.

**Measured here.** The [open city](EARTH.md) uses measured positions and dimensions where available.
The application fits roof planes, glazing, bridge spans and reusable crowns and inspects them from several angles.
The [graphics guide](https://tecnicas-visuais-jogos.vercel.app/llms.txt) informed the choice of instancing, distance tiers, cutout foliage and glass.
It uses projected size to decide what to draw and measured features to decide what to fit.
The branch uses no automatic mask scoring.
It runs no video reconstruction network, reads no example footage into the viewer and uses no geometry derived from Google.

**Idea to test.** Start with a single road junction beside Newark airport.
An operator with permission to reuse the original photographs and height measurements could build a small regional asset as follows.

1. List the acquisition dates, horizontal and vertical datums, allowed uses and uncertainty of each input. Exclude imagery that cannot be used to build or distribute geometry.
2. Pick the approach and a second direction before fitting. Reserve at least one independent ground-level view for evaluation. Measure the width of a pier and the gap below the deck in each view. A roof-like polygon can match the outline from above while leaving no room for the road below. Reject a fit with no independent evidence for deck height.
3. Align a centre line and cross section to the measured points. Share the same deck, piers and constraints in all cameras. Tag each part as measured or inferred. Leave traffic, flight paths and clearance independent of these parts.
4. Export a small glTF per cell in local metres, with a bounding volume, error at each tier, source credits and a conservative fallback. Only touch a cell whose bounds meet a visible camera. Have a worker decode the selected tier. Keep the prior surface until the replacement is ready to draw.
5. Turn around, hide the inset and relight the same geometry at sunset. Compare edges in the held view, bytes, script time and frame intervals against the current geometry. Keep a switch that removes this one layer. Stage 7 below gives rejection criteria.

**Idea to test.** This is where I would try a neural reconstruction or splats.
Use the same permissible input and evaluation cameras as the mesh version.
Measure the whole path from a cold browser through flight, relighting, loss and recovery.
Do not ship example reconstructions, model weights or a server-side generation dependency as part of the viewer.

## How to rebuild this as a flight-specific engine

**Idea to test.** Start a second implementation at the flight boundary.
Give it a clock, an ellipsoid pose, two active camera descriptions, a source policy and a byte budget.
Require a presented frame, credits, a visible selection per camera and counters for pending, decoded, uploaded and released data.
Keep runway matching, observation timestamps, sound, controls and the aircraft rig outside the experiment.
Switch implementations at entry and keep the current branch available as a control.

**Measured here.** The first two columns below use the paired results or the separate development checks identified in each row.
**Idea to test.** Each other column proposes an independent experiment.
The keep column sets thresholds for future work.
Reject any stage that loses attribution, enables unauthorized reads, breaks the descent, changes the contact plane or leaves a hole in the tested views.

| Stage | Measured cost or failure | Smallest test that could reject the idea | Keep only if | Risk and way back |
| --- | --- | --- | --- | --- |
| 1. Coordinates and depth | The initial Matterhorn cull lost 1,913,500 depth pixels. Conservative bounds restored them. The close-wing control changed zero silhouette pixels. | Replay the same valley, wing and cruise shots with Upchurch and Desbrun's separate projection. Compare a floating depth target on supported devices with today's logarithmic path, using the same conservative bounds. | Zero missing ground pixels and zero changed silhouette pixels in the fixed-pose test, with at least 10% lower ground GPU time in both high views. | A different depth convention can break cloud intersection and picking. Restore the log-depth target and matching ray decoder together. |
| 2. Terrain geometry | At 4K Newark needed 212 flight selections and 7.78 s to first see 95% of them in the development check. | Replace one Colorado patch and then the Newark approach with nested Losasso and Hoppe grids. Keep imagery and the height source fixed. Force late updates and cross a ring boundary. | At least 20% fewer terrain submissions and no more than 5% additional entry bytes or refinement time. All eight close-zoom depth checks must still pass. | A displaced grid can swim under a fixed lens. Switch that region back to tile-local vertices and skirts. |
| 3. Streaming and texture pages | The Manhattan inset increased entry from 10.07 to 14.64 s and cut the opposite turn from 6.43 to 3.61 s in one comparison. | Apply Tanner's coarse fallback to a bounded array of open raster pages. Feed the same visible requests, delay level 11 and above, then reverse the view. No speculative reads. | Cut the inset entry penalty by 25% or more. Keep the opposite turn within 5% of the control and retain all 148 original selections on return with zero reloads. | A stale page can show the wrong street. Check generation and source before publishing and return to one texture per tile on failure. |
| 4. Buildings and trees | A denser New York view went from 181 to 420 selections and from 586 to 928 MiB after several levels loaded. In the park, the simple crowns used 12.0 ms and the cutout variant 20.7 ms for the whole-scene GPU query. | Use Hoppe's screen error and SceneAnything's fit criteria to retain detailed crowns only near the viewer. Compare two held angles in Central Park with identical samples. | Save 20% of the cutout control's GPU time, preserve 99% of the foreground canopy silhouette and pass a blind comparison from the held view. | Distant trees can pop or shimmer. Use hysteresis and restore the existing two meshes if they still do. |
| 5. Visibility | The controlled park redraw submitted about 2.68 million triangles in 159 calls per frame. A frustum alone cannot tell which blocks hide others. | Use Greene, Kass and Miller's depth hierarchy on one opaque Manhattan block. Compare visible identifiers with culling off during a rapid turn, then a return. Measure a CPU bounds pass before trying GPU compute. | Submit 25% fewer building triangles, reduce total frame p95 by 10% and record zero incorrectly hidden objects at both cameras. | Old depth can hide new geometry. Discard the history on motion or uncertain bounds and fall back to frustum tests. |
| 6. Compression | The 4K Newark check estimated 339 MiB for resident scenery after about 13 MB of entry traffic. Those measurements include different data. | With an independently redistributable block, compare quantized positions plus meshopt and KTX2 colour with uncompressed geometry and the same source image. Time fetch, decode, upload and draw separately. | Save 25% of that block's resident bytes with under 0.5 pixel projected position error, under 5% longer refinement and no change to decoded elevation samples. | Transcoding can stall weak devices. Keep ordinary images and the current worker representation. Never transcode a restricted provider's tiles. |
| 7. Local reconstruction | The Newark camera still shows flat ramps. In the 4K approach 6,771 roofs used inferred forms. | Fit one ramp to permitted survey heights and mapped road links using SceneAnything-style component checks. Compare against a held side view. Try a local splat or hash-field reference only with licensed multi-view inputs. | Hold median edge error below two pixels in each independent reference, add at most 5 MB near the airport and zero requests at cruise outside the region. Preserve ground contact within 0.1 m of the control. | A plausible surface can be false. Keep inferred objects out of clearance and disable the region if evidence is missing. |
| 8. Sky and lighting | The synthetic horizon check found maximum channel steps of 34, 47 and 10 at day, sunset and night. The current path reduced each to one. | Compare Hillaire's sky-view lookup with the current composite over the bay. Keep the cloud deck and the solar clock fixed, then change the sun. | Keep the channel step at or below one in the control, halve steady sky GPU time and show new lighting within two frames. | Weather can expose stale tables. Fall back to the present shader and invalidate both cameras on a solar change. |
| 9. Backend | The highest open playback frame p95 among the camera medians was 16.8 ms (Newark), with 8.30 ms of page script and 341 GL calls per ground draw. | Encode the same resident scene through the W3C WebGPU API. Try render bundles for static blocks. Measure compilation, preparation, first input, steady draws and device restoration at 1080p and 4K on two GPU families. | Lower full-scene frame p95 by at least 15% on both families, without an entry regression over 5% or a second descent after adapter loss. | A second implementation can drift. Keep WebGL 2 as the reference, select it before entry when support fails and run the same camera suite on both. |

**Measured here.** The crown trial held the survey cells and camera fixed.
It alternated simple, radial and cutout shapes, then reversed that order.
Each pass followed eight warm-up frames with 75 forced redraws.
The reported park values average the two mean timer-query durations for each variant, including the rest of the Earth draw.
The p95 animation interval stayed at 16.7 ms for both simple and cutout crowns.
GPU query duration, presentation interval and main-page script are different counters.
The trial does not establish sustained power draw.
The denser New York comparison used a single session and retained earlier levels.

### A lossless size test we can repeat

**Measured here.** The compiled Earth worker at `304522f` is 2,914,923 bytes.
Its EGM96 grid occupies 2,768,640 Base64 characters.
The grid supplies the separation between sea level and the ellipsoid.
The ground-transfer column above excludes this cost because the grid travels with the worker program.

**Published.** The [PNG specification, third edition](https://www.w3.org/TR/2025/REC-png-3-20250624/#9Filters), Chris Blume and fellow editors, W3C Recommendation, 2025, section 9.2, describes how a byte can be predicted from the corresponding byte on its left.
It defines a lossless representation and gives no browser or GPU timings.

**Measured here.** I compared four encodings of the same grid from `egm96-universal`.
Each retained 4,326 independently decodable pages of 240 signed 16-bit samples.
The first difference filter treats each pair of bytes independently.
The other two subtract the previous whole sample modulo 65,536.
The last stores a page's high bytes together and its low bytes together.
I started each page with a zero predictor, kept the Base64 length fixed, used Node 24.13.0 gzip level 6 and decoded the pages in reverse order.

| Grid string only | Gzip bytes | Bytes different after decoding |
| --- | --- | --- |
| Current | 1,848,653 | 0 |
| Differences by byte | 1,164,011 | 0 |
| Differences by sample | 1,074,389 | 0 |
| Differences by sample, separate byte planes | 1,002,678 | 0 |

**Measured here.** The last encoding saved 845,975 compressed bytes (45.76%) for the string and reproduced all 1,038,240 heights.
It left the shipped worker unchanged.
This comparison excludes decoder code, browser decompression, startup and server compression settings.

**Measured here.** I then served two complete workers over loopback with gzip level 6 and caching disabled.
One was the original build.
The other changed the grid and added a page decoder in memory.
The response body shrank from 1,896,871 to 1,051,479 bytes, including the decoder, a saving of 845,392 bytes (44.57%).
The test used a synthetic, zero-metre sea surface to isolate conversion to the ellipsoid.
No scenery service contributed to these times.

**Measured here.** Each browser loaded 12 pairs of fresh workers in alternating order.
I timed construction through the first reply at Newark.
The same workers then checked 145 points along runway records and 120 at or near coordinate boundaries.
All 265 results matched the installed library exactly in each worker.
The last two columns compare times within pairs.
The difference of two medians can differ from the median of 12 differences.

| Browser | Control median (ms) | Candidate median (ms) | Median paired change (ms) | Candidate took longer |
| --- | --- | --- | --- | --- |
| Brave, Chromium 159.0.8154.113 | 111.90 | 99.55 | -6.30 | 5 of 12 |
| Playwright WebKit 27.2 | 106.00 | 95.00 | -8.00 | 5 of 12 |
| Playwright Firefox 162.0.1 | 100.00 | 95.50 | -12.00 | 4 of 12 |

**Measured here.** The initial targets were at least 700 kB saved, at most 5 ms added to the median in each engine and unchanged height samples.
The candidate met these local targets.
It still lost 14 out of 36 pairs.
WebKit ranged from 53 to 262 ms for the control and 41 to 313 ms for the candidate.
The runs used a busy Mac and an isolated worker in a running browser.
They do not measure a full cold flight.

**Idea to test.** Put the filter in the source build of the grid library, behind a format version.
Avoid rewriting compiled text in a release.
Repeat the sample and latency checks through a real flight, with the actual server compression, a slow link and a memory-constrained phone.
A missed page boundary could move a runway.
Keep the installed reader until the packaged candidate passes these checks.

## Open questions in this project

**Measured here.** These results narrow the questions.
They leave the following requests open.

| Refs | What this branch adds | What remains unanswered |
| --- | --- | --- |
| [#1](https://github.com/Tokens4Humanity/3DAir/issues/1) Waiting for detail | Three cold comparisons per camera, a first-selection proxy, transfer counts and separate turn and return tests. | A slower laptop, three repetitions of every turn and eight-second playback, human judgement of usable detail and complete network, decode, upload and GPU attribution. |
| [#3](https://github.com/Tokens4Humanity/3DAir/issues/3) Cost of realism | Inset on and off, fixed-camera terrain lighting, canopy variants, forced shadow and depth checks and a denser New York view. | A single-layer GPU breakdown at each altitude and enough human review to choose a visible default. |
| [#4](https://github.com/Tokens4Humanity/3DAir/issues/4) Sustained load | Short pauses, closed-inset counters and a [4.075 s switch to another tab](VERIFICATION.md#open-scenery) with no further draws. Audio suspended and resumed. | Ten to twenty minutes of active tracking, thermals, battery versus mains power and a stable power-saving policy. Frame intervals say little about fan noise. |
| [#5](https://github.com/Tokens4Humanity/3DAir/issues/5) Remote rendering | A local WebGL 2 control with independent geometry, transfer and input measurements. | No remote host, encoded interactive stream, WebRTC latency, session isolation, rights assessment for streaming, cost or break-even test. |
| [#6](https://github.com/Tokens4Humanity/3DAir/issues/6) WebGPU | Shared and separate context trials, an isolated surface interface and a full-scene WebGL 2 control. | A real WebGPU backend, two GPU families, matched 1080p and 4K trials, shader timings and adapter fallback. |
| [#12](https://github.com/Tokens4Humanity/3DAir/issues/12) Airport perimeter | NJ Office of GIS photography, approximate freight and buildings, independent height checks and a repeatable Newark approach. | A local surveyed runway, datum reconciliation, departure and go-around evidence and proof that a new local layer never downloads at cruise. |

## A smaller review sequence

**Idea to test.** The draft puts the entire working experiment in one place so a reviewer can fly it.
If smaller changes are preferable, I would rebuild the series in this order.
Each step leaves the previous viewer available until the replacement is usable.

1. Land the camera fixtures, entry and return counters, failure scenarios and archive converter based on glTF Transform.
2. Add the coordinate, height and worker interfaces plus the open terrain grid behind an opt-in path.
3. Connect the shared renderer, inset, atmosphere, traffic, credits and recovery on that path. Keep the existing default.
4. Offer buildings, municipal photographs, canopy, shadows and fitted objects as independently reviewable layers with their attribution and fallback checks.
5. Test direct Google 3D with an authorized configuration. Decide on the default and any accepted visual losses before removing the old runtime, preview route and hosting setup together.

**Measured here.** The separate `shaders-without-freeze` work also touches flight startup, shadows, the inset and nearby aircraft.
This proposal leaves `aircraft.js`, `finish.js`, `hangar.js` and `studio-shadow.js` untouched.

**Idea to test.** Prepare the selected paint and mechanisms on the shared renderer before the first draw.
Keep the selection ticket and reject late completions.
Preserve the flight through context loss, rebuild the render targets, warm their shaders again and invalidate the paused frame.
Repeat the selection, close zoom, loss and return checks after joining the branches.
This proposal makes no decision about landing either branch.
