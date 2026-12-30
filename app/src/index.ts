/**
 * YouTube API V3 Cloudflare Worker (ytstudio-proxy)
 * Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
 * Endpoints: /health, /api/channel, /api/videos, /api/search
 */

export interface Env {
  YOUTUBE_API_KEY?: string;
  ENVIRONMENT?: string;
  CHANNEL_ID?: string;
}

interface Video {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string;
  category: string;
}

const DEFAULT_CHANNEL_ID = "UCrjJP_SHUeCmqpTSHJCXkdA";

const DEMO_VIDEOS: Video[] = [
  {
    id: "Zzcdtm7Il9U",
    title: "The hidden wall of Dhul-Qarnayn explained",
    description: "Deep dive into the archeological and scriptural evidence of the wall.",
    thumbnail: "https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg",
    publishedAt: "2024-01-15T10:00:00Z",
    category: "history",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Islamic History: The Umayyad Dynasty",
    description: "Tracing the rise and fall of the first major Islamic caliphate.",
    thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    publishedAt: "2024-01-10T00:00:00Z",
    category: "history",
  },
  {
    id: "jNQXAC9IVRw",
    title: "Prophecy and End Times in Islamic Tradition",
    description: "Examine the prophetic narratives of the Quran and their interpretations.",
    thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
    publishedAt: "2024-01-08T00:00:00Z",
    category: "prophecy",
  },
];

function detectCategory(title: string): string {
  const t = title.toLowerCase();
  if (["quran", "surah", "ayah", "tafsir"].some((k) => t.includes(k))) return "quran";
  if (["prophecy", "dajjal", "gog", "magog", "end times"].some((k) => t.includes(k))) return "prophecy";
  if (["discussion", "podcast", "debate", "interview"].some((k) => t.includes(k))) return "discussion";
  if (["history", "empire", "caliph", "ottoman", "crusade"].some((k) => t.includes(k))) return "history";
  return "educational";
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const channelId = env.CHANNEL_ID ?? DEFAULT_CHANNEL_ID;
    const apiKey = env.YOUTUBE_API_KEY ?? "";

    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...cors, "Content-Type": "application/json" },
      });

    const { pathname } = url;

    if (pathname === "/" || pathname === "/health") {
      return json({
        status: "healthy",
        worker: "ytstudio-proxy",
        environment: env.ENVIRONMENT ?? "development",
        channel: channelId,
        hasApiKey: !!apiKey,
        timestamp: new Date().toISOString(),
        endpoints: ["/health", "/api/channel", "/api/videos", "/api/search"],
      });
    }

    if (pathname === "/api/channel") {
      if (!apiKey) {
        return json({
          isDemo: true,
          channel: { id: channelId, title: "Ruh Al Tarikh", url: `https://www.youtube.com/channel/${channelId}` },
        });
      }
      try {
        const res = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`
        );
        const data = (await res.json()) as Record<string, unknown>;
        if (!res.ok) throw new Error((data as { error?: { message?: string } }).error?.message ?? "API error");
        const items = (data as { items?: unknown[] }).items;
        if (!items?.length) throw new Error("Channel not found");
        const ch = items[0] as Record<string, Record<string, unknown>>;
        return json({
          isDemo: false,
          channel: {
            id: channelId,
            title: (ch.snippet as { title?: string }).title ?? "Unknown",
            description: (ch.snippet as { description?: string }).description ?? "",
            thumbnail:
              ((ch.snippet as { thumbnails?: { high?: { url?: string } } }).thumbnails?.high?.url) ?? "",
            subscribers: (ch.statistics as { subscriberCount?: string }).subscriberCount ?? "0",
            views: (ch.statistics as { viewCount?: string }).viewCount ?? "0",
            videos: parseInt((ch.statistics as { videoCount?: string }).videoCount ?? "0", 10),
          },
        });
      } catch (err) {
        return json({ isDemo: true, error: String(err), channel: { id: channelId } });
      }
    }

    if (pathname === "/api/videos") {
      const maxResults = url.searchParams.get("maxResults") ?? "12";
      const pageToken = url.searchParams.get("pageToken") ?? "";

      if (!apiKey) {
        return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
      }
      try {
        const chRes = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
        );
        const chData = (await chRes.json()) as { items?: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }>; error?: { message?: string } };
        if (!chRes.ok || chData.error) throw new Error(chData.error?.message ?? "Channel fetch failed");
        const uploadsId = chData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
        if (!uploadsId) throw new Error("Uploads playlist not found");

        const vtok = pageToken ? `&pageToken=${pageToken}` : "";
        const vRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${vtok}&key=${apiKey}`
        );
        const vData = (await vRes.json()) as {
          items?: Array<{ contentDetails?: { videoId?: string }; snippet?: { title?: string; description?: string; publishedAt?: string; thumbnails?: { high?: { url?: string }; default?: { url?: string } } } }>;
          nextPageToken?: string;
          pageInfo?: { totalResults?: number };
          error?: { message?: string };
        };
        if (!vRes.ok || vData.error) throw new Error(vData.error?.message ?? "Videos fetch failed");

        const videos: Video[] = (vData.items ?? []).map((item) => ({
          id: item.contentDetails?.videoId ?? "",
          title: item.snippet?.title ?? "Untitled",
          description: item.snippet?.description ?? "",
          thumbnail: item.snippet?.thumbnails?.high?.url ?? item.snippet?.thumbnails?.default?.url ?? "",
          publishedAt: item.snippet?.publishedAt ?? new Date().toISOString(),
          category: detectCategory(item.snippet?.title ?? ""),
        }));

        return json({
          isDemo: false,
          videos,
          count: videos.length,
          nextPageToken: vData.nextPageToken ?? null,
          totalResults: vData.pageInfo?.totalResults ?? videos.length,
        });
      } catch (err) {
        return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length, error: String(err) });
      }
    }

    if (pathname === "/api/search") {
      const query = url.searchParams.get("q");
      if (!query) return json({ error: "Missing query parameter ?q=", results: [] }, 400);
      if (!apiKey) {
        const q = query.toLowerCase();
        const results = DEMO_VIDEOS.filter(
          (v) => v.title.toLowerCase().includes(q) || v.description.toLowerCase().includes(q)
        );
        return json({ isDemo: true, results, count: results.length });
      }
      try {
        const sRes = await fetch(
          `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(query)}&maxResults=10&key=${apiKey}`
        );
        const sData = (await sRes.json()) as {
          items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; description?: string; publishedAt?: string; thumbnails?: { high?: { url?: string } } } }>;
          error?: { message?: string };
        };
        if (!sRes.ok || sData.error) throw new Error(sData.error?.message ?? "Search failed");
        const results = (sData.items ?? []).map((item) => ({
          id: item.id?.videoId ?? "",
          title: item.snippet?.title ?? "",
          description: item.snippet?.description ?? "",
          thumbnail: item.snippet?.thumbnails?.high?.url ?? "",
          publishedAt: item.snippet?.publishedAt ?? "",
        }));
        return json({ isDemo: false, results, count: results.length });
      } catch (err) {
        return json({ isDemo: true, results: [], error: String(err) }, 500);
      }
    }

    return json(
      { error: "Not found", endpoints: ["/health", "/api/channel", "/api/videos", "/api/search"] },
      404
    );
  },
} satisfies ExportedHandler<Env>;
