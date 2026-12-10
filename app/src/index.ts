/**
 * YouTube API v3 Cloudflare Worker — yt-studio-app
 * Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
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
	channel: string;
	category: string;
}

const DEMO_VIDEOS: Video[] = [
	{
		id: "Zzcdtm7Il9U",
		title: "The hidden wall of Dhul-Qarnayn explained",
		description: "Deep dive into the archeological and scriptural evidence of the wall.",
		thumbnail: "https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg",
		publishedAt: "2024-01-15T10:00:00Z",
		channel: "Ruh Al Tarikh",
		category: "history",
	},
	{
		id: "dQw4w9WgXcQ",
		title: "Islamic History: The Umayyad Dynasty",
		description: "Tracing the rise and fall of the first major Islamic caliphate.",
		thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
		publishedAt: "2024-01-10T00:00:00Z",
		channel: "Ruh Al Tarikh",
		category: "history",
	},
	{
		id: "jNQXAC9IVRw",
		title: "Prophecy and End Times in Islamic Tradition",
		description: "Examine the prophetic narratives of the Quran and their interpretations.",
		thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
		publishedAt: "2024-01-08T00:00:00Z",
		channel: "Ruh Al Tarikh",
		category: "prophecy",
	},
];

const DEFAULT_CHANNEL_ID = "UCrjJP_SHUeCmqpTSHJCXkdA";

function detectCategory(title: string): string {
	const t = title.toLowerCase();
	const map: Record<string, string[]> = {
		quran: ["quran", "surah", "ayah", "tafsir"],
		prophecy: ["prophecy", "dajjal", "gog", "magog", "end times"],
		discussion: ["discussion", "podcast", "debate", "interview"],
		educational: ["guide", "explained", "documentary", "lesson"],
		history: ["history", "empire", "caliph", "war", "civilization", "ottoman"],
	};
	for (const [cat, terms] of Object.entries(map)) {
		if (terms.some((term) => t.includes(term))) return cat;
	}
	return "history";
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
		const apiKey = env.YOUTUBE_API_KEY || "";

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
				worker: "yt-studio-app",
				timestamp: new Date().toISOString(),
				channel: channelId,
				environment: env.ENVIRONMENT || "development",
				hasApiKey: !!apiKey,
				endpoints: {
					health: "/",
					channel: "/api/channel",
					videos: "/api/videos",
					search: "/api/search",
				},
			});
		}

		if (pathname === "/api/channel") {
			if (!apiKey) {
				return json({
					isDemo: true,
					status: "no_api_key",
					channel: { id: channelId, title: "Ruh Al Tarikh", url: `https://www.youtube.com/channel/${channelId}` },
				});
			}
			try {
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&id=${channelId}&key=${apiKey}`
				);
				const data = (await res.json()) as { error?: { message: string }; items?: unknown[] };
				if (data.error) throw new Error(data.error.message);
				if (!data.items?.length) throw new Error("Channel not found");
				const ch = (data.items[0] as Record<string, unknown>);
				const snippet = ch.snippet as Record<string, unknown>;
				const stats = ch.statistics as Record<string, unknown>;
				const thumbnails = snippet.thumbnails as Record<string, { url: string }>;
				return json({
					isDemo: false,
					channel: {
						id: ch.id || channelId,
						title: snippet.title || "Archive",
						description: snippet.description || "",
						thumbnail: thumbnails?.high?.url || thumbnails?.default?.url || "",
						subscribers: stats?.subscriberCount || "Hidden",
						views: stats?.viewCount || "0",
						videos: parseInt(String(stats?.videoCount || "0"), 10),
						url: `https://www.youtube.com/channel/${ch.id || channelId}`,
					},
				});
			} catch (err) {
				return json({ isDemo: true, error: String(err), channel: { id: channelId, title: "Ruh Al Tarikh" } });
			}
		}

		if (pathname === "/api/videos") {
			const maxResults = url.searchParams.get("maxResults") || "12";
			const pageToken = url.searchParams.get("pageToken") || "";

			if (!apiKey) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
			}
			try {
				const chRes = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const chData = (await chRes.json()) as { error?: { message: string }; items?: unknown[] };
				if (chData.error) throw new Error(chData.error.message);
				if (!chData.items?.length) throw new Error("Channel not found");
				const uploadsId = ((chData.items[0] as Record<string, unknown>).contentDetails as Record<string, { uploads: string }>)
					?.relatedPlaylists?.uploads;
				if (!uploadsId) throw new Error("Uploads playlist not found");

				const ptParam = pageToken ? `&pageToken=${pageToken}` : "";
				const plRes = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
				);
				const plData = (await plRes.json()) as { error?: { message: string }; items?: unknown[]; nextPageToken?: string; pageInfo?: { totalResults: number } };
				if (plData.error) throw new Error(plData.error.message);

				const videos: Video[] = (plData.items || []).map((item) => {
					const i = item as Record<string, unknown>;
					const snippet = i.snippet as Record<string, unknown>;
					const contentDetails = i.contentDetails as Record<string, unknown>;
					const thumbnails = snippet.thumbnails as Record<string, { url: string }>;
					const videoId = String(contentDetails?.videoId || "");
					return {
						id: videoId,
						title: String(snippet.title || "Untitled"),
						description: String(snippet.description || ""),
						thumbnail: thumbnails?.high?.url || thumbnails?.default?.url || "",
						publishedAt: String(snippet.publishedAt || new Date().toISOString()),
						channel: String(snippet.channelTitle || "Ruh Al Tarikh"),
						category: detectCategory(String(snippet.title || "")),
					};
				});

				return json({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: plData.nextPageToken || null,
					totalResults: plData.pageInfo?.totalResults || videos.length,
				}, 200);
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
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(query)}&maxResults=10&key=${apiKey}`
				);
				const data = (await res.json()) as { error?: { message: string }; items?: unknown[] };
				if (data.error) throw new Error(data.error.message);
				const results = (data.items || []).map((item) => {
					const i = item as Record<string, unknown>;
					const id = i.id as Record<string, string>;
					const snippet = i.snippet as Record<string, unknown>;
					const thumbnails = snippet.thumbnails as Record<string, { url: string }>;
					return {
						id: id?.videoId || "",
						title: String(snippet.title || "Untitled"),
						description: String(snippet.description || ""),
						thumbnail: thumbnails?.high?.url || thumbnails?.default?.url || "",
						publishedAt: String(snippet.publishedAt || ""),
					};
				});
				return json({ isDemo: false, results, count: results.length });
			} catch (err) {
				return json({ error: String(err), isDemo: true, results: [] }, 500);
			}
		}

		return json({ error: "Not found", endpoints: ["/", "/api/channel", "/api/videos", "/api/search"] }, 404);
	},
} satisfies ExportedHandler<Env>;
