# QalaTwin · Қызылорда

**Қазақша.** QalaTwin — InnoFest Qyzylorda 2026 байқауының S-3 кейсіне арналған жоба. Картадан Қызылорданың 11 аумағының бірін таңдап, сол аумақтың құрылыс жоспарына тұрғын үй, мектеп немесе сауда орталығын қосыңыз. Жүйе жолдарға, су және электр желілеріне түсетін қосымша жүктемені есептейді. Жасанды интеллект жүктемені азайту шараларын ұсынады, ал калькулятор олардың әсерін тексереді. Көрсетілімде модельдік деректер қолданылады.

**По-русски.** QalaTwin — проект для кейса S-3 конкурса InnoFest Qyzylorda 2026. Выберите один из 11 районов Кызылорды и добавьте жилой дом, школу или торговый центр. Карта покажет, как изменится нагрузка на дороги, водопровод и электросеть. ИИ предложит меры, а калькулятор проверит их эффект. Для демонстрации используются модельные данные.

QalaTwin lets you ask what happens to a district's roads, water supply and electricity supply if you build there. Choose a planning area, add a residential complex, school or shopping center, and read the projected load next to the current load. Adding another building combines their demand. The ranking compares that same plan across all 11 planning areas.

For a first run, try the worked example in Center. A 12-floor building with 1,200 residents raises transport load from 87.5% to 93.5% in the demonstration data. That crosses the 90% critical threshold. The ranking shows how the same building would affect other areas. The AI explains the bottleneck and can suggest measures whose effects the calculator verifies.

**All infrastructure measurements and capacities in this demonstration are synthetic.** The coefficients are illustrative. The map points represent planning areas for this exercise.

## Explore the map

Run the Center housing example, open **Water pipes**, and select **Current** and then **With plan**. Center's pipe carries 3,200 m³/day before construction and 3,440 m³/day with the added residents. Select the upstream branch at Shugyla to see the same additional 240 m³/day alongside demand from the other areas it serves.

| Map layer | What you can explore |
| --- | --- |
| Districts | Select a district to see its existing infrastructure load and edit its building plan. Expand the map to give the district markers more space. |
| Water pipes | Select a pipe or district to compare flow, capacity, utilization and the areas supplied by that branch. |
| Junctions | Select a junction, pick a traffic period and press Play or step forward five seconds. Adjust the main road's share of green time and compare the queues on both approaches at the same elapsed time. |
| Power feeders | Select a feeder to compare current and planned electricity demand in MW. A new building also increases demand on each upstream feeder. |

Each utility branch sums the demand and assumed capacities of the areas it supplies. Width indicates how many areas depend on it, and color shows utilization for the selected scenario. The routes are schematic. The junctions use uniform arrivals, empty starting queues and a repeating 60-second signal over five simulated minutes. Changing a setting recalculates the queues from the start so you can compare the same moment under two scenarios. The traffic load indicator shows the busier approach relative to its share of green time.

### Forecast, 3D and other views

| Feature | How to use it |
| --- | --- |
| Forecast timeline | Under the map, press **Play** or drag the slider to project every district's load year by year up to 14 years ahead. Demand grows by 3% a year for transport, 2% for water and 4% for electricity, applied to current demand. Tick **With plan** to include the planned buildings. The counter shows how many districts are critical in that year. |
| Living networks | Water and power routes show their flow, moving faster when a branch is under high or critical load. A district ripples when its load changes. |
| 3D view | Press **3D** above the map to replace the 2D map with a 3D city in MapLibre GL, using OpenFreeMap vector tiles with OpenStreetMap buildings. Markers, labels, plans and map layers behave as in 2D. Planned buildings go up storey by storey: site fence and foundation, the structure with a crane, then the district's risk colour. |
| Describe a project | In the form, open **Describe a project**. Type a description, press **Speak** to dictate it in Kazakh, Russian or English, or choose **Project PDF** to read a project passport. The browser extracts the text of the first three pages with the bundled [pdf.js](public/vendor/pdfjs) and the AI fills in the form for review. **Sample passport** loads a fictional passport for testing. Dictation uses the browser's speech recognition, which sends the recording to the browser's speech service. Chrome and Edge support it. |
| City indicators and load statistics | Tiles under the map summarise critical districts, peak load, the selected district's 24-hour curve, people in the plan, school places and years until critical load. The **Load statistics** panel shows each network by hour, weekday, month and season, without and with the plan. |
| Dark and light theme | The sun and moon button in the header switches themes. Dark is the default. `?theme=light` or `?theme=dark` in the URL sets the theme, and the choice is saved on the device. Printing always uses the light layout. |
| Akimat brief | The print button produces a one-page brief for the city administration with the district, the plan, the loads before and after, the measures, the AI conclusion and signature lines. |

