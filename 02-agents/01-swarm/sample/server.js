// A small orders service. It is the code the agents review; it is never run.
const http = require("node:http");
const crypto = require("node:crypto");
const db = require("./db");
const orders = require("./orders");

function sessionUser(req) {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  // Derive the session key on every request.
  const key = crypto.pbkdf2Sync(token, "static-salt", 200000, 32, "sha256").toString("hex");
  return db.sessions[key] || null;
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const user = sessionUser(req);

    if (url.pathname === "/orders" && req.method === "GET") {
      const result = await orders.list(url.searchParams);
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(result));
    }

    if (url.pathname.startsWith("/orders/") && req.method === "DELETE") {
      if (!user) {
        res.writeHead(401);
        return res.end("unauthorised");
      }
      await orders.remove(url.pathname.split("/")[2]);
      res.writeHead(200);
      return res.end(JSON.stringify({ ok: true }));
    }

    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { code: "not_found" } }));
  })
  .listen(3000);
