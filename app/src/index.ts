/**
 * YouTube API v3 Cloudflare Worker
 * Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
 * Endpoints: /health, /api/channel, /api/videos, /api/search
 */

export interface Env {
	YOUTUBE_API_KEY?: string;
	ENVIRONMENT?: string;
	CHANNEL_ID?: string;
}

const DEFAULT_CHANNEL_ID = "UCrjJP_SHUeCmqpTSHJCXkdA";

const CORS_HEADERS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type, Authorization",
};

type AnyJson = Record<string, unknown>;

function json(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
	});
}

async function fetchChannel(channelId: string, apiKey: string): Promise<Response> {
	const url =
		`https://www.googleapis.com/youtube/v3/channels` +
		`?part=snippet,statistics&id=${channelId}&key=${apiKey}`;
	const res = await fetch(url);
	const data = (await res.json()) as AnyJson;
	if (data["error"]) {
		const err = data["error"] as AnyJson;
		throw new Error(String(err["message"] ?? "YouTube API error"));
	}
	const items = data["items"] as AnyJson[] | undefined;
	if (!items || items.length === 0) throw new Error("Channel not found");
	const ch = items[0];
	const snippet = ch["snippet"] as AnyJson | undefined;
	const stats = ch["statistics"] as AnyJson | undefined;
	const thumbs = (snippet?.["thumbnails"] as AnyJson | undefined) ?? {};
	const high = thumbs["high"] as AnyJson | undefined;
	const def = thumbs["default"] as AnyJson | undefined;
	return json({
		status: "success",
		channel: {
			id: channelId,
			title: snippet?.["title"] ?? "Ruh Al Tarikh",
			description: snippet?.["description"] ?? "",
			thumbnail: String(high?.["url"] ?? def?.["url"] ?? ""),
			subscribers: stats?.["subscriberCount"] ?? "hidden",
			views: stats?.["viewCount"] ?? "0",
			videoCount: Number(stats?.["videoCount"] ?? 0),
			url: `https://www.youtube.com/channel/${channelId}`,
		},
	});
}

async function fetchVideos(
	channelId: string,
	apiKey: string,
	maxResults: string,
	pageToken: string
): Promise<Response> {
	const chRes = await fetch(
		`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
	);
	const chData = (await chRes.json()) as AnyJson;
	if (chData["error"]) throw new Error("Channel lookup failed");
	const chItems = chData["items"] as AnyJson[] | undefined;
	const uploadsId = (
		(chItems?.[0]?.["contentDetails"] as AnyJson | undefined)
			?.["relatedPlaylists"] as AnyJson | undefined
	)?.["uploads"];
	if (!uploadsId) throw new Error("Uploads playlist not found");

	const tokenParam = pageToken ? `&pageToken=${pageToken}` : "";
	const plRes = await fetch(
		`https://www.googleapis.com/youtube/v3/playlistItems` +
			`?part=snippet,contentDetails&playlistId=${uploadsId}` +
			`&maxResults=${maxResults}${tokenParam}&key=${apiKey}`
	);
	const plData = (await plRes.json()) as AnyJson;
	if (plData["error"]) throw new Error("Playlist lookup failed");
	const items = (plData["items"] as AnyJson[] | undefined) ?? [];
	const videos = items.map((item) => {
		const cd = item["contentDetails"] as AnyJson | undefined;
		const sn = item["snippet"] as AnyJson | undefined;
		const thumbs = (sn?.["thumbnails"] as AnyJson | undefined) ?? {};
		const high = (thumbs["high"] as AnyJson | undefined)?.["url"];
		const def = (thumbs["default"] as AnyJson | undefined)?.["url"];
		return {
			videoId: String(cd?.["videoId"] ?? ""),
			title: String(sn?.["title"] ?? "Untitled"),
			description: String(sn?.["description"] ?? ""),
			thumbnail: String(high ?? def ?? ""),
			publishedAt: String(sn?.["publishedAt"] ?? new Date().toISOString()),
		};
	});
	return json({
		videos,
		count: videos.length,
		nextPageToken: plData["nextPageToken"] ?? null,
		totalResults: (plData["pageInfo"] as AnyJson | undefined)?.["totalResults"] ?? videos.length,
	});
}

async function fetchSearch(channelId: string, apiKey: string, q: string): Promise<Response> {
	const url =
		`https://www.googleapis.com/youtube/v3/search` +
		`?part=snippet&type=video&channelId=${channelId}` +
		`&q=${encodeURIComponent(q)}&maxResults=10&key=${apiKey}`;
	const res = await fetch(url);
	const data = (await res.json()) as AnyJson;
	if (data["error"]) throw new Error("Search failed");
	const items = (data["items"] as AnyJson[] | undefined) ?? [];
	const results = items.map((item) => {
		const id = item["id"] as AnyJson | undefined;
		const sn = item["snippet"] as AnyJson | undefined;
		const thumbs = (sn?.["thumbnails"] as AnyJson | undefined) ?? {};
		const high = (thumbs["high"] as AnyJson | undefined)?.["url"];
		const def = (thumbs["default"] as AnyJson | undefined)?.["url"];
		return {
			videoId: String(id?.["videoId"] ?? ""),
			title: String(sn?.["title"] ?? "Untitled"),
			description: String(sn?.["description"] ?? ""),
			thumbnail: String(high ?? def ?? ""),
			publishedAt: String(sn?.["publishedAt"] ?? ""),
		};
	});
	return json({ results, count: results.length });
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: CORS_HEADERS });
		}

		const url = new URL(request.url);
		const path = url.pathname;
		const channelId = env.CHANNEL_ID ?? DEFAULT_CHANNEL_ID;
		const apiKey = env.YOUTUBE_API_KEY ?? "";

		if (path === "/" || path === "/health") {
			return json({
				status: "healthy",
				worker: "yt-studio-worker",
				channel: channelId,
				environment: env.ENVIRONMENT ?? "development",
				apiConfigured: !!apiKey,
				endpoints: ["/health", "/api/channel", "/api/videos", "/api/search"],
			});
		}

		if (!apiKey) {
			return json(
				{
					error: "YOUTUBE_API_KEY secret not configured",
					hint: "Add YOUTUBE_API_KEY as a Cloudflare Worker secret via wrangler secret put YOUTUBE_API_KEY",
				},
				503
			);
		}

		try {
			if (path === "/api/channel") {
				return await fetchChannel(channelId, apiKey);
			}

			if (path === "/api/videos") {
				const maxResults = url.searchParams.get("maxResults") ?? "12";
				const pageToken = url.searchParams.get("pageToken") ?? "";
				return await fetchVideos(channelId, apiKey, maxResults, pageToken);
			}

			if (path === "/api/search") {
				const q = url.searchParams.get("q");
				if (!q) return json({ error: 'Query parameter "q" is required' }, 400);
				return await fetchSearch(channelId, apiKey, q);
			}

			return json(
				{
					error: "Not found",
					endpoints: ["/health", "/api/channel", "/api/videos", "/api/search"],
				},
				404
			);
		} catch (err) {
			return json({ error: "Internal error", message: String(err) }, 500);
		}
	},
} satisfies ExportedHandler<Env>;
