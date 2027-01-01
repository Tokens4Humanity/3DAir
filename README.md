# 3DAir [![Experimental](docs/experimental.svg)](#why-this-is-experimental)

Pick a flight on the live satellite map and fly alongside it in 3D, from cruise to final approach.

[![A Delta Connection Embraer 170 over New York City, with Central Park and the Hudson River in view](docs/delta-new-york.jpg)](https://3dair.org/?replay=RPA5753&t=179&pause=1&sun=day&bearing=-42&elevation=14&zoom=0.735&focus=0,-1.6,1.3&power=1)

**[Open 3DAir](https://3dair.org/)** · [Replay New York](docs/FLYING.md#replay-the-new-york-view) · [Run locally](#run-locally) · **[Read AGENTS.md](AGENTS.md)** · [Flight tests](https://3dair.org/evaluation) · [Licenses](docs/AIRCRAFT-RIGHTS.md) · [Blender access](#request-private-files) · [Issues](https://github.com/Tokens4Humanity/3DAir/issues)

**Compare 3D views.** On the map or in **Layers**, choose **Cesium ion (Full)** for photorealistic Google 3D or **Open Scenery (Optimized)** for survey imagery and reconstructed buildings. Cesium ion and **1080p** are the defaults. Both engines offer **4K**. [Compare the same Manhattan replay](docs/EVALUATION.md#compare-flight-engines).

On **phones**, follow live flights and play recordings on the satellite map. Open **Aircraft Lab** to explore the selected plane in 3D. Tablets and computers also have the full 3D flight view. [See the controls](docs/FLYING.md#on-a-phone).

## Contributing to 3DAir

> **Every contributor must read [AGENTS.md](AGENTS.md) before starting.** It records the current engineering decisions, required checks and project history. If you change a strategy, update that handbook and its dated decision history in the same pull request.
>
> **3D development and iteration for this repository require GPT 6.3 Astra Persistent. No other AI model is accepted for this work. Use Blender 5.2 LTS only through Blender MCP.** If the connection fails, stop that step and ask for help. You can report issues, test performance and contribute documentation without those tools.

See [CONTRIBUTING.md](CONTRIBUTING.md) for what to include in a pull request. These are acceptance rules for the official project. Independent use of the GPL client follows the GPL.

## What you can download

**The full web fleet comes with every clone.** You can see the aircraft without a Blender session, a Hugging Face account or a separate download. Air mode includes a shared Cesium preview for local testing. You can try it without signing up for API keys.

| Location | Contents |
| --- | --- |
| Public GitHub | About **1.12 GB** checked out. Includes **117 base aircraft, 206 detailed exports and 44 gear kits**, paint, textures, sound, scenery grids, motion tables, viewer, service, tools, tests, credits, sample flights and documentation. No private Blender files. |
| [Private Hugging Face dataset](https://huggingface.co/datasets/tokens4humanity/3DAir) | About **2.35 GB** of reviewed files. Includes **185 editable Blender scenes**, paint inputs, verification records, technical indexes and the matching copies of the web assets. |
| Local browser | The installed viewer loads the selected exterior and its textures. Anyone receiving those web files can retain and edit them. A web export omits the original Blender workspace and any authoring data excluded during export. |

The full library represents **121 ICAO types and 1,036 selectable combinations**. Some aircraft share geometry. These are exterior reconstructions and adaptations from documented sources. A missing exact match is identified in the flight card.

[See exactly what is in the download and what accounts for the larger development folder.](docs/STORAGE.md)

### Request private files

**[Request Hugging Face access](https://tokens4humanity.com/datasets)** through Tokens4Humanity. The dataset is private and can look missing until you have access. Preview [what’s inside](docs/STORAGE.md) or [browse all 104 supported types](https://3dair.org/license?filter=editable) without signing in.

In **Aircraft Lab**, click **Download** to see whether the selected type has private working files. The dialog links to the [private Blender license](docs/BLENDER-TERMS.md) and the request form. Ask Tokens4Humanity for written permission before downloading, copying, modifying or sharing its proprietary scenes. This process applies to private work. [Public build sources](docs/AIRCRAFT-RIGHTS.md) require no approval.

1. Create a personal [Hugging Face account](https://huggingface.co/join) and read [AGENTS.md](AGENTS.md).
2. Sign in with GitHub on [Datasets](https://tokens4humanity.com/datasets). Choose a verified email, enter your Hugging Face username and tell us what you want to test or improve. Your request is private. We check the existing list of merged contributions automatically. You can apply even if we find no match.
3. Return to [Datasets](https://tokens4humanity.com/datasets) to check the decision. A maintainer reviews each request and can grant access through the Hugging Face gate. If an approved link still shows a missing page, contact the maintainer about visibility of the private repository. Approval covers the full reviewed collection. You can download just one aircraft to begin.

## Run locally

Use Node.js 24 or newer, Git and a hardware-accelerated WebGL 2 browser. The tested Node 22.x path starts at 22.17. Allow about 1.12 GB for the checkout plus space for Git history, dependencies and build output. The live map requires an internet connection.

```sh
git clone https://github.com/Tokens4Humanity/3DAir.git
cd 3DAir
npm ci
npm run assets:verify
npm run test:code
npm run dev
```

Open the [local map](http://127.0.0.1:5183/). With no flight key configured, the server uses [anonymous adsb.lol access](https://www.adsb.lol/docs/open-data/api/). To use your own key, set `ADSB_LOL_KEY` in `.env.local` and set `ADSB_LOL_PLAN=clearance` only for that plan. The key stays on your server. Never add it to a browser variable or a commit.

**Air mode works without a personal Cesium account.** [Replay New York locally](http://127.0.0.1:5183/?replay=RPA5753&t=179&pause=1&sun=day&bearing=-42&elevation=14&zoom=0.735&focus=0,-1.6,1.3&power=1). On `http://127.0.0.1:5183/` or `http://localhost:5183/`, the local server obtains a shared, read-only browser token from 3dair.org. Shared access depends on the site and its Cesium allowance. The map and Aircraft Lab work independently of Cesium.

For sustained testing, put your own `CESIUM_ION_TOKEN` in `.env.local` and restart. Your token takes priority. Use [asset-read access](https://cesium.com/learn/ion/cesium-ion-access-tokens/) for World Terrain, OSM Buildings and Google Photorealistic 3D Tiles, limited to your local URLs. Set `CESIUM_PREVIEW=off` to disable the shared fallback. See [.env.example](.env.example).

### Aircraft Lab

[Open a Delta A320](https://3dair.org/fleet?model=a320%2FDAL&reg=N357NW) to inspect its livery, turn on the lights, spin the fans and move the flaps and landing gear. The Lab uses the same aircraft files as Air mode. [See the controls](docs/FLYING.md#aircraft-library), [check a model’s license](https://3dair.org/license) or [verify the web inventory](assets/web.lock.json).

**Optional developer download.** After [approval](#request-private-files), use [uv](https://docs.astral.sh/uv/) and the [private installation instructions](CONTRIBUTING.md#choose-a-download) to add working files. Run `npm run assets:verify-private` to check a full private installation.

## Reproduce a flight or a rendering test

Open [Flight tests online](https://3dair.org/evaluation) or [locally](http://127.0.0.1:5183/evaluation.html) from **Map options** to search and copy a view. The [public test guide](docs/EVALUATION.md) lists all eight recordings, camera and layer controls, Aircraft Lab examples and [API routes](docs/EVALUATION.md#api-routes). The directory builds links for the host you opened.

To see what the globe contributes, try [Manhattan at 1×](https://3dair.org/?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe) and [at 2×](https://3dair.org/?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe&globeRadius=2). Wait for **Ready** with **0 flight tiles**, then choose **Show flight view**. Inspect the paused scene before choosing **Load full detail**. See [the caching strategy](AGENTS.md#globe-caching) and [measured results](docs/VERIFICATION.md#globe-only-and-return-tests-at-the-default-radius).

## Why this is experimental

Earth imagery and geometry arrive over the network while the GPU draws a moving scene. At 4K on an M4 Pro with 48 GB of memory, the Newark replay transferred about 192 MB on entry and took about 18 seconds to settle. The aircraft may appear much sooner. Cities, hardware and network conditions change the result. We have yet to establish a minimum computer specification.

**Help wanted** for [faster first views](https://github.com/Tokens4Humanity/3DAir/issues/1), [minimum hardware tests](https://github.com/Tokens4Humanity/3DAir/issues/2), [the visual cost of each layer](https://github.com/Tokens4Humanity/3DAir/issues/3) and [sustained GPU load](https://github.com/Tokens4Humanity/3DAir/issues/4). Use the [same replay and camera](docs/PERFORMANCE.md) so results are comparable.

You can also help design [historical replays by flight number, departure date and time](https://github.com/Tokens4Humanity/3DAir/issues/13), [synchronized ATC recordings](https://github.com/Tokens4Humanity/3DAir/issues/8), [remote GPU streaming](https://github.com/Tokens4Humanity/3DAir/issues/5) or [a WebGPU evaluation](https://github.com/Tokens4Humanity/3DAir/issues/6). These are open proposals.

Live positions can be late, interrupted or estimated. Routes, paint, aircraft systems and ground clearance can be approximate. Never use 3DAir for navigation, air traffic control or safety decisions.

## License and commercial use

**[Look up a specific aircraft and finish](https://3dair.org/license)** from the map footer or Aircraft Lab. The [source guide](docs/AIRCRAFT-RIGHTS.md) explains how to retrieve the public inputs and how our exteriors, paint, photo credits and branding differ.

**Commercial use of the independent server, original standalone tools or project branding requires prior written permission.** Our evaluation license permits local, noncommercial evaluation and contributions. Other redistribution and deployment of those components require prior written permission, subject to the stated exceptions.

The **browser client uses [GPLv3](public/models/GPL-3.0.txt)**, which permits commercial use under its terms. Two existing animation modules allow GPLv2 or later. Version 3 is compatible with the Apache 2.0 Geowatch layer. Aircraft, data, trademarks and dependencies keep their applicable terms. Private storage does not override anyone's rights to corresponding source. Read the [license map](LICENSE.md) and [third-party notices](THIRD_PARTY.md) before distributing anything.

## Project guides

[Architecture and streaming](docs/ARCHITECTURE.md) · [Controls and replays](docs/FLYING.md) · [Asset builds](docs/BUILD.md) · [Verification](docs/VERIFICATION.md) · [Coverage](docs/COVERAGE.md) · [Sources](docs/SOURCES.md) · [Cloudflare deployment](docs/CLOUDFLARE.md)

Created by [Tokens4Humanity](https://tokens4humanity.com/).
