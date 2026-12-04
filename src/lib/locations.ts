import type { DistrictId } from "./calc.ts";

// Representative points only. The circles on the map do not delineate official boundaries.
export const districtLocations = {
  center: {
    coordinates: [44.8427, 65.5036],
    landmark: "OpenStreetMap city node at Central Square",
    source: "https://www.openstreetmap.org/node/241492821",
  },
  left_bank: {
    coordinates: [44.827146, 65.480384],
    landmark: "Building 46, Left Bank microdistrict",
    source: "https://yandex.kz/maps/ru/21050/kyzylorda/house/sol_zhaghalau_shaghyn_audany_46/YkwYcg9gSk0DQFpufXRzdn1nYg==/",
  },
  merey: {
    coordinates: [44.845880, 65.464807],
    landmark: "Building 12, Merey microdistrict",
    source: "https://yandex.kz/maps/ru/21050/kyzylorda/house/YkwYcgFkQUUAQFpufXR1dHRrZA==/",
  },
  akmeshit: {
    coordinates: [44.853676, 65.470404],
    landmark: "Building 12, Akmeshit microdistrict",
    source: "https://yandex.kz/maps/ru/21050/kyzylorda/house/aqmeshit_yqsham_audany_12/YkwYcgBgTUUDQFpufXR0cnpkYg==/",
  },
  tasboget: {
    coordinates: [44.76946, 65.55484],
    landmark: "OpenStreetMap village node, Tasboget",
    source: "https://www.openstreetmap.org/node/3653299328",
  },
  aray: {
    coordinates: [44.798985, 65.497371],
    landmark: "8 Zhakhaev Street, Aray",
    source: "https://yandex.kz/maps/21050/kyzylorda/house/zhahaev_koshesi_aray_8/YkwYcg5nSkIGQFpufXt4eXVrYQ==/",
  },
  sayakhat: {
    coordinates: [44.800418, 65.554091],
    landmark: "Sayakhat-26 Street",
    source: "https://yandex.kz/maps/ru/21050/kyzylorda/geo/sayakhat_26_koshesi/2365464377/",
  },
  shugyla: {
    coordinates: [44.834344, 65.528821],
    landmark: "Building 54, Shugyla microdistrict",
    source: "https://yandex.kz/maps/ru/21050/kyzylorda/house/shughyla_yqsham_audany_54/YkwYcwVoQUcGQFpufXRydX9nYA==/",
  },
  saulet: {
    coordinates: [44.82045, 65.52569],
    landmark: "Saulet, OpenStreetMap suburb",
    source: "https://www.openstreetmap.org/way/479872568",
  },
  syrdariya: {
    coordinates: [44.789262, 65.524788],
    landmark: "Syrdariya microdistrict map point",
    source: "https://yandex.kz/maps/ru/21050/kyzylorda/geo/syrdariya_yqsham_audany/1508576454/",
  },
  astana: {
    coordinates: [44.7787, 65.53669],
    landmark: "Building 2, Astana microdistrict",
    source: "https://yandex.kz/maps/ru/21050/kyzylorda/house/astana_yqsham_audany_2/YkwYcwRmT0wHQFpufXt2eXtjZA==/",
  },
} as const satisfies Record<DistrictId, { coordinates: readonly [number, number]; landmark: string; source: string }>;
