# Building aircraft and scenery

Read [AGENTS.md](../AGENTS.md) first. The [local app](../README.md#run-locally) uses the complete web fleet checked into GitHub. Run `npm run assets:verify` to check it. See [the source map](AIRCRAFT-RIGHTS.md) to trace an export or retrieve its public inputs without a private account. This guide covers source builds on a maintainer workspace. Only GPT 6.3 Astra Persistent may develop or iterate on 3D work for submission. Use Blender MCP for all Blender operations.

## Layout and prerequisites

Use `~/Projects/3Dair` as the working directory. Several Blender commands resolve that path directly. The project was built with Blender 5.2.6 LTS, the Blender MCP add-on, the Codex CLI, Node 25.9.0, Git, Python, uv, and the dependencies installed by `npm ci`. Keep the working files in `.local/`. They include the pinned source trees, licensed archives, measurement files and test captures. An optional personal Cesium browser token in `.env.local` overrides the shared localhost preview.

* The approved download places portable source copies in `assets/editable/`. Maintainer builds write originals to `assets/source/` and the local LiveSFO library. Keep these trees distinct. The browser does not need the Blender working trees.
* The app reads `public/models/`, `public/fleet/`, `public/paint/`, `public/marks/`, `public/materials/`, `public/mechanisms/`, `public/sound/` and `public/data/`. Files generated under these paths can be replaced during a rebuild. Preserve any manual edits separately.
* `tools/mcp.mjs` calls the configured servers through the Codex app server. Use the dedicated Blender 5.2 window with the add-on listening on the loopback interface. Keep other work in a separate Blender session. A320 and fleet scripts work in dedicated scenes. Batch scripts use isolated Blender processes started by MCP.

For Blender work, check the connection first. Once you have the inputs below, check the reference index with `python3 tools/references.py --offline`.

```sh
cd ~/Projects/3Dair
node tools/mcp.mjs blender get_scene_info '{}'
```

If Blender MCP is unavailable, stop and ask for help restoring it. Blender must report version 5.2 and respond to the scene request. The [Blender bridge](https://www.mcp-for-blender.com/) was installed with `uvx mcp-for-blender install-addon` and registered with `codex mcp add blender -- uvx mcp-for-blender`. The reviewed enamel sample already comes with the editable inputs. No new generation or alternate model review is part of this build.

## Restore missing source inputs

The normal web build needs none of these steps. For aircraft source work use a fresh checkout, run `npm ci` and choose one of the following options. Keep the original archive and attribution manifests.

**Release archives.** Download all three `3DAir-*-inputs.zip` files from [v0.1.0](https://github.com/Tokens4Humanity/3DAir/releases/tag/v0.1.0) into one folder. The 2.05 GB download contains the upstream exteriors, selected FlightGear models and liveries, public artwork, material inputs and the detailed fleet sources. It omits all Blender scenes. The code at the matching tag contains the conversion and assembly scripts. The installer checks the [pinned archive digests](../assets/inputs.lock.json) and each installed file. It refuses to overwrite a modified file. Use the actual path to the ZIP folder in the first command.

```sh
npm run sources:install -- ~/Downloads
npm run sources:verify
uv run --python 3.13 tools/sfo-download.py
uv run --python 3.13 tools/sfo-upstreams.py
node tools/sfo-reference.mjs
```

**Full upstream trees.** In a separate checkout, `npm run sources:public` fetches and audits the original external repositories and published archives directly, including any public upstream Blender material they ship. The original source trees and the release extracts use the same working paths. Do not mix the two in one checkout. The release archives include the material inputs for `tools/marks.mjs` and `tools/finish.mjs`. If using the original trees, retain the checked-in web marks and enamel when those inputs are absent.

**Common preparation.** Both options restore the LiveSFO archive and related upstream files. Prepare them in the working copy.

```sh
mkdir -p .local/inspect .local/qa assets/source
cp -Rn .local/sfo-upstreams/library/ .local/livesfo/library/
python3 tools/sfo-prepare.py
bash tools/sfo-art.sh
```

The [source lock](../assets/aircraft-sources.json) pins Git revisions, FGAddon revision 22010 and the light-aircraft archive. Two repositories require explicit filenames on case-insensitive macOS volumes. Their selected PNGs and licenses are verified against Git blobs. Keep the existing `public/data/kit-names.json` for additional historical labels when restoring just those files. The [reference index](../assets/reference-index.json) covers the separate manufacturer planning references. Run `python3 tools/references.py` to retrieve missing references.

The LiveSFO converter uses the December 25, 2026 release. Its downloader resumes from `.zip.part` after an interruption. If a partial archive was left by an older version, move it away from the final path before retrying. The archive is verified before extraction. Preparation restores the published color maps, validates the manifest and applies build changes in the working copy. Preserve the archive for the independent profile builds.

## Build the detailed fleet

```sh
python3 tools/sfo-queue.py
```

If this lists jobs, run the following command and check `.local/inspect/sfo.log` until it ends with `DONE` and zero failures. If the queue is empty, the local outputs already exist. Logs for individual groups are in `.local/sfo-logs/`.

```sh
node tools/mcp.mjs blender execute_blender_code tools/sfo-mcp.py
```

Then generate the web files. The reference stage verifies published geometry manifests used to match the color maps. The 777 frame extraction precedes the Blender windshield fit.

```sh
node tools/sfo-convert.mjs
node tools/sfo-reference.mjs
node tools/triple-frame.mjs
node tools/mcp.mjs blender execute_blender_code tools/triple-fit.py
node tools/sfo-publish.mjs
node tools/inlets.mjs
node tools/fleet-files.mjs
```

The publish step writes local files only. It filters internal geometry, retains the moving assemblies and exterior lights, applies the fitted glazing, and creates the hashed fleet and credits manifests. After verification, `node tools/fleet-files.mjs --archive` moves only verified, obsolete content-addressed files to `.local/retired-fleet/`.

## Build the base models and finishes

[The archive converter](../tools/archive-gltf.mjs) reads the 40 static, embedded glTF 1.0 models in the pinned FlightGear collection.
It maps diffuse paint to base color and preserves the authored transforms and triangle order.
It stops on conversion errors.
Use another importer for animated or externally referenced assets.

A complete pack rewrites the catalog. Run the entire sequence in order. The detailed fleet must exist before regional paints and neutral templates are prepared. Keep `assets/source/` backed up if any Blender files have been hand-edited.

```sh
node tools/convert.mjs
node tools/pack.mjs
node tools/mcp.mjs blender execute_blender_code tools/a320-inspect.py
node tools/mcp.mjs blender execute_blender_code tools/build-a320.py
node tools/detail.mjs
node tools/mcp.mjs blender execute_blender_code tools/build-fleet.py
node tools/expand.mjs --refresh
python3 tools/inventory.py
bash tools/ga-build.sh
bash tools/loft.sh
bash tools/ga-pack.sh
node tools/extra-legacy.mjs
node tools/b764-united.mjs
python3 tools/kit-index.py
node tools/windshields.mjs
node tools/marks.mjs
node tools/wrap-templates.mjs
node tools/finish.mjs
```

For a change to the custom A320 alone, use the existing review scene, execute `tools/build-a320.py` through Blender MCP, then run `node tools/detail.mjs`. The generated file is `assets/source/A320-exterior.blend`. The source review scene remains available separately. To check the actual Blender result against the shipping GLB, run the following.

```sh
node tools/mcp.mjs blender execute_blender_code tools/a320-review.py
node tools/exterior-audit.mjs
```

Compare the measured dimensions, coordinate conversion, shaft positions and blade counts with the source record. Inspect the exterior in the browser and in a dedicated Blender session through MCP. Document the result and any remaining mismatches.

## Exterior mechanisms

After both libraries are built, derive the motion fittings and generate the A220 and 767 assemblies against the exact compressed geometry. The two Blender MCP commands start separate background workers. Check their logs before testing the browser.

```sh
node tools/archive-fittings.mjs
node tools/gear-sections.mjs
node tools/mcp.mjs blender execute_blender_code tools/gear-bays-mcp.py
node tools/mcp.mjs blender execute_blender_code tools/pw1500g-mcp.py
tail -15 .local/mechanics/build.log
tail -15 .local/mechanics/pw1500g.log
```

Wait for both logs to end with `Blender quit` and check for errors. The A220-100 clearance line should read `A221 interference []`. The fan report should confirm 18 blades, clearance and no overlaps. Inspect the source scene in `assets/source/PW1500G-exterior.blend`. The browser fits its fan and lining to the measured shaft and the rim on each side. The operating profile and surface paint are in `src/pw1500g.js`.

The inputs in `.local/mechanics` contain decoded triangle locations in metres. The new fittings are indexed by geometry hash in `public/mechanisms`. Door edges in `src/gear-panels.js` interpolate positions, texture coordinates and normals from the original triangles. This keeps the paint attached to a moving door. A220-100 changes preserve the existing hinged panels. A220-300 and 767 doors are reconstructed. On the 767 the two halves of each side stay maintain their lengths while the knee folds. The rigs use model-specific axes. Sliders and timed motions share the same position in `src/studio-controls.js`.

Keep the original glTF and its attribution. A source change can move nodes, split a paint island or change a pivot. Rebuild the relevant fitting and inspect both sides with and without paint after any such change. See [measurements and limitations](SOURCES.md#exterior-mechanisms-and-sound).

### Landing gear for archive models

Build the archive fittings first. The E170, E175, E190 and E195 also need their original AC3D files in `.local/fg-E-jet-family/Models` from the pinned source checkout. The other 40 kits use the dimensions in `tools/landing-gear-spec.json`. Decode the current exterior meshes, then start a separate worker through the connected Blender MCP session.

```sh
node tools/landing-gear-inputs.mjs
node tools/mcp.mjs blender execute_blender_code tools/landing-gear-mcp.py
tail -15 .local/landing-gear/build.log
```

Wait for the log to list the completed models and end with `Blender quit` without errors. Pack the fittings, then run the checks with the local app running on port 5183.

```sh
node tools/landing-gear-pack.mjs
node --test tests/auto-gear.test.mjs tests/landing-gear-assets.test.mjs
node tools/landing-gear-qa.mjs --all
node tools/approach-qa.mjs
```

Keep the 44 GLBs in `public/mechanisms/gear/` together with `src/landing-gear-index.json`. The app requests the matching kit alongside its aircraft. Each kit depends on the triangle order of its original mesh. Rebuild after changing that mesh, even when the new shape looks identical. The An-225 already contains its wheels and doors. Its pivots live in `src/archive-rig.js`.

## Sound

The app loads only the effects a selected aircraft needs after an interaction. The rendered loops are already in `public/sound/`. To regenerate them on this Mac, run `uv run tools/engine-loops.py` against the original WAVs in the private source folder `.local/audio/sources/`. The script equalizes each effect, levels slow changes, crossfades loop boundaries and writes 48 kHz mono PCM files and a checksum manifest. Original source material stays outside the served tree.

`src/engine-mix.js` chooses the propulsion class and emitter locations. The inlets supply the locations for the detailed jet fleet. Legacy meshes can use shaft pivots or estimated locations. `src/engine-audio.js` smooths the level, filter, pitch and stereo changes in Web Audio. Change the intake and exhaust balances here only after testing the near and far positions on both sides. Inspect the zoom transition, mute, pause, map return and hidden-tab suspension with `node tools/audio-qa.mjs`.

## Add an airline finish

1. Confirm the type, engine and wing configuration. Check source and repaint permissions. Keep the source, revision, authorship, UV layout and neutral exterior together. Store new source material in `assets/incoming/`.
2. Prefer an existing airframe with a compatible UV layout. A neutral body keeps the windows, metal, tires, movable parts and lights separate from the replaceable painted surface. For an original paint kit, add its mapping and source credit to the matching packer. For an illustrated finish, provide approved marks and checksums, then define the artwork and geometry mapping in `src/schemes.js`, `src/wrap.js` and `src/wrap-index.js`.
3. Map the type and operator through `src/catalog.js`. For a known partner or special livery, add dated registration evidence in `public/data/tails.json`. A flight number can be reassigned. Avoid treating it as permanent aircraft identity.
4. Check the paint on both sides, the tail and engines, the unpainted state and the gear pose. Open the same aircraft from a flight and in the library. Run `node tools/wrap-review.mjs review '*'` to exercise all illustrated schemes in Chrome.

## Geographic and technical data

The generated layers are already in the project. Updating them changes observation dates and may change test fixtures.

* `tools/airframe-table.py` reads [FAA Order JO 7360.1K](https://www.faa.gov/documentLibrary/media/Order/FAA_Order_JO_7360.1K_Aircraft_Type_Designators.pdf) and the [FAA Aircraft Characteristics Database](https://www.faa.gov/airports/engineering/aircraft_char_database). Save the PDF and October 2024 spreadsheet in `.local/type-data/` as `designators.pdf` and `acd.xlsx`. Run `uv run --python 3.13 --with pymupdf --with openpyxl python tools/airframe-table.py` from the project root. The matching rules use the generated `src/type-data.json` in the browser. The page range and column positions apply to this edition.
* `python3 tools/runway-index.py .local/airports2.csv .local/type-data/runways.csv` rebuilds `server/runways.json` from the [OurAirports](https://ourairports.com/data/) airports and runways tables. Each record keeps two endpoints, their elevations in feet, the runway width and identifiers. Only the matching runway information travels to the browser. Restart the dev server if the data module has already loaded.
* `tools/places.py` reads `.local/cities.zip` from [GeoNames cities15000](https://download.geonames.org/export/dump/cities15000.zip) and `.local/airports.csv` from [OurAirports](https://ourairports.com/data/). `tools/landmarks.py` also uses [allCountries.zip](https://download.geonames.org/export/dump/allCountries.zip) as `.local/world-places.zip`. Run `node tools/landmarks.mjs` after the Python stage to add geoid corrections.
* Run `python3 tools/night-download.py` followed by `node tools/night-cells.mjs` for the radiance grid. Use `uv run --python 3.13 tools/coasts.py` for the land fractions and `node tools/cloud-volume.mjs` for the cloud noise volume. Road geometry is fetched only for the relevant region.
* After that coastline step, `uv run --python 3.13 tools/shorelines.py` verifies the same OSM land polygon archive and generates the higher resolution ocean mask in `public/data/shore`. An optional directory argument allows a side-by-side rebuild. The index classifies 64,800 one-degree cells. Only the 6,897 mixed coastal cells in this snapshot need a packed bitmap. The browser decodes at most four adjoining cells per update in a worker. Keep the source, license and credit in the manifest.
* The local technical indexes are generated by `uv run --with pymupdf python tools/registry.py` and `python3 tools/brazil-registry.py`. Preserve the dated outputs when reproducing a coverage check. The FAA source ZIP contains additional fields. Retain only the technical index after processing and keep the raw archive out of served files.

## Prepare a private dataset revision

Use a complete, approved maintainer workspace. Check the source changes, all licenses and origin records first. The following MCP command starts a separate background worker with auto-execution disabled. It saves portable copies, reopens each file and compares geometry and packed images. It must not be used on untrusted submissions outside an isolated review environment.

```sh
node tools/mcp.mjs blender get_scene_info '{}'
node tools/mcp.mjs blender execute_blender_code tools/community/portable-scenes-mcp.py
```

Wait for the worker log in `.local/community/` to end. Require `failed 0` and check the new `scenes.json` report. Then use `uv run tools/community/pack.py /absolute/path/to/new-private-staging-directory` outside the project. This packs the runtime, sources and checked grids. It performs no upload. Include the current private dataset card and notices, inspect the complete file list, review rights and test the staged installation before proposing a private revision. A maintainer must verify the remote contents, preview a clean checkout and update the [public lock](../assets/library.lock.json) and [storage record](STORAGE.md) together. See [the review workflow](../CONTRIBUTING.md#contribute-a-scene-or-paint-kit).

## Cesium upgrades

The [overhead camera](../src/overhead.js) shares the Cesium context, tilesets and live credits. In CesiumJS 1.148.1 this uses the secondary render pass, framebuffer helpers and traversal state including `touchTile`, `_selectedTiles` and `_requestedTilesInFlight`. These interfaces may change. Without the retention helpers the visible inset repeats the traversal. A pass failure restores the primary camera, credit display, request settings and drawing state. The **360°** control lets the user retry.

The alternate scenery also shares the [globe](https://cesium.com/learn/cesiumjs/ref-doc/Globe.html) and its imagery. The two cameras render within a single begin/end frame. [GroundPass](../src/ground-pass.js) separates the selection history so the downward camera cannot discard detail in the forward view. Review the private quadtree fields, child and selection flags, replacement queue and the order of primitive and globe rendering when updating Cesium. The aircraft marker reads only its small Three.js render target. All earth pixels stay in Cesium.

The first tileset traversal can enqueue a compute command for environment lighting. These commands go back into the main scene's queue for execution by Cesium's compute engine. Executing them as ordinary framebuffer draws can disable the circle when the user changes scenery. The [browser test](../tools/overview-qa.mjs) injects a compute command and checks that Cesium processes it exactly once.

After an upgrade, run `node tools/overview-qa.mjs` against the development server and repeat the built preview. Verify attribution, the simulated failure, ground detail, the night and water shaders and request volume. Compare the paired runs in the [turn test](VERIFICATION.md#turning-over-cities), with fresh browsers and the same replay instant.

Finish with [the verification steps](VERIFICATION.md). See [source notes](SOURCES.md) for individual terms, dataset dates and limitations.
