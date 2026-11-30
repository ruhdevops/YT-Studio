/**
 * YouTube API v3 Proxy Worker
 * Proxies requests to YouTube Data API v3 with CORS support.
 * Env vars: YOUTUBE_API_KEY, CHANNEL_ID
 */

const DEFAULT_CHANNEL_ID = "UCrjJP_SHUeCmqpTSHJCXkdA";
const YT_API_BASE = "https://www.googleapis.com/youtube/v3";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    const url = new URL(request.url);
    const apiKey = env.YOUTUBE_API_KEY || "";
    const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;

    if (url.pathname === "/" || url.pathname === "/health") {
      return json({ status: "ok", worker: "yt-proxy", channelId });
    }

    if (!apiKey) {
      return json({ error: "YOUTUBE_API_KEY not configured" }, 503);
    }

    if (url.pathname === "/videos") {
      const maxResults = url.searchParams.get("maxResults") || "12";
      const pageToken = url.searchParams.get("pageToken") || "";

      const chRes = await fetch(
        `${YT_API_BASE}/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
      );
      const chData = await chRes.json();

      if (!chRes.ok || !chData.items?.[0]) {
        return json({ error: "Channel not found" }, 404);
      }

      const uploadsId = chData.items[0].contentDetails.relatedPlaylists.uploads;
      const ptParam = pageToken ? `&pageToken=${pageToken}` : "";
      const plRes = await fetch(
        `${YT_API_BASE}/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
      );
      const plData = await plRes.json();

      if (!plRes.ok) {
        return json({ error: plData.error?.message || "Failed to fetch videos" }, plRes.status);
      }

      const videos = (plData.items || []).map((item) => ({
        id: item.contentDetails?.videoId,
        title: item.snippet?.title,
        description: item.snippet?.description,
        thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url,
        publishedAt: item.snippet?.publishedAt,
      }));

      return json({
        videos,
        nextPageToken: plData.nextPageToken || null,
        totalResults: plData.pageInfo?.totalResults,
      });
    }

    if (url.pathname === "/channel") {
      const res = await fetch(
        `${YT_API_BASE}/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`
      );
      const data = await res.json();

      if (!res.ok || !data.items?.[0]) {
        return json({ error: "Channel not found" }, 404);
      }

      const ch = data.items[0];
      return json({
        id: ch.id,
        title: ch.snippet?.title,
        description: ch.snippet?.description,
        thumbnail: ch.snippet?.thumbnails?.high?.url,
        subscribers: ch.statistics?.subscriberCount,
        views: ch.statistics?.viewCount,
        videos: ch.statistics?.videoCount,
      });
    }

    return json({ error: "Not found", endpoints: ["/", "/health", "/videos", "/channel"] }, 404);
  },
};
