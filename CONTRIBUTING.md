# Contributing to 3DAir

**Read [AGENTS.md](AGENTS.md) before starting.** It records the current rendering, flight and asset decisions. If your change alters a strategy, update that section and add a dated decision with evidence in the same pull request. Read the [license map](LICENSE.md) before distributing anything.

GitHub includes the full browser fleet. Run [the map, Air mode and Aircraft Lab](README.md#run-locally) with `npm ci` and `npm run dev`.
Open scenery needs no account or key.
A configured Google Maps browser key enables an optional billable layer.
Follow the [source terms](docs/SOURCES.md#open-scenery-sources).
The [flight test directory](docs/EVALUATION.md) and [benchmark protocol](docs/PERFORMANCE.md) let you compare the same views across machines.

## Request the aircraft library

**Request working files using [Tokens4Humanity Datasets](https://tokens4humanity.com/datasets).** Preview [the size and contents](docs/STORAGE.md) or [the types with private scenes](http://127.0.0.1:5183/license.html?filter=editable) before signing in. The private Hugging Face page is for authorized users. Aircraft Lab’s Download button shows availability and opens the permission process. The [Blender license](docs/BLENDER-TERMS.md) covers independently owned private work. Public aircraft and the [public build inputs](docs/AIRCRAFT-RIGHTS.md) are available without this approval.

1. Read the handbook and create or use your own [Hugging Face account](https://huggingface.co/join).
2. Sign in with GitHub on [Datasets](https://tokens4humanity.com/datasets), choose your verified contact email and add your Hugging Face username and intended work. A private check looks for your GitHub ID in the existing merged project PR list. You can apply even if that check finds no match. Check the same page for a decision. Never post your email, tokens, private URLs or files in public issues.
3. Wait for a decision on Datasets. Once the maintainer grants access to the Hugging Face username you supplied, sign in with that account and open the [private dataset](https://huggingface.co/datasets/tokens4humanity/3DAir). If it still looks missing, contact the maintainer about visibility. The gate does not send an invitation or add anyone to the organization.
4. Approval covers the **full reviewed collection**. Download just the parts you need. Keep private scenes, paint sources and technical indexes in the authorized workspace. Upstream licenses and corresponding-source rights still apply.

### Maintainer access checks

Use the [private review process](https://github.com/Tokens4Humanity/web#dataset-access) to check the intended work, verified contact email and ownership of the supplied Hugging Face handle. The GitHub sign-in alone only verifies the GitHub identity. Leave the [repository private](https://huggingface.co/docs/hub/repositories-settings) with [manual gating](https://huggingface.co/docs/hub/datasets-gated). On Datasets, open **Review requests**, then use **Approve** and **Grant access** for the verified applicant. The website sends the gate request to Hugging Face and leaves organization membership unchanged. Use [Resource Groups](https://huggingface.co/docs/hub/security-resource-groups) when available to limit readers to this dataset.

If organization membership is required, use **read only** for approved applicants. Check the [scope of the role](https://huggingface.co/docs/hub/organizations-security) and [seat cost](https://huggingface.co/docs/hub/billing) first. General read access can expose other private work, including future repositories. Never share a maintainer token. Confirm the recipient can read the pinned revision without write access. Revoke access on Hugging Face when needed. Revocation does not erase existing copies.

## Choose a download

With [uv](https://docs.astral.sh/uv/) installed, stop the dev server and sign in using the official Hugging Face CLI. Use a personal read token in its secure interactive prompt. Do not paste a token into source, chat, shell history or an issue.

```sh
uvx --from huggingface_hub hf auth login
npm run assets -- --aircraft A320 --edit --dry-run
npm run assets -- --aircraft A320 --edit
npm run dev
```

Open the [A320](http://127.0.0.1:5183/fleet.html?model=a320%2FDAL&reg=N357NW) after restart.

| Command | Selection |
| --- | --- |
| `npm run assets:verify` | Verify the complete public web fleet offline. No private account is required. |
| `npm run assets -- --aircraft A320 --edit` | Include matched portable scenes where available, paint inputs and supporting records. Some types share parts or need [upstream files](docs/STORAGE.md#source-coverage). |
| `npm run assets` | Check or restore the private snapshot’s browser files. A clean public checkout already includes them. |
| `npm run assets:all` | All runtime files plus editable scenes, source audio, paint inputs and technical lookup indexes. |
| `npm run assets:verify-private` | Verify the full private installation against the cached pinned inventory offline. For a subset, repeat its install command with `--verify`. |

The installer checks [the pinned dataset revision and inventory digest](assets/library.lock.json), verifies individual file sizes and SHA-256 digests, and checks the contents of compressed grids before installation. It will stop on changed files. Save your changes outside the install paths or use a clean checkout before updating. An interrupted transfer can be retried. The Hugging Face cache may also occupy disk space. To use an already authorized local dataset folder, pass `--source /path/to/dataset`. No Dropbox, Git LFS or GitHub Releases mirror is needed.

## Review a change

- Start from a focused issue or a small branch. Mention the test view and what you expect to change. Reproduce the problem before modifying it. Use [the current controls](docs/FLYING.md) and [the verification guide](docs/VERIFICATION.md).
- For public code, run `npm ci`, `npm run test:code` and `npm run build`. If a link changes, update [the route list](src/evaluation-routes.js), run `npm run docs:evaluation` and test it in a fresh browser session.
- Run `npm run assets:verify` against the public baseline, then `FULL_TEXTURE_TEST=1 npm test`. Report skipped checks. For visible changes, inspect real screenshots at the same camera, lighting and viewport. Include the browser, GPU, resolution, movement and actual measurements for performance reports.
- Fill out the pull request checklist. The handbook check verifies the declarations, flags unexpected private files and checks whether a declared strategy change updates the handbook. A reviewer verifies substance and provenance. Do not include private assets, credentials, flight identifiers from logs or unredacted network captures.

## Contribute a scene or paint kit

**Only GPT 6.3 Astra Persistent may be used for 3D development and iteration submitted here. Use Blender 5.2 LTS through Blender MCP only.** Check [the connection and workflow](AGENTS.md#before-doing-3d-work). Stop and ask for help if that setup is unavailable. These are contribution requirements for this project.

1. Reserve the type, part and short description in an issue before editing. Agree on who is changing the shared source. Binary scenes cannot be line-merged reliably.
2. Work from the recorded revision in `assets/editable/base/` or `assets/editable/detailed/`. Edit an isolated copy. Capture source rights, authorship, modifications and hashes. Follow [the build guide](docs/BUILD.md) and inspect the actual export in Aircraft Lab and Air mode.
3. Submit only the changed files through the approved private dataset review channel. If you have permission to propose a dataset pull request, use one focused change. Otherwise ask the maintainer to arrange private intake. Do not attach files or restricted links to GitHub. Include the starting revision and affected models in the private review.
4. A maintainer checks sources, dependencies, licenses, packed images and rendered results. Include the web exports, notices and matching build code in the public change. Update `assets/web.lock.json` with `node tools/community/verify-web.mjs --record` only after review. Verify a clean checkout. For a matching private update also pin the reviewed dataset revision and index hash. Keep the prior revision available for rollback.

For official 3D work these restrictions apply even to small changes. They do not limit rights that contributors already have under an applicable open license.
