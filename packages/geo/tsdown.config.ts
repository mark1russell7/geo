import { defineConfig } from "tsdown";

// The build for npm: five ES module entries (the root, /projection, /shapefile, /admin1 and /fips) and their declarations in dist. The dependencies stay external.
export default defineConfig({
  entry: { index: "src/index.ts", projection: "src/projection.ts", shapefile: "src/shapefile.ts", admin1: "src/admin1.ts", fips: "src/fips.ts" },
  format: "esm",
  platform: "neutral",
  dts: true,
  outDir: "dist",
  clean: true,
});
