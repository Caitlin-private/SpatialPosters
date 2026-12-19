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
endpoint returns only title IDs, normalized resolution labels, and normalized
visual/audio format tags. Series responses also include per-episode quality and
format tags. It does **not** return Telegram channel IDs, message IDs, file URLs,
or database credentials.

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
3. If Caitlin has no indexed resolution, SpatialPosters uses JustWatch as a
   resolution-only fallback. JustWatch never supplies HDR/IMAX/Dolby tags.
4. At most three top-right badges are rendered, in this order: resolution,
   visual format, then audio format. Visual priority is IMAX Enhanced, IMAX,
   Dolby Vision, HDR10+, HDR10, HDR, then explicitly detected SDR; audio
   priority starts with Dolby Atmos and DTS:X.
5. If no source returns a resolution or format tag, no metadata badge is added.

For a series poster, Caitlin reports a series-level resolution, visual tag,
or audio tag only when it is present in **every indexed episode with available
streams**. Per-episode values remain separate in the API response, so one 4K
or HDR episode cannot promote the whole show to that badge.

## 4. Notes

- Resolution is parsed from the indexed filename when possible, with the
  stored quality label as fallback. Visual/audio tags are parsed from indexed
  filenames; this integration does not independently probe streams with ffprobe.
- SDR is emitted only when the filename explicitly identifies SDR. Missing HDR
  metadata is never treated as proof of SDR.
- The existing `docker-compose.yaml` bind-mounts `config.env`; add the secret
  there and recreate the Caitlin container.
- JustWatch is a streaming-service fallback, not proof that the title exists
  in Caitlin's own library.
- Keep both applications on HTTPS. Do not put the shared key in client-side
  JavaScript, a public page, or a Stremio manifest URL.
- The API is read-only and uses the dedicated shared secret; it does not grant
  SpatialPosters access to MongoDB or Telegram.
