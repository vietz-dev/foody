const apiUrl = () => process.env.API_URL ?? 'http://localhost:3001';

// Headers describing the upstream body encoding no longer match what fetch hands back.
const DROPPED_RESPONSE_HEADERS = ['content-encoding', 'content-length', 'transfer-encoding'];

/**
 * Forwards a sign-in, OIDC callback or session request to the API, which owns Better Auth and
 * the database. Redirects and Set-Cookie headers pass through untouched so the browser only
 * ever talks to the web origin.
 */
export async function forwardToApi(request: Request): Promise<Response> {
	const { pathname, search } = new URL(request.url);
	const headers = new Headers(request.headers);
	headers.delete('host');
	headers.delete('content-length');
	const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
	const upstream = await fetch(`${apiUrl()}${pathname}${search}`, {
		method: request.method,
		headers,
		body: hasBody ? request.body : undefined,
		// Node's fetch needs this to stream a request body.
		...(hasBody ? { duplex: 'half' } : {}),
		redirect: 'manual'
	});
	const responseHeaders = new Headers(upstream.headers);
	for (const name of DROPPED_RESPONSE_HEADERS) responseHeaders.delete(name);
	return new Response(upstream.body, {
		status: upstream.status,
		statusText: upstream.statusText,
		headers: responseHeaders
	});
}
