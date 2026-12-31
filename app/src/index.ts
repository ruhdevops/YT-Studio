/**
 * YouTube API v3 Cloudflare Worker
 * Fetches data from YouTube Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
 * Endpoints: /health, /api/channel, /api/videos, /api/search
 */

export interface Env {
	YOUTUBE_API_KEY?: string;
	ENVIRONMENT?: string;
	CHANNEL_ID?: string;
}

interface Video {
	id: string;
	videoId: string;
	title: string;
	description: string;
	thumbnail: string;
	publishedAt: string;
	category?: string;
}

const DEMO_VIDEOS: Video[] = [
	{
		id: "Zzcdtm7Il9U",
		videoId: "Zzcdtm7Il9U",
		title: "The hidden wall of Dhul-Qarnayn explained",
		description: "Deep dive into the archeological and scriptural evidence of the wall.",
		thumbnail: "https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg",
		publishedAt: "2024-01-15T10:00:00Z",
		category: "history",
	},
	{
		id: "dQw4w9WgXcQ",
		videoId: "dQw4w9WgXcQ",
		title: "Islamic History: The Umayyad Dynasty",
		description: "Tracing the rise and fall of the first major Islamic caliphate.",
		thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
		publishedAt: "2024-01-10T00:00:00Z",
		category: "history",
	},
	{
		id: "jNQXAC9IVRw",
		videoId: "jNQXAC9IVRw",
		title: "Prophecy and End Times in Islamic Tradition",
		description: "Examine the prophetic narratives of the Quran and their interpretations.",
		thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
		publishedAt: "2024-01-08T00:00:00Z",
		category: "prophecy",
	},
];

const DEFAULT_CHANNEL_ID = "UCrjJP_SHUeCmqpTSHJCXkdA";

