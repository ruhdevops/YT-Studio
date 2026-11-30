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

const CORS_HEADERS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type",
};

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: CORS_HEADERS });
		}

		const json = (data: unknown, status = 200) =>
			new Response(JSON.stringify(data), {
				status,
				headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
			});

		const channelId = env.CHANNEL_ID ?? DEFAULT_CHANNEL_ID;
		const apiKey = env.YOUTUBE_API_KEY ?? "";

		if (url.pathname === "/" || url.pathname === "/health") {
			return json({
				status: "ok",
				worker: "yt-studio-app",
				channel: channelId,
				hasApiKey: !!apiKey,
				endpoints: ["/health", "/api/videos", "/api/channel"],
			});
		}

		if (url.pathname === "/api/videos") {
			const maxResults = url.searchParams.get("maxResults") ?? "12";

			if (!apiKey) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
			}

			try {
				const chRes = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const chData = (await chRes.json()) as Record<string, unknown>;
				const items = (chData.items as Array<Record<string, unknown>> | undefined) ?? [];
				if (items.length === 0) throw new Error("Channel not found");

				const contentDetails = items[0].contentDetails as Record<string, unknown>;
				const relatedPlaylists = contentDetails.relatedPlaylists as Record<string, string>;
				const uploadsId = relatedPlaylists.uploads;
				if (!uploadsId) throw new Error("Uploads playlist not found");

				const plRes = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=${maxResults}&playlistId=${uploadsId}&key=${apiKey}`
				);
				const plData = (await plRes.json()) as Record<string, unknown>;
				const plItems = (plData.items as Array<Record<string, unknown>> | undefined) ?? [];

				const videos = plItems.map((item) => {
					const snippet = item.snippet as Record<string, unknown>;
					const resourceId = snippet.resourceId as Record<string, string>;
					const thumbnails = snippet.thumbnails as Record<string, Record<string, string>>;
					return {
						id: resourceId.videoId,
						title: snippet.title as string,
						thumbnail: thumbnails?.high?.url ?? thumbnails?.default?.url ?? "",
						publishedAt: snippet.publishedAt as string,
					};
				});

				return json({ isDemo: false, videos, count: videos.length });
			} catch (err) {
				return json({
					isDemo: true,
					videos: DEMO_VIDEOS,
					count: DEMO_VIDEOS.length,
					error: String(err),
				});
			}
		}

		if (url.pathname === "/api/channel") {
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
				const items = (data.items as Array<Record<string, unknown>> | undefined) ?? [];
				if (items.length === 0) throw new Error("Channel not found");

				const ch = items[0];
				const snippet = ch.snippet as Record<string, unknown>;
				const statistics = ch.statistics as Record<string, string>;
				const thumbnails = snippet.thumbnails as Record<string, Record<string, string>>;

				return json({
					isDemo: false,
					channel: {
						id: ch.id as string,
						title: snippet.title as string,
						description: snippet.description as string,
						thumbnail: thumbnails?.high?.url ?? thumbnails?.default?.url ?? "",
						subscribers: statistics.subscriberCount ?? "Hidden",
						views: statistics.viewCount ?? "0",
						videoCount: parseInt(statistics.videoCount ?? "0", 10),
					},
				});
			} catch (err) {
				return json({
					isDemo: true,
					channel: { id: channelId, title: "Ruh Al Tarikh", url: `https://www.youtube.com/channel/${channelId}` },
					error: String(err),
				});
			}
		}

		return json(
			{ error: "Not found", endpoints: ["/", "/health", "/api/videos", "/api/channel"] },
			404
		);
	},
} satisfies ExportedHandler<Env>;
