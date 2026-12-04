import { fileURLToPath } from "node:url";
import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

function mapEngine() {
  try {
    import.meta.resolve("react-leaflet");
    import.meta.resolve("leaflet");
    return "LeafletEngine.tsx";
  } catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
    return "TileEngine.tsx";
  }
}

export default function config(phase) {
  const name = mapEngine();
  if (phase === PHASE_PRODUCTION_BUILD) console.log("[QalaTwin] map engine:", name);
  /** @type {import('next').NextConfig} */
  const options = {
    poweredByHeader: false,
    devIndicators: false,
    webpack(config) {
      config.resolve.alias["qalatwin-map-engine$"] = fileURLToPath(
        new URL("./src/components/" + name, import.meta.url)
      );
      return config;
    }
  };
  return options;
}
