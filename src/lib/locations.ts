import type { DistrictId } from "./calc";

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
} as const satisfies Record<DistrictId, { coordinates: readonly [number, number]; landmark: string; source: string }>;
