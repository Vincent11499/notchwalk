// Pack the exact JS used by Node into a standalone file for file:// use.
import { readFileSync, writeFileSync } from "node:fs";
import { queries } from "./examples.mjs";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");
const rules = Object.fromEntries(Object.keys(queries).map(rule => [rule, {
  body: read("cards/" + rule + "/SKILL.md").trim().split("\n\n").slice(1),
  verified: JSON.parse(read("proof/" + rule + "/verify.json")),
  cite: JSON.parse(read("proof/" + rule + "/cite.json"))
}]));
const script = [read("walk.mjs"), read("examples.mjs")].join("\n").replace(/^export /gm, "") +
  "\nconst rules = " + JSON.stringify(rules).replaceAll("<", "\\u003c") + ";\n";
const html = read("sheet.html").replace("/* INLINE */", () => script);
if (process.argv.includes("--check")) {
  if (read("notchwalk.html") !== html) throw Error("Run node viewer.mjs to refresh the worksheet.");
} else {
  writeFileSync(new URL("notchwalk.html", import.meta.url), html);
}
