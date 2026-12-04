# QalaTwin · Қызылорда

QalaTwin helps planners, utilities teams and investors compare the effect of a new development on transport, water and electricity in five parts of Qyzylorda. Select a district, add a residential complex, school or shopping center, and compare network loads before and after construction. Add another object to see cumulative demand. The same plan is ranked across all five districts.

**All infrastructure measurements and capacities in this demonstration are synthetic.** The coefficients are illustrative. The map points represent planning areas for this exercise.

<!-- public-release:start -->
The public address will be added after the server deployment. Run `npm run release:url -- <public-URL>` from this checkout to insert the link and its QR code here.
<!-- public-release:end -->

## Run on the GPU server

Use Node.js 22.14 or later, npm and a running local Ollama service. If using the release ZIP, extract it and enter its `QalaTwin` directory on the machine with the GPU. The archive includes the project's original Git history.

```sh
npm install
npm run setup:local
npm test
npm run build
npm start -- --hostname 127.0.0.1 --port 3000
```

Setup reads the actual installed model tags from Ollama. It selects an existing configured tag or a sole Qwen model, and asks you to pick when several are available. It generates a short Kazakh sentence, shows the result, and saves the tested model name in the ignored `.env.local`. You can also select an exact tag with `npm run setup:local -- <installed-tag>`. List installed models with `ollama list`. A stock installation listens on `http://127.0.0.1:11434`. Custom installations can set `OLLAMA_BASE_URL` and, when required by their reverse proxy, `OLLAMA_API_KEY`. See [.env.example](.env.example).

Point the server's public HTTPS reverse proxy at `127.0.0.1:3000` and keep Ollama on its local interface. If you use Caddy, the site block below takes your own hostname in the first line. Point that hostname's DNS record at the server. Run the Next.js process under your existing service manager for a persistent deployment.

```caddyfile
YOUR_PUBLIC_HOSTNAME {
    reverse_proxy 127.0.0.1:3000
}
```

Open the public URL from a phone or private window. Submit the 12-floor, 1,200-resident scenario, switch languages with the report open, and verify the model tag under the newly generated report. For the hackathon submission, run the release URL command above and push this Git history to a public GitHub repository. The entry point for local development is `npm run dev`.

After your public URL works, run the following from the project directory. Replace the URL with the deployed address. The last command uses the GitHub account authenticated with `gh auth login` and creates the requested public repository.

```sh
npm run release:url -- https://YOUR_PUBLIC_HOSTNAME
git add README.md public/release-qr-*.svg
git commit -m "Add the public QalaTwin address and QR code"
gh repo create QalaTwin --public --source=. --remote=origin --push
```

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
4. Headroom is the smallest, across the three networks, of `floor((0.9 × capacity − current − already_planned) / demand_per_person + 1e-9)`, limited to a minimum of zero. It uses the chosen object type and floor count. Ranking sorts all five districts by their largest projected load, lowest first.

For a 12-floor residential complex with 1,200 residents, the calculated increase is 144 veh/h, 240 m³/day and 0.66 MW. Center transport reaches 93.5%, Merey water reaches 93.4%, and Akmeshit electricity reaches 97.7%. Left Bank ranks first. A three-floor shopping center with 3,000 daily visitors ranks best in Tasboget.

## Architecture and AI

The Next.js App Router serves a TypeScript and Tailwind CSS interface. A standard installation uses React Leaflet and OpenStreetMap tiles. A build without the map packages uses a small Web Mercator tile viewer with the same district controls. If the tile service cannot be reached, the markers and planner still work. Map attribution is visible in both viewers.

Center and Tasboget use OpenStreetMap place nodes. Left Bank, Merey and Akmeshit use published addresses within each area. Each circle marks a representative point. The coordinates, landmark names and source links are recorded in [src/lib/locations.ts](src/lib/locations.ts).

Kazakh is the default. The interface, district labels, validation, methodology and print report are available in Kazakh, Russian and English. The URL parameters `?lang=kk`, `?lang=ru` and `?lang=en` take precedence over the saved language.

The browser sends the district ID, planned objects and language to `POST /api/analysis`. The server validates the inputs with Zod and independently recalculates district loads and the ranking. It submits these values, a translated glossary and the allowed measures to the installed Ollama model through `POST /api/chat` with a JSON schema. The report shows the actual model name, generation time and verified after-measure loads.

The model can propose road or utility capacity increases and reductions in new demand. The calculator clamps the proposed amounts and recomputes the results. Critical loads that remain after the measures stay visible. An unavailable or invalid model response is retried once, with a 30-second timeout per attempt. When both attempts fail, the calculated results and ranking remain usable. The form also accepts a natural-language description through `POST /api/parse`. The user reviews the extracted fields before adding the object.

Plans are held in the browser tab for the current session. Refreshing clears them. Language preference is saved on the device. Ollama configuration is server-side. Local model documentation is available in the [Ollama API reference](https://docs.ollama.com/api/chat) and [structured output guide](https://docs.ollama.com/capabilities/structured-outputs).

## Verification and next steps

`npm test` checks calculation examples, threshold boundaries, headroom, cumulative demand, verified measures, language key parity and server API behavior. The API contract tests use isolated test responses. Live model verification runs against the selected installation during setup and through the dashboard. `npm run typecheck` checks TypeScript, and `npm run build` produces the production server.

The next step toward operational planning is to agree on measured district demand and rated capacities with local utilities, validate coefficients against applicable engineering standards, and replace demonstration areas with approved boundaries. Extend to additional districts after those inputs are available.

### District map references

Markers show representative points for the five planning areas. The circle size is symbolic. Street tiles come from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). When tiles cannot load, district selection and the coordinate-based risk overlays remain available.

| Planning area | Latitude, longitude | Reference point |
| --- | --- | --- |
| Center | 44.84270, 65.50360 | [OpenStreetMap city node at Central Square](https://www.openstreetmap.org/node/241492821) |
| Left Bank | 44.827146, 65.480384 | [Building 46, Left Bank microdistrict](https://yandex.kz/maps/ru/21050/kyzylorda/house/sol_zhaghalau_shaghyn_audany_46/YkwYcg9gSk0DQFpufXRzdn1nYg==/) |
| Merey | 44.845880, 65.464807 | [Building 12, Merey microdistrict](https://yandex.kz/maps/ru/21050/kyzylorda/house/YkwYcgFkQUUAQFpufXR1dHRrZA==/) |
| Akmeshit | 44.853676, 65.470404 | [Building 12, Akmeshit microdistrict](https://yandex.kz/maps/ru/21050/kyzylorda/house/aqmeshit_yqsham_audany_12/YkwYcgBgTUUDQFpufXR0cnpkYg==/) |
| Tasboget | 44.76946, 65.55484 | [OpenStreetMap village node](https://www.openstreetmap.org/node/3653299328) |