The time profiles in [src/lib/temporal.ts](src/lib/temporal.ts) are illustrative. They model Kyzylorda's summer heat (air conditioning and water), weekday rush hours, school summer holidays and mall evenings. Without a plan, the annual peak equals the current load used elsewhere in the app. With a plan, the statistics peak can be slightly lower than the calculator's figure because a new building's busiest hour does not always coincide with the network's.

The 3D building sites in [src/lib/build-sites.ts](src/lib/build-sites.ts) were chosen from OpenFreeMap vector tiles (OpenMapTiles schema, zoom 14, OpenStreetMap data, December 2026). Each footprint plus 3 m is clear of buildings, streets, railways, water and sports or burial grounds, as close to the district point as possible. Tasboget has no free 80 × 80 m plot within 800 m, so a shopping center planned there uses the least obstructed site. Map data © OpenStreetMap contributors, tiles by [OpenFreeMap](https://openfreemap.org).

### Hospitals, clinics, schools and kindergartens

The district and utility inspectors read a bundled [facility snapshot](data/facilities.json). Each facility counts once under its nearest district marker. A water or power branch sums the facilities assigned to the districts downstream, including its own district. The AI receives those counts and the modelled risks for the submitted plan so it can give higher priority to critical utilities serving hospitals. Map coverage can be incomplete. Confirming an individual building’s utility connections requires records from the utility.

The snapshot was exported on 4 December 2026 from OSM data dated 3 December 2026 at 23:00:51 UTC. The project’s bounding box includes all 11 district markers and Tasboget. The app reads the saved records offline for these counts. [Overpass Asia endpoint](https://ovp.dresel.systems/api-as/interpreter)

The query returned 75 map elements. Review of school grounds, buildings and point markers identified 10 overlapping representations. One ambulance station is outside the four displayed categories. The resulting 64 records comprise 8 hospitals, 6 clinics, 40 schools and 10 kindergartens. Each record includes its OSM element type and numeric ID. The 15 unnamed sites keep an empty name and are included in the counts. Nodes use their mapped coordinates. Ways and relations use the centers of their bounding boxes.

OpenStreetMap maps 40 schools in this snapshot. The official count published for Kyzylorda city is 57 schools. Kindergartens are heavily under-mapped. [Kyzylorda education figures on gov.kz](https://www.gov.kz/memleket/entities/kyzylorda/activities/287)

To reproduce the committed snapshot, use a Node.js build with native TypeScript support and run `node --experimental-strip-types scripts/export-facilities.ts` from the project root. It converts the [original Overpass response](data/sources/kyzylorda-facilities-2026-12-03.overpass.json) offline. Normal deployments use the committed snapshot. To download and process a fresh extract, use the following commands.

```sh
curl --fail --silent --show-error --get 'https://ovp.dresel.systems/api-as/interpreter' \
  --data-urlencode 'data=[out:json][timeout:30][bbox:44.74,65.39,44.91,65.61];(nwr["amenity"~"^(hospital|clinic|school|kindergarten)$"];nwr["healthcare"~"^(hospital|clinic)$"];);out tags center;' \
  --output /tmp/qalatwin-overpass.json
node --experimental-strip-types scripts/export-facilities.ts /tmp/qalatwin-overpass.json
```

The converter omits duplicate school nodes 3333345394, 4312137789, 4616258249 and 10020584245, and ways 398354989, 398354999, 285906795, 450193859, 285906819 and 398251965. The last way encloses two separately mapped schools, both of which are retained. Display names use the first available tag from `name:kk`, `name`, `name:ru` and `name:en`.

The following six health-facility corrections are keyed by OSM type and ID in `scripts/export-facilities.ts`. The converter also recognizes hospital names containing больница, аурухана, роддом or перинатал, and clinic names containing поликлиника, poliklinika, емхана or амбулатория. Ambulance stations are excluded.

| OSM element | Mapped name | Original tag | Snapshot decision |
| --- | --- | --- | --- |
| way/285767463 | Городской Роддом | clinic | hospital |
| relation/6719887 | Областная инфекционная больница | clinic | hospital |
| way/452054709 | ЖД Больница | clinic | hospital |
| way/454255392 | Перинатальный центр | clinic | hospital |
| node/4118397492 | No 3 Kalalık poliklinika | hospital | clinic |
| way/465605327 | Жедел жәрдем станциясы | hospital | Excluded as an ambulance station |

The facility dataset is © OpenStreetMap contributors and distributed under the Open Database License 1.0. [OpenStreetMap attribution](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

<!-- public-release:start -->

<https://main-iai.tail9b1bdc.ts.net:8443/>

![Scan to open QalaTwin](public/release-qr-c0afd419d0b8aa25.svg)

<!-- public-release:end -->

## Run on the GPU server

Use Node.js 22.14 or later, npm, a running Ollama service and an installed local chat model. On the first deployment, clone the project from GitHub.

```sh
mkdir -p ~/myproj
cd ~/myproj
git clone https://github.com/GitHubGM/QalaTwin.git
cd QalaTwin
```

For an existing checkout, update it with `cd ~/myproj/QalaTwin && git pull --ff-only`. Then install the locked packages, test the installed GPU model and build the application.

```sh
npm ci && npm run setup:local && npm run build
```

Setup discovers the installed model tags, tests a short response in Kazakh and saves the selected tag in the server's ignored `.env.local`. You can also specify an installed tag with `npm run setup:local -- <installed-tag>`. The default Ollama address is `http://127.0.0.1:11434`. Custom installations can set `OLLAMA_BASE_URL` and, when required by their reverse proxy, `OLLAMA_API_KEY`. See [.env.example](.env.example).

With PM2 installed, start the first build as the service user and save its process list.

```sh
pm2 start npm --name qalatwin -- start -- --hostname 127.0.0.1 --port 3000
pm2 save
```

After a successful update build, run `pm2 restart qalatwin --update-env`. These commands assume the PM2 process is named `qalatwin`. For an existing systemd installation, restart its configured unit instead, for example `sudo systemctl restart qalatwin.service` for a unit with that name.

Point the server's public HTTPS reverse proxy at `127.0.0.1:3000` and keep Ollama on its local interface. If you use Caddy, the site block below takes your own hostname in the first line. Point that hostname's DNS record at the server. Run the Next.js process under your existing service manager for a persistent deployment.

```caddyfile
YOUR_PUBLIC_HOSTNAME {
    reverse_proxy 127.0.0.1:3000
}
```

Open the public URL from a phone or private window. Run the housing example, switch languages with the report open, and verify the model tag under the newly generated report. If the public address changes, run `npm run release:url -- <new-public-URL>` to update this README and its QR code. The entry point for local development is `npm run dev`.

### Optional cloud fallback

Ollama handles requests first. To enable a second provider, set all three values in the server's `.env.local` and restart the app. Replace the placeholders with a provider key and a model ID available to that key that supports JSON object output. Leaving any value empty disables cloud calls.

```dotenv
AI_FALLBACK_BASE_URL=https://api.groq.com/openai/v1
AI_FALLBACK_API_KEY=<server-side-provider-key>
AI_FALLBACK_MODEL=<enabled-model-id>
```

For Gemini, use `https://generativelanguage.googleapis.com/v1beta/openai` as the base URL and supply the corresponding Gemini key and model. When fallback runs, the cloud provider receives the same scenario or building description and instructions as Ollama. The server appends `/chat/completions` and validates the cloud response with the same checks as the local response. [Groq documentation](https://console.groq.com/docs/openai) · [Gemini documentation](https://ai.google.dev/gemini-api/docs/openai)

## What the numbers mean

The data is in [data/districts.json](data/districts.json). Each capacity and its current demand use the same unit. The following coefficients describe **additional demand per person**.

| Object | Meaning of people | Transport (veh/h) | Water (m³/day) | Electricity (kW) |
| --- | --- | ---: | ---: | ---: |
| Residential complex | Residents | 0.12 | 0.20 | 0.50 |
| School | Pupils | 0.10 | 0.025 | 0.20 |
| Shopping center | Daily visitors | 0.06 | 0.01 | 0.15 |

1. For each object, multiply the number of people by its coefficient. Multiply added electricity demand by 1.1 when the object has more than five floors and divide by 1,000 to convert kW to MW. Sum each network's demand across the plan.
2. Before load is `100 × current / capacity`. After load is `100 × (current + added) / capacity`. Demand increase is `100 × added / current`.
3. A load below 75% is normal, 75% through 90% inclusive is high, and a load strictly above 90% is critical. Classification uses the unrounded value. The screen displays one decimal place.
4. Headroom is the smallest, across the three networks, of `floor((0.9 × capacity − current − already_planned) / demand_per_person + 1e-9)`, limited to a minimum of zero. It uses the chosen object type and floor count. Ranking sorts the areas by their largest projected load, lowest first.

For a 12-floor residential complex with 1,200 residents, the calculated increase is 144 veh/h, 240 m³/day and 0.66 MW. Center transport reaches 93.5%, Merey water reaches 93.4%, and Akmeshit electricity reaches 97.7%. Left Bank ranks first. A three-floor shopping center with 3,000 daily visitors ranks best in Tasboget.

## Architecture and AI

The Next.js App Router serves a TypeScript and Tailwind CSS interface. A clean installation uses React Leaflet with OpenStreetMap street tiles. The 3D view loads MapLibre GL JS 5.24.1 from the jsDelivr CDN and the OpenFreeMap Liberty style on demand. The production build prints the selected map engine. District markers, schematic networks and planning controls also work when street tiles are unavailable.

Each circle marks a representative point from OpenStreetMap or a published local map. The coordinates, landmark names and source links are recorded in [src/lib/locations.ts](src/lib/locations.ts).

Kazakh is the default. The interface, district labels, validation, methodology and print report are available in Kazakh, Russian and English. The URL parameters `?lang=kk`, `?lang=ru` and `?lang=en` take precedence over the saved language.

The browser sends the district ID, planned objects and language to `POST /api/analysis`. The server validates these inputs with a strict Zod schema, recalculates district loads and rankings, and supplies those figures and the measure catalog to the model. Screen and print reports identify the model and provider that produced the final report.

For each round, the calculator clamps proposed measures to their catalog limits and applies the full set to the original plan. If any network still exceeds 90%, the model receives the verified loads, its clamped measures and the catalog limits. It can revise its proposal up to twice after the first round. Refinement ends as soon as all loads are at or below 90% or its 60-second budget from the start of the request expires. The AI panel shows the highest load in each verified round. The final report uses the last completed round and displays any remaining critical loads.

The model is asked to prefer the lowest-cost set that brings all loads to 90% or below. The screen and print report show **synthetic cost and lead-time estimates** for the final verified measures. Each catalog rate is in million KZT per unit of added capacity (veh/h, m³/day or MW) or per percentage point of new demand saved. The calculator sums each clamped amount multiplied by its rate. It uses the longest individual lead time in months, assuming work can proceed in parallel. For example, adding 200 m³/day of water capacity at 0.15 million KZT per unit gives an illustrative cost of 30 million KZT and a lead time of six months.

A model call allows up to two local attempts. Invalid or truncated output triggers a correction. With cloud fallback enabled, a local connection error or timeout switches directly to the cloud, which gets up to two attempts. Each attempt has a 30-second timeout within a 95-second request deadline. If all attempts fail, both AI endpoints return HTTP 503 with `{"error":"ai_unavailable"}`. The dashboard reports the outage and the calculated results and ranking remain available. The form uses `POST /api/parse` to extract building details from a description for the user to review.

Plans are held in the browser tab for the current session. Refreshing clears them. Language and theme preferences are saved on the device. Ollama configuration is server-side. Local model documentation is available in the [Ollama API reference](https://docs.ollama.com/api/chat) and [structured output guide](https://docs.ollama.com/capabilities/structured-outputs).

## Verification and next steps

`npm test` checks calculation examples, threshold boundaries, headroom, cumulative demand, verified measures, language key parity and server API behavior. The API contract tests use isolated test responses. Live model verification runs against the selected installation during setup and through the dashboard. `npm run typecheck` checks TypeScript, and `npm run build` produces the production server.

The next step toward operational planning is to agree on measured district demand and rated capacities with local utilities, validate coefficients against applicable engineering standards, and replace demonstration areas with approved boundaries. Extend to additional districts after those inputs are available.

## Team & roles

- Galymzhan — full-stack development
- Askhat — technology stack and pitching
- Laura — design

## District map references

Markers show representative points for the planning areas. The circle size is symbolic. Street tiles come from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). When tiles cannot load, district selection and the coordinate-based risk overlays remain available. The city’s [microdistrict naming decision](https://law.gov.kz/api/documents/59766/rus/download/pdf#page=2) and [municipal district descriptions](https://www.gov.kz/org/kyzylorda-kzo/activities/92975?lang=ru) document the names of the added neighborhoods. All network figures are illustrative inputs.

| Planning area | Latitude, longitude | Reference point |
| --- | --- | --- |
| Center | 44.84270, 65.50360 | [OpenStreetMap city node at Central Square](https://www.openstreetmap.org/node/241492821) |
| Left Bank | 44.827146, 65.480384 | [Building 46, Left Bank microdistrict](https://yandex.kz/maps/ru/21050/kyzylorda/house/sol_zhaghalau_shaghyn_audany_46/YkwYcg9gSk0DQFpufXRzdn1nYg==/) |
| Merey | 44.845880, 65.464807 | [Building 12, Merey microdistrict](https://yandex.kz/maps/ru/21050/kyzylorda/house/YkwYcgFkQUUAQFpufXR1dHRrZA==/) |
| Akmeshit | 44.853676, 65.470404 | [Building 12, Akmeshit microdistrict](https://yandex.kz/maps/ru/21050/kyzylorda/house/aqmeshit_yqsham_audany_12/YkwYcgBgTUUDQFpufXR0cnpkYg==/) |
| Tasboget | 44.76946, 65.55484 | [OpenStreetMap village node](https://www.openstreetmap.org/node/3653299328) |
| Aray | 44.798985, 65.497371 | [8 Zhakhaev Street, Aray](https://yandex.kz/maps/21050/kyzylorda/house/zhahaev_koshesi_aray_8/YkwYcg5nSkIGQFpufXt4eXVrYQ==/) |
| Sayakhat | 44.800418, 65.554091 | [Sayakhat-26 Street](https://yandex.kz/maps/ru/21050/kyzylorda/geo/sayakhat_26_koshesi/2365464377/) |
| Shugyla | 44.834344, 65.528821 | [Building 54, Shugyla microdistrict](https://yandex.kz/maps/ru/21050/kyzylorda/house/shughyla_yqsham_audany_54/YkwYcwVoQUcGQFpufXRydX9nYA==/) |
| Saulet | 44.82045, 65.52569 | [Saulet, OpenStreetMap suburb](https://www.openstreetmap.org/way/479872568) |
| Syrdariya | 44.789262, 65.524788 | [Syrdariya microdistrict map point](https://yandex.kz/maps/ru/21050/kyzylorda/geo/syrdariya_yqsham_audany/1508576454/) |
| Astana | 44.7787, 65.53669 | [Building 2, Astana microdistrict](https://yandex.kz/maps/ru/21050/kyzylorda/house/astana_yqsham_audany_2/YkwYcwRmT0wHQFpufXt2eXtjZA==/) |
