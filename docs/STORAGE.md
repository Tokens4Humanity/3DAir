# What the aircraft download contains

The GitHub checkout includes the full browser fleet. The private release has **2,351,629,992 bytes** (2.35 GB, 2.19 GiB) in 2,111 files. The development folder measured **30.77 GiB** before preparing this release. Its largest directories were testing artifacts, local tools, sources and intermediate builds. A contributor can run all eight recorded flights with the public checkout and a network connection.

[Request access](../CONTRIBUTING.md#request-the-aircraft-library) · [Choose a download](../CONTRIBUTING.md#choose-a-download) · [Pinned revision](../assets/library.lock.json) · [Source notices](SOURCES.md)

## Public web files

The [web inventory](../assets/web.lock.json) covers **12,690 files and 1,115,774,694 bytes** across `public/` and the five associated calibration and availability records. It includes all 117 base models, 206 detailed exports, 44 landing gear kits, paint, textures, motions, sound and the grid cells. Run `npm run assets:verify` to check every hash. The rest of the checkout contains the app, services, build code, instructions and tests. Git stores additional compressed objects under `.git/`. The installed browser downloads the assets needed for the current view.

## Reviewed release

Measured from the authenticated file listing for [revision 230bb62](https://huggingface.co/datasets/tokens4humanity/3DAir/tree/230bb62eb6d8c4f6559274904f68e7c072d85ca2). The numbers below are full file sizes at this revision. Provider billing, deduplication and older revisions can produce different storage numbers.

| Contents | Files | Bytes |
| --- | ---: | ---: |
| Editable base Blender scenes | 82 | 140,734,877 |
| Editable detailed Blender scenes | 103 | 1,086,140,672 |
| Runtime aircraft, paint, parts and calibration | 1,863 | 963,780,242 |
| Compressed coast, landmark, night and shore grids | 4 | 118,852,490 |
| Sky, sound and original sound recordings | 12 | 29,348,021 |
| Paint sources, profiles and scene checks | 26 | 2,542,918 |
| Technical registration lookups | 2 | 8,575,579 |
| Index, notices and documentation | 19 | 1,655,193 |
| **Total** | **2,111** | **2,351,629,992** |

The 185 editable scenes account for **1.23 GB**. The browser library has 117 base aircraft, 206 detailed exports and 44 additional landing gear kits. Shared geometry and runtime paint produce 1,036 combinations covering 121 ICAO type codes. A type, a combination and a standalone Blender project are different units.

The inventory contains 2,092 installable objects. Four of those expand to 10,792 grid members, for **12,880 installed paths** with `npm run assets:all`. Download metadata, existing files, local staging and the Hugging Face cache change the space needed. Use `npm run assets:all -- --dry-run` for the transfer estimate. Allow space for both the cache and the expanded files. `npm run assets:verify-private` reads each installed file and checks the pinned SHA-256 digest. The reviewed installation was downloaded and verified, including the editable scenes.

## Source coverage

Of the 121 type codes, **104 link to at least one editable scene** in the release. A match can be a shared component. It does not imply a separate authored scene for every paint, registration or variant. A browser file can still be imported and edited. Source files can retain object organization, construction data and packed images that the exporter omitted. A web export is never a copy-protection mechanism.

The following 17 codes have no direct scene match in this package. The first 16 have relevant upstream Blender files in the [pinned Flightradar24 source tree](https://github.com/Flightradar24/fr24-3d-models/tree/dd53267690c6a4ecbb290a3acf0284333a5d68a9/source). These are external starting points. Check adaptations and licenses before rebuilding.

| ICAO | Upstream folder or format |
| --- | --- |
| A318, A343, A346, A3ST | `a318`, `a343`, `a346`, `beluga` |
| ASK2, AT45, B461 | `ask21`, `atr42`, `bae146` |
| B736, B764, B773 | `b736`, `b764`, `b773` |
| C550, CRJ7, E170, E190 | `citation`, `crj700`, `e170`, `e190` |
| EC35, PA28 | `ec135`, `pa28` |
| A225 | Upstream `models/an225.gltf` and installed `public/models/an225.glb`. No corresponding Blender file was found in that source tree. |

Use `npm run sources:base` to restore and verify the external checkout in `.local/fr24`. It includes 39 upstream Blender files in total. For full source reconstruction use the [build guide](BUILD.md#restore-missing-source-inputs). Keep this material separate from `assets/editable/`. Direct all Blender work through the [required MCP workflow](../AGENTS.md#before-doing-3d-work).

## Why the working folder is larger

This snapshot used disk space reported by `du -sk` on the original Mac, before creating portable release copies. Values in GiB are rounded. The public repository has separate history with the full web fleet and no private development history.

| Local item | Approximate size | Why it was on the workstation |
| --- | ---: | --- |
| QA runs | 6.98 GiB | Screenshots, comparison images, recordings and measurements |
| Local model weights | 5.34 GiB | Workstation tooling, unnecessary for the app or the approved contribution workflow |
| LiveSFO working tree and upstream copies | 5.48 GiB | Inputs, conversion trees and intermediate files |
| FlightGear and Flightradar24 checkouts | 4.90 GiB | External upstream sources and history |
| Other local preparation data | 4.04 GiB | Coastlines, place names, original recordings, reference data and caches |
| **Subtotal in `.local/`** | **26.74 GiB** | Excluded from the public Git history |
| Browser runtime, original project assets, local history, built app, installed packages and code | 4.03 GiB | Includes a second runtime copy in `dist/` and local Git objects |
| **Development folder** | **30.77 GiB** | Before private release staging |

The release contains verified inputs and outputs for evaluation and collaboration. It omits dependency installations, local histories, credentials, personal paths, third-party worktrees, weights, raw test captures and duplicate build trees. The browser streams open scenery on demand.
A configured installation can also stream Google Photorealistic 3D Tiles.
No third-party Earth tile archive is included.

When the library changes, regenerate the manifest and verify the remote file count, byte total, source coverage and clean installation. Update this page along with the pinned lock. A public deployment has separate [source and access requirements](CLOUDFLARE.md).
