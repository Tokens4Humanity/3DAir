# How to report 3DAir performance

We want to know when the ground becomes useful, how much arrives over the network, and whether the same view stays smooth after several minutes. The [test directory](http://127.0.0.1:5183/evaluation.html#render) starts the same recorded flight and camera on every machine. See [the complete links and parameters](EVALUATION.md) and [the measured results](VERIFICATION.md#open-scenery).

## Start with one turn

1. Follow the [local setup](../README.md#run-locally) and record the commit. A clean checkout uses open scenery. If you compare an authorized Google 3D configuration, measure it separately. Use a current hardware-accelerated WebGL 2 browser. Start at 1920 × 1080 or the display's normal resolution. Increase to 4K only if comfortable. Keep the computer on its usual power setting.
2. In a fresh browser session open [Newark at 348 seconds](http://127.0.0.1:5183/?replay=UAL441&t=348&elevation=8&bearing=0&sun=day&weather=off&pause=1&tiles=1). Use open terrain, daylight, weather off, automatic edges and the **visible 1× globe**. If hidden, restore it with **360°**. Keep the page in the foreground.
3. Record when the aircraft appears, the nearest runway looks sharp and both views settle. Note data transferred in the browser's Network panel. If possible separate imagery, 3D tiles, aircraft, decoding, GPU upload and draw time. State which figures you cannot measure.
4. Choose **Turn 180°**, wait for the other side, then **Return**. Record time to sharp ground, requests, bytes and tile reuse for each step. Leave the settled scene paused for four seconds. Play for eight seconds. [The 356-second view](http://127.0.0.1:5183/?replay=UAL441&t=356&elevation=8&bearing=0&sun=day&weather=off&pause=1&tiles=1) is a separate endpoint comparison.
5. Repeat with [Manhattan at 132 seconds](http://127.0.0.1:5183/?replay=RPA5753&t=132&elevation=8&bearing=-52&sun=day&weather=off&pause=1&tiles=1) or [Colorado at 86 seconds](http://127.0.0.1:5183/?replay=DAL1420&t=86&elevation=19&bearing=-48&sun=day&weather=off&pause=1&tiles=1). Compare fresh sessions with a return inside a single session. Three runs per configuration and a median are ideal. A single clearly labeled report is useful too.

For a reproducible 4K run, use `node tools/flight-render-qa.mjs newark open --verify`.
Use `city` or `mountain` in place of `newark` for the other cameras.
The tool checks a single WebGL context, ground and inset coverage, paused frame equality and return counts against the viewer.
It records scenery requests and browser transfers, including workers where the browser reports them.
JavaScript heap size excludes GPU allocations.
Renderer memory is an estimate for resident scenery, separate from browser process memory.
The main-thread script timer excludes workers.
A low animation-frame interval does not establish that detail arrived quickly.

## Isolate the cause

- **Cache reuse.** Run the [globe-only pairs](EVALUATION.md#globe-only) in separate sessions. Verify zero flight tiles before revealing the main view. Save exact coverage and coarser coverage separately. Redrawing a frame, selecting a resident tile and downloading bytes are distinct events. During playback the aircraft moves, so a return can reveal new terrain.
- **Layer cost.** Change one setting at a time. Compare [scenery and camera views](EVALUATION.md#scenery-and-cameras), globe visible versus hidden, weather, water, shadows where available and day versus night. Preserve attribution. Pair a screenshot with timing, bytes and observed visual differences. Explain possible losses before proposing any fidelity change.
- **Sustained load.** Compare a settled paused view, a continuous orbit and normal playback. Record frame intervals, fan noise, power or temperature if your tools provide them, and any visible throttling. Stop if your computer reports a thermal warning or becomes uncomfortable. A short frame-rate sample cannot establish a safe minimum.
- **Actual renderer.** Note the browser graphics diagnostics, driver, integrated or discrete GPU and whether the browser used software rendering. Report CSS viewport, device pixel ratio and actual drawing buffer dimensions separately. A site cannot override the browser's hardware policy.

## First aircraft frame

Use the same GPU, browser, window size and server type for each revision.
For a production comparison, build and serve each revision with `npm run build` and `npm run preview`.
Pass the local origin to the [Lab probe](../tools/aircraft-startup.mjs).
It opens the Delta A320 in a fresh Chrome process at 1536 × 864 CSS pixels and 2× device scale.

```sh
node tools/aircraft-startup.mjs http://127.0.0.1:5183 first
node tools/aircraft-startup.mjs http://127.0.0.1:5183 repeat
```

Alternate revisions and collect three runs of each kind with the reported load averages.
`first` adds a tiny, unique term to each shader in the probe only.
`repeat` leaves the source unchanged so the driver can reuse its work.
Neither mode controls driver cache eviction.
Record the linked program count, time in program queries and the count and longest duration of main-thread tasks over 50 ms.
A null duration means no such task was observed.
`submitted` measures navigation to the first aircraft draw and `picture` samples a GPU fence on subsequent animation frames.
The fence cannot tell when the display showed the pixels.
`frameGap` is the longest gap between animation callbacks, measured from probe startup through that fence.
A gap can mean the compositor is waiting even when JavaScript still handles input.
Compare pictures with unmodified shaders at the same camera and lighting.

Run `node tools/aircraft-ready-qa.mjs` against `npm run dev` in Chrome with parallel shader compilation.
It delays a completion signal, the finish image and a GPU fence while checking selection, keyboard focus, paint, lighting and context recovery.
Check the first night switch from above and below the aircraft.
The view from below can skip the studio floor pass, so the sun shadow can need a different program.
Check Air mode separately with the Newark replay, a visible globe and the paint switch.
The aircraft and scenery share a canvas. Record the aircraft pass and the complete frame separately.

## Why the open renderer uses one context

A prototype on 31 December 2026 drew the same aircraft and survey layers over Colorado at 86 seconds.
The grid selected the visible cells directly.
An alternative used the general terrain and imagery traversal from 3D Tiles Renderer 0.5.5.
A third run kept the grid and gave the aircraft a separate WebGL context.
These single runs used Brave with Metal on an M5 Max.
The first timing column measures when 95% of the final visible tiles had first appeared.

| Design | Detail | Settled | Transfer | Main script / frame | Frame p95 | JS heap | Draw calls | 1 min load at start |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Grid, one context | 3.03 s | 3.20 s | 15.92 MB | 1.49 ms | 16.7 ms | 14.6 MiB | 180 | 221 |
| Grid, two contexts | 3.10 s | 3.14 s | 15.92 MB | 1.60 ms | 16.7 ms | 14.8 MiB | 180 | 196 |
| General traversal, one context | 13.80 s | 13.98 s | 33.83 MB | 1.78 ms | 16.8 ms | 34.0 MiB | 174 | 267 |

The grid requested 172 resources against 332 for the general traversal.
The shared context took 1.15 ms per draw sequence in a repeated batch against 2.35 ms for the two-context grid.
The display cadence barely changed.
These runs had different machine loads and omitted the full weather, city and inset passes.
They support using a dedicated grid for open data and one renderer for the two depth ranges.
The photographic layer still uses the general library to follow the provider's 3D Tiles hierarchy.
See the [whole-flight measurements](VERIFICATION.md#open-scenery) before applying the timing to an actual replay.

## Previous reference machine

The December 30 test used a Mac with an M4 Pro, 48 GB memory and Chrome on Metal. A 1536 × 864 CSS viewport produced 3840 × 2160 buffers. These are medians from three runs of the previous photographic renderer per city. The figures describe that machine and network.

| Stage | Newark | Manhattan |
| --- | ---: | ---: |
| Camera descent ended | 5.27 s | 4.95 s |
| 95% of final flight tiles first selected | 9.43 s | 5.56 s |
| Both views settled | 17.83 s | 10.61 s |
| Initial transfer | 191.74 MB | 225.97 MB |
| First turn settled | 5.07 s | 0.95 s |
| Return settled | 0.76 s | 0.76 s |
| Return transfer | 0.15 MB | 0.95 MB |
| Playback frames per second | 40.1 | 55.4 |

**We have no verified minimum computer specification yet.** The reference machine is a comparison point. Test a range of computers and include slow results, context loss and incomplete loads. The [verification guide](VERIFICATION.md#repeat-the-checks) lists the optional Playwright tools.

## Where to report

Use [entry and transfer time](https://github.com/Tokens4Humanity/3DAir/issues/1), [minimum hardware](https://github.com/Tokens4Humanity/3DAir/issues/2), [layer cost](https://github.com/Tokens4Humanity/3DAir/issues/3) or [sustained GPU load](https://github.com/Tokens4Humanity/3DAir/issues/4). Include the route, commit, OS, CPU, GPU, memory, browser, power mode, viewport, buffer, network, globe state and observations. A short description of what remained blurry is valuable. Never post raw HAR files, tokens, signed tile URLs, private assets or local credentials.
