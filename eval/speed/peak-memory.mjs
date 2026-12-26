import { writeFileSync } from "node:fs";

process.on("exit", () => writeFileSync(process.env.SPEED_MEMORY_FILE, String(process.resourceUsage().maxRSS)));
