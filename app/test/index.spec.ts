import {
	createExecutionContext,
	waitOnExecutionContext,
	SELF,
} from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../src/index";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

describe("YouTube API v3 Worker", () => {
	it("health endpoint returns healthy status", async () => {
		const request = new IncomingRequest("http://example.com/");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = (await response.json()) as { status: string; worker: string };
		expect(body.status).toBe("healthy");
		expect(body.worker).toBe("yt-studio-app");
	});

	it("videos endpoint returns demo data when no API key", async () => {
		const request = new IncomingRequest("http://example.com/api/videos");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = (await response.json()) as { isDemo: boolean; videos: unknown[]; count: number };
		expect(body.isDemo).toBe(true);
		expect(Array.isArray(body.videos)).toBe(true);
		expect(body.count).toBeGreaterThan(0);
	});

	it("channel endpoint returns demo data when no API key", async () => {
		const request = new IncomingRequest("http://example.com/api/channel");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = (await response.json()) as { isDemo: boolean; channel: { id: string } };
		expect(body.isDemo).toBe(true);
		expect(body.channel.id).toBe("UCrjJP_SHUeCmqpTSHJCXkdA");
	});

	it("search endpoint requires query parameter", async () => {
		const request = new IncomingRequest("http://example.com/api/search");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(400);
	});

	it("search endpoint filters demo videos by query", async () => {
		const request = new IncomingRequest("http://example.com/api/search?q=history");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = (await response.json()) as { isDemo: boolean; results: unknown[] };
		expect(body.isDemo).toBe(true);
		expect(Array.isArray(body.results)).toBe(true);
	});

	it("unknown route returns 404", async () => {
		const request = new IncomingRequest("http://example.com/unknown");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(404);
	});

	it("responds via SELF (integration style)", async () => {
		const response = await SELF.fetch("https://example.com/health");
		expect(response.status).toBe(200);
	});

	it("OPTIONS returns CORS headers", async () => {
		const request = new IncomingRequest("http://example.com/api/videos", { method: "OPTIONS" });
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(204);
		expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
	});
});
