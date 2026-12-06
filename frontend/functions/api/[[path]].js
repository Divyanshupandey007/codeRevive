const DEFAULT_BACKEND_ORIGIN = 'https://coderevive.hostless.app';

const STRIPPED_REQUEST_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'origin',
  'x-forwarded-host',
]);

export async function onRequest(context) {
  const { request, env } = context;
  const backendOrigin = (
    env && env.CODEREVIVE_BACKEND_URL
      ? String(env.CODEREVIVE_BACKEND_URL)
      : DEFAULT_BACKEND_ORIGIN
  ).replace(/\/+$/, '');

  const incomingUrl = new URL(request.url);
  const targetUrl = `${backendOrigin}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers();
  for (const [key, value] of request.headers.entries()) {
    const lower = key.toLowerCase();
    if (!STRIPPED_REQUEST_HEADERS.has(lower) && !lower.startsWith('cf-')) {
      headers.set(key, value);
    }
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
    });

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete('content-encoding');
    responseHeaders.delete('content-length');

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        detail: 'Upstream CodeRevive backend is unreachable.',
        error: err instanceof Error ? err.message : String(err),
      }),
      {
        status: 502,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        },
      }
    );
  }
}
