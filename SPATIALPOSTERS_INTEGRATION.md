# SpatialPosters ↔ Caitlin Stream quality integration

The projects remain independently hosted. Caitlin Stream is the source of truth
for indexed media availability; SpatialPosters generates the poster artwork.

## 1. Configure Caitlin Stream (VPS)

Generate one long random secret (at least 32 random bytes). Add it to the
environment of the Caitlin Stream container:

```env
SPATIALPOSTERS_API_KEY=replace-with-a-long-random-secret
```

Recreate/restart the Caitlin Stream container so the variable is available.
The integration endpoint is:

```text
GET https://YOUR-CAITLIN-DOMAIN/api/integrations/spatialposters/title/movie/550
GET https://YOUR-CAITLIN-DOMAIN/api/integrations/spatialposters/title/series/1399
```

Every request must include `X-SpatialPosters-Key` with the same secret. The
endpoint returns only title IDs, normalized quality labels, and (for series)
per-episode quality. It does **not** return Telegram channel IDs, message IDs,
file URLs, or database credentials.

## 2. Configure SpatialPosters (Vercel)

In the SpatialPosters Vercel project, add these Environment Variables for
Production (and Preview if you use it):

```env
CAITLIN_API_URL=https://YOUR-CAITLIN-DOMAIN
CAITLIN_API_KEY=the-same-secret-as-SPATIALPOSTERS_API_KEY
```

Redeploy SpatialPosters after adding the variables.

If Upstash/Vercel KV is configured, quality responses are cached there for
10 minutes as well as in the function's memory. Without KV, the in-memory
cache still works, but may be reset when Vercel recycles a function instance.

## 3. Quality priority

1. An explicit manual quality set in a SpatialPosters mapping/config remains
   the intentional override.
2. Otherwise, Caitlin's indexed library quality is used when available.
3. If Caitlin has no indexed quality for the title, SpatialPosters falls back
   to JustWatch's streaming-offer quality lookup.
4. If neither source returns a quality, no quality badge is added.

For a series poster, Caitlin reports a series-level quality only when that
quality is present in **every indexed episode**. Per-episode values remain
separate in the API response, so one 4K episode cannot promote the whole show
to a 4K badge.

## 4. Notes

- Caitlin's current index stores the quality label assigned during ingestion
  (for example, 720p, 1080p, or 2160p/4K). This integration reports those
  indexed labels; it does not independently probe the Telegram file stream
  with ffprobe.
- JustWatch is a streaming-service fallback, not proof that the title exists
  in Caitlin's own library.
- Keep both applications on HTTPS. Do not put the shared key in client-side
  JavaScript, a public page, or a Stremio manifest URL.
- The API is read-only and uses the dedicated shared secret; it does not grant
  SpatialPosters access to MongoDB or Telegram.