function detectCategory(title: string): string {
	const lower = title.toLowerCase();
	const categories: Record<string, string[]> = {
		quran: ["quran", "surah", "ayah", "tafsir", "quranic"],
		prophecy: ["prophecy", "dajjal", "gog", "magog", "end times"],
		discussion: ["discussion", "podcast", "debate", "interview"],
		educational: ["guide", "explained", "documentary", "lesson", "education"],
		history: ["history", "empire", "caliph", "war", "civilization", "ottoman", "crusade"],
	};
	for (const [category, terms] of Object.entries(categories)) {
		if (terms.some((t) => lower.includes(t))) return category;
	}
	return "history";
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
		const apiKey = env.YOUTUBE_API_KEY || "";
		const path = url.pathname;

		const cors = {
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "GET, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type, Authorization",
		};

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: cors });
		}

		const json = (data: unknown, status = 200) =>
			new Response(JSON.stringify(data), {
				status,
				headers: { ...cors, "Content-Type": "application/json" },
			});

		if (path === "/" || path === "/health") {
			return json({
				status: "healthy",
				worker: "yt-studio-app",
				timestamp: new Date().toISOString(),
				channel: channelId,
				hasApiKey: !!apiKey,
				environment: env.ENVIRONMENT || "development",
				endpoints: { health: "/health", channel: "/api/channel", videos: "/api/videos", search: "/api/search" },
			});
		}

		if (path === "/api/channel") {
			if (!apiKey) {
				return json({
					isDemo: true,
					channel: { id: channelId, title: "Ruh Al Tarikh", url: `https://www.youtube.com/channel/${channelId}` },
				});
			}
			try {
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&id=${channelId}&key=${apiKey}`,
				);
				const data = (await res.json()) as Record<string, unknown>;
				if ((data as Record<string, unknown>).error) throw new Error(String((data.error as Record<string, unknown>).message));
				const items = data.items as unknown[];
				if (!items || items.length === 0) throw new Error("Channel not found");
				const ch = items[0] as Record<string, Record<string, unknown>>;
				const snippet = ch.snippet as Record<string, unknown>;
				const stats = ch.statistics as Record<string, unknown>;
				const thumbs = snippet.thumbnails as Record<string, Record<string, unknown>>;
				return json({
					isDemo: false,
					channel: {
						id: channelId,
						title: snippet.title,
						description: snippet.description,
						thumbnail: thumbs?.high?.url || thumbs?.default?.url || "",
						subscribers: stats?.subscriberCount || "Hidden",
						views: stats?.viewCount || "0",
						videos: parseInt(String(stats?.videoCount || "0"), 10),
						url: `https://www.youtube.com/channel/${channelId}`,
					},
				});
			} catch (err) {
				return json({
					isDemo: true,
					error: String(err),
					channel: { id: channelId, title: "Ruh Al Tarikh", url: `https://www.youtube.com/channel/${channelId}` },
				});
			}
		}

		if (path === "/api/videos") {
			const maxResults = url.searchParams.get("maxResults") || "12";
			const pageToken = url.searchParams.get("pageToken") || "";

			if (!apiKey) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
			}
			try {
				const chRes = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`,
				);
				const chData = (await chRes.json()) as Record<string, unknown>;
				if ((chData as Record<string, unknown>).error) throw new Error("Channel API error");
				const chItems = chData.items as Array<Record<string, Record<string, Record<string, string>>>>;
				if (!chItems?.[0]) throw new Error("Channel not found");
				const uploadsId = chItems[0].contentDetails?.relatedPlaylists?.uploads;
				if (!uploadsId) throw new Error("Uploads playlist not found");

				const ptParam = pageToken ? `&pageToken=${pageToken}` : "";
				const vlRes = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`,
				);
				const vlData = (await vlRes.json()) as Record<string, unknown>;
				if ((vlData as Record<string, unknown>).error) throw new Error("Playlist API error");

				const rawItems = (vlData.items as Array<Record<string, Record<string, unknown>>>) || [];
				const videos: Video[] = rawItems.map((item) => {
					const cd = item.contentDetails as Record<string, string>;
					const sn = item.snippet as Record<string, unknown>;
					const thumbs = (sn?.thumbnails as Record<string, Record<string, string>>) || {};
					return {
						id: cd?.videoId || "",
						videoId: cd?.videoId || "",
						title: String(sn?.title || "Untitled"),
						description: String(sn?.description || ""),
						thumbnail: thumbs?.high?.url || thumbs?.default?.url || "",
						publishedAt: String(sn?.publishedAt || new Date().toISOString()),
						category: detectCategory(String(sn?.title || "")),
					};
				});

				return json({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: (vlData.nextPageToken as string) || null,
					totalResults: (vlData.pageInfo as Record<string, number>)?.totalResults || videos.length,
				});
			} catch (err) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length, error: String(err) });
			}
		}

		if (path === "/api/search") {
			const query = url.searchParams.get("q");
			if (!query) return json({ error: "Query parameter q is required", results: [] }, 400);

			if (!apiKey) {
				const q = query.toLowerCase();
				const filtered = DEMO_VIDEOS.filter(
					(v) => v.title.toLowerCase().includes(q) || v.description.toLowerCase().includes(q),
				);
				return json({ isDemo: true, results: filtered });
			}
			try {
				const srRes = await fetch(
					`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(query)}&maxResults=10&key=${apiKey}`,
				);
				const srData = (await srRes.json()) as Record<string, unknown>;
				if ((srData as Record<string, unknown>).error) throw new Error("Search API error");
				const rawItems = (srData.items as Array<Record<string, Record<string, unknown>>>) || [];
				const results = rawItems.map((item) => {
					const id = item.id as Record<string, string>;
					const sn = item.snippet as Record<string, unknown>;
					const thumbs = (sn?.thumbnails as Record<string, Record<string, string>>) || {};
					return {
						id: id?.videoId || "",
						title: String(sn?.title || "Untitled"),
						description: String(sn?.description || ""),
						thumbnail: thumbs?.high?.url || thumbs?.default?.url || "",
						publishedAt: String(sn?.publishedAt || new Date().toISOString()),
					};
				});
				return json({ isDemo: false, results });
			} catch (err) {
				return json({ isDemo: true, results: [], error: String(err) }, 500);
			}
		}

		return json({ error: "Not found", endpoints: ["/health", "/api/channel", "/api/videos", "/api/search"] }, 404);
	},
} satisfies ExportedHandler<Env>;
