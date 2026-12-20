import fs from "node:fs";
const p = fs.readdirSync("Reference-old-invite").filter((f) => f.endsWith(".html"))[0];
let h = fs.readFileSync("Reference-old-invite/" + p, "utf8");
h = h.replace(/data:image\/[^"']+/g, "[IMG]");
const lines = h.split("\n");
fs.writeFileSync(".pv-check/ref-stripped.html", lines.join("\n"));
console.log("lines", lines.length);
lines.forEach((l, i) => {
  if (/section|cap|pol|favourite|moment/i.test(l)) {
    console.log(i + 1 + ": " + l.slice(0, 2500));
  }
});
