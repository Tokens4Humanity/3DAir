# Running 3DAir on Cloudflare

[3dair.org](https://3dair.org/) serves the tracker. Use the [flight tests](https://3dair.org/evaluation) to reproduce an approach or camera turn. GitHub changes and Cloudflare deployments are separate. The [local setup](../README.md#run-locally) needs no Cloudflare access. Review the [permissions for independent components](../LICENSE.md) before hosting elsewhere.

## What runs where

- Workers Static Assets delivers the five pages, scripts, textures, detailed aircraft, credits, Earth worker and mesh decoders. Missing files return 404. Keep the existing paths, query strings, relative glTF dependencies, `/license` and `/license.html`.
- The [site Worker](../cloudflare/site.mjs) handles the [viewer API](EVALUATION.md#api-routes). It reads only `/models/*.glb` and `/mechanisms/gear/*.glb` from the private `AIRCRAFT` R2 binding. The production bucket has no public listing. GLBs use a release-specific cache key at the edge and revalidate by ETag in the browser. Fingerprinted files under `/assets/`, `/fleet/a/`, `/fleet/t/` and `/fleet/g/` can be cached for a year.
- D1 binding `REQUESTS` stores aggregate model and paint requests and technical equipment fields. A request records kind, type, brand, displayed alternative, count and dates. It accepts no individual flight or user identifiers. FAA lookups require matching registration and transponder address. Brazilian records also require a matching national address block and reported type. A failed registry lookup leaves the flight intact.
- The browser streams open imagery, elevations and building footprints.
  The Worker reads bounded canopy blocks and road ranges for requested areas.
  With the April 2026 [compatibility date](https://developers.cloudflare.com/workers/configuration/compatibility-flags/), the site needs `enable_request_signal` for client disconnects and `fetch_redirect_error` for canopy range reads that reject redirects.
  A canceled Worker request stops its own directory and block reads.
  The local server can finish a directory read shared by other clients.
  The optional Google layer connects directly from the browser.
  Keep [credits](SOURCES.md#open-scenery-sources) visible. Exclude third-party Earth tiles, Hugging Face credentials, original art, registry downloads, Blender files, private archives and local environment files from the site and bucket. Browser models are public and can be copied. See the [source guide](AIRCRAFT-RIGHTS.md).

## Server credentials and optional photographic scenery

| Binding | Use |
| --- | --- |
| `ADSB_LOL_KEY` | Server only. The production Worker uses the Clearance key. A local checkout uses its own nonblank key from `.env.local` or anonymous adsb.lol access. |
| `GOOGLE_MAPS_API_KEY` | Optional browser-visible key for Google Photorealistic 3D Tiles. Restrict to the Map Tiles API and the intended HTTP referrers. Use a separate authorized key for local testing. |

A clean checkout and an unconfigured Worker serve open terrain, imagery and buildings.
The local server reads its own configuration at startup.
It never asks the live site for browser credentials.
The response from `/api/config` contains the map key, if set, and the traffic refresh interval.
Never place a server credential in the map setting.
A visitor with a configured browser key can switch on the billable layer.
Review the [Maps Platform policies](https://developers.google.com/maps/documentation/tile/policies) and billing limits before enabling it.
Existing deployments can retire the old scenery bindings after the rollback window closes.

Only authorized maintainers should set [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Use the interactive prompt for each service you configure.
Skip the second command for open scenery. Never put values into Git, command arguments, workflow logs, reports or URLs. A secret update may publish a new version.

```sh
wrangler secret put ADSB_LOL_KEY --env production --config cloudflare/wrangler.jsonc
wrangler secret put GOOGLE_MAPS_API_KEY --env production --config cloudflare/wrangler.jsonc
```

The [shared feed implementation](../server/feed.mjs) validates the requested region, sends the ADS-B key only to the position provider, rejects redirects and respects provider cooldowns. Set `ADSB_LOL_PLAN=clearance` only with that plan. A rejected or exhausted key never triggers an anonymous retry. The Worker reuses completed responses in each active instance. Provider limits apply across visitors and local use of the same key. There is no separate global rate limiter. Same-origin browser checks alone do not prevent direct requests. Track shared capacity in [issue 11](https://github.com/Tokens4Humanity/3DAir/issues/11).

## Release the site

Use an authenticated Wrangler installation and the reviewed public checkout. Verify the Cloudflare account, R2 bucket, D1 binding and domain in [the production environment](../cloudflare/wrangler.jsonc). The top-level environment is a traffic-only development adapter. The live site requires `--env production`.

```sh
npm ci
npm run assets:verify
npm run test:code
FULL_TEXTURE_TEST=1 npm test
npm run build
node cloudflare/prepare.mjs
wrangler deploy --dry-run --env production --config cloudflare/wrangler.jsonc
```

Run preparation after **every build**. It compares all web assets against [the inventory](../assets/web.lock.json), compares emitted Draco binaries with the installed Three.js decoders, writes the headers and upload exclusions, and checks the GLB release prefix. If GLB contents change, update `AIRCRAFT_RELEASE` to the reported prefix and run `node cloudflare/prepare.mjs --upload` before deployment. This sends only the selected browser GLBs to R2 and reads each back to verify its digest. Set `WRANGLER` or `WRANGLER_PROFILE` when needed. A release with an unchanged prefix needs no new R2 transfer. Retain the previous prefix for rollback.

For the existing production bindings, deploy after checking the dry run.

```sh
wrangler deploy --env production --config cloudflare/wrangler.jsonc --keep-vars
```

Check map traffic and the selected aircraft, [Newark](https://3dair.org/?replay=UAL441&t=348&elevation=8&bearing=0&sun=day&weather=off&pause=1&tiles=1), [Aircraft Lab](https://3dair.org/fleet), [licenses](https://3dair.org/license), [requests](https://3dair.org/requests) and [flight tests](https://3dair.org/evaluation). Verify one GLB against its digest, an absent GLB returns 404, a repeated request revalidates, and the subscriber replay can turn and return. Test both a fresh clone and one with local overrides. Use isolated tests for synthetic model requests.

## Sharing the homepage

The [homepage](https://3dair.org/) serves its title, description, canonical URL, Open Graph and X tags in the initial response. Link previews work without JavaScript, WebGL or any API calls. The [Open Graph card](https://3dair.org/share/delta-manhattan.jpg) and [X card](https://3dair.org/share/delta-manhattan-x.jpg) use the same New York screenshot as the README, the site logo and the bundled Inter font.

To refresh the images, install Playwright Chromium with `npx playwright install chromium` if needed and run `node tools/community/share-card.mjs` from the repository root. Inspect both layouts at desktop and mobile widths. Keep the aircraft and all map credits visible. Review changes under `public/` before running `node tools/community/verify-web.mjs --record` and check that the inventory diff covers only the intended files.

Keep [sitemap.xml](https://3dair.org/sitemap.xml) and each page’s canonical link aligned when routes change. The [robots file](https://3dair.org/robots.txt) advertises the sitemap. Run `node --test tests/sharing.test.mjs` before release. After deployment, request the homepage as Twitterbot and LinkedInBot, check each image returns a JPEG matching the committed file and confirm every sitemap URL returns HTML without a redirect.

## Initialize or refresh D1

Production already has the schema. For a new database, check its binding first. The following commands create tables without resetting the request history.

```sh
mkdir -p .cloudflare
node cloudflare/database.mjs schema > .cloudflare/schema.sql
wrangler d1 execute 3dair-model-requests --remote --env production --config cloudflare/wrangler.jsonc --file .cloudflare/schema.sql
```

For an approved registry refresh use the matching [technical indexes](SOURCES.md) locally. The generator accepts an optional directory containing `lookup.json` and `br.json`. Inspect the SQL locally, compare counts against the published manifests and check for removals before importing. The generated statements insert or update rows and preserve other records. Never publish the SQL, raw registry files, owner information or original archives.

```sh
node cloudflare/database.mjs faa > .cloudflare/faa.sql
node cloudflare/database.mjs anac > .cloudflare/anac.sql
wrangler d1 execute 3dair-model-requests --remote --env production --config cloudflare/wrangler.jsonc --file .cloudflare/faa.sql
wrangler d1 execute 3dair-model-requests --remote --env production --config cloudflare/wrangler.jsonc --file .cloudflare/anac.sql
```
