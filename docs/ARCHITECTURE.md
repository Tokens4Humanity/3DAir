# 3DAir architecture and design decisions

Select a flight on the satellite map and the camera descends to an exterior view of the aircraft. 3DAir updates **flight position**, **aircraft appearance** and **scenery** independently. If a paint kit is missing, tracking continues. If reports go stale, the aircraft holds its position while you orbit and inspect the scene.

This guide describes the local build on 1 January 2027. Paths are relative to `~/Projects/3Dair`. Flight links open on this Mac while the local server is running. See [local setup and verification](#running-and-verifying-3dair).

## From a click to a flight

Consider [Republic 5753 over Manhattan](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day). The recording makes the same instant repeatable. A live selection follows the same rendering path with new traffic reports arriving throughout the flight.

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
| `src/map.js` and `public/vendor/geowatch-satellite.js` | Combine Leaflet 1.9.4 navigation with the Geowatch satellite renderer and Esri World Imagery. The bundled renderer lets 3DAir run independently of the neighboring Geowatch project. |
| `src/flight-view.js` and `src/flight-display.js` | Keep approach, orbit, focus, exterior setup, viewport size and shareable display choices consistent across ground renderers. |
| `src/open/world.js` and `src/earth/` | Draw the survey imagery, terrain, reconstructed buildings and aircraft in a single Three.js context. |
| `src/world.js` and `src/aircraft.js` | CesiumJS 1.148.1 places scenery on Earth. Three.js 0.188.0 draws the selected exterior at close range. The split preserves geographic scale and fine mechanical detail. |
| `fleet.html` and `src/hangar.js` | The aircraft library uses the same exterior loader, materials and moving parts as Air mode. A finish can be examined under controlled light without using live traffic requests. |
| `requests.html` and `src/requests.js` | Show missing types, missing paint and loading failures, with counts and a CSV export. The catalog gives the next aircraft build a measurable priority. |
| `vite.config.js` and `server/traffic.mjs` | Vite serves five page entries and the local API in development and preview. It also copies Cesium’s script, workers, assets, widgets and supporting files under `/cesium/` so they remain version matched. |

The public deployment uses Workers Static Assets for pages, scripts, textures, detailed aircraft and Cesium’s runtime files. A Worker delivers the base models and gear GLBs from a release-specific prefix in a private R2 bucket. D1 holds aggregate model requests and indexed technical data. A code deployment never needs the private Blender workspace.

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

When terrain matters, `src/clearance.js` requests nine Cesium World Terrain samples along roughly 14 seconds of travel, bounded to 680–3,600 m. The viewer interpolates the ground beneath the plane. If needed, it raises the rendered airframe by its ground reference and limits the camera against the local ground estimate plus 12 m. The flight details retain the original readings and flag a limited 3D height. A terrain strip cannot resolve every building, bridge or bump in a textured city mesh.

On the runway, a ground report or a slow, level roll can use the photorealistic surface already in view. [Cesium3DTileset.getHeight](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTileset.html#getHeight) reads loaded meshes without requesting more tiles. The probe rejects differences over 3 m from terrain, limits retries during refinement and reuses a stable sample until the aircraft moves. When a report aligns with the strip at up to 60 kt and within 120 ft/min of level, a reading at wheel height relative to the runway can close a visual gap of up to 3 m. The reported track and altitude stay intact.

## The camera and both renderers

### Choosing the ground renderer

The 2D Geowatch map asks for the traffic interval without an ion token. On tablets and computers, the [Air entry point](../src/air-mode.js) imports the requested renderer when a flight starts. **Cesium ion (Full)** uses the existing CesiumJS and Three.js path. **Open Scenery (Optimized)** adapts [Tupizz’s contribution in #18](https://github.com/Tokens4Humanity/3DAir/pull/18) for the same flight lifecycle. It uses the aircraft’s WebGL 2 context for both views, with separate depth passes for the Earth and exterior.

The open renderer uses [survey imagery and reconstructed geometry](EARTH.md). A short Mapterhorn elevation strip supplies clearance where needed. Its credits reflect the sources visible in each view. Google 3D is exclusive to CesiumJS. The [display settings](../src/flight-display.js) normalize older Open Scenery links to open terrain before the viewer requests configuration. A saved Google preference from an earlier preview has no effect.

Switching engines holds the replay clock, keeps the live track, and transfers the target camera, focus, lighting, paint and globe radius. Browsers with [View Transitions](https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition) can hold the last frame and its attribution during the switch. The viewer disposes the old widget, worker, GPU contexts, observers and camera listeners before starting the new scene. **Map** or **Escape** cancels the switch and restores the previous choice. Switching resolution resizes the active renderer in place. The normal globe stays at 1×. A missing ion credential selects open terrain and shows a notice. Phones stay on the satellite map.

Both renderers share the [orbit controls and approach](../src/flight-view.js), [overhead controls and radius](../src/overhead-controls.js), [weather and lighting calculations](../src/flight-weather.js), [landmark placement](../src/landmarks.js) and [detail targets](../src/streaming.js). The renderer adapters translate these decisions into their own cameras and tile selection. The [measured results](VERIFICATION.md#flight-engine-comparison) show how that affects transfer and settling time.

### A single transition into Air mode

`src/main.js` starts following the aircraft during selection. The satellite view centers over about 1.75 seconds while `FlightWorld` prepares the scene. The map passes its visible ground footprint in metres to Cesium. The initial overhead camera fits that footprint, and `GroundView` in `src/streaming.js` checks coverage across the view. The readiness check allows at least three frames and has a roughly 7.3-second wait limit for that stage. Asset loading and finer detail can extend beyond that interval.

The map marker fades into the exterior, the camera turns along the shorter arc and the view descends to the aircraft over about 2.9 seconds. A slow frame advances the camera animation by at most 70 ms. The position clock continues to follow report time. This separation prevents a texture upload from skipping a large part of the descent.

Every asynchronous result belongs to a selection. Returning to the map or switching aircraft invalidates late work. The map pauses after the handoff. Going back restores the map and fades the sound. Reduced-motion and restored views use a shorter path. During development, `server/flight-refresh.mjs` protects an active flight from a reload on covered source edits. Reload deliberately when checking those changes.

### Align a metre-scale aircraft with a planet

Cesium renders Earth in Earth-centered coordinates. Three.js draws the selected aircraft on a transparent canvas around a local origin. With the unrotated aircraft pointing along **−Z**, positive X points right and positive Y points up. The local offset `(x, y, z)` maps to east, north and up as `(x, −z, y)`. Cesium transforms that offset at the aircraft’s longitude, latitude and ellipsoid height.

Both cameras share the target, offset, aspect ratio and field of view. The airframe uses heading and roll, with pitch estimated from motion. The lighting uses the same Sun direction. This keeps small parts such as a fan blade or light lens stable at close range. The two canvases have independent depth buffers, so a building in Cesium cannot hide part of the selected exterior automatically. For nearby aircraft, `src/nearby.js` passes a cropped image and depth into Cesium before atmospheric shading, allowing a ridge or cloud to obscure them.

### Image quality and the GPU

The renderer requests high-performance WebGL 2. Browser and OS policy determine which GPU serves it. Both engines use the same [pixel budget](../src/flight-display.js). Fit the viewport to 1920 × 1080 by default or 3840 × 2160 on request, reversing dimensions for portrait. Multiply both CSS dimensions by the smaller of the two ratios between target side and viewport side. The exterior and scenery stay aligned at every scale. The overlay text, 2D map and overhead target keep their own resolutions. A larger buffer cannot recover absent source detail. Reducing the buffer saves draw work without promising an equivalent reduction in network traffic.

Cesium applies FXAA edge filtering. Automatic multisampling uses a single sample for moving scenery at a render scale of at least 1.6 and four samples otherwise. The full-edge option keeps four. The exterior has its own antialiasing, filmic tone mapping, reflections and self-shadowing. This allocates work differently to a fast-moving ground view and the aircraft that stays in focus.

The current scene has no translucent Cesium models that need order-independent blending. It draws clouds, water and nearby traffic in a depth-aware post-process and handles the selected aircraft in Three.js. The widget disables [order-independent translucency](https://cesium.com/learn/cesiumjs/ref-doc/CesiumWidget.html) and [screen depth picking](https://cesium.com/learn/cesiumjs/ref-doc/Scene.html#useDepthPicking). Normal scene depth stays available. Inspect uses a Three.js ray and wheel contact uses loaded tile geometry. Revisit these settings if translucent models or geography picked with `scene.pickPosition` enter the scene.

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
An interrupted flight returns to the map.

### When a frame can rest

`src/render-demand.js` checks the exterior and Earth separately. Only a paused replay at the end of the camera approach can rest. The exterior responds to changes in simulation time, camera, lighting, paint, aircraft, rig and size. Photorealistic Earth also waits for pending downloads, decoding, the displayed inset and the final ground detail. Lighting, atmosphere, changing shadows, shoreline data, layer controls and the tile diagnostics can wake it.

During a settled pause, [Cesium explicit rendering](https://cesium.com/blog/2018/01/24/cesium-scene-rendering-performance/) checks for deferred work about four times a second. 3DAir still observes input every animation frame. A drag, zoom, seek or resume can draw on the next frame. The browser retains the last presentation, with no additional screenshot cache. A stale live report is still a live session. It keeps drawing, as do the terrain fallback and the globe-only diagnostic.

See [the landing study](LANDING.md) for what a separate spectator camera would need and [the measured results](VERIFICATION.md#flight-rendering-on-main) for the current renderer.

## Scenery, lighting and weather

CesiumJS selects and draws tiles in the browser. Cesium ion provides access to the configured datasets. The renderer requests detail as the view changes, so one flight can cross large regions without a local copy of the world.

**Photorealistic mode** streams Google Photorealistic 3D Tiles through Cesium ion. A tile contains a textured surface reconstructed from imagery. This gives city blocks, slopes and skylines geographic context. Near a runway, cars or thin objects can look fused to the pavement. If the finest available tile already contains that shape, extra memory and a sharper display preserve the same flaw.

**Terrain mode** combines Cesium World Terrain, Esri imagery and OpenStreetMap buildings through Cesium. Building geometry is enabled below 5,800 m of scene altitude. Separating elevation, imagery and buildings keeps the terrain usable where reconstructed surfaces are poor. The viewer can select this mode and the app also uses it if the photorealistic layer cannot initialize. The terrain probe used for clearance can run even when the visible surface is Google’s mesh.

| Visual layer | Data and interpretation |
| --- | --- |
| Sky and clouds | `src/weather.js` selects station observations within 45 km and up to 90 minutes old. Open-Meteo provides regional estimates and wind. `src/atmosphere.js` and `src/sky.glsl` render up to five cloud layers. Observed bases and coverage inform the scene. Cloud tops, shape and exact local placement are estimates. |
| Sun and night light | Position and UTC set the solar direction unless a day or night override is active. The NASA Black Marble 2016 radiance field supplies broad settlement light. Overture road geometry adds finer street patterns. Neither source measures current light levels. |
| Roads and water | `server/roads.mjs` reads PMTiles ranges and decodes vector features with `@mapbox/vector-tile` and `pbf`. Browser workers prepare local road, light and shoreline data. OpenStreetMap land masks help place water shading along coasts. |
| Geographic names and traffic | GeoNames and OurAirports supply optional labels. Live nearby reports can supply labels out to 24 km and up to three visible 3D aircraft within 16 km. This is a limited view of received traffic. Replays show the recorded subject alone. |

Provider credits remain visible with the scene. The two scenery modes, weather overlays, terrain checks and live traffic are separate inputs. A failure in one should be diagnosed against its own source.

## Streaming around the aircraft

### Decide what needs detail

3DAir asks Cesium to refine parts of a hierarchy of tiles. The useful question is how much a tile’s geometric error would show on screen. A lower **screen-space error** target asks for finer children. A large parent can give a continuous view while those children are still arriving.

Both cameras keep the existing ground visible until a complete set of higher-resolution tiles can replace it. `src/world.js` sets [Cesium’s level-of-detail skipping](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTileset.html#skipLevelOfDetail) to false throughout the flight. This keeps sky from showing through a partially updated surface during a zoom or turn. The tradeoff is that a sharper patch may wait for its neighbours, and completing a set can require additional downloads.

For a low, oblique approach, `src/streaming.js` briefly gives the nearby ground and sides more priority and relaxes detail toward the horizon. A large turn can trigger the same treatment. The settled main-view target varies from about 5.75 pixels low down to 7.5 at cruise. Recent views help avoid repeatedly treating a familiar direction as a new skyline.

Google supplies whole textured meshes and hierarchy metadata. The viewer can decide which level to request. It cannot remove a parked car or individual street detail from a mesh before download. In photorealistic mode the alternate terrain surface, alternate imagery and OSM building layer are hidden. The 2D satellite renderer is suspended after entry.

### Which view gets the next request

`src/visible-requests.js` defers new photorealistic tile requests briefly while the camera sweeps through a large turn. Cesium still selects, draws and processes resident tiles. The window starts at 48° of remaining camera motion and ends by 180 ms or when the angle falls to 18°. The final part of a return to a familiar view can defer edge requests until within 0.4° or 490 ms from the start. A continuous drag cannot restart that timer until the camera catches up.

The main camera retains priority while it has a request backlog. The visible inset refines more frequently when that backlog clears and decoding has room. On a fine-pointer device reporting at least 8 GB of memory and eight logical processors, a steady camera with queued work can temporarily use 60 Google tile requests in flight instead of 44. Data Saver, a reported slow connection, a frame longer than 52 ms or 96 tiles processing disable the increase. The [Cesium scheduler](https://cesium.com/learn/cesiumjs/ref-doc/RequestScheduler.html) allows six additional slots for other work during the call. Its normal limits return immediately afterwards, including after an error. This does not change traffic polling or request a new view.

### What the globe does

The circular globe is a live north-up second camera in the **same Cesium scene**. `src/overhead.js` draws it into an 896 × 896 offscreen surface for display in the circle. It sees the ground around the aircraft even when the main camera faces the horizon. Both views share loaded scenery. In terrain mode, `src/ground-pass.js` keeps the cameras’ selection histories separate while using the same terrain tree.

The main camera gets priority during a turn. The overhead view refreshes in batches and follows the aircraft between draws. Its center marker uses the selected exterior and paint, enlarged for legibility when available. The blue outline estimates the main camera’s footprint. Click a direction to look toward it or click the center for a north-up view.

The overhead view defaults to **1×**. Its ground radius grows with AGL from about **375 m to 43 km**. A link with `globeRadius=2` widens the radius to **750 m to 86 km** for that flight. The smaller default reduces the area competing for tile memory by about 75% on level terrain. Network use depends on the view, depth and terrain. In the optional 2× view, the outer region receives progressively less detail as altitude rises, with adjustments across 300–950 m and 1,800–5,300 m AGL. On short final, nearby features merit more samples. The radius is a camera footprint, never a promise that every tile within it is resident at full resolution.

### What stays in memory

`src/scenery-memory.js` uses device memory hints, logical processors, pointer type and recent turns to set Cesium’s tile budget. With a fine pointer, at least six logical processors and at least 32 GB reported memory, the default globe uses targets of 2,304 MiB at rest, 3,072 MiB during turns and 4,608 MiB during sustained orbit. At 2× these targets rise to 3,072 MiB and 3,840 MiB for rest and turns, with the same orbit target. These are adjustable targets with separate overflow. After recent turns, the extra budget holds for 45 seconds before tapering off. Actual memory use depends on the loaded scene.

Smaller devices use lower targets. On compact displays with a short side up to 540 CSS pixels and a turn budget up to 1,792 MiB, the optional 2× globe begins at 65% of its desktop sampling target. Its radius and the flight camera stay the same. The viewer also watches for repeated eviction and reloading.

Press **O** or close the globe to stop its extra rendering. **360°** restores it. The setting persists in the browser. The app uses the visible cameras and the active Cesium tile cache. It maintains no separate offline archive of Google tiles.

## Measuring reuse

A frame is redrawn whenever you orbit. A redraw alone tells you nothing about downloads. A previously loaded tile may still be available, a coarse parent may need a sharper child, or an evicted tile may have to load again. A moving aircraft can also bring different ground into view at the same camera angle. In a moving Newark test only 367 of 1,019 original tiles were visible on return, even though none had been evicted.

### Two checks you can repeat

1. **Isolate the globe.** Open the [Manhattan globe test](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe). Wait for **Ready** and **0 flight tiles**. Choose **Show flight view** and orbit while Google 3D streaming is paused. This reveals what the globe alone supplied. Choose **Load full detail** to see how much of the finished view used exact matches and where the starting image used coarser parents.
2. **Turn away and return.** Open the [paused Newark approach](http://127.0.0.1:5183/?replay=UAL441&t=348&bearing=0&elevation=8&pause=1&sun=day). After the view settles, press **T** for **Tile activity**. Choose **Turn 180°**, wait for refinement and select **Return**. Compare original tiles retained, original tiles reloaded and additional transfer. Pausing keeps the location fixed.

**Last turn** in **Layers → Flight data and credits → Rendering and signal** answers a narrower question. It counts newly visible tiles previously seen overhead. `src/overhead-metrics.js` and `src/tile-activity.js` track tile instances and loading events so a reloaded object is distinguishable from a retained one.

### Recorded results with the optional 2× globe

These Chrome measurements on a Mac used a 1,512 × 875 CSS viewport, a 3,780 × 2,187 drawing buffer and the daylight override. Initial transfer includes Google 3D meshes and hierarchy metadata until both views settle. The last column comes from **separate runs** that played 20 seconds from a settled view, then allowed pending refinement to finish. All transfers are decimal MB and exclude unrelated layers.

| Recorded view | Globe radius | Initial Google 3D | Added over 20 s |
| --- | ---: | ---: | ---: |
| Blue Ridge, DAL988 at 180 s | 86 km | 119.8 MB | 5.2 MB |
| Manhattan, RPA5753 at 132 s | 10.8 km | 268.6 MB | 104.5 MB |
| Newark, UAL441 at 348 s | 1.16 km | 258.5 MB | 80.7 MB |

**Altitude and scene density matter more than radius alone in these examples.** Over the Blue Ridge, all measured mesh bounds exceeded a kilometre in diameter. At Newark, roughly 128 m above ground, 4,071 of 5,351 loaded meshes had bounds below 100 m. Bounding diameter describes geographic extent. It does not measure the smallest feature visible in a texture.

The controlled [Newark globe test](http://127.0.0.1:5183/?replay=UAL441&t=348&bearing=0&elevation=8&pause=1&sun=day&tiles=globe&globeRadius=2) supplied **311 of 311** final tiles within 580 m and **619 of 1,325** across the full view. The paused reveal needed zero new Google tile requests. In a separate 180° return test, all **1,325** original tiles were retained with zero original reloads, yet other requests transferred **2.8 MB**. This is how a successful return can still show network activity.

Tile counts weigh large and small tiles equally. They cannot be read as a percentage of sharp screen pixels. Device limits, weather, network conditions and camera angle affect the outcome. The measurements and their protocols are recorded in `docs/VERIFICATION.md`.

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

Use the generated `public/` assets, a hardware-accelerated WebGL 2 browser and internet access for live data and Earth imagery. The checked environment uses Node.js 25.9.0 and Chrome on an Apple M4 Pro. For the locked dependencies, use Node 22.17 or newer in the 22.x line, or Node 24 or later, with built-in SQLite. Use `npm ci` for a clean install from `package-lock.json`. With dependencies already present, start with `npm run dev`.

```sh
cd ~/Projects/3Dair
npm ci
npm run test:code
npm run assets:verify
npm run dev
```

Open the [test directory](http://127.0.0.1:5183/evaluation.html), [aircraft licenses](http://127.0.0.1:5183/license.html), [map](http://127.0.0.1:5183/), [aircraft library](http://127.0.0.1:5183/fleet.html) or [request catalog](http://127.0.0.1:5183/requests.html). The port is fixed because the browser token is origin-restricted. A fresh checkout works without an environment file. Use `.env.example` as a template only for overrides. Keep existing settings.

- **`CESIUM_ION_TOKEN`** reaches the browser through `/api/config`. A personal value takes priority. If blank on the standard local URLs, Vite requests a separate shared token from `https://3dair.org/api/cesium-preview`. The token grants asset-read access to Google Photorealistic 3D Tiles, Cesium World Terrain and OSM Buildings. Set `CESIUM_PREVIEW=off` to skip this fallback. The production site has its own origin-restricted browser token.
- **`ADSB_LOL_KEY`** is optional and server-only. Keep it out of browser-exposed variables. Use **`ADSB_LOL_PLAN=clearance`** with the corresponding key. The regional setup also runs anonymously.
- **`MODEL_REQUESTS_DB`** can direct the local SQLite catalog to a separate file for isolated testing. Keep local credentials, technical indexes, private source files and model weights outside `public/`.

Vite’s `dist/` output contains browser files. The full application also needs the API middleware. Use `npm run preview` to test the built version with that middleware after stopping the development server on the same port.

### Verification by change

```sh
FULL_TEXTURE_TEST=1 npm test
npm run build
```

On December 30, 2026 main passed **150 tests** with full texture checks and completed the production build. These checks cover code and asset contracts. Browser review is still needed for appearance, sound, streaming and interactions. The recorded browser checks used Chrome on macOS, including phone-sized emulation. They do not establish results on physical phones, other browsers or other GPUs.

| Area touched | What to check |
| --- | --- |
| Tracking or map entry | Use `tools/follow-qa.mjs` and `tools/air-entry-qa.mjs`. Check the same transponder, an uninterrupted descent, stale and ground states, and a clean return to the map. |
| Camera and studio | Use `tools/drag-test.mjs` and `tools/studio-qa.mjs`. Exercise all four held mouse drags and arrow keys. Inspect the underside, top, tail, engines and both paint states. |
| Exterior, paint or sound | Use `tools/gear-bay-qa.mjs`, `tools/operator-qa.mjs` and `tools/audio-qa.mjs`. Inspect intermediate poses, markings and light attachment. Listen from front and rear and verify pause and mute. |
| Streaming and Cesium | Use `node tools/flight-render-qa.mjs newark current --verify`, `tools/overview-qa.mjs`, `tools/globe-only-qa.mjs` and `tools/tile-detail-qa.mjs`. Check both scenery modes, credits, a hidden and restored globe, a paused return and a moving approach. |
| Missing assets | Use `tools/requests-qa.mjs` and an isolated request database. Verify same-type recovery, visible substitution, one aggregate per deliberate selection and no entry for hover or replay. |

The overhead pass depends on Cesium 1.148.1 traversal state, tile selection, framebuffer helpers and environment-lighting commands. Temporary settings must be restored even after a failed draw. A Cesium upgrade needs a visual and network check in both development and built preview, including night lighting, water and attribution.

For asset work, verify Blender MCP with `node tools/mcp.mjs blender get_scene_info '{}'` before a Blender build. If a required MCP connection fails, pause that step and ask the project owner to restore it before continuing. Follow `docs/BUILD.md` for the ordered rebuild commands, including the files that a rebuild replaces. `docs/COVERAGE.md` describes a sampled traffic audit. `docs/VERIFICATION.md` contains the test protocols and machine-specific measurements. The executable catalogs and the locked dependency versions are the source of truth when this snapshot changes.
