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
	const titleLower = title.toLowerCase();
	const categories: Record<string, string[]> = {
		quran: ["quran", "surah", "ayah", "tafsir", "quranic"],
		prophecy: ["prophecy", "dajjal", "gog", "magog", "end times"],
		discussion: ["discussion", "podcast", "debate", "interview"],
		educational: ["guide", "explained", "documentary", "lesson", "education"],
		history: ["history", "empire", "caliph", "war", "civilization", "ottoman", "crusade", "silk road"],
	};
	for (const [category, terms] of Object.entries(categories)) {
		if (terms.some((term) => titleLower.includes(term))) return category;
	}
	return "history";
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
		const path = url.pathname;

		const corsHeaders = {
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "GET, OPTIONS, POST",
			"Access-Control-Allow-Headers": "Content-Type, Authorization",
		};

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: corsHeaders });
		}

		const respondJSON = (data: unknown, status = 200): Response => {
			return new Response(JSON.stringify(data), {
				status,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});
		};

		const apiKey = env.YOUTUBE_API_KEY || "";
		const hasSecretBinding = !!env.YOUTUBE_API_KEY;

		try {
			if (path === "/" || path === "/health") {
				return respondJSON({
					status: "healthy",
					worker: "ytstudio-app",
					timestamp: new Date().toISOString(),
					channel: channelId,
					hasSecretBinding,
					environment: env.ENVIRONMENT || "development",
					endpoints: { health: "/", channel: "/api/channel", videos: "/api/videos", search: "/api/search" },
				});
			}

			if (path === "/api/channel") {
				if (!apiKey) {
					return respondJSON({ isDemo: true, status: "no_api_key", channel: { id: channelId } });
				}
				const resp = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&id=${channelId}&key=${apiKey}`
				);
				const data = await resp.json() as { error?: { message: string }; items?: unknown[] };
				if (data.error) throw new Error(data.error.message);
				if (!data.items || data.items.length === 0) throw new Error("Channel not found");
				const ch = data.items[0] as Record<string, Record<string, Record<string, string | Record<string, Record<string, string>>>>>;
				return respondJSON({
					status: "success",
					isDemo: false,
					hasSecretBinding,
					channel: {
						id: channelId,
						title: ch.snippet?.title || "Archive",
						description: ch.snippet?.description || "",
						thumbnail: (ch.snippet?.thumbnails as Record<string, Record<string, string>>)?.high?.url || "",
						subscribers: ch.statistics?.subscriberCount || "Hidden",
						views: ch.statistics?.viewCount || "0",
						videos: parseInt(String(ch.statistics?.videoCount || "0"), 10),
						url: `https://www.youtube.com/channel/${channelId}`,
					},
				});
			}

			if (path === "/api/videos") {
				const maxResults = url.searchParams.get("maxResults") || "12";
				const pageToken = url.searchParams.get("pageToken") || "";
				if (!apiKey) {
					return respondJSON({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length, hasSecretBinding });
				}
				const chResp = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const chData = await chResp.json() as { error?: { message: string }; items?: unknown[] };
				if (chData.error) throw new Error(chData.error.message);
				if (!chData.items || !chData.items[0]) throw new Error("Channel not found");
				const uploadsId = ((chData.items[0] as Record<string, Record<string, Record<string, string>>>)
					.contentDetails?.relatedPlaylists?.uploads);
				if (!uploadsId) throw new Error("Uploads playlist not found");
				const ptParam = pageToken ? `&pageToken=${pageToken}` : "";
				const vResp = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
				);
				const vData = await vResp.json() as {
					error?: { message: string };
					items?: unknown[];
					nextPageToken?: string;
					pageInfo?: { totalResults: number };
				};
				if (vData.error) throw new Error(vData.error.message);
				const videos: Video[] = ((vData.items || []) as Record<string, Record<string, Record<string, string | Record<string, Record<string, string>>>>>[]).map((item) => ({
					id: String(item.contentDetails?.videoId || ""),
					videoId: String(item.contentDetails?.videoId || ""),
					title: String(item.snippet?.title || "Untitled"),
					description: String(item.snippet?.description || ""),
					thumbnail: String((item.snippet?.thumbnails as Record<string, Record<string, string>>)?.high?.url || ""),
					publishedAt: String(item.snippet?.publishedAt || new Date().toISOString()),
					category: detectCategory(String(item.snippet?.title || "")),
				}));
				return respondJSON({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: vData.nextPageToken || null,
					totalResults: vData.pageInfo?.totalResults || videos.length,
					hasSecretBinding,
				});
			}

			if (path === "/api/search") {
				const query = url.searchParams.get("q");
				if (!query) return respondJSON({ error: "Query parameter required", results: [] }, 400);
				if (!apiKey) return respondJSON({ error: "API key required", isDemo: true, results: [] }, 503);
				const sResp = await fetch(
					`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(query)}&maxResults=10&key=${apiKey}`
				);
				const sData = await sResp.json() as {
					error?: { message: string };
					items?: unknown[];
				};
				if (sData.error) throw new Error(sData.error.message);
				const results = ((sData.items || []) as Record<string, Record<string, string | Record<string, Record<string, string>>>>[]).map((item) => ({
					id: String((item.id as Record<string, string>)?.videoId || ""),
					title: String(item.snippet?.title || "Untitled"),
					description: String(item.snippet?.description || ""),
					thumbnail: String((item.snippet?.thumbnails as Record<string, Record<string, string>>)?.high?.url || ""),
					publishedAt: String(item.snippet?.publishedAt || new Date().toISOString()),
				}));
				return respondJSON({ isDemo: false, results, hasSecretBinding });
			}

			return respondJSON({ error: "Not found", endpoints: ["/", "/api/channel", "/api/videos", "/api/search"] }, 404);
		} catch (error) {
			return respondJSON({ error: "Internal server error", message: String(error), isDemo: true, videos: DEMO_VIDEOS }, 500);
		}
	},
} satisfies ExportedHandler<Env>;
