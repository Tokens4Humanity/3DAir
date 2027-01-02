# Where does Open Scenery spend the time?

The [Manhattan comparison](VERIFICATION.md#flight-engine-comparison) showed a 4.83 s camera descent and a 13.53 s wait for both views.
That leaves 8.70 s after the descent on the reference Mac.
[Issue 1](https://github.com/Tokens4Humanity/3DAir/issues/1) asks how much of that delay we can remove.
[Issue 25](https://github.com/Tokens4Humanity/3DAir/issues/25) asks whether a separate renderer could help.

On the M5 Max the [first turn](#let-independent-reads-overlap) needed about 14 MB of new scenery over Manhattan.
The return reused all 180 original items with no new scenery requests.
Changing how the browser read the building archive cut the median startup at 1080p from 17.08 s to 10.72 s.
[Rust made building generation faster](#rust-in-the-same-worker).
These runs did not show a startup gain or establish that Rust made startup slower.
The effect of a different renderer on pauses and turns remains open.

Jump to [the runs](#manhattan-at-212), [the measurement commands](#repeat-a-measurement) or [the comparison on another GPU](#run-on-another-gpu).

## Decision before the Rust trial

Start with the largest measured worker computation.
First test a small JavaScript change if the trace suggests one.
Compare Rust against the fastest correct JavaScript version, using three interleaved pairs of fresh browser processes at Manhattan, 1080p, globe visible.

Keep a Wasm path only if all of these hold.

- Median time from navigation to both views settling falls by at least 10% and at least 750 ms.
  Count downloading, validating, compiling and instantiating Wasm, moving data in and copying results out.
  The difference must favor Wasm in at least two pairs.
- The median measured worker stage falls by at least 25% including its boundary costs.
  This guards against a lucky sequence of network reads.
- The same ground and buildings appear in both views.
  The comparison must preserve the exterior, paint, camera, detail, heights and credits.
  Check the 180° turn, return, memory and playback for regressions.

I originally planned to use this test to decide whether to build a third engine.
That went beyond what a change to one worker calculation could tell us.
The [original criteria](https://github.com/tupizz/3DAir/blob/71233ad3c65cce6778e70e25a6c6de928f45cb18/docs/SCENERY-EXPERIMENT.md#decision-before-the-rust-trial) predate the runs.
They apply here to the building calculation only.

## Manhattan at 2:12

I used the [paused replay](https://3dair.org/?replay=RPA5753&t=132&pause=1&sun=day&weather=off&bearing=-52&elevation=8&engine=open&terrain=terrain&resolution=1080p) with a 1× globe.
The Mac ran on AC power with an M5 Max, 128 GiB of memory and macOS 27.3.1.
Brave 159.1.101.68 used Chromium 159.0.8154.113 and ANGLE Metal on the Apple GPU.
The CSS viewport was 1536 × 864 at 1× and the drawing buffer was 1920 × 1080.
Each timed replay started a fresh headless browser process.
Live sources and other work on the Mac varied between runs.

The [project's earlier comparison](VERIFICATION.md#flight-engine-comparison) used an M4 Pro.
Cesium ion with Google 3D downloaded 215.6 MB and settled in 10.93 s.
Open Scenery downloaded 21.7 MB and settled in 13.53 s.
I kept those figures separate and ran the new flights in Open Scenery only.

### The last building cell

These three starts used [the original reader with the probes on](https://github.com/tupizz/3DAir/tree/71233ad3c65cce6778e70e25a6c6de928f45cb18).
The last four columns divide the interval *after* the descent.
The load is the one-minute system average when each browser started.
A pending read can include time in a browser queue.
Rounding can move a total by 1 ms.

| Load | Descent ends | Both views settle | Reads alone | Reads with worker computation | Computation alone | Remaining |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 240 | 4.985 s | 15.420 s | 8.227 s | 2.172 s | 0.001 s | 0.035 s |
| 265 | 4.896 s | 16.278 s | 9.106 s | 2.250 s | 0.001 s | 0.026 s |
| 225 | 4.945 s | 22.411 s | 15.133 s | 2.246 s | 0.051 s | 0.036 s |

In the middle run, Overture reads covered 11.35 s of the 11.38 s after the descent.
The main camera had already shown 95% of its final selection at 9.20 s.
The last building cell waited 11.80 s for a free slot in the viewer.
It started at 15.67 s and arrived at 16.25 s.
The terrain jobs had finished by 7.44 s.

These measurements cover the **whole** middle run.
The rows overlap.
See [the timing definitions](#how-to-read-the-trace) before comparing them.

| Activity | Time active |
| --- | ---: |
| Worker network reads | 14.753 s |
| Visible items waiting in viewer queues | 13.957 s |
| Building generation, including 0.164 s reading vector features | 1.495 s |
| Terrain generation | 0.395 s |
| Canopy generation | 0.040 s |
| Asynchronous decode and readback | 0.943 s |
| Dispatch to worker / delivery to viewer | 0.697 / 0.364 s |
| Surface selection | 0.495 s |
| Draw submission | 1.320 s |
| WebGL upload calls / shader and program calls | 0.054 / 0.005 s |

The GPU timer returned 464 samples, with a median scene pass of 3.47 ms and a p95 of 14.47 ms.
The browser did not expose separate GPU execution times for uploads or program compilation.

### Let independent reads overlap

A loopback server delayed each of twelve synthetic 64 KiB ranges by 125 ms.
The worker requested every third block of one 32 MiB file.
The server returned HTTP 206, a stable ETag and a cache lifetime of ten minutes.
With three callers, the server saw at most one simultaneous request under the default policy.
Skipping the HTTP cache let it handle three at a time.
Median time fell from 1.80 s to 0.67 s.
The default policy let the browser reuse all twelve ranges on a second read.
With `no-store` it needed all twelve again.
On a second visit to the real replay in one browser, each reader fetched 41 archive ranges and 11.07 MB again.
Other browsers may behave differently.

In three interleaved starts per setting on the real replay, the median was 15.49 s with three active cells and the default cache.
It fell to 10.99 s with three and `no-store`, then to 9.01 s with six and `no-store`.
The corresponding scenery totals were 20.63, 20.57 and 20.65 MB.
These runs used the probes.
A separate series with the default cache and limits of three, six and nine took 14.50, 17.03 and 14.18 s.
Increasing the limit alone did little.

[The paired flights for the reader change](https://github.com/Tokens4Humanity/3DAir/pull/26) ran without the worker and GPU probes.
Over Manhattan the median fell from 17.08 s to 10.72 s.
At Newark the medians were 8.45 s and 8.29 s.
The following medians cover three runs per row, with the middle pair reversed.
The load at startup ranged from 59 to 415.
I repeated three other attempts that lacked trees.
The median Manhattan wait after the descent fell from 10.21 s to 3.98 s.
At Newark one pair took 8.45 s before the change and 11.25 s after it.

| View, reader | Aircraft | Ground | Near 95% | Main 95% | Turn 95% / settled | Return 95% / settled | Play median / p95 | MB/min | Peak scene |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Manhattan, original | 3.72 s | 3.73 s | 10.62 s | 10.62 s | 3.20 / 3.41 s | 0.34 / 0.76 s | 16.6 / 20.1 ms | 6.32 | 822 MiB |
| Manhattan, revised | 2.64 s | 2.66 s | 9.40 s | 9.01 s | 2.87 / 3.01 s | 0.35 / 0.76 s | 16.5 / 21.3 ms | 6.33 | 821 MiB |
| Newark, original | 1.96 s | 1.97 s | 5.20 s | 8.02 s | 4.32 / 4.66 s | 0.32 / 0.76 s | 16.7 / 19.7 ms | 10.83 | 567 MiB |
| Newark, revised | 2.04 s | 2.05 s | 4.76 s | 7.99 s | 4.26 / 4.59 s | 0.31 / 0.76 s | 16.5 / 21.8 ms | 10.00 | 571 MiB |

The ground looked coarse just after the first turn and sharpened as new cells arrived.
It needed about 14.15 MB over Manhattan and 9.46 MB at Newark with either reader.
Every return reused all 180 Manhattan or 212 Newark items with no new scenery requests.
Playback p95 rose in both places.
The change helped Manhattan startup.
The measurements do not show smoother playback.

### Other views with the two JavaScript readers

Each entry gives the original reader first and the revised reader second.
Elapsed times are seconds from navigation or the start of the camera movement.
The wait after descent uses the difference on each run.
The 4K buffer was 3840 × 2160.
The one-minute load at startup ranged from 45 to 505.

| View, globe | Pairs | Settled | After descent | Turn | Return | Entry MB | Playback p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Manhattan, 1080p, off | 3 | 10.09 / 9.61 | 5.13 / 3.58 | 3.61 / 3.81 | 0.76 / 0.76 | 13.79 / 13.53 | 21.6 / 21.7 |
| Manhattan, 4K, 1× | 3 | 16.26 / 9.61 | 10.33 / 4.47 | 3.52 / 3.08 | 0.76 / 0.76 | 20.33 / 20.51 | 21.2 / 25.9 |
| Newark, 4K, 1× | 3 | 11.51 / 8.18 | 5.95 / 2.88 | 4.44 / 4.22 | 0.76 / 0.76 | 12.90 / 13.50 | 20.6 / 22.4 |
| Colorado, 1080p, 1× | 1 | 10.07 / 6.28 | 4.69 / 1.25 | 10.00 / 2.91 | 0.75 / 0.77 | 22.12 / 23.18 | 22.9 / 22.3 |
| Colorado, 4K, 1× | 1 | 6.77 / 6.69 | 0.80 / 1.70 | 2.44 / 3.15 | 0.76 / 0.75 | 24.16 / 23.43 | 22.0 / 22.2 |

The three-pair rows show medians.
I repeated two incomplete 4K visits to Manhattan.
The first pair with the globe closed took 13.47 s and 21.81 s.
The descents alone took 7.78 s and 15.97 s.
Each Manhattan and Newark return reused all original items and requested no more scenery.
Playback p95 rose in both 4K city views.
These runs used live sources at different system loads.

I checked the queue separately with `--compare --profile` over Manhattan at 4K.
I ran one pair with the globe visible and one with it closed.
The original reader reached three simultaneous building jobs at entry and on the turn.
The revised reader reached six.
In all four playback windows, each reader started two building jobs, one at a time.
Neither reader reached its limit in those eight seconds.
This check cannot explain the difference in playback p95 on the earlier runs.
I excluded a separate attempt after the canopy service returned HTTP 503 during the turn.

No buildings loaded at Colorado cruise altitude.
Even there, one 1080p pair differed by 3.79 s.
Treat the single pairs as examples of variability.
All four Colorado returns reused the original 122 items with no new items in the final selection.
The moving camera still started 45 to 49 scenery requests per return.
Between 38 and 43 requests per return ended without a complete response.
The worker reported another 0.19 to 0.36 MB of input.
Some completed responses lacked sizes, so those counters cannot establish the full network transfer.

### How the six Manhattan pairs varied

Each cell gives the original reader first and the revised reader second.
The wait after descent was shorter with the revised reader in all six pairs with the 1× globe.
I reversed the order for pair 2 at each resolution.
The two sessions in those middle pairs started 32 and 40 minutes apart while other work ran on the Mac.
The other four pairs started less than a minute apart.

| Buffer | Pair | Load | Both settled, s | After descent, s | Playback p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1080p | 1 | 95 / 176 | 18.66 / 10.84 | 9.28 / 3.98 | 19.8 / 20.5 |
| 1080p | 2 | 60 / 194 | 15.03 / 8.14 | 10.21 / 3.26 | 20.1 / 22.8 |
| 1080p | 3 | 327 / 370 | 17.08 / 10.72 | 10.47 / 5.18 | 20.9 / 21.3 |
| 4K | 1 | 95 / 82 | 16.26 / 9.61 | 11.25 / 4.47 | 21.6 / 19.9 |
| 4K | 2 | 235 / 107 | 22.27 / 9.01 | 10.33 / 4.06 | 19.6 / 25.9 |
| 4K | 3 | 124 / 131 | 15.86 / 10.99 | 9.78 / 5.99 | 21.2 / 29.9 |

### Rust in the same worker

The [trial branch](https://github.com/tupizz/3DAir/tree/2598ce613c114d8e9e3cdeb90b217f7d79cb651e) uses the revised reader on both sides.
The worker still decodes vectors, chooses materials and roofs, samples elevations and triangulates footprints in JavaScript.
Rust projects the vertices and builds walls, roof faces, attributes and indices.
Both versions send the same arrays to WebGL 2.
These six profiled starts are separate from the reader comparison.
I kept all three pairs for startup, the turn and the return.
All six finished those phases with no failed requests.
The load column gives the one-minute system average at startup.

| Pair | First | Load JS / Rust | JS settled | Rust settled | JS buildings | Rust buildings |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | JS | 77 / 83 | 9.407 s | 9.303 s | 1.759 s | 0.861 s |
| 2 | Rust | 77 / 88 | 9.210 s | 10.760 s | 1.807 s | 0.977 s |
| 3 | JS | 53 / 53 | 16.810 s | 12.584 s | 1.583 s | 1.078 s |

| Median of three | Revised JS | Revised JS with Rust |
| --- | ---: | ---: |
| First aircraft / ground | 2.13 / 2.14 s | 2.32 / 2.33 s |
| End of descent | 5.04 s | 5.97 s |
| Near / main 95% | 6.82 / 8.71 s | 8.46 / 8.93 s |
| Both views settled | 9.407 s | 10.760 s |
| Time after descent | 4.35 s | 4.17 s |
| Building stage with setup | 1.759 s | 0.977 s |
| Initial scenery, MB | 20.53 | 20.47 |
| Turn 95% / settled | 2.76 / 2.92 s | 3.15 / 3.31 s |
| Turn transfer, MB | 14.15 | 14.15 |
| Return 95% / settled | 0.34 / 0.76 s | 0.34 / 0.76 s |
| Turn / return p95 | 23.0 / 20.4 ms | 22.5 / 20.8 ms |
| Peak scene at entry | 611 MiB | 611 MiB |
| Peak sampled JS heap at entry | 255 MiB | 256 MiB |

Fetching the 39,529-byte module over loopback took 85.7 ms.
Compiling and instantiating it took 0.5 ms.
The building stage counts the full 86.5 ms setup once, including time that overlapped other work.
The startup clock already includes setup.
These are medians of individual measurements.
Adding the median parts need not reproduce a median total.
A remote server could add more delay.

Inside the stage, copying the prepared inputs took 3.4 ms, the Rust call 122.2 ms and copying the outputs 34.1 ms.
The stage also includes preparing and packing the plans.
The trial retained 27.9 MiB for Wasm linear memory and a JavaScript staging array.
These estimates can overlap and should stay separate.
Up to five initial responses lacked complete size data.

Another flight checked all 39 building cells and 138,702 parts in memory.
It compared 4,295,921 vertices against the JavaScript output.
The largest difference was 0.061 mm per coordinate.
Indices, colours, wall attributes and UVs matched.
The timed flights all selected 180 main items and 44 globe items, with 20,280 roofs and 18,290 crowns.
All six returns reused 180 items with no reloads, new items or new scenery requests.
There were no draws during the four-second pauses.

The largest interval between animation callbacks was 37.9 ms on a turn and 31.5 ms on a return.
There were small differences between the startup screenshots.
In the first pair, 112 of 1,327,104 pixels differed by more than eight levels in any colour channel.
All 112 were in the globe area.

One scenery request failed **during playback** on the third Rust flight.
I kept its earlier measurements and repeated the pair for a complete playback comparison.
One repeat lost a canopy cell during startup.
It recovered during the pause.
I excluded that pair.
The medians below use the first two pairs and the next complete pair.
The replacement starts took 10.29 s in JavaScript and 12.32 s with Rust.
The load averages were 86 and 66.
The startup medians stayed the same.
Rust finished first in one of these three complete pairs.
Including setup, building generation took 49.2% less time on this set.

| Complete flights | Revised JS | Revised JS with Rust |
| --- | ---: | ---: |
| Both views settled | 9.407 s | 10.760 s |
| Building stage with setup | 1.759 s | 0.894 s |
| Playback median / p95 | 16.6 / 20.0 ms | 16.6 / 20.3 ms |
| Playback MB/min | 6.34 | 6.34 |
| Peak scene estimate | 819 MiB | 819 MiB |
| Peak sampled JS heap | 313 MiB | 312 MiB |

The longest playback intervals were 109.8 ms with JavaScript and 83.4 ms with Rust.
A short test cannot establish stutter-free playback.

### What the worker trial showed

Across the original three pairs, building time fell by 44.5% including setup and copies.
The observed median time to both views was 14.4% higher (1.35 s).
Rust finished first in two of the original three pairs.
In that first set, the two fastest JavaScript starts took 9.210 s and 9.407 s.
The fastest Rust start took 9.303 s.
Even a faster third Rust run could have cut the median by at most 104 ms.
That falls short of the [startup target recorded before testing](https://github.com/tupizz/3DAir/blob/71233ad3c65cce6778e70e25a6c6de928f45cb18/docs/SCENERY-EXPERIMENT.md#decision-before-the-rust-trial).

The median saving in building work was 0.78 s.
After descent the wait ranged from 4.17 to 11.93 s with JavaScript and from 3.34 to 7.66 s with Rust.
The descent itself varied from 4.88 to 6.59 s.
These differences are larger than the saving.
Three pairs on live sources could not resolve its effect on startup.

The reads explain why changing one calculation had little room to help on this Mac and network.
At Manhattan the current renderer already reused every original item on return.
In the six starts with the revised reader, at least one worker read was open for 97.9% to 99.8% of the time after descent.
The last job to finish was a ground tile in three flights and a building cell in three.
On the slowest JavaScript start, imagery reads covered 11.91 of the 11.93 s after descent.

Both versions used the same WebGL renderer, tile selection and upload path.
Reusing all the tiles on return does not tell us which frames stalled.
Next I will compare the same responses at fixed delays and trace long frames on turns, returns and playback.
A separate WebGPU view will test what changes when Rust controls tile selection, uploads and drawing.
A second GPU family and a slower laptop remain untested.

### Run on another GPU

Use [the pinned trial and its setup instructions](https://github.com/tupizz/3DAir/blob/2598ce613c114d8e9e3cdeb90b217f7d79cb651e/docs/SCENERY-TRIAL.md).
After installing the dependencies, a GPU-enabled Chromium browser and Rust 1.100.1 with the WebAssembly target, run

```sh
node tools/scenery-trial.mjs --matrix
```

It runs 72 fresh sessions with live open sources.
It compares both versions of the worker over Manhattan, Newark and Colorado.
It uses 1080p and 4K, with the globe visible and hidden.
For only the six timed flights above, run `node tools/scenery-trial.mjs manhattan 1080p paired`.
The Rust source stays in the experimental fork.
Normal installation and builds need no Rust compiler or Wasm binary.

## Repeat a measurement

Run `npm ci` once.
Use a hardware-accelerated Chromium browser with Playwright.
Set `BROWSER` to its executable, or install the bundled browser with `npx playwright install chromium`.
From the repository root run

```sh
node tools/scenery-bench.mjs manhattan 1080p first --profile --repeat=3
```

The command builds a temporary local copy and serves it on loopback.
It uses the public fleet and live open sources.
It does not request a Cesium credential.
Each run starts a new browser process with a 1536 × 864 CSS viewport and a device pixel ratio of 1.
The driver may still reuse shaders.
Keep the power setting and network fixed, and compare runs with similar load.
Use a new label for each series.
Results go to `.local/qa/scenery/` or the directory in `RUNS`.

To compare the original and revised archive readers in one command, run

```sh
node tools/scenery-bench.mjs manhattan 1080p readers --compare --repeat=3
```

This runs three pairs, reversing the middle pair.
Each half of a pair gets its own build, server and browser.
The original uses three active cells and the default HTTP cache.
The revision uses six active cells and skips the HTTP cache for building ranges.
The comparison works with either reader checked out.

- Replace `manhattan` with `newark` or `colorado` and `1080p` with `4k` to match the other [reference cameras](PERFORMANCE.md).
- Add `--hidden` for a fresh start with the globe closed, or `--entry` for startup only.
- Set `--jobs=3`, `--jobs=6` or `--jobs=9` to change the number of simultaneous building cells in the temporary build.
  Set `--range-cache=default` or `--range-cache=no-store` to control the HTTP cache for its archive ranges.
  Omit both and `--compare` to measure the checked-out version.
- Omit `--profile` for comparisons without worker and WebGL call instrumentation.
  Inspect screenshots, missing sizes and selected item counts before accepting a result.
  The comparison stops on an HTTP scenery error or an incomplete view.
  Keep that attempt separate and use a new label for a repeat.

## How to read the trace

All times are milliseconds.
The initial clock starts at navigation and includes the map handoff and the full camera descent.
`aircraft` is the first submitted exterior after handoff.
`ground` marks the first nonzero opacity of the world with a main selection.
`arrival` marks the end of the descent.
`detail95` is the first time 95% of the final main selection had appeared.
`near95` restricts that count to tile centers within 5.125 times clearance of the aircraft on the ground.
It is a count of selected items, so a large patch and a small one each count once.
Inspect the picture separately.
The settling time is the **start** of a 550 ms quiet period.
The camera azimuth has to be within 0.05° of its target, with no pending work and the visible views settled.
The viewer can keep a coarser patch during a gap.
This metric cannot tell whether a runway marking looks sharp.
A paused return can reuse an item from memory while still transferring some new detail.
Inspect `reuse` and the difference between consecutive cumulative `net.bytes` readings.

The optional trace aligns the worker and window clocks using their time origins.
It contains anonymous intervals and counts only.
`active` reports the union of intervals in each category.
Concurrent downloads count once in the network lane.
Compute can overlap a download, so never add the lanes.
`wall` separates worker network time, worker computation and their intersection.
In the gaps it shows message delivery, then main-thread work, then queue-only waits and a remainder.
A network-only interval can include activity on the main thread.
This describes observed overlap.
It cannot predict how much time deleting an operation would save.

Resource Timing spans the start of each worker read through receipt of its last byte.
That includes browser scheduling, caches and server work.
Bitmap conversion, image readback and archive inflation are asynchronous.
Their durations can include time spent waiting for the worker to resume.
`vectorInBuildings` measures lazy feature and geometry reads within the building stage.
The rest of `buildings` includes foundation and material selection, triangulation and geometry generation.
The probe does not time initial vector layer parsing separately.
Dispatch and delivery include event-loop delay, with initial worker startup in the first dispatch.
Neither isolates a buffer copy.
The queue records time with visible work waiting for a slot, often while earlier requests are still in progress.
Draw, upload and program times measure WebGL submission and synchronous driver stalls.
Upload and shader calls can lie inside a draw.
A supported GPU timer measures the entire scene pass asynchronously.
It cannot separate hardware upload, compilation and raster time.
Missing or disjoint queries provide no GPU estimate.

Scene memory is the renderer's estimate of resident scenery.
Heap memory, where available, is a browser sample.
Neither measures peak physical GPU memory.
Frame intervals come from animation callbacks.
Check the draw count separately during the four-second pause and eight seconds of playback.
Playback MB per minute extrapolates the measured window.
Completed scenery responses include encoded bodies and response headers in decimal bytes.
They exclude the satellite map, application and aircraft.
An interrupted request can also transfer bytes.
`net.aborted` counts all requests that Playwright reported as failed before completion.
It cannot tell cancellations from other transport errors.
A missing size field makes the byte count a lower bound for completed responses.

`readsAfterDescent` groups the active time after arrival by source.
The `buildings` value covers Overture ranges.
Different sources can overlap.
`lastWorkerJob` names the last successful job before both views settled.
When a scenery response fails, `net.firstError` records the type and HTTP status without a URL.
`maxBuildingWait` measures the longest wait for a visible building job to start.
Each profiled phase reports `loads` by store.
For example, `loads.city` counts building starts and records how many slots were in use at the busiest start.
An absent store started no new work in that phase.
