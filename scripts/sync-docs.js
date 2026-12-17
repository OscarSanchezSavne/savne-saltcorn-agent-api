"use strict";

const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const check = process.argv.includes("--check");
const files = ["openapi.json", "SKILL.md"];
let stale = false;
for (const file of files) {
  const source = fs.readFileSync(path.join(root, file));
  const target = path.join(root, "docs", file);
  if (check) {
    if (!fs.existsSync(target) || !source.equals(fs.readFileSync(target))) {
      console.error(`docs/${file} is missing or out of date; run node scripts/sync-docs.js`);
      stale = true;
    }
  } else {
    fs.writeFileSync(target, source);
    console.log(`Updated docs/${file}`);
  }
}
if (stale) process.exitCode = 1;
