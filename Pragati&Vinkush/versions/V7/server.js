/* Tiny static server for the wedding invite: node server.js */
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const port = process.env.PORT || 3000;
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4"
};

const server = http.createServer(function (req, res) {
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  const file = path.normalize(path.join(root, urlPath));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) { res.writeHead(404); return res.end("Not found"); }
    const ext = path.extname(file).toLowerCase();
    const noCache = ext === ".html" || ext === ".css" || ext === ".js";
    const headers = {
      "Content-Type": types[ext] || "application/octet-stream",
      "Cache-Control": noCache ? "no-cache" : "public, max-age=86400",
      "Accept-Ranges": "bytes"
    };
    /* Range support so browsers (and iOS Safari) can seek the song to 10s */
    const range = req.headers.range;
    const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
    if (m && (m[1] || m[2])) {
      const total = st.size;
      let start, end;
      if (m[1] && m[2]) { start = +m[1]; end = +m[2]; }
      else if (m[1]) { start = +m[1]; end = total - 1; }
      else { start = Math.max(0, total - +m[2]); end = total - 1; }
      if (isNaN(start) || isNaN(end) || start > end || start >= total) {
        res.writeHead(416, { "Content-Range": "bytes */" + total });
        return res.end();
      }
      end = Math.min(end, total - 1);
      headers["Content-Range"] = "bytes " + start + "-" + end + "/" + total;
      headers["Content-Length"] = end - start + 1;
      res.writeHead(206, headers);
      fs.createReadStream(file, { start: start, end: end }).pipe(res);
      return;
    }
    headers["Content-Length"] = st.size;
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(port, function () {
  console.log("Pragati & Vinkush invite at http://localhost:" + port);
});
