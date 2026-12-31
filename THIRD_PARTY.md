# License boundaries and third-party notices

Review [LICENSE.md](LICENSE.md) and [the source record](docs/SOURCES.md) together. The public repository and private aircraft library are collections of separately licensed works. Access approval controls who may retrieve a private copy. It does not impose additional conditions on GPL content or rescind existing distribution rights.

## Browser and tooling

- The combined client uses GPLv3. The rig and gear-panel modules allow GPLv2 or later. Choosing v3 permits inclusion of Apache 2.0 components, as described in the [Apache Software Foundation compatibility guidance](https://www.apache.org/licenses/GPL-compatibility.html). Keep the [GPLv2](public/models/GPL-2.0.txt) and [GPLv3](public/models/GPL-3.0.txt) texts.
- The adapted Geowatch satellite layer keeps its [Apache 2.0 license](public/vendor/LICENSE) and [NOTICE](public/vendor/NOTICE). Leaflet and Inter retain their [BSD and SIL font terms](public/vendor/licenses.txt). The Tokens4Humanity globe and wordmark in `public/brand/` and the 3DAir mark identify the official project. They are separate from the software licenses.
- Each dependency in [package-lock.json](package-lock.json) retains its own terms. Carry applicable license and notice files into any distributed build. The Earth renderer uses [Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE) under MIT, [NASA AMMOS 3D Tiles Renderer](https://github.com/NASA-AMMOS/3DTilesRendererJS/blob/v0.5.5/LICENSE) under Apache 2.0 and the [Draco decoder](https://github.com/google/draco/blob/main/LICENSE) under Apache 2.0.
  The [web license list](public/vendor/licenses.txt) includes the renderer, meshoptimizer, EGM96, Earcut, vector tile parsing, PMTiles, compression libraries, Leaflet, Inter and Lucide.
  The browser serves that file from the flight credits panel.
  The PMTiles npm archive omits the [BSD notice from its published revision](https://github.com/protomaps/PMTiles/blob/3b10e67edb65c6b04549f74c0279cef8328d859c/LICENSE).
  Three.js embeds [Earcut 3.0.2](https://github.com/mapbox/earcut/blob/v3.0.2/LICENSE).
  Check both revisions and the [distribution tests](tests/browser-notices.test.mjs) on dependency upgrades.
  Keep map-provider attribution visible.
- Conversion scripts that adapt upstream code, including the LiveSFO converter, and any build scripts or linked helpers required as corresponding source retain the applicable GPL or upstream terms. Existing notices and rights take precedence over the standalone-tool terms. Client-linked QA and build helpers authored here are provided under GPLv3 to the extent they form part of that client. No restriction on AI tools applies to independent uses of GPL code.

## Aircraft, imagery and data

- The [base catalog](public/data/catalog.json), [detailed catalog](public/data/detail.json), [fleet credits](public/fleet/credits.json), [general aviation](public/data/ga-credits.json), [reference builds](public/data/reference-credits.json), [marks](public/marks/credits.json) and [aircraft inputs](assets/aircraft-sources.json) record source, authorship, changes and license information. The Air mode image shows a Delta Connection Embraer 170 over New York.
  The Aircraft Lab image shows the Delta A220-100, selector `a221/delta`, with the CSeries-modern package credited in the fleet record. Airline and manufacturer names and marks belong to their respective owners.
- The fleet includes [FlightGear models via Flightradar24](https://github.com/Flightradar24/fr24-3d-models), [LiveSFO](https://github.com/LiveSFO/fleet-source), FGAddon and other works under GPLv2, GPLv2-or-later, GPLv3 and other licenses. Keep the [amvlab notice](public/models/amvlab-LICENSE.txt). A license on the viewer does not automatically relicense an aircraft or its artwork.
- Flight observations and extracts from adsb.lol, OpenStreetMap and Overture have their own ODbL attribution and database obligations. The [data record](docs/SOURCES.md) also identifies OurAirports, NOAA, GeoNames, NASA, Open-Meteo, weather, registry and technical sources. Generated audio is listed in the [sound manifest](public/sound/sources.json).
- Read the [scenery record](docs/SOURCES.md#open-scenery-sources) for the original rights, modifications, dates and required credits for terrain, surveys, canopy and structures.
  The bridge measurements derived from Overture remain available under ODbL.
  The adapted GeoSampa imagery remains under CC BY-SA 4.0.
  No streamed tiles, third-party access key or production CAD is included in this repository.
  Streaming services require their own permissions.

## Before distributing a viewer or a model

For every exported aircraft, check the exact upstream terms and changes. Identify and preserve the preferred editable form, dependencies, author notices, source revisions, modification dates and build scripts. Where required, provide corresponding source to recipients using an applicable GPL-compliant method. Do not require discretionary approval, an NDA or a noncommercial promise for source someone is entitled to receive. A link to an upstream project alone can omit local changes.

For this release, the Blender working copies are generated alongside the web exports. The [public source guide](https://github.com/Tokens4Humanity/3DAir/blob/main/docs/AIRCRAFT-RIGHTS.md) lists the public model inputs, scripts, revisions and local changes. The private Blender library is optional. Do not rely on private approval to supply required source. If future edits exist only in a scene, determine its corresponding-source status before distributing the affected export.

**Check source** marks C150, C750, AT75, S76, B190 and DHC6. Their recorded terms rely on the [FlightGear project policy](https://www.flightgear.org/about/policy/) and the official FGAddon repository. No individual package grant was found in the checked material. Preserve the package credits and verify file-specific rights before reuse.

Review [GPLv2 sections 2, 3 and 6](https://opensource.org/license/gpl-2.0), [GPLv3 sections 1, 5, 6 and 10](https://opensource.org/license/gpl-3.0) and the [GitHub terms for public repositories](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service). Obtain a rights review for your particular release.
