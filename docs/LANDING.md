# From flight to street level

**Keep the aircraft on its reported path. Give the camera a separate destination.** That is the most useful idea from [Nortonbreads’ map](https://nortonbreads.com/map). For 3DAir, the first useful destination would be a spectator position beside a runway. A small, accurately placed airport model would address the soft pavement, distorted cars and fused buildings users see from that height.

3DAir’s main branch still uses CesiumJS for Earth and Three.js for the aircraft. It has a live overhead view at 1× and a terrain fallback. The flight renderer improvements are [implemented and measured](VERIFICATION.md#flight-rendering-on-main). The ground experiences below are design options. The layered experiment remains on `feature/layered-earth`.

## What “Land here” changes

On December 30, 2026 I opened the public map in two fresh Chrome sessions, zoomed into Lower Manhattan, clicked **Land here**, walked and turned. In the second session I switched to third person with **V** and took off with **T**. The map stayed at `/map`. The same WebGL 2 context on `avail-ground` drew the city, descent, walk and ascent. The walking module arrived before I clicked. Other assets continued arriving during the transition.

There is a real handoff. The globe camera becomes a standing camera, and the world gains a small area in which walls, roofs, roads, water and moving objects affect movement. The renderer keeps drawing the geographic scene. The street is navigable geometry with simulated activity. A pedestrian or parked car in this view is no evidence of what is there today.

| Stage | What the public client does | Why it matters |
| --- | --- | --- |
| Approach | The [map controller](https://nortonbreads.com/assets/World-CUWxGkGv.js) loads walking code early. The button requires a ground renderer, a free map camera and a zoom parameter of at least 2^17.6. It checks every 220 ms for a stable, idle center. | The zoom threshold belongs to this particular map. A flight should use height above ground and runway alignment. |
| Prepare | The [local world](https://nortonbreads.com/assets/here-Cu0vIJcW.js) measures distances in metres around a geographic anchor. It asks for vector features roughly 240 m to each side, indexes walls in 16 m cells, reuses a nearby anchor within 70 m and refreshes the window after about 108 m of travel. | Only a small neighborhood needs collision geometry. The visible city extends much farther. |
| Choose a destination | The [walking controller](https://nortonbreads.com/assets/Walk--T3dj6T3.js) can move a blocked landing point, turn toward an opening and try up to five horizontal approach curves. It tests the remaining path in segments for walls. | A cinematic descent needs both a clear path and a valid endpoint. One capture still passed very close to a façade. |
| Descend | The [camera](https://nortonbreads.com/assets/camera-BIyO8PFD.js) interpolates geographic direction on a sphere, takes the short heading change and blends height and focal length logarithmically. The horizontal approach can advance faster than the descent. Nominal duration varies from 1.25 to 3.6 seconds with distance. | The viewer can clear a rooftop before descending to eye level. |
| Wait for detail | When local geometry remains unknown at 72% of animation progress, the controller advances at 22% of its normal rate. A central tile can release the check early. The local loader also proceeds when requests settle or a five-second timeout wins. | The camera buys time while staying in motion. The timeout can leave incomplete surroundings. It does not certify clearance. |
| Walk and leave | The standing pose follows the local ground or deck. It sets a far-range parameter of about 900 m. The same renderer supplies nearby objects. **T** returns to the map from the current location. **Esc** releases the pointer. | The controls and useful viewing distances change with the task. |

### What actually becomes more detailed

A third visit used the map’s **Newark Liberty International Airport** search result. From the air I could follow the terminal footprint and concourses. On the way down, the same WebGL 2 surface drew arched windows and storefronts labeled for flowers, wine and baked goods. At eye level I saw grass blades and stones. This is convincing local detail, but a shop label or the apparent surface in front of a gate cannot be taken as an accurate survey of the terminal.

The public [ground renderer](https://nortonbreads.com/assets/AvailabilityMap-BDHzNUuB.js) measures the camera’s height above the surface. Its façade pass (`frontsNow`) has a 150 m ceiling and asks a worker for a small neighborhood. It can renew that request after moving 9 m. The plant pass (`waveBlades`) requires suitable unpaved ground and a camera no more than 16 m above it. A finer moving-grass pass has a 5 m ceiling. These are eligibility checks, so other conditions can still disable a pass. The camera handoff and the increase in ground detail are separate. A person standing on grass, a camera over a runway and a distant aircraft should each pay for different effects.

For 3DAir the equivalent trigger for pavement paint, seams, fixtures and grass would be **distance from the camera to the visible surface** and projected size. A spectator can stand by the runway while the aircraft is still thousands of feet above it. Keep using the aircraft’s height for gear and flap animation.

These observations combine browser traces and the public modules linked above. Asset names describe the inspected build and may change. The [site’s sources](https://nortonbreads.com/sources) describe its data. We did not import its renderer, code or map assets.

## Which optimizations fit 3DAir

* **Draw only what changed.** In a 1.85-second stationary trace the reference [renderer](https://nortonbreads.com/assets/AvailabilityMap-BDHzNUuB.js) checked for changes 112 times and called its ground painting routine zero times. Street activity kept updating. In 3DAir a paused replay can retain its exterior while scenery finishes. When both visible cameras are ready, the ground can rest too. Live flight, moving replays and camera changes continue drawing.
* **Spend the next requests on views that will last.** The reference discards obsolete work and uses spare capacity for side views near the ground. Our [visible request policy](../src/visible-requests.js) briefly defers new work mid-turn, keeps resident tiles on screen and gives the flight camera priority. The actual overhead camera gets spare capacity. We use visible views and Cesium’s active cache in line with [Google’s tile policies](https://developers.google.com/maps/documentation/tile/policies).
* **Keep the ground sharp.** At the same 1,540 × 912 viewport I measured a ground buffer of 1,540 × 912 above the city and 1,294 × 766 on foot. Resolution scaling can save work, but it works against our goal in the air. We retained the existing UHD setting, edge filtering and detail targets. Our additional memory savings come from render targets the app does not use.

## Three routes for the next prototype

### 1. A runway spectator using the existing scene

Start with [United 441 at Newark](http://127.0.0.1:5183/?replay=UAL441&t=348&bearing=0&elevation=8&pause=1&sun=day). Keep the chase camera available. Offer a deliberate **Watch from ground** action only when the runway, elevation, aircraft identity and a usable spectator position are known. Check the actual ground near the camera using [loaded tile heights](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTileset.html#getHeight) and the existing terrain probe.

Place the spectator in a runway-centered [east, north, up frame](https://cesium.com/learn/cesiumjs/ref-doc/Transforms.html#eastNorthUpToFixedFrame). Reconcile runway mean-sea-level elevation with ellipsoid height using the existing geoid correction. Keep camera position independent from the tracked aircraft. Match the field of view, sun, time and horizon on both canvases. Use a short eased approach. Slow only the camera near the end while the visible destination refines. If the surface or sightline is still doubtful, keep following the aircraft from above. Resume following its **current** position on exit, a go-around or a selection change.

This is the smallest way to test continuity. It cannot repair the shape of the scanned surface. The two canvases have independent depth, so place a spectator where nothing can cross between camera and aircraft until occlusion is solved.

### 2. A detailed airport inside that same world

**Recommended for improving the ground itself.** Pilot one runway and apron at Newark. Use an independently sourced, appropriately licensed exterior model with surveyed elevations, pavement, markings, lights and a limited terminal frontage. Use [georeferenced glTF](https://cesium.com/learn/cesiumjs/ref-doc/Model.html) for the airfield and small collision meshes for ground queries. Reuse repeated fixtures with [instancing](https://threejs.org/docs/pages/InstancedMesh.html) where Three.js draws them. Keep aircraft interiors out of scope.

Give each surface a single owner. Use a compatible base for the airport, with [polygon clipping](https://cesium.com/learn/cesiumjs/ref-doc/ClippingPolygonCollection.html) only where the data provider and renderer support it. Never stack two almost coincident runways. Verify alignment at both thresholds and along the apron. A shared depth pass or an aircraft proxy in the Earth scene is needed for buildings to occlude the aircraft correctly. If a detailed airport cannot be loaded, keep the current world and camera usable.

#### Available data for a Newark pilot

Our [runway matcher](../server/runways.mjs) already reads the 4R/22L endpoints, elevations and 150 ft width from the [local index](../server/runways.json). That is enough to place a test camera and measure alignment. It cannot describe taxiway edges, pavement condition or the entire runway slope.

On December 30, 2026 I checked both ends and the midpoint against [The National Map catalog](https://www.usgs.gov/faqs/there-api-accessing-national-map-data). The USGS project `NJ_NE6County_B23` lists the following candidates in the [elevation](https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Digital%20Elevation%20Model%20%28DEM%29%201%20meter&bbox=-74.184,40.671,-74.151,40.707&max=200&outputFormat=JSON) and [point cloud](https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Lidar%20Point%20Cloud%20%28LPC%29&bbox=-74.184,40.671,-74.151,40.707&max=200&outputFormat=JSON) results. These are bounding-box checks for a visualization study. They do not establish point density, actual usable coverage or current construction at the site.

| Part of the strip | 1 m elevation grid | Lidar point cloud |
| --- | --- | --- |
| 4R end | [x56y451](https://www.sciencebase.gov/catalog/item/6aac9d941ba49b6a17badf2a) | [J7B11](https://www.sciencebase.gov/catalog/item/6aab3c911ba49b8ae256f3dd) |
| Midpoint | [x57y451](https://www.sciencebase.gov/catalog/item/6aac9d8f1ba49b6a17badf12) | [J7B7](https://www.sciencebase.gov/catalog/item/6aab3c031ba49b8ae256f0bb) |
| 22L end | [x57y451](https://www.sciencebase.gov/catalog/item/6aac9d8f1ba49b6a17badf12) | [J7B4](https://www.sciencebase.gov/catalog/item/6aab3bc61ba49b8ae256ef45) |

Use [LidarExplorer](https://www.usgs.gov/tools/lidarexplorer) to inspect gaps, acquisition date, coordinate system, units, vertical reference and classifications before modeling. Compare the projected ground elevations along the centerline against the two known endpoints. Inspect returns above ground for obstacles and buildings. Build simplified collision geometry separately from visible details. The two grids alone total about 744 MB in the catalog. Process them offline and ship only a compact airport asset. No USGS data streams in the current app.

### 3. A separate local scene for walking

For a walk around the parked aircraft, a bounded Three.js airport scene can own the ground, aircraft, props and collisions in one depth buffer. Keep a geographic anchor and one clock. Match camera pose, focal length, exposure and sky before handing over. Release unneeded resources after the transition. This gives more control over contact shadows and occlusion at the cost of a difficult seam, a temporary memory peak and airport-by-airport content.

If the goal becomes looking at real street photography, a separate [Street View panorama](https://developers.google.com/maps/documentation/javascript/streetview) at covered locations is another product choice. It cannot provide continuous arbitrary motion around a moving aircraft. A native [Cesium for Unreal](https://cesium.com/learn/unreal/unreal-placing-objects/) build is worth evaluating only if a separate install becomes acceptable. It still needs accurate airfield content.

## How to decide

Compare the existing flight and the spectator prototype on the same recorded approach. Capture the full descent, touchdown, a 180° turn, exit, a missed approach and a slow or unavailable ground source. Repeat at a high-elevation airport to catch height-datum mistakes. Log time to a usable destination, the worst 5% of frame intervals, bytes transferred and peak resident memory. Look for an uninterrupted horizon, no jump in the aircraft track, no blank frames, no runway overlap and correct wheel contact. A faster camera transition and better source geometry solve separate problems.
