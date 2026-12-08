export interface Env {
	YOUTUBE_API_KEY?: string;
	ENVIRONMENT?: string;
	CHANNEL_ID?: string;
}

const DEFAULT_CHANNEL_ID = "UCrjJP_SHUeCmqpTSHJCXkdA";

const DEMO_VIDEOS = [
	{
		id: "Zzcdtm7Il9U",
		videoId: "Zzcdtm7Il9U",
		title: "The hidden wall of Dhul-Qarnayn explained",
		description: "Deep dive into archeological and scriptural evidence.",
		thumbnail: "https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg",
		publishedAt: "2024-01-15T10:00:00Z",
	},
	{
		id: "dQw4w9WgXcQ",
		videoId: "dQw4w9WgXcQ",
		title: "Islamic History: The Umayyad Dynasty",
		description: "Tracing the rise and fall of the first major Islamic caliphate.",
		thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
		publishedAt: "2024-01-10T00:00:00Z",
	},
	{
		id: "jNQXAC9IVRw",
		videoId: "jNQXAC9IVRw",
		title: "Prophecy and End Times in Islamic Tradition",
		description: "Examine prophetic narratives and their interpretations.",
		thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
		publishedAt: "2024-01-08T00:00:00Z",
	},
];

const CORS_HEADERS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type",
};

function respondJSON(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
	});
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const { pathname } = url;
		const channelId = env.CHANNEL_ID ?? DEFAULT_CHANNEL_ID;
		const apiKey = env.YOUTUBE_API_KEY;

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: CORS_HEADERS });
		}

		if (pathname === "/" || pathname === "/health") {
			return respondJSON({
				status: "healthy",
				worker: "ytstudio-app",
				timestamp: new Date().toISOString(),
				channel: channelId,
				environment: env.ENVIRONMENT ?? "development",
				hasApiKey: !!apiKey,
				endpoints: ["/health", "/api/videos", "/api/channel", "/api/search"],
			});
		}

		if (pathname === "/api/videos") {
			if (!apiKey) {
				return respondJSON({
					isDemo: true,
					videos: DEMO_VIDEOS,
					count: DEMO_VIDEOS.length,
				});
			}
			try {
				const chRes = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const chData = await chRes.json() as { error?: { message: string }; items?: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }> };
				if (chData.error) throw new Error(chData.error.message);
				const uploadsId = chData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
				if (!uploadsId) throw new Error("Uploads playlist not found");

				const maxResults = url.searchParams.get("maxResults") ?? "12";
				const pageToken = url.searchParams.get("pageToken") ?? "";
				const vidRes = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}&pageToken=${pageToken}&key=${apiKey}`
				);
				const vidData = await vidRes.json() as { error?: { message: string }; items?: unknown[]; nextPageToken?: string };
				if (vidData.error) throw new Error(vidData.error.message);

				const videos = (vidData.items ?? []).map((item: unknown) => {
					const i = item as { contentDetails?: { videoId?: string }; snippet?: { title?: string; description?: string; thumbnails?: { high?: { url?: string }; default?: { url?: string } }; publishedAt?: string } };
					return {
						id: i.contentDetails?.videoId ?? "",
						videoId: i.contentDetails?.videoId ?? "",
						title: i.snippet?.title ?? "Untitled",
						description: i.snippet?.description ?? "",
						thumbnail: i.snippet?.thumbnails?.high?.url ?? i.snippet?.thumbnails?.default?.url ?? "",
						publishedAt: i.snippet?.publishedAt ?? new Date().toISOString(),
					};
				});

				return respondJSON({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: vidData.nextPageToken ?? null,
				});
			} catch (err) {
				return respondJSON({
					isDemo: true,
					videos: DEMO_VIDEOS,
					count: DEMO_VIDEOS.length,
					error: String(err),
				});
			}
		}

		if (pathname === "/api/channel") {
			if (!apiKey) {
				return respondJSON({
					isDemo: true,
					channel: { id: channelId, title: "Demo Channel - Ruh Al Tarikh" },
				});
			}
			try {
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&id=${channelId}&key=${apiKey}`
				);
				const data = await res.json() as { error?: { message: string }; items?: unknown[] };
				if (data.error) throw new Error(data.error.message);
				const ch = data.items?.[0] as { id?: string; snippet?: { title?: string; description?: string; thumbnails?: { high?: { url?: string } } }; statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string } } | undefined;
				if (!ch) throw new Error("Channel not found");
				return respondJSON({
					isDemo: false,
					channel: {
						id: ch.id,
						title: ch.snippet?.title,
						description: ch.snippet?.description,
						thumbnail: ch.snippet?.thumbnails?.high?.url,
						subscribers: ch.statistics?.subscriberCount,
						views: ch.statistics?.viewCount,
						videos: parseInt(ch.statistics?.videoCount ?? "0", 10),
					},
				});
			} catch (err) {
				return respondJSON({
					isDemo: true,
					channel: { id: channelId },
					error: String(err),
				});
			}
		}

		if (pathname === "/api/search") {
			const q = url.searchParams.get("q");
			if (!q) return respondJSON({ error: "Missing q parameter" }, 400);
			if (!apiKey) {
				const ql = q.toLowerCase();
				const results = DEMO_VIDEOS.filter((v) => v.title.toLowerCase().includes(ql));
				return respondJSON({ isDemo: true, results, count: results.length });
			}
			try {
				const searchRes = await fetch(
					`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(q)}&maxResults=10&key=${apiKey}`
				);
				const searchData = await searchRes.json() as { error?: { message: string }; items?: unknown[] };
				if (searchData.error) throw new Error(searchData.error.message);
				const results = (searchData.items ?? []).map((item: unknown) => {
					const i = item as { id?: { videoId?: string }; snippet?: { title?: string; thumbnails?: { high?: { url?: string } }; publishedAt?: string } };
					return {
						id: i.id?.videoId ?? "",
						title: i.snippet?.title ?? "Untitled",
						thumbnail: i.snippet?.thumbnails?.high?.url ?? "",
						publishedAt: i.snippet?.publishedAt ?? new Date().toISOString(),
					};
				});
				return respondJSON({ isDemo: false, results, count: results.length });
			} catch (err) {
				return respondJSON({ isDemo: true, results: [], error: String(err) }, 500);
			}
		}

		return respondJSON({
			error: "Not Found",
			endpoints: ["/health", "/api/videos", "/api/channel", "/api/search"],
		}, 404);
	},
} satisfies ExportedHandler<Env>;
