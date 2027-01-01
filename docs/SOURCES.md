# Data, exterior models and attribution

This local build uses regional observations and open aircraft assets. The viewer estimates the appearance of an aircraft and its surroundings. The name of an airline or manufacturer identifies the subject. No airline or manufacturer has endorsed this reconstruction.

## Position, equipment and weather

* [adsb.lol](https://www.adsb.lol/docs/open-data/api/) supplies live positions and eight recorded track excerpts under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Each recording in `public/data/` retains its endpoint, observation timestamps and license. Aircraft may disappear from receiver coverage or turn between reports.
* [readsb field definitions](https://github.com/wiedehopf/readsb/blob/dev/README-json.md) distinguish geometric height from pressure altitude, and track from heading. The scene uses ellipsoid metres. The MSL estimate subtracts the local EGM96 geoid height from the GPS height. If only pressure altitude is available, the viewer uses it as a rough MSL estimate. The information panel keeps the original readings.
* [OurAirports](https://ourairports.com/data/) provides public-domain [runway endpoints, widths and elevations](https://ourairports.com/help/data-dictionary.html). The local index contains 16,437 open strips with two usable positions and an endpoint or airport elevation. An aligned track can cap extrapolation near a runway. The match does not establish a clearance, flight phase or assigned runway.
* The [FAA aircraft type designators](https://www.faa.gov/documentLibrary/media/Order/FAA_Order_JO_7360.1K_Aircraft_Type_Designators.pdf) and [Aircraft Characteristics Database](https://www.faa.gov/airports/engineering/aircraft_char_database) supply classification and dimensions for suggested exteriors. The selection rules are 3DAir estimates. [N878RW photographed on October 14](https://www.jetphotos.com/photo/12260560) supports using the existing Delta Connection finish on Republic-operated AC159A. No photograph is embedded in the model.
* [adsbdb](https://www.adsbdb.com/) supplies aircraft metadata, airline codes and possible route endpoints. A callsign can recur on different dates, aircraft and routes. The **Callsign match** label requires a plausible observed track. The reported transponder ID controls tracking independently of this label. [Dated tail references](../public/data/tails.json) distinguish some regional operators and marketing carriers. Unknown paint stays neutral when possible.
* The [FAA registry](https://www.faa.gov/licenses_certificates/aircraft_certification/aircraft_registry/releasable_aircraft_download/index.cfm) is matched by registration and Mode S address. The local technical index contains 185,643 rows. The [registry manifest](../public/data/registry.json) records the source snapshot, hashes and Delta Flight Museum references. Brazil’s [ANAC register](https://sistemas.anac.gov.br/dadosabertos/Aeronaves/RAB/) supplies 15,394 normalized technical rows, subject to registration, address-range and aircraft-type checks. See [the ANAC manifest](../public/data/br-registry.json). Neither index contains an owner or address column. The full registry downloads were removed after processing.
* [NOAA Aviation Weather Center](https://aviationweather.gov/data/api/) station reports supply observed cloud bases and visibility within 45 km and 90 minutes of the selected position and time. [Open-Meteo](https://open-meteo.com/en/docs) provides wind and regional cloud estimates under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Height, density and wind place the estimated cloud layers. Their shapes and tops are simulated. [NOAA solar equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) inform the lighting model. Daylight, golden hour and night are explicit overrides.

## Scenery

* The map uses a local adaptation of the Geowatch satellite renderer.
  The [notice](../public/vendor/NOTICE), [Apache license](../public/vendor/LICENSE) and [library and font licenses](../public/vendor/licenses.txt) accompany it.
  The map and Air mode use the [open providers below](#open-scenery-sources).
  The former [Esri service](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) has separate service and [attribution conditions](https://developers.arcgis.com/documentation/mapping-apis-and-services/deployment/basemap-attribution/).
  This build does not rely on permission to use or derive geometry from that service.
* With a configured browser key, a visitor may choose Google Maps [Photorealistic 3D Tiles](https://developers.google.com/maps/documentation/tile/3d-tiles).
  Google receives the key directly from the browser.
  The key holder is responsible for billing, permitted use, origin and API restrictions and [Map Tiles policies](https://developers.google.com/maps/documentation/tile/policies).
  Check the terms for your region before enabling the layer.
  Display the Google Maps mark and all tile credits with the image, including any screenshot you may distribute.
  The aircraft, lighting, clouds, water and labels are independent illustrations.
  The application never uses Google imagery or meshes to reconstruct buildings, vegetation or other features.
* [GeoNames](https://www.geonames.org/) under CC BY 4.0 and [OurAirports](https://ourairports.com/data/) in the public domain provide the [filtered place index](../public/data/landmarks/index.json). It covers 477,044 mountains, peaks and volcanoes, 17,097 cities and 4,010 airports. A label indicates a geographic bearing. The terrain, cloud cover or aircraft can obscure the actual landmark.
* The historical radiance field is derived from [NASA Earth Observatory’s Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), VIIRS aboard Suomi NPP, NASA and NOAA. [Night grid and sources](../public/data/night/index.json). Lights along streets are illustrative. Nearby geometry comes from [Overture transportation tiles](https://docs.overturemaps.org/examples/overture-tiles/), [© OpenStreetMap contributors and Overture Maps Foundation](https://docs.overturemaps.org/attribution/), ODbL 1.0. The [land mask](../public/data/coasts/index.json) uses [OpenStreetMap land polygons](https://osmdata.openstreetmap.de/data/land-polygons.html) under [ODbL](https://www.openstreetmap.org/copyright) and [Natural Earth lakes](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/) in the public domain.

The [daylight water mask](../public/data/shore/index.json) also uses [OpenStreetMap land polygons](https://osmdata.openstreetmap.de/data/land-polygons.html) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), © OpenStreetMap contributors. It marks ocean and tidal water at roughly 54 m per sample at the equator. Reflections, ripples and the transition at the coast are simulated. Some small boats, narrow inlets, breakwaters and changes in source imagery can remain visible or appear blurred. Inland lakes are outside this mask.

The overhead view and flight camera share resident surfaces and provider credits.
Closing the circle stops its render pass.
There is no speculative sweep, offline mode, persistent tile store or server relay for Google imagery.
The renderer uses the credits of the selected tiles in both views.
Keep the credit strip in frame even when the controls are hidden.

The circle omits cloud cover so the ground stays visible. Its marker is a top view of the selected 3D exterior with an enlarged scale and a brightness adjustment at night. A heading symbol covers the first frame and devices without aircraft readback. The blue shape intersects the camera frustum with a local plane at the estimated ground elevation. Hills, tall buildings and Earth curvature can change which surfaces are really visible.

### Open scenery sources

The web client requests only the raster and vector tiles needed for the current views, height strips and selected labels.
It does not ship a scenery archive.

* [Mapterhorn](https://mapterhorn.com/data-access/) serves tiled elevations and imagery.
  Its [usage guidance](https://mapterhorn.com/faq/) permits interactive commercial and non-commercial access under the original licenses.
  The linked [source credits](https://mapterhorn.com/attribution/) identify each provider and license in the [terrain](https://download.mapterhorn.com/attribution.json) and [imagery](https://download.mapterhorn.com/imagery/attribution.json) catalogs.
  Global coverage includes Copernicus GLO-30, Copernicus Sentinel data, NASA Earth Observatory Blue Marble and, in Switzerland, swisstopo.
  3DAir decodes Terrarium samples, estimates ellipsoid heights with EGM96 and shades the textured surface.
  Vertical datums can differ by source.
  The map uses global imagery through level 13, with local detail through level 18 in Switzerland.
  Higher zoom magnifies a parent where the catalog has no finer data.
  The source mosaic can contain gaps or stripes, including around Fiji at 180°.
* [USGS Imagery Only](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer) supplies closer views of the contiguous United States, including USDA NAIP photography.
  Map services and data available from U.S. Geological Survey, National Geospatial Program.
  [The National Map terms](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map) identify public-domain data.
  This layer excludes the restricted Alaska imagery.
  It reaches level 16.
  The renderer fills transparent pixels at the coast with the corresponding part of the global layer.
* [New Jersey Office of Information Technology, Office of GIS](https://nj.gov/njgin/edata/imagery/) provides [2020 natural color photography](https://maps.nj.gov/arcgis/rest/services/Basemap/Orthos_Natural_2020_NJ_WM/MapServer) around Newark.
  NJOGIS permits public and commercial reuse and requests credit.
  3DAir adapts the data by projecting it onto terrain, relighting the surface and fitting illustrative freight boxes to parallel roof rectangles at the highest local resolution.
  Positions and colours come from the 2020 photograph.
  The identification and heights are estimates.
  The derived scene is a 3DAir illustration, with errors possible, including missed containers and misidentified trailers.
* Prefeitura do Município de São Paulo (PMSP) supplies the [GeoSampa 2020 orthophoto](https://docs.urbis.prefeitura.sp.gov.br/docs/general/mapa/base-maps/), layer `geoportal:ORTO_RGB_2020`.
  The [municipal license notice](https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa) specifies [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  The [published WMS](https://raster.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wms?service=WMS&version=1.1.1&request=GetCapabilities) listed no fee or access constraint on 31 December 2026.
  3DAir requests 512 px JPEG windows in Web Mercator, applies the image to the terrain and roofs and changes its lighting.
  This adapted imagery remains under CC BY-SA 4.0.
  Keep this notice and the license with any shared adaptation.
  Level 14 through 16 windows cover part of central São Paulo and Congonhas.
  The viewer avoids the white border of the municipal mosaic and limits each active renderer to three concurrent image requests to this service.
* Instituto Pereira Passos, Prefeitura da Cidade do Rio de Janeiro (IPP, PCRJ), publishes the [2024 true orthophoto mosaic](https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The [city's license and attribution](https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer/info/iteminfo) cover the 15 cm survey from the first half of 2024.
  3DAir requests [512 px Web Mercator JPEG windows](https://developers.arcgis.com/rest/services-reference/enterprise/export-image/) at levels 14 to 16 for central and southern districts, Barra, Santos Dumont and Galeão.
  It removes white margins along survey edges, drapes the images over terrain and roofs and changes their lighting.
  White areas touching the boundary may be mistaken for an empty margin.
  Each renderer limits the public service to three concurrent requests, respects cooldowns and uses a global parent where necessary.
* [High Resolution Canopy Height Maps, version 2](https://registry.opendata.aws/dataforgood-fb-forestsv2/) by Meta and World Resources Institute (WRI), 2026.
  Source imagery for CHM © 2016 Vantor.
  Accessed 31 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The server reads an overview of the published height estimates in the global CHMv2 collection on AWS Open Data.
  It reads a bounded directory and one compressed height block per requested level 14 cell.
  The server keeps successful directory reads in memory and never saves the height rasters.
  [CC BY 4.0, sections 2 and 3](https://creativecommons.org/licenses/by/4.0/legalcode.en) allow copying with attribution.
  As with roads, the viewer allows a browser to reuse a successful height block in its private HTTP cache for one day.
  Empty responses and errors carry `no-store`.
  The [model paper](https://arxiv.org/abs/2603.06382) describes how these estimates were made.
  Individual crowns, colours and trunks in the viewer are illustrative.
  This layer can miss isolated trees or disagree with the age of the aerial photograph.
* [Overture Maps building tiles](https://docs.overturemaps.org/examples/overture-tiles/) supply visible footprints and parts at level 14.
  [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Overture Maps Foundation and sources](https://docs.overturemaps.org/attribution/), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  3DAir reads ranges from one published release per session, with 2026-12-16.0 as the catalog fallback.
  Overture publishes these tiles for inspection and does not promise a production basemap.
  Reported heights can be estimates.
  Missing heights use 3.2 m per floor or two floors where the floor count is unknown.
  When present, measured parts, facade paint, material, floor count and roof shape guide the model.
  Roof pitches, glazing, door patterns, lights and finishes can be inferred.
  For OpenStreetMap parts with a single sloping plane the [OSM bearing](https://wiki.openstreetmap.org/wiki/Key:roof:direction) points downhill.
  The generic [Overture part schema](https://docs.overturemaps.org/schema/reference/buildings/building_part/) describes the direction of a ridge.
  The viewer limits its slope interpretation to the identified OSM source.
  Convex pyramidal roofs with a supplied rise taper to a point.
  A flight near One World Trade Center exercises both cases.
  Its sloping glass comes from four mapped triangular parts around a square core.
  [SOM's account of the design](https://www.som.com/projects/one-world-trade-center/) describes the rotated square top and octagonal middle.
  Overture reports 417 m at the parapet and 541 m at the tip.
  The model inherits the survey's rounding, simplified spire and estimated floors.
* The [East River spans](../src/earth/crossings.js) use six tower centres and heights from the Overture Maps buildings release 2026-12-16.0.
  The centres are bounding-box midpoints of the tall bridge footprints in level 14 vector tiles, rounded to six decimal places.
  The tower data in that file remains available under ODbL 1.0, © OpenStreetMap contributors and Overture Maps Foundation and sources.
  NYC DOT publishes the lengths of the [Brooklyn](https://www.nyc.gov/html/dot/html/infrastructure/brooklyn-bridge.shtml), [Manhattan](https://www.nyc.gov/html/dot/html/infrastructure/manhattan-bridge.shtml) and [Williamsburg](https://www.nyc.gov/html/dot/html/infrastructure/williamsburg-bridge.shtml) spans.
  The first and last bridges use the published 135 ft centre clearance.
  The renderer estimates the other clearance, approach lengths, deck profiles, widths, materials, portals, cables, hangers and lights.
  It places the local sea surface at the EGM96 separation at each midpoint.
  These are simplified illustrations.
  They do not establish a safe clearance.

### Newark data for a future airport model

The [New Jersey 2025 orthophoto index](https://www.nj.gov/njgin/edata/imagery/) and [Northeast NJ Post-Sandy 2014 LiDAR index](https://www.nj.gov/njgin/edata/elevation/) both cover the recorded UAL441 position and the location of the earlier prediction. The imagery grid is NAD83 New Jersey US survey feet. The LiDAR grid is NAD83(2011) UTM zone 18N with NAVD88 heights. A future scenery build needs a vertical datum conversion.

| Area | 2025 aerial imagery tile | 2014 classified laser scan and elevation tile |
| --- | --- | --- |
| Near KEWR 22L report | J7B7_SE | 18TWL700045 |
| Old projection near parking | J7B15_NW | 18TWL685015 |

We checked the two source indexes, asset availability and the GeoTIFF headers. Each imagery tile has 5,000 × 5,000 samples at 0.5 ft spacing. The imagery can texture an independently built surface. The older ground data can help establish the slope. Newer construction and individual vehicle details need separate verification. These datasets are candidates, separate from the current renderer.

## Aircraft sources

The [License page](http://127.0.0.1:5183/license.html) identifies each exterior, paint source and photo credit. Follow [the public build guide](https://github.com/Tokens4Humanity/3DAir/blob/main/docs/AIRCRAFT-RIGHTS.md) for the corresponding public source inputs and local changes. No private invitation is needed for these sources.

The [JetBlue A320 layer](../src/jetblue.js) redraws the main body, blue nacelles and overwing exits in the LiveSFO A320 texture layout. Two photographs of N708JB were visual references for the [nose and engines](https://www.jetphotos.com/photo/12243653) and the [registration, exits and fin](https://www.jetphotos.com/photo/12156807). No photo pixels are part of the kit. The wave design is approximate, and the available exterior has short wingtip fences. Other JetBlue A320s use representative airline art. The three A320 kits have separate coordinates for erasing the original registration before applying the one from the feed.

The United 767-400ER uses the B764 exterior and [Naviat’s United 2019 paint](https://github.com/naviat-dev/FG-Liveries/blob/eae9eaf1d079afd4a558ad115209d25cf9346205/767/UAL7.png) under GPLv2. The [build script](../tools/b764-united.mjs) retains the fin, engines and belly stripe, redraws the titles and exits at the longer fuselage stations, and separates the exterior glass from the silver fittings. The 4096 × 4096 atlas combines new vector detail with the original 2048 × 2048 artwork. The live registration is drawn in the browser. [Sakiko Togawa’s photograph of N76065](https://www.jetphotos.com/photo/12106059) was a visual reference only.

The [glazing step](../tools/b764-glazing.mjs) splits 92 existing panes from the hardware and fits 22 more to the fuselage. This shared exterior is an approximation of the window and exit positions on the two aircraft. Delta’s 767-400ER paint comes from the existing FlightGear 767 source. Its printed window row and the donor registration were removed. The browser adds the selected registration to the revised kit. [Shion_axt’s photo of N839MH](https://www.jetphotos.com/photo/12012795) informed the placement. Both kits keep the model exterior only. [IAC](https://iac.aero/united-we-stand/) documents United’s small nose inscription.

* The [Flightradar24 repository](https://github.com/Flightradar24/fr24-3d-models/tree/dd53267690c6a4ecbb290a3acf0284333a5d68a9) supplied 40 real-world exterior models from FlightGear. These are converted to glTF 2, adapted and organized by material and type. The unrelated fictional model was excluded. The [aircraft source manifest](../assets/aircraft-sources.json) identifies the exact Git inputs, [FGAddon](https://sourceforge.net/p/flightgear/fgaddon/HEAD/tree/trunk/Aircraft/) files at revision 22010, and the [light aircraft archive](https://airtraffic.stream/fleet/light-planes-source.zip).
* [LiveSFO corresponding source](https://github.com/LiveSFO/fleet-source/releases/tag/index-2026-12-25) supplied detailed exterior geometry, paints, sources, rigging and tooling. 3DAir produced 206 detailed exports, including two extra A320 configurations. The publisher’s 204 entries and these exports overlap. They should never be added as separate fleets. Modifications include removing internal meshes, reconstructing 777 glazing, reseating the E195-E2 pylon, correcting paint positions and fitting engine inlets. See [authors, individual terms and source URLs](../public/fleet/credits.json).
* The [general aviation manifest](../public/data/ga-credits.json), [reference profile manifest](../public/data/reference-credits.json) and [model catalog](../public/data/catalog.json) record credits, revisions, metadata, sources and limitations. The GPL copies are included for [version 2](../public/models/GPL-2.0.txt) and [version 3](../public/models/GPL-3.0.txt). Keep notices, model-specific credits, the editable sources and corresponding build inputs with the local project. Review each asset and data provider’s terms before external distribution.
* Some airline finishes are historical or inferred. The [artwork index](../public/marks/credits.json) lists the original marks, author pages and changes, including materials adapted from FlightGear liveries. The [source checksums](https://huggingface.co/datasets/tokens4humanity/3DAir/blob/main/assets/materials/marks/origins.json) accompany the source artwork. Airline marks belong to their owners. Each illustrated wrap is rendered in the browser with separate port and starboard text.
* The fine enamel normal and roughness map was derived from a fal-generated neutral paint sample. See [the material record](https://huggingface.co/datasets/tokens4humanity/3DAir/blob/main/assets/materials/clearcoat.json) and [the texture preparation script](../tools/finish.mjs). No generated photo substitutes for a surveyed aircraft, registration or location.

## Exterior mechanisms and sound

* The E-Jet kits reuse wheel and strut geometry from the [FlightGear E-jet-family models](https://github.com/FGMEMBERS/E-jet-family/tree/45be9f83c479c5df6a03b117513aae740ffe9cc3/Models) in `erj170.ac`, `erj175.ac`, `erj190.ac` and `erj195.ac`. The Blender worker fits them to the archived skins and adds hub, axle and brake details. Retain the source attribution and licence with the model.
* The wheelbase and main gear track follow the airport planning footprints for the [E170](https://studylib.net/doc/25906432/apm-e170) (10.62 m and 5.20 m), [E175](https://data.ntsb.gov/Docket/Document/docBLOB?FileExtension=pdf&FileName=DCA20IA014+Attachment+2+-+Embraer+175+Airport+Planning+Manual-Rel.pdf&ID=13691419) (11.40 m and 5.20 m) and [E190](https://embraer.com/media/jwsj1u1u/e190apm_apm_190-1.pdf#page=114) (13.83 m and 5.94 m). The E195 fit uses an estimated 14.63 m wheelbase and 5.94 m track. The main tyres sit in visible recesses when stowed, as on the [first-generation E170](https://aviatorinsider.com/airplane-brands/embraer-170/).
* For the other 40 archive kits, [the fit table](../tools/landing-gear-spec.json) combines measurements on the source exteriors with reference dimensions from the [FAA Aircraft Characteristics Database](https://www.faa.gov/airports/engineering/aircraft_char_database). Door geometry, joint travel and clearances are visual estimates. The An-225 uses its existing wheel sets and door panels.
* The detailed A220 wheel positions follow the [Airbus landing gear footprint, Tables 4 and 5](https://mediaassets.airbus.com/pm_38_945_945825-4xwkn1oo4y.pdf?fileName=a220-aircraft-characteristics-publication-acp-oct-2026.pdf#page=159). Both sizes have a 6.731 m main gear track. The wheelbases used here are 13.0988 m and 15.2324 m. The [Airbus recovery illustrations](https://mediaassets.airbus.com/pm_38_948_948552-rtab4gxqvs.pdf?fileName=aircraft-recovery-publication-arp-for-a220-dec-2026.pdf#page=562) informed the struts and wheel details. The short A220 retains its existing door geometry. The long version needed new doors.
* The 767 uses a 9.30 m main gear track and the long or short wheelbase shown in [Boeing 767 airport planning, section 7.2](https://www.boeing.com/content/dam/boeing/v2/airports/acaps/767_REV_K.pdf?pubDate=20261114#page=193). The wheel wells, panel cuts, folded stays and hinge travel are visual reconstructions based on the open models. Animation timing and intermediate poses are estimates.
* The exterior A220 fan uses the [Pratt & Whitney 73-inch diameter](https://prd-sc102-cdn.rtx.com/-/media/pw/products/commercial-jet-engines/pratt-and-whitney-gtf/family/files/pw_gtf_pc_pw1500g_2021_web.pdf#page=2) and the [18-blade layout described in the CSeries powerplant manual](https://www.scribd.com/document/492445827/Airbus-A220-Technical-Training-Manual-Powerplant-Bombardier-CSeries-CS300). The [A220 simulation pilot guide, page 93](https://docs.synapticsim.com/pilot-guide.pdf#page=93) shows the spinner marking and metallic leading edges. The blade contours, clearance, surface details and inlet depth are illustrative. Blender fits the rim and checks the sweep. The model contains the visible front surfaces only.
* Engine, exhaust, airflow, propeller and rotor effects were generated for this viewer with Sound. The [manifest](../public/sound/sources.json) records the source and processed checksums. The browser uses the aircraft type and camera pose to mix these effects. They are representative effects for propulsion families. The flight data supplies neither sound recordings nor engine speeds.

## Design references

The [reference index](../assets/reference-index.json) identifies 81 files with hashes. [Boeing airport planning drawings](https://www.boeing.com/commercial/airports/3-view) and [Airbus aircraft characteristics](https://www.aircraft.airbus.com/en/customer-care/fleet-wide-care/airport-operations-and-aircraft-characteristics/aircraft-characteristics) establish dimensions and clearances. The files stay in the local reference folder. No production CAD is represented as available here.

The [Airbus A320 manual, July 2026](https://mediaassets.airbus.com/pm_38_916_916266-iujedqawwy.pdf?fileName=aca32001-jul-2026-2.pdf) informed the wheel positions, external fittings, doors and light placement. See sections 2-2-0, 2-7-0, 2-10-0 and 2-12-0. The [GKN CFM56-5A fan blade sheet](https://www.gknaerospace.com/media/jmuf32qi/cfm-56-5a-fan-blade.pdf) informed the 36-blade fans. The [FlyByWire lighting reference](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/flight-deck/ovhd/ext-lt/) describes a slat-dependent logo-light configuration. The viewer estimates that state from speed and height. Actual switches, engine speeds and flap positions are unavailable in these tracks. [Delta A320 N357NW](https://registry.faa.gov/AircraftInquiry/Search/NNumberResult?nNumberTxt=N357NW) is a registration example. [Boeing 717 airport planning](https://www.boeing.com/content/dam/boeing/v2/airports/acaps/717.pdf) and [Rolls-Royce BR715](https://www.rolls-royce.com/products-and-services/civil-aerospace/narrowbody-and-regional/br715.aspx) informed the new 717.

The closest precedent is [Flightradar24’s enhanced 3D view](https://www.flightradar24.com/blog/inside-flightradar24/introducing-enhanced-3d-view-on-flightradar24/). The company [describes its agreement with Infinite Flight](https://www.flightradar24.com/blog/inside-flightradar24/new-3d-models-liveries/). The [public Infinite Flight organization](https://github.com/orgs/infiniteflight/repositories) did not expose a downloadable fleet during this review. The [suggested Sketchfab A320](https://sketchfab.com/3d-models/airbus-a320-airplane-highly-detailed-ae3d357729a44f278f9ef9326977504a) was marked unavailable for download in [its API metadata](https://api.sketchfab.com/v3/models/ae3d357729a44f278f9ef9326977504a). Neither of these sources contributed proprietary meshes.
