#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const sql = fs.readFileSync(
  path.join(__dirname, "..", "src", "worker", "schema.sql"),
  "utf8",
).replace(/--[^\n]*/g, "")
  .replace(/\s+/g, " ")
  .trim();

// Write as a JS module so Wrangler bundles it without tsc.
// This file is generated and .gitignored — schema.sql is the source of truth.
const content = 'export default ' + JSON.stringify(sql) + ";\n";
const outFile = path.join(__dirname, "..", "src", "worker", "schema.js");
fs.writeFileSync(outFile, content);
console.log("Generated " + outFile);
