# Aircraft coverage in regional traffic samples

Each row is a point-in-time [adsb.lol](https://www.adsb.lol/docs/open-data/api/) sample under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The server applied registration checks and the browser selection rules to these reports. Areas and times can overlap. A given aircraft may appear more than once.

| Region | Time (UTC) | Reports | Type | Family | Other substitute | Map only | Paint | Detailed |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Alps | 2026-12-26 23:08:08 | 104 | 102 | 0 | 1 | 1 | 83 | 84 |
| Brazil | 2026-12-26 23:08:10 | 78 | 70 | 1 | 7 | 0 | 60 | 51 |
| Dubai | 2026-12-26 23:08:12 | 33 | 30 | 0 | 3 | 0 | 17 | 18 |
| London | 2026-12-26 23:08:03 | 127 | 127 | 0 | 0 | 0 | 109 | 117 |
| San Francisco | 2026-12-26 23:08:06 | 174 | 155 | 8 | 11 | 0 | 120 | 112 |
| Singapore | 2026-12-26 23:08:13 | 45 | 45 | 0 | 0 | 0 | 29 | 26 |
| Sydney | 2026-12-26 23:08:09 | 87 | 69 | 5 | 13 | 0 | 45 | 38 |
| Tokyo | 2026-12-26 23:08:05 | 113 | 111 | 1 | 1 | 0 | 89 | 83 |
| New York | 2026-12-26 20:54:30 | 383 | 315 | 17 | 51 | 0 | 169 | 147 |
| Atlanta | 2026-12-26 20:45:56 | 675 | 477 | 65 | 133 | 0 | 266 | 211 |
| All samples |  | 1819 | 1501 | 97 | 220 | 1 | 987 | 887 |

Type means an exterior for the resolved ICAO designator, including models built from dimensions. Engines, subvariants and individual aircraft can differ. Family counts existing model-family mappings. Other substitute covers suggested aircraft based on design, engine configuration, dimensions and reported category. Map only means no suitable exterior. These four columns sum to the number of reports.

The [local request catalog](http://127.0.0.1:5183/requests.html) counts selections only. Running this report or hovering over traffic adds nothing to that catalog.

Paint and Detailed overlap with the model counts. Paint counts a selected scheme, including inferred or historic artwork. Detailed counts a match to a detailed fleet export, including neutral finishes. The custom Delta A320 uses a separate mesh and is counted under Type.

The [gap list](model-gaps.csv) groups missing models, substitutions and unresolved paint by region. A substitution can also have a paint gap. A missing operator prefix is common for private flights. A prefix alone does not prove which airline or special scheme is painted on the aircraft. No individual registration or position is included in the list.

See [verification notes](VERIFICATION.md) for the commands and [sources](SOURCES.md) for the underlying data.
