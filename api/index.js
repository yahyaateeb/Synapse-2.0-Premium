import app from "../src/index.js";
import { connectDB } from "../src/lib/db.js";

export default async function handler(req, res) {
  const isHealth = req.url === "/health" || req.url.startsWith("/health?");
  try {
    await connectDB();
  } catch (error) {
    console.error("Synapse database connection failed:", error);
    // /health must still answer so you can see what is misconfigured.
    if (!isHealth) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(
        `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
        `<title>Synapse is unavailable</title>` +
        `<body style="font-family:system-ui;max-width:560px;margin:15vh auto;padding:0 20px;line-height:1.5">` +
        `<h1>Synapse can't reach its database</h1>` +
        `<p>This is a server configuration problem, not a missing page. Please try again in a minute.</p>` +
        `<p><a href="/health">Check status</a></p></body>`
      );
    }
  }
  return app(req, res);
}
