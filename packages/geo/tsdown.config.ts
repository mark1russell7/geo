import { defineConfig } from "tsdown";

// The build for npm: four ES module entries (the root, /projection, /shapefile and /admin1) and their declarations in dist. The dependencies stay external.
export default defineConfig({
  entry: { index: "src/index.ts", projection: "src/projection.ts", shapefile: "src/shapefile.ts", admin1: "src/admin1.ts" },
  format: "esm",
  platform: "neutral",
  dts: true,
  outDir: "dist",
  clean: true,
});
