export interface Env {
  YOUTUBE_API_KEY?: string;
  CHANNEL_ID?: string;
}

const DEFAULT_CHANNEL_ID = "UCrjJP_SHUeCmqpTSHJCXkdA";

const DEMO_VIDEOS = [
  {
    id: "Zzcdtm7Il9U",
    title: "The hidden wall of Dhul-Qarnayn explained",
    thumbnail: "https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg",
    publishedAt: "2024-01-15T10:00:00Z",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Islamic History: The Umayyad Dynasty",
    thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    publishedAt: "2024-01-10T00:00:00Z",
  },
  {
    id: "jNQXAC9IVRw",
    title: "Prophecy and End Times in Islamic Tradition",
    thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
    publishedAt: "2024-01-08T00:00:00Z",
  },
];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const json = (data: unknown, status = 200): Response =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });

    const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
    const apiKey = env.YOUTUBE_API_KEY || "";

    if (url.pathname === "/" || url.pathname === "/health") {
      return json({
        status: "ok",
        worker: "ytstudio-app",
        channel: channelId,
        hasApiKey: !!apiKey,
        timestamp: new Date().toISOString(),
        endpoints: ["/health", "/api/videos", "/api/channel"],
      });
    }

    if (url.pathname === "/api/videos") {
      if (!apiKey) {
        return json({ success: true, isDemo: true, videos: DEMO_VIDEOS, reason: "no_api_key" });
      }
      try {
        const channelRes = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
        );
        const channelData = (await channelRes.json()) as {
          items?: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }>;
          error?: { message: string };
        };
        if (channelData.error) throw new Error(channelData.error.message);
        if (!channelData.items?.[0]) throw new Error("Channel not found");
        const uploadsId = channelData.items[0].contentDetails.relatedPlaylists.uploads;

        const maxResults = url.searchParams.get("maxResults") || "12";
        const playlistRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}&key=${apiKey}`
        );
        const playlistData = (await playlistRes.json()) as {
          items?: Array<{
            contentDetails?: { videoId?: string };
            snippet?: {
              title?: string;
              thumbnails?: { high?: { url: string }; default?: { url: string } };
              publishedAt?: string;
            };
          }>;
          nextPageToken?: string;
          pageInfo?: { totalResults: number };
          error?: { message: string };
        };
        if (playlistData.error) throw new Error(playlistData.error.message);

        const videos = (playlistData.items || []).map((item) => ({
          id: item.contentDetails?.videoId ?? "",
          title: item.snippet?.title ?? "Untitled",
          thumbnail:
            item.snippet?.thumbnails?.high?.url ??
            item.snippet?.thumbnails?.default?.url ??
            "",
          publishedAt: item.snippet?.publishedAt ?? new Date().toISOString(),
        }));

        return json({
          success: true,
          isDemo: false,
          videos,
          count: videos.length,
          nextPageToken: playlistData.nextPageToken ?? null,
        }, 200);
      } catch (err) {
        return json({ success: true, isDemo: true, videos: DEMO_VIDEOS, error: String(err) });
      }
    }

    if (url.pathname === "/api/channel") {
      if (!apiKey) {
        return json({ success: false, error: "YOUTUBE_API_KEY not configured" }, 503);
      }
      try {
        const res = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`
        );
        const data = (await res.json()) as {
          items?: Array<{
            id: string;
            snippet?: { title?: string; description?: string; thumbnails?: { high?: { url: string }; default?: { url: string } } };
            statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
          }>;
          error?: { message: string };
        };
        if (data.error) throw new Error(data.error.message);
        if (!data.items?.[0]) throw new Error("Channel not found");
        const ch = data.items[0];
        return json({
          success: true,
          channel: {
            id: ch.id,
            title: ch.snippet?.title ?? "",
            description: ch.snippet?.description ?? "",
            thumbnail: ch.snippet?.thumbnails?.high?.url ?? ch.snippet?.thumbnails?.default?.url ?? "",
            subscribers: ch.statistics?.subscriberCount ?? "Hidden",
            views: ch.statistics?.viewCount ?? "0",
            videos: parseInt(ch.statistics?.videoCount ?? "0", 10),
          },
        });
      } catch (err) {
        return json({ success: false, error: String(err) }, 500);
      }
    }

    return json({ error: "Not found", endpoints: ["/health", "/api/videos", "/api/channel"] }, 404);
  },
} satisfies ExportedHandler<Env>;
