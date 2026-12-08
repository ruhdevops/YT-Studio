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
	it("health endpoint returns healthy status (unit)", async () => {
		const request = new IncomingRequest("http://example.com/health");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const data = await response.json() as Record<string, unknown>;
		expect(data.status).toBe("healthy");
		expect(data.worker).toBe("ytstudio-app");
	});

	it("root endpoint returns health info (integration)", async () => {
		const response = await SELF.fetch("https://example.com/");
		expect(response.status).toBe(200);
		const data = await response.json() as Record<string, unknown>;
		expect(data.status).toBe("healthy");
	});

	it("videos endpoint returns demo data without API key (integration)", async () => {
		const response = await SELF.fetch("https://example.com/api/videos");
		expect(response.status).toBe(200);
		const data = await response.json() as Record<string, unknown>;
		expect(data.isDemo).toBe(true);
		expect(Array.isArray(data.videos)).toBe(true);
		expect((data.videos as unknown[]).length).toBeGreaterThan(0);
	});

	it("channel endpoint returns demo data without API key (integration)", async () => {
		const response = await SELF.fetch("https://example.com/api/channel");
		expect(response.status).toBe(200);
		const data = await response.json() as Record<string, unknown>;
		expect(data.isDemo).toBe(true);
	});

	it("search without query returns 400 (unit)", async () => {
		const request = new IncomingRequest("http://example.com/api/search");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(400);
	});

	it("unknown path returns 404 (unit)", async () => {
		const request = new IncomingRequest("http://example.com/unknown");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(404);
	});
});
