# Flight tests and shareable links

Open **[Flight tests online](https://3dair.org/evaluation)** or **[locally](http://127.0.0.1:5183/evaluation.html)** from **Map options** to search and copy a link. The directory uses the host you opened. The links below use your own machine after [local setup](../README.md#run-locally). To run a case on the public site, keep its path and query and replace the origin with `https://3dair.org`.

| Page | What you need |
| --- | --- |
| [`/evaluation.html`](http://127.0.0.1:5183/evaluation.html) | Public code only. The directory makes no scenery or flight calls until a view opens. Share a section using `#render`, `#globe`, `#turn`, `#replay`, `#layers`, `#lab` or `#live`. |
| [`/`](http://127.0.0.1:5183/) | The satellite map uses the local API and internet access. Anonymous traffic works without a key. |
| `/?replay=…` or `/?flight=…` | [Phones](FLYING.md#on-a-phone) follow the aircraft on the satellite map, including for globe tests. Use a tablet or computer with WebGL 2 for Air mode. Production and local previews use separate read-only Cesium browser tokens. Recorded flights do not need a live ADS-B key. |
| [`/fleet.html`](http://127.0.0.1:5183/fleet.html) | Aircraft Lab uses the full fleet included on GitHub. No Blender session, private login or Cesium key is needed. |
| [`/license.html`](http://127.0.0.1:5183/license.html) | Look up a model and its artwork. Use [`?model=a320%2FDAL`](http://127.0.0.1:5183/license.html?model=a320%2FDAL) for an exact configuration, `?q=United` to search or `?filter=brand` for project marks. Filters include `v2`, `v3`, `photo`, `brand`, `editable` and `review`. |
| [`/requests.html`](http://127.0.0.1:5183/requests.html) | Local model and paint gap history, including CSV export. A fresh checkout starts empty. |

[Route parameters](#route-parameters) · [API routes](#api-routes) · [Globe caching](../AGENTS.md#globe-caching) · [Test protocol](PERFORMANCE.md) · [Measurements](VERIFICATION.md) · [Hardware reports](https://github.com/Tokens4Humanity/3DAir/issues/2)

## Ready to open

<!-- flight tests -->

### Rendering performance

Start with Newark. Use the same display resolution on each run. Wait for detail to settle, turn 180°, then return. These links pause the replay in daylight with weather off.

| Scene | Open locally | What to check |
| --- | --- | --- |
| Newark · UAL441 | [348 s](http://127.0.0.1:5183/?replay=UAL441&t=348&elevation=8&bearing=0&sun=day&weather=off&pause=1&tiles=1) · [356 s](http://127.0.0.1:5183/?replay=UAL441&t=356&elevation=8&bearing=0&sun=day&weather=off&pause=1&tiles=1) | Time the first sharp runway and the settled view separately. |
| Manhattan · RPA5753 | [132 s](http://127.0.0.1:5183/?replay=RPA5753&t=132&elevation=8&bearing=-52&sun=day&weather=off&pause=1&tiles=1) | Compare the skyline and the nearest buildings after a turn. |
| Colorado · DAL1420 | [86 s](http://127.0.0.1:5183/?replay=DAL1420&t=86&elevation=19&bearing=-48&sun=day&weather=off&pause=1&tiles=1) | Look for seams when zooming toward a wing. |

### Globe only

Wait for Ready and 0 flight tiles. Choose Show flight view, turn while paused, then choose Load full detail. Compare exact coverage with coarser ground. The default radius is 1×.

| Scene | Open locally | What to check |
| --- | --- | --- |
| Manhattan · RPA5753 | [1×](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&bearing=-52&elevation=8&tiles=globe) · [2×](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&bearing=-52&elevation=8&tiles=globe&globeRadius=2) | Look across the Hudson toward the city. |
| Newark · UAL441 | [1×](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&bearing=0&elevation=8&tiles=globe) · [2×](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&bearing=0&elevation=8&tiles=globe&globeRadius=2) | Check the runway and terminal at low altitude. |
| San Francisco · UAL1558 | [1×](http://127.0.0.1:5183/?replay=UAL1558&t=73&pause=1&sun=day&bearing=-52&elevation=8&tiles=globe) · [2×](http://127.0.0.1:5183/?replay=UAL1558&t=73&pause=1&sun=day&bearing=-52&elevation=8&tiles=globe&globeRadius=2) | Compare the coastline with distant ground. |
| JFK · DAL2702 | [1×](http://127.0.0.1:5183/?replay=DAL2702&t=170&pause=1&sun=day&bearing=0&elevation=8&tiles=globe) · [2×](http://127.0.0.1:5183/?replay=DAL2702&t=170&pause=1&sun=day&bearing=0&elevation=8&tiles=globe&globeRadius=2) | Inspect the airport edge and the water. |
| Blue Ridge · DAL988 | [1×](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&bearing=-52&elevation=8&tiles=globe) · [2×](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&bearing=-52&elevation=8&tiles=globe&globeRadius=2) | Check fine detail on the nearer ridges. |

### Turn and return

In Tile activity, wait for the ground to settle, choose Turn 180°, wait, then Return. Compare retained and reloaded tiles. Press O to hide the globe and 360° to reopen it.

| Scene | Open locally | What to check |
| --- | --- | --- |
| Manhattan · RPA5753 | [1×](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&bearing=-52&elevation=8&tiles=1) · [2×](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&bearing=-52&elevation=8&tiles=1&globeRadius=2) | Look across the Hudson toward the city. |
| Newark · UAL441 | [1×](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&bearing=0&elevation=8&tiles=1) · [2×](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&bearing=0&elevation=8&tiles=1&globeRadius=2) | Check the runway and terminal at low altitude. |
| San Francisco · UAL1558 | [1×](http://127.0.0.1:5183/?replay=UAL1558&t=73&pause=1&sun=day&bearing=-52&elevation=8&tiles=1) · [2×](http://127.0.0.1:5183/?replay=UAL1558&t=73&pause=1&sun=day&bearing=-52&elevation=8&tiles=1&globeRadius=2) | Compare the coastline with distant ground. |
| JFK · DAL2702 | [1×](http://127.0.0.1:5183/?replay=DAL2702&t=170&pause=1&sun=day&bearing=0&elevation=8&tiles=1) · [2×](http://127.0.0.1:5183/?replay=DAL2702&t=170&pause=1&sun=day&bearing=0&elevation=8&tiles=1&globeRadius=2) | Inspect the airport edge and the water. |
| Blue Ridge · DAL988 | [1×](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&bearing=-52&elevation=8&tiles=1) · [2×](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&bearing=-52&elevation=8&tiles=1&globeRadius=2) | Check fine detail on the nearer ridges. |
| Philadelphia · BAW6RB | [1×](http://127.0.0.1:5183/?replay=BAW6RB&t=373&pause=1&sun=day&bearing=-52&elevation=8&tiles=1) · [2×](http://127.0.0.1:5183/?replay=BAW6RB&t=373&pause=1&sun=day&bearing=-52&elevation=8&tiles=1&globeRadius=2) | Follow the river and inspect the near bank. |
| Sacramento · UAL1558 | [1×](http://127.0.0.1:5183/?replay=UAL1558&t=605&pause=1&sun=day&bearing=-52&elevation=8&tiles=1) · [2×](http://127.0.0.1:5183/?replay=UAL1558&t=605&pause=1&sun=day&bearing=-52&elevation=8&tiles=1&globeRadius=2) | Check the wider view at cruise altitude. |
| Atlanta · DAL1226 | [1×](http://127.0.0.1:5183/?replay=DAL1226&t=0&pause=1&sun=day&bearing=-52&elevation=8&tiles=1) · [2×](http://127.0.0.1:5183/?replay=DAL1226&t=0&pause=1&sun=day&bearing=-52&elevation=8&tiles=1&globeRadius=2) | Start at the first saved position. |

### Recorded flights

All eight tracks run from saved positions. Ground scenery still streams. Pause before copying the camera link to share the same instant.

| Scene | Open locally | What to check |
| --- | --- | --- |
| Delta 988 · A320 | [Day](http://127.0.0.1:5183/?replay=DAL988&t=180&sun=day) · [Engine](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&bearing=-23&elevation=-5&zoom=0.41&focus=-5.736,-2.567,-7.502&power=4.8) · [Glass](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&bearing=-51&elevation=8&zoom=0.60&focus=-1.05,-0.5,-16.46&power=6.2) | Blue Ridge Mountains. Move between the inlet and the cockpit. |
| Delta 2702 · A321neo | [Day](http://127.0.0.1:5183/?replay=DAL2702&t=170&sun=day) · [Night](http://127.0.0.1:5183/?replay=DAL2702&t=247&sun=night) | JFK approach. Inspect lighting and the coastline. |
| United 1558 · 777-300ER | [Climb](http://127.0.0.1:5183/?replay=UAL1558&t=63) · [Clear](http://127.0.0.1:5183/?replay=UAL1558&t=63&weather=off) | Climb out of San Francisco into a cloud deck. |
| British Airways 6RB · A350-1000 | [Approach](http://127.0.0.1:5183/?replay=BAW6RB&t=348) · [River](http://127.0.0.1:5183/?replay=BAW6RB&t=373&sun=day) | Philadelphia. Watch the Delaware River as the plane descends. |
| Delta 1226 · 717-200 | [Final](http://127.0.0.1:5183/?replay=DAL1226&t=453) | Atlanta. Check the runway, landing gear and ground clearance. |
| Delta 1420 · A321neo | [Names](http://127.0.0.1:5183/?replay=DAL1420&t=86&names=1) · [Wing](http://127.0.0.1:5183/?replay=DAL1420&t=86&pause=1&sun=day&bearing=81&elevation=24&zoom=.42) | Colorado Rockies. Compare labels and distant terrain. |
| Republic 5753 · E170 | [City](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day) · [README view](http://127.0.0.1:5183/?replay=RPA5753&t=179&pause=1&sun=day&bearing=-42&elevation=14&zoom=0.735&focus=0,-1.6,1.3&power=1) · [Gear](http://127.0.0.1:5183/?replay=RPA5753&t=350&sun=day&pause=1&bearing=-52&elevation=-9&zoom=.89&weather=off) | Manhattan. Press Play in the lower view to watch the gear extend. |
| United 441 · 767-300 | [Approach](http://127.0.0.1:5183/?replay=UAL441&t=348&bearing=0&elevation=8&sun=day) · [Last report](http://127.0.0.1:5183/?replay=UAL441&t=394.7&pause=1&bearing=0&elevation=9) | Newark. The recording ends at the last airborne report. |

### Compare flight engines

Same paused Manhattan flight at 2:12 with daylight, clear skies and the 1× globe. Start with 1080p. Open each link separately for a fresh load, or use Layers to change the current view.

| Scene | Open locally | What to check |
| --- | --- | --- |
| Cesium ion (Full) | [1080p](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&weather=off&bearing=-52&elevation=8&engine=cesium&terrain=photo&resolution=1080p) · [4K](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&weather=off&bearing=-52&elevation=8&engine=cesium&terrain=photo&resolution=4k) | Google 3D with CesiumJS. The default on tablets and computers. |
| Open Scenery (Optimized) | [1080p](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&weather=off&bearing=-52&elevation=8&engine=open&terrain=terrain&resolution=1080p) · [4K](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&weather=off&bearing=-52&elevation=8&engine=open&terrain=terrain&resolution=4k) | Survey imagery and reconstructed buildings. No ion token required. |

### Scenery and cameras

Change one variable at a time. Use the layer menu to compare the same view. Tile activity works in Google 3D and Open Scenery.

| Scene | Open locally | What to check |
| --- | --- | --- |
| Manhattan ground | [Google 3D](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&bearing=-52&elevation=8&engine=cesium&terrain=photo) · [Terrain](http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day&bearing=-52&elevation=8&engine=cesium&terrain=terrain) | Compare photogrammetry with terrain, imagery and buildings in Cesium. |
| JFK water | [On](http://127.0.0.1:5183/?replay=DAL2702&t=170&pause=1&sun=day) · [Off](http://127.0.0.1:5183/?replay=DAL2702&t=170&pause=1&sun=day&water=off) | Compare water reflections with the captured imagery. |
| Blue Ridge light | [Day](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day) · [Golden](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=golden) · [Night](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=night) | Compare the same exterior in three lighting conditions. |
| Newark camera | [Front](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&view=front) · [Side](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&view=side) · [Tail](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&view=tail) · [Above](http://127.0.0.1:5183/?replay=UAL441&t=348&pause=1&sun=day&view=above) | Check the saved framing from each direction. |
| Delta A320 paint | [Paint](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&view=side) · [Base](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&view=side&paint=off) | Compare the airline finish with the neutral exterior. |

### Aircraft Lab

These checks need the relevant installed aircraft. They run without Cesium. Use G for gear, D for lighting and the controls for partial motion where supported.

| Scene | Open locally | What to check |
| --- | --- | --- |
| Delta A220-100 | [Day](http://127.0.0.1:5183/fleet.html?model=a221-delta) · [Night](http://127.0.0.1:5183/fleet.html?model=a221-delta&dark=1&gear=1&flaps=1&spin=.62) | Check the engine fan, landing gear doors, flaps and lights. |
| Delta A320 | [Paint](http://127.0.0.1:5183/fleet.html?model=a320%2FDAL&reg=N357NW) · [Base](http://127.0.0.1:5183/fleet.html?model=a320%2FDAL&reg=N357NW&base=1) | Compare airline and base paint on N357NW. |
| United 767-400ER | [Exterior](http://127.0.0.1:5183/fleet.html?model=b764%2FUAL&reg=N76065&a=-46&e=14&z=1.08) | Inspect both sides of N76065, the adapted paint and the tail. |
| JetBlue A320 | [Exterior](http://127.0.0.1:5183/fleet.html?model=a320-jbu-rb&reg=N708JB&a=64&e=9&z=1.12) | Inspect the overwing exits and blue nacelles on N708JB. |
| CRJ900 | [Lights](http://127.0.0.1:5183/fleet.html?model=crj900-dal-rb&dark=1&gear=1) | Watch the light size and attachment points while orbiting. |
| Embraer 170 | [Gear](http://127.0.0.1:5183/fleet.html?model=e170&gear=1&a=-46&e=-11&z=1.08) | Reverse the mechanism and inspect the underside. |
| 3DAir house finish | [E175](http://127.0.0.1:5183/fleet.html?model=hd-e75l-3dair&reg=N761YX) | Check the illustrated fallback paint and registration. |
| Missing aircraft | [Substitute](http://127.0.0.1:5183/fleet.html?type=B350) · [Requests](http://127.0.0.1:5183/requests.html) | B350 uses a labeled BE20 substitute. This can record a local gap. |

### Live lookup

Live examples depend on current coverage. A flight may have landed, changed its callsign or left the feed. Try a visible aircraft on the map for a current link.

| Scene | Open locally | What to check |
| --- | --- | --- |
| Regional map | [Map](http://127.0.0.1:5183/) · [Lab](http://127.0.0.1:5183/fleet.html) | Search by callsign, registration or transponder address. |
| United 441 | [Live](http://127.0.0.1:5183/?flight=UAL441&sun=day) · [Solo](http://127.0.0.1:5183/?flight=UAL441&sun=day&traffic=off) · [Globe](http://127.0.0.1:5183/?flight=UAL441&sun=day&tiles=globe) | Use the current flight to compare nearby traffic and globe behavior. |

<!-- end flight tests -->

## Route parameters

Use one `?`, then separate pairs with `&`. The first occurrence of each parameter wins. Copy a view from the app to preserve the current camera. Do not send API keys, tokens, cookies, user data or signed provider URLs. No URL parameter changes the server key, feed tier or GPU driver.

### Flight and replay

Example — `/?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe&globeRadius=2`. Start with a recognized replay or a live lookup. A recognized replay takes precedence. [Parsing and serialization](../src/view.js) · [Launch and recording list](../src/main.js).

| Parameter | Accepted values and behavior |
| --- | --- |
| `replay` | Exact recorded callsign. See the table below. |
| `t` | Seconds since the first saved point. Fractions are allowed. Defaults to zero and clamps to the recorded duration. |
| `pause=1` | Pause a replay at the selected instant. A live aircraft keeps moving. |
| `flight` | Live search, 3–10 letters, digits, hyphens or tildes. Try `UAL441`, `UA441`, `N76065` or `A9178D`. Shared live views use the transponder address. The same address may operate another flight later. |
| `engine` | `cesium` for Cesium ion (Full), the default, or `open` for Open Scenery (Optimized). Open Scenery uses survey imagery and reconstructed buildings without an ion token. |
| `resolution` | `1080p` (default) or `4k`. Bounds the main 3D image to Full HD or UHD in the current orientation. It leaves the map, text, overhead buffer and Lab alone. |
| `view` | `front` (default), `side`, `tail` or `above`. Individual camera values override the preset. |
| `bearing`, `elevation` | Aircraft-relative angles in degrees, −180 to 180 and −32 to 88. Front starts at −52 and 8. |
| `zoom` | Distance factor from 0.03125 to 7, default 1 for front. Smaller moves closer. Optical magnification takes over at the exterior safety radius. |
| `anchor` | Three comma-separated coordinates of a wheel target in aircraft-local metres. Restore requires a length below 0.76 times the span. Use the generated link. |
| `focus`, `power` | Three comma-separated local coordinates for exterior inspection, each with absolute value below 65. With a valid target, `power` ranges from 1 to the remaining lens limit. The combined limit is 96×. |
| `sun` | `day`, `golden`, `night` or omit for the scene's time and position. |
| `names=1` | Show geographic names and distances. |
| `traffic=off` | Hide nearby live traffic. Replays use a single aircraft. |
| `weather=off`, `water=off`, `paint=off` | Disable the weather layer, water reflections or the airline finish individually where available. |
| `terrain` | In Cesium ion, `photo` selects Google 3D and `terrain` selects terrain, imagery and buildings. Open Scenery always uses open terrain, including on older links that specify `photo`. A legacy `terrain=terrain` link without an engine keeps the Cesium terrain view. |
| `tiles=1` | Open Tile activity with the normal flight camera in Google 3D or Open Scenery. |
| `tiles=globe` | Start with only the overhead view in Google 3D or Open Scenery. In a paused replay, reveal the flight view before allowing more detail to load. |
| `globeRadius=2` | Use twice the normal overhead radius on this view. Omit or set to 1 for the default. It leaves the aircraft camera and traffic radius unchanged. |

| Recording | Last second | Track data |
| --- | ---: | --- |
| DAL988 | 652.22 | [Blue Ridge](../public/data/dal988.json) |
| DAL2702 | 419.23 | [JFK](../public/data/dal2702.json) |
| UAL1558 | 1254.29 | [San Francisco](../public/data/ual1558.json) |
| BAW6RB | 458.29 | [Philadelphia](../public/data/baw6rb.json) |
| DAL1226 | 588.38 | [Atlanta](../public/data/dal1226.json) |
| DAL1420 | 558.65 | [Colorado](../public/data/dal1420.json) |
| RPA5753 | 371.59 | [Manhattan](../public/data/rpa5753.json) |
| UAL441 | 394.7 | [Newark](../public/data/ual441.json) |

### Aircraft Lab

Example — `/fleet.html?model=a320%2FDAL&reg=N357NW&a=-52&e=13&z=1.1&gear=1`. Use the Lab's copy action for exact IDs. The case and spelling can differ between the catalog key and the ICAO type. [Selection rules](../src/hangar-index.js) · [Lab controls](../src/hangar.js).

| Parameter | Accepted values and behavior |
| --- | --- |
| `model` | Exact variant ID, such as `a320%2FDAL` (encoded slash) or `a221-delta`. Takes priority over the next two selectors. |
| `airframe`, `type` | Base catalog key such as `a320` or ICAO type such as `A320`. Unsupported types can produce a labeled replacement and a local request. |
| `paint`, `base` | Airline code such as `DAL` for an airframe or type. Use `paint=OFF` or `base=1` for the base finish. A specific model ID already selects a variant. |
| `reg` | Registration for supported layouts, for example `N76065`. An empty value suppresses a preset registration. |
| `operator` | Operating airline for supported Delta Connection combinations, such as `EDV` for CRJ900, `RPA` for E170/E175 or `SKW` where supported. |
| `for` | Original requested ICAO type for a substitute, such as `type=BE20&for=B350&reg=`. Preserve this when reporting a mismatch. |
| `dark=1` | Dark studio and lighting. |
| `spin`, `flaps`, `gear` | Separate values from 0 to 1 for supported mechanisms. The initial setting is zero. Partial positions are valid. |
| `a`, `e` | Orbit angles in degrees. Azimuth −360 to 360, elevation −89.96 to 89.96. Defaults −60 and 12. |
| `z` | Lab magnification from 0.6 to 96. Larger moves closer. |
| `anchor`, `point` | Comma-separated local coordinates saved by the camera. The wheel anchor uses the same span limit as flight. Each inspection point component must be shorter than 0.85 times the span in absolute value. |

### Development checks

Vite development builds also accept [`reflection=fixed`](http://127.0.0.1:5183/?replay=DAL988&t=180&pause=1&sun=day&reflection=fixed) for the aircraft reflection comparison and [`volume=atlas`](http://127.0.0.1:5183/?replay=UAL1558&t=63&pause=1&volume=atlas) for the cloud texture comparison. These switches are compiled out of production. The [local inspection harness](http://127.0.0.1:5183/tests/inspect.html) waits for an explicit call such as `await window.show('a320','DAL',-62,14,1)` in a development console. The [renderer check](../tools/renderer-check.mjs) creates its HTML inside Playwright. It has no standalone public route.

## API routes

These are same-origin requests made by the viewer, not a hosted third-party API. A direct navigation from another site may be rejected. Use your own running app's origin. Never append credentials or post the configuration response. Live examples consume provider quota. The [site Worker](../cloudflare/site.mjs) and [local server](../server/traffic.mjs) handle the viewer routes below. Only the Worker provides the extra preview endpoint.

| Method and example | Purpose and constraints |
| --- | --- |
| `GET /api/config` | Browser Cesium setting and regional refresh interval in milliseconds. With `?map=1`, the interval stays the same and the Cesium setting is empty. The traffic key stays server-side. |
| `GET /api/cesium-preview` | The local server requests a dedicated localhost browser token from 3dair.org if no personal Cesium token is set. This endpoint provides no flight credentials. |
| `GET /api/traffic?lat=40.71&lon=-74.01&r=24` | Latitude −90…90, longitude −180…180, radius 1…250 nautical miles. Optional `follow=A9178D` requires `r=24`. |
| `GET /api/find?by=call&q=UAL441` | `by=call`, `by=reg` or `by=hex`. For a tracked aircraft use `by=hex&q=A9178D&follow=A9178D`. A transponder address is six hexadecimal characters, optionally prefixed with `~` for a non-ICAO identifier in traffic and lookup. |
| `GET /api/trace?q=A9178D` | Recent observations for a six-digit hexadecimal address. |
| `GET /api/details?q=A9178D&call=UAL441` | Aircraft details and an optional callsign-based route estimate. No live position guarantee. |
| `GET /api/airframe?q=A9178D&reg=N685UA&call=UAL441` | US registry cross-check when the technical index is installed. Supply the actual matching A-prefixed hex and N-number. A mismatch can return no plane. Callsign is optional. |
| `GET /api/stations?lat=40.71&lon=-74.01` | Nearby weather observations. |
| `GET /api/canopy?x=4825&y=6157` | One tree-height cell, integer x and y in 0…16383. Only the Open Scenery reconstruction uses it. No provider URLs or arbitrary ranges accepted. |
| `GET /api/roads?x=603&y=770` | Compressed road cell, integer x and y in 0…2047. |
| `GET /api/model-requests` | Aggregate counts without individual flight identifiers, local SQLite or production D1. |
| `POST /api/model-requests` | Same-origin JSON, up to 256 bytes. Fields are `kind` (model, unknown, load or paint), `type`, `shown` and `brand`. Brand is a three-letter code only for paint and empty otherwise. This writes to the current host’s history. Use the local tests for synthetic entries. |

To add a view, update [the route list](../src/evaluation-routes.js), run `npm run docs:evaluation` and `npm run test:code`, then open the link from a fresh page. Check attribution and compare the same point in the recording. Keep [AGENTS.md](../AGENTS.md) current if behavior changes.
