# Running 3DAir on Cloudflare

The planned site is `3dair.org`. This repository includes a traffic Worker and a browser build. Publishing the repository does not deploy a site, configure DNS, provision R2 or transfer the maintainer’s credentials. Review the [permissions for independent components](../LICENSE.md) before hosting.

## Public web files

1. From a clean checkout, run `npm ci`, `npm run assets:verify`, `FULL_TEXTURE_TEST=1 npm test` and `npm run build`. The Vite output includes the complete aircraft viewer, the map, Aircraft Lab, License, test directory, credits and all web aircraft. Verify the [asset inventory](../assets/web.lock.json) and links before release.
2. Serve the reviewed `dist/` output. The browser requests files from the same origin. If using [R2 with a Worker binding](https://developers.cloudflare.com/r2/api/workers/workers-api-usage/), restrict the binding to the public distribution and route the existing paths with their correct MIME types. Return an explicit 404 for absent GLB, glTF, texture or binary files. Preserve relative glTF buffer and image paths. Serve `/license.html` and the clean `/license` route. Keep the download dialog’s private access link independent of asset delivery.
3. Version the deploy as a unit. Upload static files before switching the HTML. Immutable caching fits content-addressed paths like `/fleet/a/`, `/fleet/t/` and `/fleet/g/`. Revalidate stable names, including model, kit, catalog and HTML URLs. Preserve notices, the [source guide](AIRCRAFT-RIGHTS.md) and credit links. Check changes to quotas, allowed origins and source access before switching traffic.
4. Never publish `.env.local`, `.local/`, Git history, private registry files, private authoring inputs or `.blend` scenes. Keep developer assets in the [private dataset](STORAGE.md). No Hugging Face credential belongs on the site. Stream the Earth directly under the applicable service terms. Keep map credits visible. Exclude third-party imagery and terrain from R2 storage.

People can keep, inspect or import any mesh they receive. A short-lived URL can discourage hotlinking but cannot make a rendered file confidential. The public GitHub checkout already includes these web files. A separate origin bucket, narrow routes and rate limits protect infrastructure costs and private data. They cannot revoke someone’s license to an upstream work.

## Traffic credentials

The [same feed code](../server/feed.mjs) chooses the key on both hosts. A nonblank `ADSB_LOL_KEY` uses authenticated requests to adsb.lol. An absent, empty or whitespace-only value uses anonymous requests. A rejected key and an exhausted allowance produce provider errors or backoff. The code does not switch identities to evade a quota. A contributor’s clone starts without the maintainer’s key.

- **Local development** reads `.env.local` at server startup. Copy only the names from [.env.example](../.env.example). Set `ADSB_LOL_PLAN=clearance` for a corresponding active key. Restart after changing variables. Keep the key server-side.
- **Production** reads [Worker bindings](../cloudflare/traffic.mjs). Provision `ADSB_LOL_KEY` separately as a [Worker secret](https://developers.cloudflare.com/workers/configuration/secrets/) on the production Worker. The example [configuration](../cloudflare/wrangler.jsonc) declares the plan only. The secret never belongs in `vars`, client code, a query parameter or an issue.
- **Scenery** uses a separate `CESIUM_ION_TOKEN`. The viewer receives it through `/api/config`. Use a minimal asset-read token restricted to the production origin and required assets. Use a different token for local development.

With Wrangler installed, check the bundle without deploying it.

```sh
wrangler deploy --dry-run --env production --config cloudflare/wrangler.jsonc
```

When the production Worker is ready, an authorized operator can use the interactive secret prompt for that environment. Setting a Worker secret may publish a new version. Review the target account and deployment first.

```sh
wrangler secret put ADSB_LOL_KEY --env production --config cloudflare/wrangler.jsonc
wrangler secret put CESIUM_ION_TOKEN --env production --config cloudflare/wrangler.jsonc
```

## Before opening traffic

The Worker handles GET requests for `/api/config`, `/api/traffic`, `/api/find`, `/api/details` and `/api/trace`. It does not host the static site. The local [server adapter](../server/traffic.mjs) also handles roads, stations, airframe lookups and model requests. Supply production implementations or explicitly handle unavailable services before switching DNS. Plan durable request counts with no public access to private indexes or administration. Verify the [complete API](EVALUATION.md#api-routes).

A Worker instance’s memory cannot enforce a global quota. Coordinate shared regional traffic results, request merging, a daily budget and upstream cooldowns across instances. Check the [current provider plan](https://www.adsb.lol/sponsor) and its redistribution terms. Clearance currently lists 6,000 requests and 2 GB per day. Repeated map polls, searches and following individual aircraft all share the account. Implement [rate limits](https://developers.cloudflare.com/waf/rate-limiting-rules/) and abuse controls before exposing the paid key through a public relay. Origin checks alone cannot stop direct requests. Avoid writing keys, authenticated URLs, private user data or exact flight selections to logs. Track the rollout in [issue 11](https://github.com/Tokens4Humanity/3DAir/issues/11).

Test anonymous, keyed and throttled behavior, same-origin policy, transient provider failures, missing meshes, deep links, mobile layout and the [1× globe baseline](PERFORMANCE.md). Monitor bytes served, average and tail latency, errors and remaining allowance. Keep the prior complete release ready for rollback.
