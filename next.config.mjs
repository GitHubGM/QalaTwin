import { fileURLToPath } from "node:url";

function mapEngine() {
  try {
    import.meta.resolve("react-leaflet");
    import.meta.resolve("leaflet");
    return "LeafletEngine.jsx";
  } catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
    return "TileEngine.tsx";
  }
}

/** @type {import('next').NextConfig} */
const config = {
  poweredByHeader: false,
  devIndicators: false,
  webpack(config) {
    config.resolve.alias["qalatwin-map-engine$"] = fileURLToPath(
      new URL("./src/components/" + mapEngine(), import.meta.url)
    );
    return config;
  }
};
export default config;
