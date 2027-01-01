# 3DAir architecture and design decisions

Select a flight on the satellite map and the camera descends to an exterior view of the aircraft. 3DAir updates **flight position**, **aircraft appearance** and **scenery** independently. If a paint kit is missing, tracking continues. If reports go stale, the aircraft holds its position while you orbit and inspect the scene.

Paths in this guide are relative to the repository.
Flight links use the [local development server](#running-and-verifying-3dair).

## From a click to a flight

Consider [Republic 5753 over Manhattan](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day). The recording makes the same instant repeatable. A live selection follows the same rendering path with new traffic reports arriving throughout the flight.

[Phones](FLYING.md#on-a-phone) follow the selected track or recording on the satellite map and load 3D only in Aircraft Lab.
Tablets and computers enter Air mode as follows.

1. **Find the aircraft.** The map projects recent positions onto satellite imagery. A click selects the track under the pointer. The callsign is `RPA5753`, the transponder address is `AC159A` and the registration is `N878RW`. Each answers a different question.
2. **Resolve the exterior.** The recorded type is `E170`. The registration record, checked on 27 December 2026, identifies Delta Connection paint on a Republic Airways aircraft. Other flights with the same callsign prefix can carry different branding.
3. **Prepare the scene.** The map follows the moving target as the browser loads the exterior, local conditions and Earth imagery. The two cameras agree on the patch of ground around the aircraft before the view tilts.
4. **Follow one position.** On each frame the viewer takes a position from the track. The camera, aircraft, terrain clearance, nearby objects and sound use that pose. Turning the camera changes what is visible and audible. It does not steer the flight.

This is an observation tool. Delayed reports and visual estimates make it unsuitable for navigation or traffic separation.

## Application layout

The browser runs JavaScript modules and renders each frame locally. A Node.js server handles data requests locally. The [3dair.org Worker](CLOUDFLARE.md) serves the same viewer API in production. Because hundreds of liveries reuse geometry, the build prepares the heavy meshes and textures once. A click only needs the selected exterior and its compatible assets.

| Component | Responsibility and reason |
| --- | --- |
| `index.html` and `src/main.js` | Own the map, selection, playback clock, Air mode and return to the map. One active selection prevents two camera transitions from competing. |
| `src/map.js` and `public/vendor/geowatch-satellite.js` | Combine Leaflet navigation and Geowatch rendering with the shared open imagery selector. |
| `src/world.js` and `src/aircraft.js` | Keep the exterior in local metres and share a Three.js renderer with the Earth and inset. |
| `src/earth/` | Select visible regions, schedule work, build open scenery, adapt the optional photographic provider and composite each frame. |
| `fleet.html` and `src/hangar.js` | The aircraft library uses the same exterior loader, materials and moving parts as Air mode. A finish can be examined under controlled light without using live traffic requests. |
| `requests.html` and `src/requests.js` | Show missing types, missing paint and loading failures, with counts and a CSV export. The catalog gives the next aircraft build a measurable priority. |
| `vite.config.js` and `server/traffic.mjs` | Vite serves five pages and the local API in development and preview. The build includes the workers and decoder assets. |

The public deployment uses Workers Static Assets for pages, scripts, textures and detailed aircraft.
A Worker delivers the base models and gear GLBs from a release-specific prefix in a private R2 bucket. D1 holds aggregate model requests and indexed technical data. A code deployment never needs the private Blender workspace.

The map has two independent drawing layers. The satellite canvas loads tiles nearest the viewport center first, fills gaps with an available parent tile and limits decoded images in memory. A second canvas draws moving aircraft with spacing and pointer hit testing. This lets aircraft move without repainting the map underneath. Longitude wrapping keeps navigation continuous across the date line.

The interface uses Inter for labels and Lucide for icons. The default region is New York. Search can move to a place or airport, or look up a callsign, registration or transponder address. Yellow markers identify flights that can open a 3D view, including supported substitutes. Blue identifies the focused aircraft. The broader map filter can also show aircraft without a suitable exterior.

## Live data and replay

### What each service supplies

The local server validates inputs, combines identical requests already in progress and briefly reuses results. It keeps provider credentials and rate-limit handling in one place. Scenery and imagery have their own network paths.

| Viewer API | Source and purpose |
| --- | --- |
| `/api/traffic` and `/api/find` | Regional adsb.lol positions and targeted identifier lookups. A follow request can include a confirmed surface report for the selected aircraft. |
| `/api/trace` | Recent adsb.lol track history for the trail. Gaps remain separate so a long silence does not become an invented straight segment. |
| `/api/details` | adsbdb aircraft metadata and plausible airports for a callsign. A route label provides context. Only the track supplies position. |
| `/api/airframe` | A technical lookup against FAA registration records. The server also reconciles eligible Brazilian records with ANAC data. Local indexes are optional. Production uses batched D1 lookups and keeps the original flight if a lookup fails. |
| `/api/stations` and `/api/roads` | Nearby NOAA observations and compact road geometry for the illuminated night scene. |
| `/api/canopy` | Read a bounded height block from the open canopy survey for a visible cell. |
| `/api/config` and `/api/model-requests` | Browser scene configuration and aggregate counts of model and paint requests. Local SQLite and production D1 keep separate histories. |

### Why updates have different speeds

The regional adsb.lol feed covers the visible area without a worldwide subscription. One request can update hundreds of markers around a busy airport. The map sizes each query to the viewport within **32–250 nautical miles** and targets 20 seconds between anonymous map requests or 8 seconds with a key. In Air mode a 24 nautical mile query around the selected aircraft can supply both the target and nearby traffic. When nearby aircraft are off, the target disappears or its report ages out, the viewer can query its transponder address directly.

| Flight condition | Anonymous | Clearance |
| --- | ---: | ---: |
| Steady cruise | 12 s | 4 s |
| Turning, near a runway or below 1,500 m | 5 s | 2 s |
| Below 3,300 m at less than 275 kt | 5 s | 2 s |
| Short final or confirmed surface travel above 3 kt | 5 s | 2 s |
| Confirmed surface report at 3 kt or less | 15 s | 15 s |

The [Clearance allowance](https://www.adsb.lol/sponsor) is 6,000 requests and 2 GB daily. The [anonymous limit](https://www.adsb.lol/docs/open-data/api/) is 500 requests per IP per day. The server checks the advertised 24-hour limit when present. On responses without it, the Clearance schedule requires both a key and the declared plan. A key alone can also represent a different plan. The API never sends the provider key to the browser or to the separate metadata service.

The local server merges concurrent requests for the same URL. It reuses a follow response for up to 1.35 seconds on Clearance or 2 seconds on the other schedules. This leaves room for a new snapshot at the next scheduled poll. Paused updates and screenshots can change the observed timing. **Rendering and signal** displays the target interval alongside measured request latency and observation age. The remaining counter is only available when supplied by adsb.lol.

These are request intervals under normal conditions. The height thresholds use AGL when available, otherwise scene altitude. The aircraft may have sent its last usable position earlier. With a low remaining allowance, the client slows down. A provider response of HTTP 429 supplies a retry window. Transient errors and missing targets have separate retry schedules. A hidden tab suspends regular traffic polling. Traffic radii use nautical miles. The globe’s scenery radius uses metres or kilometres and has no effect on the traffic query.

For a stopped plane, first read **Last report**, the tracking status and the signal details in Layers. A quick response can carry an old observation. **Rate limited** indicates a request restriction. **Signal stale** means the last usable report is over 35 seconds old. **Position held** means the motion model has reached a limit for its estimate. A change to the suggested destination has no effect on any of these states.

### Replays

Eight recordings in `public/data/` contain timestamped positions. `public/data/conditions.json` supplies recorded conditions. Replay time drives interpolation, pause and seeking. Playback uses a single aircraft, makes no live position requests and does not add to the model request history. The Earth still streams online. This distinction makes a replay useful for isolating graphics problems from traffic-provider delays.

## Position, altitude and clearance

### Turn reports into continuous motion

`server/traffic.mjs` normalizes the source clock and subtracts the age of the position, using `seen_pos` when available. It stores the observation time in Unix milliseconds. The map rejects invalid positions and airborne reports older than 60 seconds. Parked aircraft and ground vehicles stay out of the airborne layer.

`src/traffic.js` and `Track` check the selected transponder, registration, observation order, age and distance traveled. They reject impossible jumps, follow reports over 35 seconds old, timestamps more than 10 seconds ahead and implausible surface fixes. A repeated fix cannot restart the projection clock. These checks protect the viewer from following another aircraft when a callsign or region changes.

Shared Air links use the selected transponder address. Some addresses resemble airline numbers. For example, `AA477B` stays an aircraft identifier when read from a link. Typing an airline number in the search box can still expand an IATA code to a callsign.

`Track` in `src/motion.js` combines position prediction with the attitude model in `src/course.js`.

- **Project between fresh reports.** Ground speed and track move the aircraft along Earth. Vertical rate advances altitude. An isolated first fix can use a measured turn for up to six seconds. Once two reports are available, the model checks the course against the direction between positions. A credible change in ground track provides a turn estimate when turn rate is unavailable. The predictor holds the rate for three seconds, then reduces it to zero over the next four seconds.
- **Stabilize the nose and wings.** A fresh true heading can provide a wind correction. If it stays fixed while the course changes, the correction fades until the heading updates. The model limits yaw rate by speed and limits how quickly that rate can change. When bank is missing, it estimates coordinated bank from speed and turn rate, caps it at 35° and eases toward level with an aging fix. The integration step is 100 ms. Frames interpolate between steps, so extra reads from the card or overhead view do not advance the aircraft.
- **Blend corrections.** As a new observation arrives, its projected position keeps advancing while the previous visual offset decays. Angles take the short path through north. At 360 kt, a 12-second cruise interval spans about 2.2 km, so jumping between fixes would be very visible.
- **Limit prediction near landing.** The maximum projection is 35 seconds. When position is held, orientation is held too. Height, descent rate and remaining runway can shorten it to zero. With frequent reports on short final, the viewer blends toward interpolation about one report behind. The 16,437 runway records in `server/runways.json` constrain prediction. Runway matching leaves the reported lateral position intact. **On ground** requires a surface observation.

### Three meanings of height

A plane crossing a mountain ridge can maintain its altitude above sea level and still lose ground clearance rapidly. `server/runways.mjs` uses `egm96-universal` for the local geoid separation **N**, measured in metres. The code keeps the provider’s geometric and pressure readings separate.

| Quantity | How 3DAir uses it |
| --- | --- |
| WGS84 ellipsoid height | For an airborne geometric report, scene metres equal `geometric feet × 0.3048`. When only pressure altitude is available, the approximate placement is `pressure feet × 0.3048 + N` where the offset is known. |
| Mean sea level (MSL) | The card estimates `geometric feet − N / 0.3048`. Missing inputs produce a labeled geometric or pressure reading. Pressure altitude can differ materially from true height. |
| Above ground level (AGL) | The viewer subtracts local terrain height from scene height in the same vertical reference. This drives low-altitude detail, camera clearance and visual cues such as landing gear. |

When terrain matters, [the clearance probe](../src/clearance.js) requests nine heights along about 14 seconds of travel.
The strip spans 680 to 3,600 m.
In the absence of a regional height hint, the probe continues through 9,100 m ellipsoid height so an elevated approach still has a local reference.
The worker reads Terrarium samples at pixel centres and adds the EGM96 geoid separation to put each height on the ellipsoid.
It shares elevation cells with terrain, buildings and trees.
A missing cell falls back by up to two levels.
Only a known all-ocean area can use zero metres above mean sea level without samples.

A matched runway takes priority when its along-track position and elevation are valid.
On the ground or in a slow, level roll, the probe can compare that estimate with the visible triangles of the open terrain.
It uses the same diagonal as the renderer, rejects differences over 3 m and limits retries while the surface refines.
It never reads height from the photographic city model.
The aircraft card keeps the source observation even if a clearance limit raises the rendered model or camera.
This protects the view from some terrain errors but cannot detect every obstacle.
A graphics or tab pause cancels pending work and preserves completed samples at the current location.
A new selection discards them.

## Cameras and rendering

### A single transition into Air mode

[Selection](../src/main.js) follows the moving aircraft while the map centres over about 1.75 seconds.
The map passes its visible footprint in metres to [FlightWorld](../src/world.js).
The initial overhead camera fits that area.
[GroundView](../src/streaming.js) checks coverage in the active frustum for at least three frames.
This stage waits up to roughly 7.3 seconds.
A slow provider may continue filling the ground after the transition.

The map marker fades into the exterior.
The camera follows the shorter arc and descends over about 2.9 seconds.
A slow frame advances this animation by at most 70 ms while the position clock keeps running.
Reduced motion and restored views take a shorter path.
Returning to the map invalidates late callbacks and fades the sound.
During development [the refresh guard](../server/flight-refresh.mjs) protects an active flight from automatic reloads on covered source edits.
Reload deliberately to see those edits.

### Align a metre-scale aircraft with a planet

The [WGS84 frame](../src/earth/geodesy.js) follows the aircraft.
Its axes point east, up and south.
The CPU combines Earth-centred translations, the local frame and the camera in double precision.
Each tile keeps single-precision vertices near its own centre.
The exterior stays near the local origin throughout the flight.
Both perspective cameras use the same position, focus, aspect ratio and vertical field of view.
The shadow, shoreline, traffic and cloud shaders share that pose.

### Image quality and the GPU

Air mode uses one WebGL 2 context.
The exterior loader owns its renderer.
[EarthRenderer](../src/earth/composite.js) borrows it for four steps.

1. Draw the visible terrain, structures and vegetation or the photographic mesh into a colour and depth target.
   The surface shaders store logarithmic eye distance, with a far plane that follows the horizon between 60 and 240 km.
2. Reconstruct the ray and distance for each pixel.
   Combine ground, city light, aircraft shadow, water, traffic, atmosphere and cloud layers.
3. Clear depth and draw the selected aircraft with its own short near plane and linear depth.
   This preserves the close view of the exterior.
   A building cannot hide the selected aircraft.
4. Composite the north-up circle into its viewport, reusing the last ground image between updates.
   Restore the original target and viewport even if the inset fails.

The display scale is at most 2.5, with a cap of 8,294,400 pixels.
Automatic ground multisampling uses one sample during motion at scales of 1.6 or higher and requests four otherwise.
The full setting requests four throughout.
Browser and OS policies determine which GPU and sample counts are available.

### The first aircraft frame

The first draw used to wait for the driver after linking each new program.
The [aircraft loader](../src/aircraft.js) now asks Three.js to compile the active passes before they draw.
The Lab uses studio reflections, a floor mask and blur, sun depth and the main camera.
Air mode uses sky reflections, sun depth, the ground mask, the main camera and the marker when the globe is open.
Visible nearby aircraft prepare their own camera crop.
Earth can keep loading while the aircraft prepares.

In Three.js r188, `compileAsync` checks each material's current program.
A material can also have another program for an offscreen target.
The [preparation code](../src/aircraft-programs.js) visits the real reflection passes with a compile-only renderer, then polls the linked programs between frames.
With `KHR_parallel_shader_compile` it waits for the batch before asking for uniform and attribute locations.
Doing a lookup between draws can force the browser to wait for earlier draws.
Without the extension, the same lookups yield after a small time budget, but a single driver call can still block.

On Metal, even a linked program can hold up the next frame while the driver builds its graphics pipeline.
The Lab checks the first room draw with a zero-timeout GPU fence.
If that takes 100 ms or more, it draws the visible materials one program at a time on a separate target, yielding between draws.
It also does this for programs still linking after 100 ms, including new night lighting.
Faster visits skip those extra draws.
An empty scissor on the main canvas cleared the previous picture in Chrome.
The separate 4 × 4 target leaves that picture in place and never contributes pixels to the result.
It matches the canvas sample count and uses RGBA8 for both the multisample buffer and the resolved texture.
Three.js r188 uses the XR target flag to select the screen color space and tone mapping on this target.
On a Three.js upgrade, check that flag, `currentProgram`, `isReady`, `getUniforms`, texture allocation and the offscreen passes.

Large decoded bitmaps transfer in full-width bands before the first draw.
An interrupted transfer starts over at the first row.
The Lab keeps its busy state through the first complete frame, including the enamel request or its existing error fallback.
The line under the opening message counts completed work and leaves room for that frame.
A newer choice or lost context invalidates the pending work.
The Lab prepares the current selection again on restoration.
If WebGL fails while a flight is opening, the viewer returns to the map with a warning.

### When a frame can rest

[ReplayFrames](../src/render-demand.js) checks both cameras, time, exterior state, asynchronous scenery, sky, water and lighting.
It batches arrivals and allows a final shadow or reflection pass before a paused scene goes idle.
A camera move, arrival or setting change can wake it.
On a hidden tab the flight stops submitting frames, suspends requests and mutes sound.
On WebGL loss, [graphics cleanup](../src/earth/graphics.js) releases GPU resources while the old context is still lost.
In an open flight, the camera and replay clock stay in place while the shared context recovers.
The viewer prepares the selected aircraft again and uses retained CPU data to rebuild the scene.
A playing replay resumes at the interrupted instant and a paused replay stays paused.
Another loss or leaving the flight invalidates the pending restoration.
If recovery fails or takes more than 15 seconds, the viewer returns to the map with the interruption warning.
The renderer updates transforms for each new set of casters before drawing.

## Scenery, lighting and weather

**Open terrain** is the default and works without a key.
The [map and flight selector](../src/earth/raster.js) uses global imagery and regional aerial surveys where available.
The [Earth worker](../src/earth/earth-worker.js) builds a skirted grid, fits building parts to Overture footprints and places trees at supported peaks in the canopy height data.
[Reconstruction](EARTH.md) describes the inputs, estimates and limits.
Coverage and survey dates vary.
A low approach outside a detailed region can show blurry ground, missing buildings or incorrect heights.

**Google Photorealistic 3D Tiles** is an optional, billable layer.
A configured browser can select it in Layers or with `terrain=photo`.
The [adapter](../src/earth/google.js) uses NASA AMMOS 3D Tiles Renderer, direct Google Maps authentication and the bundled glTF decoder.
One tileset serves both cameras.
The viewer displays the supplied colours and credits, disables sibling and ancestor preloads and does not extract geometry, sample heights or persist provider tiles.
A missing key or failure to start the photographic layer selects open terrain.

Read [source terms and credits](SOURCES.md#open-scenery-sources) before changing a provider.

| Visual layer | Data and interpretation |
| --- | --- |
| Sky and clouds | `src/weather.js` selects station observations within 45 km and up to 90 minutes old. Open-Meteo provides regional estimates and wind. `src/atmosphere.js` and `src/sky.glsl` render up to five cloud layers. Observed bases and coverage inform the scene. Cloud tops, shape and exact local placement are estimates. |
| Sun and night light | Position and UTC set the solar direction unless a day or night override is active. The NASA Black Marble 2016 radiance field supplies broad settlement light. Overture road geometry adds finer street patterns. Neither source measures current light levels. |
| Roads and water | `server/roads.mjs` reads PMTiles ranges and decodes vector features with `@mapbox/vector-tile` and `pbf`. Browser workers prepare local road, light and shoreline data. OpenStreetMap land masks help place water shading along coasts. |
| Geographic names and traffic | GeoNames and OurAirports supply optional labels. Live nearby reports can supply labels out to 24 km and up to three visible 3D aircraft within 16 km. This is a limited view of received traffic. Replays show the recorded subject alone. |

Provider credits remain visible with the scene. The two scenery modes, weather overlays, terrain checks and live traffic are separate inputs. A failure in one should be diagnosed against its own source.

## Streaming around the aircraft

### Decide what needs detail

The [open selector](../src/earth/coverage.js) walks XYZ tiles for each camera independently.
It tests a conservative sphere and oriented bounds against the Earth-space frustum.
The inset also clips selection to a disk.
A missing clearance sample or a valley floor cannot put an upper bound on the next ridge.
Until a survey arrives, allow elevations from -500 to 9,100 m.
Use a coarse image and height cell before refining a region that intersects the lens only under the wider bounds.
The renderer tightens those bounds from the nearest surveyed ancestor.
It compares projected tile width with the available image resolution and the current lens.
Municipal 512 px images cover twice the width of a 256 px tile at the same texel density.

The first pass requests a continuous coarse layer and the visible final detail.
It skips intermediate levels with no immediate use.
If the initial level fails and no image covers the region, the flight lens and inset can share a fallback up to two levels coarser.
This also works with the inset closed.
A later camera change can retry the original level after the cooldown.
If a late tile leaves a gap beside a sharper neighbour, the renderer [borrows part of an ancestor](../src/earth/patches.js).
The patch uses the parent's triangles and texture coordinates.
It leaves the sharp neighbour visible.
Only the current cameras' patches survive.

The [photographic adapter](../src/earth/photo.js) instead uses the tileset's geometric error hierarchy and the two cameras' projected error.
It bounds distant error relaxation so the skyline across a river can still refine.
The two engines use different error metrics and different units for memory accounting.

### Which view gets the next request

[OpenSurface](../src/earth/open.js) queues the flight camera first, then the inset.
The worker transfers image bitmaps, typed arrays and packed instance transforms.
Each resource has a cancellation signal.
Shared height reads stop when the last consumer leaves.
An obsolete job releases its result even if decoding could not be interrupted.

A short hold across an unfamiliar fast turn lets the renderer use resident data before requesting another skyline.
The photographic layer has its own download queue, cache and per-origin limits.
The open layer separates terrain, building and canopy loads.
The city services have independent request limits and cooldowns.
Both paths stop scheduling the inset when it closes.

### What the globe does

The circular globe is a second north-up camera on the same resident scenery.
[OverheadView](../src/overhead.js) renders into an 896 × 896 target.
It shifts its last capture as the aircraft moves and batches updates when the flight camera is busy.
The marker uses the selected exterior and paint when available, enlarged for legibility.
The blue outline estimates the ground footprint.
Click a direction to look toward it or the centre to look down.

The normal **1×** radius grows from about **375 m to 43 km** with ground clearance.
Only `globeRadius=2` widens it to **750 m to 86 km** for the selected view.
The larger footprint covers about four times the area.
The main lens and traffic radius stay unchanged.
Close the circle or press **O** to stop its pass.
**360°** restores it.
Check the saved visibility setting before comparing runs.

### What stays in memory

[Scenery budgets](../src/scenery-memory.js) depend on reported RAM, logical processors, pointer type and recent turns.
With a fine pointer, six or more processors and at least 32 GB of reported RAM, the steady, turning and sustained orbit targets are 2,304 / 3,072 / 4,608 MiB at 1× and 3,072 / 3,840 / 4,608 MiB at 2×.
Smaller devices use lower targets.
Turn capacity holds for 45 seconds, then tapers by 32 MiB every half second.
The 2× inset starts at 65% sampling on compact displays with a short side up to 540 CSS pixels and a turn budget up to 1,792 MiB.

These figures guide eviction.
The open [tile stores](../src/earth/tile-store.js) retain visible entries and release less recently used resources under pressure.
An empty city or vegetation record costs little but still has a count limit.
Resident vector layers keep their spatial identity even where imagery stops one level earlier.
The photographic renderer has a separate overflow allowance.
The figures exclude other memory such as the aircraft, framebuffers and browser overhead.
Use the [measurement protocol](PERFORMANCE.md) before comparing devices.

## Measuring reuse

A frame is redrawn whenever you orbit. A redraw alone tells you nothing about downloads. A previously loaded tile may still be available, a coarse parent may need a sharper child, or an evicted tile may have to load again. A moving aircraft can also bring different ground into view at the same camera angle.

### Two checks you can repeat

1. **Isolate the globe.** Open the [Manhattan globe test](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe). Wait for **Ready** and **0 flight tiles**. Choose **Show flight view** and orbit with downloads held. This reveals what the globe alone supplied. Choose **Load full detail** to see how much of the finished view used exact matches and where the starting image used coarser parents.
2. **Turn away and return.** Open the [paused Newark approach](http://127.0.0.1:5183/?replay=UAL441&t=348&bearing=0&elevation=8&pause=1&sun=day). After the view settles, press **T** for **Tile activity**. Choose **Turn 180°**, wait for refinement and select **Return**. Compare original tiles retained, original tiles reloaded and additional transfer. Pausing keeps the location fixed.

**Last turn** in **Layers → Flight data and credits → Rendering and signal** answers a narrower question. It counts newly visible tiles previously seen overhead. `src/overhead-metrics.js` and `src/tile-activity.js` track tile instances and loading events so a reloaded object is distinguishable from a retained one.

See [the recorded comparisons](VERIFICATION.md#globe-only-and-return-tests-at-the-default-radius) for coverage, transfer and the limits of a memory-only preview.

## Aircraft and airline paint

### Match identity before choosing artwork

The **callsign** identifies the flight for discovery. The **transponder address** ties successive position reports together. The **ICAO type designator** selects the exterior family. **Registration, operating airline and brand** narrow the finish. Separating them matters because an operating carrier can fly for several passenger brands.

`src/catalog.js` checks registration-specific observations in `public/data/tails.json` against the reported aircraft. A type correction requires corroborating identity fields. The technical registry logic in `server/registry.mjs` limits corrections and retains the reported type. The resolver can use documented affiliate rules for supported types. An ambiguous operator alone cannot justify a specific partner livery.

| Example | What the viewer selects and why |
| --- | --- |
| [DAL988 · N357NW](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day) | The calibrated Delta A320 exterior. Its dimensions and engine positions are checked independently of the paint. |
| [RPA5753 · N878RW](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day) | The E170 with Delta Connection branding and a Republic operating line. The tail record resolves the partner. |
| [UAL885 · N76065](http://127.0.0.1:5183/fleet.html?model=b764%2FUAL&reg=N76065&a=-46&e=14&z=1.08) | A Boeing 767-400ER with an adapted United finish and the selected registration on both sides. The finish is labeled as adapted. |
| [B350](http://127.0.0.1:5183/fleet.html?type=B350) | A neutral BE20 is the available family substitute. The requested type remains B350. The substitute does not inherit the selected registration. |

### How browser painting works

The exterior carries geometry, glass, metal, tires, fittings, moving parts and light locations. Replaceable paint uses a texture matched to the mesh’s **UV layout**, the coordinates that place flat artwork on the curved surface. Supported models can also use a material profile or an illustrated wrap projected onto known parts. The browser uses `src/paint.js`, `src/wrap.js` and `src/lettering.js` to apply the selected artwork and lettering to supported models. Some detailed exports already include model-specific artwork.

For the United example, `public/models/b764.glb` defines the exterior and `public/paint/b764/UAL.webp` supplies the 4,096 × 4,096 atlas. The preparation step places titles and exits at the longer fuselage stations and keeps glazing separate. The browser adds the known registration. **P** in the library exposes the base finish. This arrangement lets the same airframe serve different registrations without exporting a mesh for every flight.

When a flight has no matching paint, the viewer can apply the **3DAir livery**. The registration and operator fields retain their data-source meaning. For example, [RPA3400’s E175](http://127.0.0.1:5183/fleet.html?model=hd-e75l-3dair&reg=N761YX) shows N761YX and the house mark. A missing Republic livery remains a paint request. A substitute never receives the selected registration. An available airline match takes priority.

`src/house-layout.js` records the nose, body center and radii, fin center and mark size of each supported exterior in metres. The detailed and original conversions can have different origins. `src/house-paint.js` saves their neutral coordinates on the mesh before the rig moves. A shader draws the blue belly and swept tail on the existing materials, with a 2,048 × 512 texture for two-sided titles, the fin symbol and optional registration. On seven older meshes, the airline texture normally supplies the cabin windows, so the 3DAir finish illustrates the window rows as well. The layout adds no meshes or render passes. The original finish is one toggle away. The library indexes each layout separately so an Air link can reopen the same version.

### Counts and limits

`src/hangar-index.js` exposes **121 ICAO type codes** and **1,036 selectable combinations**. These comprise 117 base entries, 816 branded choices and 103 versions of the 3DAir livery across 79 aircraft types. Of the branded choices, 69 are marked for display only, so they can be inspected without being assigned automatically to live aircraft. The 206 detailed exports, 58 illustrated wraps and 59 registration records describe different, overlapping parts of that system. Adding those counts would overstate coverage.

Even with an exact type match, the actual engine option, wingtip, door pattern, special paint or configuration on a particular date may still differ. The app can identify adapted, historic and base finishes, and discloses a substitute exterior separately. The library’s information panel records limitations for individual exteriors.

The ten regional samples in `docs/COVERAGE.md` illustrate why fallback matters. Of 1,819 reports, 1,501 matched the resolved type, 97 used a family substitute, 220 used another approximation and one stayed on the map. A paint scheme was selected for 987 reports. The samples can include repeated aircraft, so these numbers describe the sample only.

### Missing models and broken files

`src/model-options.js` first looks for a same-type exterior. For a missing type, explicit family relationships take priority, followed by class, propulsion, engine count, dimensions and weight information from the local type data. With sparse metadata the viewer may offer a visibly labeled estimate. With no suitable candidate it keeps the map available.

A failed airline texture keeps the correct geometry and uses the 3DAir livery when available, otherwise the base finish. On an exterior load failure the loader tries other compatible assets, preferring the same type and stopping after at most four distinct attempts. A WebGL or terrain error belongs to the scene and must never count as a missing aircraft.

The [request catalog](http://127.0.0.1:5183/requests.html) records deliberate selections, including accepted library suggestions. It distinguishes `model`, `unknown`, `load` and `paint`. `server/model-requests.mjs` aggregates by kind, requested type and, for paint only, brand. It saves the count, last displayed type and first and last UTC dates in `.local/model-requests.sqlite`. The catalog excludes flight identifiers, registrations, positions, individual users, hover events, search text, background matches and replays. Historical demand survives the addition of a new kit.

## Building the exterior library

### Source material and scale

The project uses open exterior assets and measured reconstructions. The Flightradar24 `fr24-3d-models` collection supplies 40 FlightGear aircraft. FGAddon, LiveSFO, general aviation assets and dimensioned profiles extend coverage. The 81 indexed reference files include manufacturer planning drawings and dimensional material. They guide size, spacing and silhouette. They do not establish factory CAD fidelity.

The exterior is the scope of the build. Keeping cabins and internal systems out of the rendering budget leaves room for visible fan blades, control surfaces, wheel bays and light fittings.

For example, the custom A320 is normalized to a 34.10 m span and 37.57 m length. The A220 mechanism uses a 6.731 m main gear track. Its PW1500G fan uses a 73-inch diameter and an 18-blade layout. The 767 uses a 9.30 m main gear track. Those dimensions constrain the model. Intermediate door, strut and folding-link movements remain visual reconstructions.

### Preparation and publishing

1. **Keep the sources traceable.** Record revisions, authorship, checksums and permissions in `assets/aircraft-sources.json`, `assets/reference-index.json` and the applicable credits. Local archives and working inputs stay under `.local/` or `assets/incoming/`. Editable Blender outputs live in `assets/source/`.
2. **Prepare the exterior in Blender 5.2.6 LTS.** The Blender MCP bridge runs the inspection and build scripts in dedicated scenes or isolated processes. Remove internal geometry where applicable. Keep visible glazing, inlets, gear wells, doors, lights, hinges and paint boundaries. Check axes, scale, engine centers and moving pivots before compression.
3. **Convert for the browser.** The build uses glTF Pipeline and glTF Transform to prepare glTF 2.0 binary files (GLB). The format carries parts, materials and transforms into Three.js. Meshoptimizer reduces geometry transfer, and the browser decodes the packed data. Sharp and resvg process texture and vector artwork. Geometry-specific gear panels and fans are fitted to the final mesh so the replacement parts align with the compressed surface.
4. **Publish matching files together.** `public/models/` and `public/fleet/` contain runtime exteriors. `public/paint/`, `public/marks/` and `public/materials/` contain the surface assets. `public/mechanisms/` holds geometry-specific fittings. `public/data/catalog.json` and `public/data/detail.json` connect those files to the resolver and the library.

The public checkout includes all browser files. [The inventory check](../tools/community/verify-web.mjs) verifies each byte digest, mesh and glTF dependency. [The license index](../src/aircraft-licenses.js) joins each exact model and finish to its source records only when someone opens License. A lookup needs no scenery downloads, API calls or model decoding. The optional [Hugging Face workspace](../CONTRIBUTING.md#request-the-aircraft-library) stores the portable Blender collection, private inputs and a matching copy of the web fleet. See [storage and coverage](STORAGE.md).

### Roles of the supporting tools

The accepted workflow uses GPT 6.3 Astra Persistent for 3D development and Blender MCP for every Blender operation. Dimension checks and inspection of the actual rendered exterior determine acceptance. The previously approved neutral enamel sample supplies fine surface texture. `tools/finish.mjs` derives normal and roughness information from it. The material record is `assets/materials/clearcoat.json` in the approved download. See [AGENTS.md](../AGENTS.md#before-doing-3d-work).

These tools run during preparation. Ordinary flights use the published assets and the local GPU. They require no Blender process, language model, paid generation call or remote GPU session.

When adding a finish, verify the engine, wing and UV layout, remove any donor registration, preserve structural materials and add a supported registration layer. Check both sides, the tail, nacelles, exits and base finish in daylight and darkness. For a new geometry, also check wheel contact, fan alignment, moving surfaces and light positions. Keep the source terms, attribution and matching source files with each adaptation. `docs/SOURCES.md`, `public/fleet/credits.json` and `public/marks/credits.json` identify the relevant records. A mesh, its airline marks and its repaint can each have different source terms.

## Interaction, mechanisms and sound

### Orbit and inspection

`src/drag.js` defines the shared mouse and arrow directions. With screen Y increasing downward, positive horizontal movement increases azimuth and positive vertical movement raises the camera. **Drag right** to increase the orbit angle, **left** to decrease it, **up** to see the belly and **down** to see the top. Arrow keys follow the same directions. Touch retains its own horizontal gesture convention.

In Air mode, point at a part and scroll to zoom. The camera approaches a clearance limit, then narrows its lens to reach 32× relative framing. **Camera views → Inspect exterior** locks onto a surface for magnification up to 96×. Shift-drag pans. Double-click resets the flight view. In the library, double-click centers a detail and **Home** resets the camera.

### How the aircraft moves

The [A220-100 at night](http://127.0.0.1:5183/fleet.html?model=a221-delta&dark=1&gear=1&flaps=1&spin=.62) is a useful inspection case. In the library, **D** changes the light, **E** turns the engines, **V** sets flaps, **G** cycles the gear, **P** toggles paint and **M** controls sound. Fine controls let you stop and reverse a mechanism partway through its travel. Unavailable assemblies have disabled controls.

`src/studio-controls.js` supplies manual settings. `src/rig.js` and `src/archive-rig.js` map them onto the supported pivots. A shared gear position drives the timing curves for doors, legs and linkages. `src/gear-panels.js` fits moving panels to supported A220 and 767 meshes. A reversal continues from the current pose.

Air mode estimates gear position from height, speed and climb rate. The feed supplies no direct switch position. **Layers → Flight data and credits** shows the estimate when a usable height and mechanism are available. The viewer prefers height above a matched runway, then height above local terrain.

* On a descending or level approach at up to 220 kt, the gear comes down at **2,000 ft** above the local surface. The speed allowance rises to 242 kt below 180 m. A missing speed still allows a height-based estimate.
* Once extended, the gear stays down until **2,300 ft** to prevent rapid changes near the threshold. On departure or a go-around it retracts above **300 ft** after a climb over 290 ft/min persists for 2.5 seconds. Airborne speeds over 242 kt command retraction. A ground report always puts the gear down.
* Normal travel takes seven seconds. A missing height holds the last command at normal speeds. Selecting a flight or seeking in a replay starts in the pose appropriate to its current height and motion.

The E-Jets use the source FlightGear wheels and struts with additional wheel hardware. In `src/landing-gear.js`, the aircraft’s own UVs and vertex normals follow the hinged skins. Two coupled rotations seat the exposed main wheels in the original recesses. The aircraft reference height comes from the extended tyre contact plane. [Inspect the E170](http://127.0.0.1:5183/fleet.html?model=e170&gear=1&a=-46&e=-11&z=1.08).

The 40 other supplemental assemblies use family-specific wheel counts and pivots. The An-225 animates its existing wheels and doors. These reconstructed mechanisms estimate the travel of each part. A kit is loaded only with its matching aircraft. A missing or incompatible kit leaves the original airframe usable. Fixed gear and skids remain in place.

`src/exterior-lights.js` uses airframe-specific mounting points, daylight and viewing angle. On the CRJ900 the luminous surface follows the sloped reflector cover. This keeps the light attached during close inspection. Navigation lights, strobes, beacons and gear-related approach lights depend on the assemblies present.

### How the sound follows the camera

Five original 48 kHz mono effects from Sound cover intake, exhaust, airflow, propellers and rotors. `tools/engine-loops.py` prepares the loops. `src/engine-mix.js` chooses the propulsion family and emitter locations, using known inlet geometry or shaft pivots where available. `src/engine-audio.js` uses Web Audio to blend level, stereo position and filtering smoothly as the listener moves.

The flight hum holds a steady shaft pitch. Circling from the intake toward the exhaust changes the balance. Zooming closer changes proximity. A user gesture enables playback. Selecting a plane supplies that gesture, while a direct replay link may need **M**. Volume is shared with the library. Pausing or returning to the map fades the sound, and a hidden tab suspends it. Audio is a simulation of the propulsion family.

## Running and verifying 3DAir

### Local setup

Use the checked-in web assets, a hardware-accelerated WebGL 2 browser and an internet connection.
The locked toolchain needs Node 22.17 or newer in the 22.x line, or Node 24 or later, with built-in SQLite.

```sh
npm ci
npm run test:code
npm run assets:verify
npm run dev
```

Open the [test directory](http://127.0.0.1:5183/evaluation.html), [aircraft licenses](http://127.0.0.1:5183/license.html), [map](http://127.0.0.1:5183/), [aircraft library](http://127.0.0.1:5183/fleet.html) or [request catalog](http://127.0.0.1:5183/requests.html). The standard development port is 5183.
A fresh checkout requires no environment file.
Use `.env.example` as a template for overrides.

- **`GOOGLE_MAPS_API_KEY`** is optional and reaches the browser through `/api/config`.
  Restrict an existing key to the Map Tiles API and permitted HTTP referrers before enabling the layer.
  Review provider terms and billing first.
- **`ADSB_LOL_KEY`** is optional and server-only. Keep it out of browser-exposed variables. Use **`ADSB_LOL_PLAN=clearance`** with the corresponding key. The regional setup also runs anonymously.
- **`MODEL_REQUESTS_DB`** can direct the local SQLite catalog to a separate file for isolated testing. Keep local credentials, technical indexes, private source files and model weights outside `public/`.

Vite’s `dist/` output contains browser files. The full application also needs the API middleware. Use `npm run preview` to test the built version with that middleware after stopping the development server on the same port.

### Verification by change

```sh
FULL_TEXTURE_TEST=1 npm test
npm run build
```

These checks cover code and asset contracts.
Check appearance, sound, streaming and interaction in a real browser as well.
Phone emulation does not establish performance on mobile hardware.

| Area touched | What to check |
| --- | --- |
| Tracking or map entry | Use `tools/follow-qa.mjs` and `tools/air-entry-qa.mjs`. Check the same transponder, an uninterrupted descent, stale and ground states, and a clean return to the map. |
| Camera and studio | Use `tools/drag-test.mjs` and `tools/studio-qa.mjs`. Exercise all four held mouse drags and arrow keys. Inspect the underside, top, tail, engines and both paint states. |
| Exterior, paint or sound | Use `tools/gear-bay-qa.mjs`, `tools/operator-qa.mjs` and `tools/audio-qa.mjs`. Inspect intermediate poses, markings and light attachment. Listen from front and rear and verify pause and mute. |
| Scenery | Run `node tools/flight-render-qa.mjs newark open --verify`, `tools/overview-qa.mjs`, `tools/globe-only-qa.mjs` and `tools/tile-detail-qa.mjs`. Check attribution, an inset close and restore, a paused return and a moving approach. |
| Missing assets | Use `tools/requests-qa.mjs` and an isolated request database. Verify same-type recovery, visible substitution, one aggregate per deliberate selection and no entry for hover or replay. |

After renderer or decoder upgrades, check the [test directory](EVALUATION.md) in development and built preview.
Test night lighting, water, attribution, memory and restoration of the renderer state after a failed inset draw.
Keep photographic tests separate and report whether a restricted key was available.

For asset work, verify Blender MCP with `node tools/mcp.mjs blender get_scene_info '{}'` before a Blender build. If a required MCP connection fails, pause that step and ask the project owner to restore it before continuing. Follow `docs/BUILD.md` for the ordered rebuild commands, including the files that a rebuild replaces. `docs/COVERAGE.md` describes a sampled traffic audit. `docs/VERIFICATION.md` contains the test protocols and machine-specific measurements. The executable catalogs and the locked dependency versions are the source of truth when this snapshot changes.
