// The import boundaries of the workspace (@mark1russell7/boundaries): another package is imported only
// through an entry of its package.json. An import cycle in the files of a package fails the check.
// Start the check with `pnpm check:boundaries`.
import { boundaries, type Config } from "@mark1russell7/boundaries";
import spaces from "./spaces.json" with { type: "json" };

const config: Config = boundaries(import.meta.dirname, { spaces, cycles: "error" });
export default config;
