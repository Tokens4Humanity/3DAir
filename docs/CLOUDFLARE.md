# Running 3DAir on Cloudflare

[3dair.org](https://3dair.org/) serves the tracker. Use the [flight tests](https://3dair.org/evaluation) to reproduce an approach or camera turn. GitHub changes and Cloudflare deployments are separate. The [local setup](../README.md#run-locally) needs no Cloudflare access. Review the [permissions for independent components](../LICENSE.md) before hosting elsewhere.

## What runs where

- Workers Static Assets delivers the five pages, scripts, textures, detailed aircraft, credits and Cesium runtime. Missing files return 404. Keep the existing paths, query strings, relative glTF dependencies, `/license` and `/license.html`.
- The [site Worker](../cloudflare/site.mjs) handles the [viewer API](EVALUATION.md#api-routes). It reads only `/models/*.glb` and `/mechanisms/gear/*.glb` from the private `AIRCRAFT` R2 binding. The production bucket has no public listing. GLBs use a release-specific cache key at the edge and revalidate by ETag in the browser. Fingerprinted files under `/assets/`, `/fleet/a/`, `/fleet/t/` and `/fleet/g/` can be cached for a year.
- D1 binding `REQUESTS` stores aggregate model and paint requests and technical equipment fields. A request records kind, type, brand, displayed alternative, count and dates. It accepts no individual flight or user identifiers. FAA lookups require matching registration and transponder address. Brazilian records also require a matching national address block and reported type. A failed registry lookup leaves the flight intact.
- Google and Cesium scenery streams to the viewer. Keep credits visible. Exclude third-party Earth tiles, Hugging Face credentials, original art, registry downloads, Blender files, private archives and local environment files from the site and bucket. Browser models are public and can be copied. See the [source guide](AIRCRAFT-RIGHTS.md).

## Credentials and local preview

| Binding | Use |
| --- | --- |
| `ADSB_LOL_KEY` | Server only. The production Worker uses the Clearance key. A local checkout uses its own nonblank key from `.env.local` or anonymous adsb.lol access. |
| `CESIUM_ION_TOKEN` | Browser-visible read token. Production allows `https://3dair.org/`. A personal value in `.env.local` takes priority on that machine. |
| `CESIUM_PREVIEW_TOKEN` | Separate public browser token limited to `http://localhost:5183/` and `http://127.0.0.1:5183/`. The Worker makes it available for local testing. |

Use [Cesium asset-read permissions](https://cesium.com/learn/ion/cesium-ion-access-tokens/) only for World Terrain (1), OSM Buildings (96188) and Google Photorealistic 3D Tiles (2275207). Browser credentials are inspectable. Origin restrictions limit their normal use. Project and preview traffic share the account allowance.

The [Vite adapter](../server/preview.mjs) requests the preview from `https://3dair.org/api/cesium-preview` only for the two local hosts when no personal token is configured. It passes no local keys or cookies. A stale negative DNS result permits one retry through the machine’s configured resolver, using the same HTTPS hostname and three-second deadline. A successful response is reused for five minutes in server memory. After a failure, requests can retry after 15 seconds. Refresh the viewer to request the configuration again. Set `CESIUM_PREVIEW=off` to skip this lookup. The map and Aircraft Lab remain usable without Cesium access.

Only authorized maintainers should set [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Use the interactive prompts below when provisioning or rotating. Never put values into Git, command arguments, workflow logs, reports or URLs. A secret update may publish a new version.

```sh
wrangler secret put ADSB_LOL_KEY --env production --config cloudflare/wrangler.jsonc
wrangler secret put CESIUM_ION_TOKEN --env production --config cloudflare/wrangler.jsonc
wrangler secret put CESIUM_PREVIEW_TOKEN --env production --config cloudflare/wrangler.jsonc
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

Run preparation after **every build**. It compares all web assets against [the inventory](../assets/web.lock.json), checks the Cesium runtime, writes the headers and upload exclusions, and checks the GLB release prefix. If GLB contents change, update `AIRCRAFT_RELEASE` to the reported prefix and run `node cloudflare/prepare.mjs --upload` before deployment. This sends only the selected browser GLBs to R2 and reads each back to verify its digest. Set `WRANGLER` or `WRANGLER_PROFILE` when needed. A release with an unchanged prefix needs no new R2 transfer. Retain the previous prefix for rollback.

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
