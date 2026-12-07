export interface Env {
	YOUTUBE_API_KEY?: string;
	CHANNEL_ID?: string;
	ENVIRONMENT?: string;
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

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
		const path = url.pathname;

		const corsHeaders = {
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "GET, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type",
		};

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: corsHeaders });
		}

		const respondJSON = (data: unknown, status = 200) =>
			new Response(JSON.stringify(data), {
				status,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});

		const apiKey = env.YOUTUBE_API_KEY || "";

		if (path === "/" || path === "/health") {
			return respondJSON({
				status: "healthy",
				worker: "ytstudio-proxy",
				timestamp: new Date().toISOString(),
				channel: channelId,
				hasApiKey: !!apiKey,
				environment: env.ENVIRONMENT || "development",
				endpoints: {
					health: "/",
					channel: "/api/channel",
					videos: "/api/videos",
					search: "/api/search",
				},
			});
		}

		if (!apiKey) {
			if (path === "/api/videos") {
				return respondJSON({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
			}
			return respondJSON({ error: "YOUTUBE_API_KEY is not configured", isDemo: true }, 503);
		}

		if (path === "/api/channel") {
			try {
				const channelUrl =
					`https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&id=${channelId}&key=${apiKey}`;
				const res = await fetch(channelUrl);
				const data = (await res.json()) as Record<string, unknown>;

				if (!res.ok || (data as { error?: unknown }).error) {
					throw new Error(String((data as { error?: { message?: string } }).error?.message ?? "YouTube API error"));
				}

				const items = (data as { items?: unknown[] }).items;
				if (!items || items.length === 0) throw new Error("Channel not found");

				const ch = items[0] as Record<string, Record<string, unknown>>;
				return respondJSON({
					status: "success",
					isDemo: false,
					channel: {
						id: channelId,
						title: (ch.snippet?.title as string) || "Archive",
						description: (ch.snippet?.description as string) || "",
						thumbnail:
							((ch.snippet?.thumbnails as Record<string, { url: string }>)?.high?.url) ||
							((ch.snippet?.thumbnails as Record<string, { url: string }>)?.default?.url) ||
							"",
						subscribers: (ch.statistics?.subscriberCount as string) || "Hidden",
						views: (ch.statistics?.viewCount as string) || "0",
						videos: parseInt((ch.statistics?.videoCount as string) || "0", 10),
						url: `https://www.youtube.com/channel/${channelId}`,
					},
				});
			} catch (err) {
				return respondJSON({
					isDemo: true,
					error: String(err),
					channel: { id: channelId, url: `https://www.youtube.com/channel/${channelId}` },
				}, 500);
			}
		}

		if (path === "/api/videos") {
			const maxResults = url.searchParams.get("maxResults") || "12";
			const pageToken = url.searchParams.get("pageToken") || "";

			try {
				const channelRes = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const channelData = (await channelRes.json()) as Record<string, unknown>;
				if (!channelRes.ok) throw new Error("Failed to fetch channel details");

				const items = (channelData as { items?: unknown[] }).items;
				if (!items || !items[0]) throw new Error("Channel not found");

				const uploadsPlaylistId = (
					items[0] as { contentDetails: { relatedPlaylists: { uploads: string } } }
				).contentDetails.relatedPlaylists.uploads;

				const ptParam = pageToken ? `&pageToken=${pageToken}` : "";
				const videosRes = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsPlaylistId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
				);
				const videosData = (await videosRes.json()) as Record<string, unknown>;
				if (!videosRes.ok) throw new Error("Failed to fetch playlist items");

				const videoItems = (videosData as { items?: unknown[] }).items || [];
				const videos: Video[] = videoItems.map((item: unknown) => {
					const i = item as Record<string, Record<string, unknown>>;
					return {
						id: (i.contentDetails?.videoId as string) || "",
						videoId: (i.contentDetails?.videoId as string) || "",
						title: (i.snippet?.title as string) || "Untitled",
						description: (i.snippet?.description as string) || "",
						thumbnail:
							((i.snippet?.thumbnails as Record<string, { url: string }>)?.high?.url) ||
							((i.snippet?.thumbnails as Record<string, { url: string }>)?.default?.url) ||
							"",
						publishedAt: (i.snippet?.publishedAt as string) || new Date().toISOString(),
						category: detectCategory((i.snippet?.title as string) || ""),
					};
				});

				return respondJSON({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: (videosData as { nextPageToken?: string }).nextPageToken || null,
					totalResults: (videosData as { pageInfo?: { totalResults?: number } }).pageInfo?.totalResults || videos.length,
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

		if (path === "/api/search") {
			const query = url.searchParams.get("q");
			if (!query) return respondJSON({ error: "Query parameter ?q= required", results: [] }, 400);

			try {
				const searchUrl =
					`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(query)}&maxResults=10&key=${apiKey}`;
				const res = await fetch(searchUrl);
				const data = (await res.json()) as Record<string, unknown>;
				if (!res.ok) throw new Error("Search failed");

				const results = ((data as { items?: unknown[] }).items || []).map((item: unknown) => {
					const i = item as Record<string, Record<string, unknown>>;
					return {
						id: (i.id?.videoId as string) || "",
						title: (i.snippet?.title as string) || "Untitled",
						description: (i.snippet?.description as string) || "",
						thumbnail:
							((i.snippet?.thumbnails as Record<string, { url: string }>)?.high?.url) ||
							((i.snippet?.thumbnails as Record<string, { url: string }>)?.default?.url) ||
							"",
						publishedAt: (i.snippet?.publishedAt as string) || new Date().toISOString(),
					};
				});

				return respondJSON({ isDemo: false, results });
			} catch (err) {
				return respondJSON({ error: String(err), isDemo: true, results: [] }, 500);
			}
		}

		return respondJSON(
			{ error: "Not found", endpoints: ["/", "/api/channel", "/api/videos", "/api/search"] },
			404
		);
	},
} satisfies ExportedHandler<Env>;

function detectCategory(title: string): string {
	const t = title.toLowerCase();
	const map: Record<string, string[]> = {
		quran: ["quran", "surah", "ayah", "tafsir"],
		prophecy: ["prophecy", "dajjal", "gog", "magog", "end times"],
		discussion: ["discussion", "podcast", "debate", "interview"],
		educational: ["guide", "explained", "documentary", "lesson"],
		history: ["history", "empire", "caliph", "ottoman", "crusade"],
	};
	for (const [cat, terms] of Object.entries(map)) {
		if (terms.some((term) => t.includes(term))) return cat;
	}
	return "history";
}
