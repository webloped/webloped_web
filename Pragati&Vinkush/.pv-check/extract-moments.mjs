import fs from "node:fs";
const p = fs.readdirSync("Reference-old-invite").filter((f) => f.endsWith(".html"))[0];
const h = fs.readFileSync("Reference-old-invite/" + p, "utf8");
const secStart = h.indexOf("favourite moments");
const sec = h.slice(secStart, secStart + 800000);
const imgs = [...sec.matchAll(/data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/g)].slice(0, 3);
console.log("found", imgs.length);
const names = ["moment-leaning.jpg", "moment-giggling.jpg", "moment-holding-hands.jpg"];
imgs.forEach((m, i) => {
  fs.writeFileSync("assets/" + names[i], Buffer.from(m[1], "base64"));
  console.log(names[i], m[1].length);
});
