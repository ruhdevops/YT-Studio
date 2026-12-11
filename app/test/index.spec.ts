import {
	env,
	createExecutionContext,
	waitOnExecutionContext,
	SELF,
} from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../src/index";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

describe("YouTube API Worker", () => {
	it("health endpoint returns healthy status (unit style)", async () => {
		const request = new IncomingRequest("http://localhost/health");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.status).toBe("healthy");
		expect(body.worker).toBe("yt-studio-app");
		expect(body.endpoints).toContain("/api/videos");
	});

	it("health endpoint returns healthy status (integration style)", async () => {
		const response = await SELF.fetch("https://example.com/health");
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.status).toBe("healthy");
	});

	it("returns demo videos when no API key is set", async () => {
		const request = new IncomingRequest("http://localhost/api/videos");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.isDemo).toBe(true);
		expect(Array.isArray(body.videos)).toBe(true);
		expect(body.videos.length).toBeGreaterThan(0);
	});

	it("returns demo channel when no API key is set", async () => {
		const request = new IncomingRequest("http://localhost/api/channel");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.isDemo).toBe(true);
		expect(body.channel.id).toBe("UCrjJP_SHUeCmqpTSHJCXkdA");
	});

	it("returns 400 for search with no query", async () => {
		const request = new IncomingRequest("http://localhost/api/search");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(400);
		const body = await response.json() as any;
		expect(body.error).toContain("Missing query");
	});

	it("returns demo search results when no API key is set", async () => {
		const request = new IncomingRequest("http://localhost/api/search?q=history");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.isDemo).toBe(true);
		expect(Array.isArray(body.results)).toBe(true);
	});

	it("returns 404 for unknown routes", async () => {
		const request = new IncomingRequest("http://localhost/unknown");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(404);
	});

	it("handles CORS preflight OPTIONS request", async () => {
		const request = new IncomingRequest("http://localhost/api/videos", { method: "OPTIONS" });
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(204);
		expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
	});
});
