import { kv } from "@vercel/kv"
import { getJWTitleQuality } from "@/lib/justwatch"

export type CaitlinQuality = {
  source: "caitlin"
  available: boolean
  quality: "4K" | "1080p" | "720p" | "480p" | null
  qualities: string[]
  visual?: string[]
  audio?: string[]
  episodes?: Array<{
    season: number; episode: number; quality: string | null; qualities: string[]
    visual?: string[]; audio?: string[]
  }>
}

export type PosterQualityResult = {
  resolution: string | null
  visual: string[]
  audio: string[]
  source: "caitlin" | "justwatch" | "none"
}

const memory = new Map<string, { value: CaitlinQuality | null; expires: number }>()
const TTL_SECONDS = 10 * 60

async function readCache(key: string): Promise<CaitlinQuality | null | undefined> {
  const hit = memory.get(key)
  if (hit && hit.expires > Date.now()) return hit.value
  memory.delete(key)
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const value = await kv.get<CaitlinQuality | null>(key)
      if (value !== null && value !== undefined) {
        memory.set(key, { value, expires: Date.now() + TTL_SECONDS * 1000 })
        return value
      }
    } catch {
      // KV is an optional persistent cache; the in-memory cache remains usable.
    }
  }
  return undefined
}

async function writeCache(key: string, value: CaitlinQuality | null): Promise<void> {
  memory.set(key, { value, expires: Date.now() + TTL_SECONDS * 1000 })
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try { await kv.set(key, value, { ex: TTL_SECONDS }) } catch { /* best-effort cache */ }
  }
}

export async function getCaitlinQuality(
  mediaType: "movie" | "tv",
  tmdbId: number,
): Promise<CaitlinQuality | null> {
  const baseUrl = process.env.CAITLIN_API_URL?.trim().replace(/\/$/, "")
  const apiKey = process.env.CAITLIN_API_KEY?.trim()
  if (!baseUrl || !apiKey) return null

  const key = `spatialposters:caitlin-quality:v2:${mediaType}:${tmdbId}`
  const cached = await readCache(key)
  if (cached !== undefined) return cached

  try {
    const controller = AbortSignal.timeout(2500)
    const response = await fetch(
      `${baseUrl}/api/integrations/spatialposters/title/${mediaType === "movie" ? "movie" : "series"}/${tmdbId}`,
      { headers: { "X-SpatialPosters-Key": apiKey }, signal: controller, cache: "no-store" },
    )
    if (!response.ok) {
      await writeCache(key, null)
      return null
    }
    const data = await response.json() as CaitlinQuality
    const result = data?.source === "caitlin" && data.available ? data : null
    await writeCache(key, result)
    return result
  } catch {
    await writeCache(key, null)
    return null
  }
}

/**
 * Caitlin supplies resolution + format tags; JustWatch is resolution-only fallback.
 */
export async function resolvePosterQuality(
  mediaType: "movie" | "tv",
  tmdbId: number,
  title: string,
  region: string,
): Promise<PosterQualityResult> {
  const local = await getCaitlinQuality(mediaType, tmdbId)
  let resolution = local?.quality ?? null
  let source: PosterQualityResult["source"] = local ? "caitlin" : "none"

  if (!resolution) {
    try {
      const fallback = await getJWTitleQuality(
        tmdbId,
        mediaType === "movie" ? "MOVIE" : "SHOW",
        title || null,
        region || "IN",
        AbortSignal.timeout(4500),
        "en-IN",
      )
      // JustWatch's "SD" is too broad to claim a specific poster resolution.
      resolution = fallback === "SD" ? null : fallback
      if (resolution) source = "justwatch"
    } catch {
      // Keep Caitlin visual/audio metadata even if JustWatch is unavailable.
    }
  }

  return {
    resolution,
    visual: local?.visual ?? [],
    audio: local?.audio ?? [],
    source,
  }
}
