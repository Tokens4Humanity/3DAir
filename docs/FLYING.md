# Flying in 3DAir

Open [3DAir](https://3dair.org/) or follow the [local setup guide](../README.md#run-locally). A fresh checkout includes all web aircraft and uses shared Cesium preview access on the standard local URLs.

For the complete set of test URLs, shareable parameters and same-origin API endpoints, see [Flight tests](EVALUATION.md). Open the [interactive directory](http://127.0.0.1:5183/evaluation.html) from Map options.

## Choose a flight view

On a tablet or computer, use the two pickers on the map or open **Layers** during a flight. You can search each list, use the arrow keys and press Enter. Escape closes a picker.

| Choice | What you see |
| --- | --- |
| **Cesium ion (Full)** | The default. CesiumJS streams Google Photorealistic 3D Tiles through Cesium ion. To compare conventional terrain, select **Terrain + buildings** in Layers. |
| **Open Scenery (Optimized)** | A single Three.js renderer draws the ground and aircraft. It uses [open elevation, imagery and building data](EARTH.md). Building heights and roofs can be approximate. No ion token is required. |

**1080p** is the default for both engines. **4K** draws up to four times as many pixels. At 16:9 these are 1920 × 1080 and 3840 × 2160. Other windows preserve their shape inside those bounds. The choice leaves the satellite map, text and Aircraft Lab unchanged. The source limits how sharp an airport or city can look.

The browser remembers your selections on this device. A shared Air link specifies its own settings. Changing engines briefly reloads the scene and keeps the selected aircraft and camera. A replay holds its clock during the switch. Live positions continue updating. For a direct comparison, use [the four Manhattan views](EVALUATION.md#compare-flight-engines).

## On a phone

Tap an aircraft or search for a flight to follow it on the satellite map. Drag the map to look around. Tap the arrow under the zoom buttons to center the aircraft again. **Map** returns to the previous region and zoom.

Open **Recorded flights** in map options or follow a shared replay link. Play, pause and drag the timeline to move through a recording. The trail stops at the current position. **Aircraft Lab** in the footer opens the selected exterior in 3D when available.

The world around the aircraft streams in 3D on tablets and computers. Phones skip that download, including when a link specifies a 3D camera or globe test. The browser identifies the device when the page loads. A phone requesting a desktop site can appear to be a computer.

## Replay the New York view

[Open the view from the README](https://3dair.org/?replay=RPA5753&t=179&pause=1&sun=day&bearing=-42&elevation=14&zoom=0.735&focus=0,-1.6,1.3&power=1) or [replay it locally](http://127.0.0.1:5183/?replay=RPA5753&t=179&pause=1&sun=day&bearing=-42&elevation=14&zoom=0.735&focus=0,-1.6,1.3&power=1). The replay pauses at 2:59 as Republic Airways flight RPA5753 flies along the Hudson River. The Embraer 170 wears Delta Connection colors. Central Park is on the left and Lower Manhattan is in the distance.

Press **H** to hide the controls, keeping the map credits visible. The screenshot uses daylight and a 2:1 window. Press **H** again to show the controls and choose **Play** to follow the approach.

## Try a recorded flight

These links run in your browser while the local server is open. The eight recordings use positions sampled on December 26–27, 2026. Replays use saved weather data and a single aircraft. Map tiles still stream over the internet.

| Flight | View |
| --- | --- |
| [Delta 988](http://127.0.0.1:5183/?replay=DAL988&t=180&sun=day) | A320 over the Blue Ridge Mountains in daylight. Look closely at the [engine inlet](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&bearing=-23&elevation=-5&zoom=0.41&focus=-5.736,-2.567,-7.502&power=4.8) and [cockpit windows](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&bearing=-51&elevation=8&zoom=0.60&focus=-1.05,-0.5,-16.46&power=6.2). |
| [Delta 2702](http://127.0.0.1:5183/?replay=DAL2702&t=247&sun=night) | A321neo on the JFK approach with night lighting selected. |
| [United 1558](http://127.0.0.1:5183/?replay=UAL1558&t=63) | 777-300ER climbing through a cloud deck near San Francisco. |
| [British Airways 6RB](http://127.0.0.1:5183/?replay=BAW6RB&t=348) | A350-1000 approaching Philadelphia over the Delaware River. |
| [Delta 1226](http://127.0.0.1:5183/?replay=DAL1226&t=453) | 717-200 flying low over Atlanta. |
| [Delta 1420](http://127.0.0.1:5183/?replay=DAL1420&t=86&names=1) | A321neo over Colorado, with geographic names and distances. |
| [Republic 5753](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day) | Embraer 170 in Delta Connection paint above the Hudson River. [Watch the gear extend on approach](http://127.0.0.1:5183/?replay=RPA5753&t=350&sun=day&pause=1&bearing=-52&elevation=-9&zoom=.89&weather=off) by pressing **Play**. |
| [United 441](http://127.0.0.1:5183/?replay=UAL441&t=348&bearing=0&elevation=8) | Boeing 767 approaching Newark. [Last airborne report](http://127.0.0.1:5183/?replay=UAL441&t=394.7&pause=1&bearing=0&elevation=9) |

## Flight and sound

Try the [daylight approach to JFK](http://127.0.0.1:5183/?replay=DAL2702&t=170&sun=day). For a replay opened by link, click the speaker or press **M** once to enable audio. Selecting a plane on the map enables audio on that gesture. **M** toggles the sound. Set the volume in Layers or in the library’s fine controls. The preference is shared.

Orbit from the intake to the exhaust, then zoom towards one engine. The tone, stereo position and loudness change gradually. Shaft pitch stays steady in flight. The sound fades out on pause and on the map. A hidden tab suspends audio. The effects are simulated, and the aircraft position reports contain no engine telemetry.

Near cities, the camera prioritizes streets nearby as the view opens and after large turns. The [Newark approach](http://127.0.0.1:5183/?replay=UAL441&t=348&bearing=0&elevation=8&sun=day) shows the effect at low altitude. Fine building detail can continue arriving after the plane is in view. See [city streaming measurements](VERIFICATION.md#city-streaming).

## Camera controls

* Hold the left mouse button to orbit. Right increases the angle. Left decreases it. Drag up to see the belly and down to see the top. The arrow keys follow the same directions.
* Press **O** to toggle the overhead view. After **×**, click **360°** to bring it back. The choice is saved on this browser. Use the diagonal arrows to enlarge or shrink the circle. **Esc** shrinks it.
* The live overhead globe defaults to **1×**, with a ground radius of about 375 m to 43 km depending on height. The main view’s resolution and the live traffic search radius stay the same. Add `&globeRadius=2` to a flight link to double the radius for that view. Compare [Manhattan at 1×](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe) and [Manhattan at 2×](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe&globeRadius=2). See [what each camera loads](VERIFICATION.md#streaming-by-altitude).
* Air mode estimates landing gear from height above the local surface, speed and climb rate. On approach it starts down at 2,000 ft AGL and retracts on a sustained climb above 300 ft or by 2,300 ft. The aircraft library keeps manual control. [Inspect the E170](http://127.0.0.1:5183/fleet.html?model=e170&gear=1&a=-46&e=-11&z=1.08) and press **G** to reverse the motion.
* Click the plane in the circle for a north-up view from above. Click elsewhere on the circle to look that way. The blue outline estimates which ground is visible in the main view. The center marker uses the selected exterior and paint, enlarged for legibility.
* The second camera looks straight down on the same scenery in both modes. Hiding it stops the extra rendering and can save bandwidth. After a turn, open **Layers → Flight data and credits → Rendering and signal**. **Last turn** shows how many newly visible tiles had already appeared overhead. Buildings farther away can still take time to sharpen.
* With **Google 3D**, press **T** or open **Layers → Tile activity**. Once the scene settles, choose **Turn 180°**, wait for the other side and select **Return**. The panel separates original tiles still in memory from those loaded again. Pause a replay to compare the same point in space.
* Choose **Globe test** for a fresh scene, or open [Manhattan](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe) or [Newark](http://127.0.0.1:5183/?replay=UAL441&t=348&bearing=0&elevation=8&pause=1&sun=day&tiles=globe). Wait for **Ready** with **0 flight tiles**, then select **Show flight view**. In a paused replay, turn freely to inspect the ground supplied by the globe. **Load full detail** resumes streaming and compares exact tiles with areas that started at a coarser level. Live flights keep moving and start refining on reveal. See [measurements and limitations](VERIFICATION.md#what-doubling-the-radius-changes).
* Hover over a part and scroll in. Regular flight zoom reaches 32× relative to the starting framing. The lens continues to magnify after the camera reaches a safe distance from the aircraft.
* For a locked close-up, open the camera menu, choose **Inspect exterior** and click a surface. Scroll or pinch to change the lens up to 96×. Hold Shift and drag to pan. Double-click to reset in flight.
* Use the layers menu to change the sun, scenery, weather, labels and paint. **H** hides the controls. Provider credits stay visible. Pause a replay before copying the view link to return to the same moment.
* **Terrain edges → Auto** uses post-process smoothing for the scenery when flying at high render scale. Native scale and paused replays also use 4× multisampling. Choose **Always 4×** to keep both while moving. This setting leaves the aircraft and render dimensions alone. **Water reflections** softens abrupt changes in ocean and estuary color. Turn it off to see the underlying imagery.
* For a local performance snapshot, open **Layers → Flight data and credits → Rendering and signal**. The frame rate is from the last measured second. Tile requests can continue while you turn. Compare the age of the position on arrival with the response time to see whether a fast request returned an old fix. The browser may withhold the device name. The diagnostic panel sends nothing to a server.

Air mode uses WebGL 2 for the earth and the aircraft. Both request high-performance graphics. The browser chooses the device. See the [4K WebGL 2 and WebGPU measurements](VERIFICATION.md#graphics-api) for the aircraft comparison and the [city turn tests](VERIFICATION.md#turning-over-cities) for the effect of the overhead camera.

## Aircraft library

[![A Delta Airbus A220-100 with its landing gear extended in Aircraft Lab](exterior.png)](http://127.0.0.1:5183/fleet.html?model=a221-delta&gear=1)

The map footer opens **Aircraft Lab** and the [License page](http://127.0.0.1:5183/license.html). In the Lab, select **Info** or **Download** to see a link to the current aircraft’s terms. **Download** opens an explanation of how to [request private Blender files](../CONTRIBUTING.md#request-the-aircraft-library). It never transfers private files from the browser. The browser uses the same exteriors and paint as Air mode.

Open the [Delta A220-100](http://127.0.0.1:5183/fleet.html?model=a221-delta) or a [night view with lights on](http://127.0.0.1:5183/fleet.html?model=a221-delta&dark=1&gear=1&flaps=1&spin=.62). Choose the aircraft and paint from the top menus. Double-click a detail to center it. **Home** resets the camera.

| Key | Action |
| --- | --- |
| D | Change between light and dark. In the dark, watch the wing lights, strobes and beacon. Deploy the gear for approach lighting on equipped aircraft. |
| E | Start or stop the fans, propellers or rotors. The motion uses inspection speed so you can follow the blades. |
| V | Extend or retract the flaps. Use the sliders button to select a flap setting. |
| G | Cycle the landing gear. Press again to reverse the motion at any point. |
| P | Switch between the selected livery and the base finish. |
| M | Enable or mute audio. Engines must be turning to hear them in the library. |

Use **Fine controls** beside Gear to adjust each part independently, hold a door or leg halfway through its travel and focus the camera on a mechanism. Copy the view link to save the pose, finish, lighting and camera. A disabled control indicates that the selected model lacks a separate movable assembly. Some older finishes use simpler geometry. The information button describes the limitations of each exterior.

## What the view represents

The current library covers 121 ICAO type codes, with 1,036 selectable combinations of base finishes, alternate exteriors, airline paint and 3DAir liveries. Detail varies. These are open models and measured reconstructions. Manufacturer documents and planning drawings are dimensional references. Individual engines, wing tips, hardware, registrations and historic paint can differ from the actual aircraft.

Model selection uses aircraft type, available registration checks, then documented operator and branding information. If the exact model is unavailable, the flight card names the replacement and keeps the original aircraft information. Family matches take priority, then class, propulsion and dimensions. With very little data, size and speed can only suggest a rough stand-in. Stock markings on a substitute are illustrative. Objects with no suitable match can be shown using the map options.

When the operator’s paint is missing, 79 aircraft types can use the illustrated [3DAir livery](http://127.0.0.1:5183/fleet.html?model=hd-e75l-3dair&reg=N761YX). The browser paints the same exterior and keeps the selected flight’s registration on supported exact matches. The card identifies the finish, and the missing operator scheme still appears in the [request catalog](http://127.0.0.1:5183/requests.html). Existing stock artwork stays on other aircraft. Toggle **3DAir livery** under Layers or press **P** in the library to see the original finish.

Open [United’s Boeing 767-400ER](http://127.0.0.1:5183/fleet.html?model=b764%2FUAL&reg=N76065&a=-46&e=14&z=1.08) to inspect the adapted airline paint. The browser applies N76065 to both sides, or uses the registration on the selected flight. Press **P** to see the base finish and **D** for a night view. A new kit links back from the [paint request history](http://127.0.0.1:5183/requests.html) without deleting earlier selections.

On [JetBlue A320 N708JB](http://127.0.0.1:5183/fleet.html?model=a320-jbu-rb&reg=N708JB&a=64&e=9&z=1.12) the two overwing exits and blue nacelles follow the A320 layout. The blue waves on the tail are an approximation. All three JetBlue A320 kits use the selected US registration and leave the number blank when it is unavailable.

On supported Delta Connection E170, E175 and CRJ900 finishes the operating airline appears beside the forward left door when known. Open [Republic 5753](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day) and choose **Camera views → View in library** to inspect the operator line and registration. An unassigned finish leaves the operator line blank.

The card shows estimated altitude above mean sea level (MSL) when a geometric height and geoid offset are available. Flight details keep the original GPS and pressure readings. Successive reports provide a turn estimate when the receiver omits it. The model limits how quickly its nose and wings can turn. As a report ages the bank eases out. Estimates between reports stop after at most 35 seconds. Near touchdown, 3DAir blends into interpolation, typically about one short report interval behind. A confirmed surface report is required for **On ground**. If the signal drops, the last speed and heading can remain visible during a position hold. The viewer tries to find the same transponder again. **Callsign match** shows plausible airports from historical data. Those airports never steer the plane. This is for visualization only. Never use it for navigation or traffic separation.

## Find gaps in the fleet

Open [Missing models](http://127.0.0.1:5183/requests.html) from map options or the aircraft picker. The list ranks requests by selections, shows the most recent replacement and links to its library entry. Paint gaps and file failures have separate views. **Export CSV** saves the visible results.

Try [a B350 request](http://127.0.0.1:5183/fleet.html?type=B350) to see the BE20 substitute. Search for `LJ45` in the aircraft picker and select the proposed Citation CJ3 to record a request. The label follows the aircraft from the flight card to **Camera views → View in library** and through saved library links. If a local file fails, the loader tries other exteriors of the same type before related aircraft.

The Node server aggregates selections across local browsers in `.local/model-requests.sqlite`. It keeps aircraft type, replacement type, issue, airline code for paint gaps, count, and first and last UTC dates. No flight numbers, registrations, positions or user identifiers are recorded in this database. Map hovers, nearby traffic, replays, library search text and opening a saved library link do not contribute. The historical [coverage samples](COVERAGE.md) are separate.

## Validation

```sh
FULL_TEXTURE_TEST=1 npm test
npm run build
npm run preview
```

Stop the local dev server before using preview on the same address. Both modes use the Node middleware for aircraft, weather, roads and the local token. The production files alone need that API. With the dev server running, `bash tools/interactions.sh` exercises both camera views, keyboard input, zoom, panning, replay, search and touch-sized layouts in Chrome. Browser tests consume map-provider requests.

During local development, edits to imported JavaScript and JSON in `src/` leave an active Air view running. Refresh the tab to pick up those edits when convenient. Map and library tabs still refresh automatically. A server restart or a change to the HTML can still reload the page.

See [data and model provenance](SOURCES.md) for limitations, [the build notes](BUILD.md) for asset generation, and [validation results](VERIFICATION.md) for measured coverage and performance.
