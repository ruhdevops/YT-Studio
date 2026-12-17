// Worker env bindings — regenerate with `wrangler types` after changing wrangler.jsonc
interface Env {
	YOUTUBE_API_KEY?: string;
	CHANNEL_ID?: string;
	ENVIRONMENT?: string;
}

// Cloudflare Workers-specific globals not in the standard webworker lib
interface ExecutionContext {
	waitUntil(promise: Promise<unknown>): void;
	passThroughOnException(): void;
}

interface ExportedHandler<E = unknown> {
	fetch?(request: Request, env: E, ctx: ExecutionContext): Promise<Response> | Response;
	scheduled?(event: { cron: string; scheduledTime: number; type: 'scheduled' }, env: E, ctx: ExecutionContext): Promise<void> | void;
}
