# Deploying Synapse on Vercel

1. **MongoDB Atlas -> Network Access**: add `0.0.0.0/0` (Vercel has no fixed IPs). Wait until Active.
2. **Vercel -> Settings -> Environment Variables** (Production): `DB_URI`, `SESSION_SECRET` (32+ random chars),
   `CLOUD_NAME`, `CLOUD_KEY`, `CLOUD_SECRET`. Optional: `DB_MAX_POOL_SIZE=3`.
   URL-encode special characters in the DB password (`@` -> `%40`, `#` -> `%23`).
3. `vercel.json` sets the function region to `bom1` (Mumbai). Change it to the region nearest your Atlas cluster.
4. Push to the production branch, then **Redeploy without build cache** if you changed env vars.
5. Open `https://<your-site>/health`. You want `"ok": true` and `"database": "connected"`.
   Anything else tells you what is missing (the env flags show which variables are set).

Notes
- Serverless request bodies are limited to 4.5 MB, so large PDF uploads through the app will fail on Vercel.
- Database/server errors now show a 503 "temporarily unavailable" page with a reference code. Only real
  missing pages show the "Page Not Found" screen.

## What's new in this build
- `/health` diagnostic endpoint (works even when the DB is down)
- Separate error page for 500/503 so database problems no longer look like a 404
- Global search at `/search` (notes, PYQs, notices; shows most-downloaded when empty)
- Search icon in the navbar, `/` keyboard shortcut, back-to-top button
- `vercel.json`: bundles `src/**` (views) explicitly and pins the region
- Session store connection timeouts capped so cold starts fail fast
