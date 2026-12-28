import type { APIRoute } from 'astro';

/** The build that is live now. Open pages compare it with their own (see SelfHeal.astro). */
export const GET: APIRoute = () => new Response(JSON.stringify({ build: import.meta.env.BUILD_ID }), { headers: { 'Content-Type': 'application/json' } });
