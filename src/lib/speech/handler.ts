const CORS = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type'
};

const reply = (body: unknown, status: number) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { ...CORS, 'content-type': 'application/json' }
	});

const TOKEN_TTL_MS = 540_000;

export type SpeechDeps = {
	uid(auth: string | null): Promise<string | null>;
	key: string | undefined;
	region: string | undefined;
	fetch: typeof fetch;
	now(): Date;
};

type Azure = { key: string; region: string; fetch: typeof fetch; now(): Date };

async function callAzure(f: typeof fetch, url: string, init: RequestInit) {
	try {
		const res = await f(url, init);
		return res.ok ? { res } : { fail: reply({ error: `azure ${res.status}` }, 502) };
	} catch {
		return { fail: reply({ error: 'azure network' }, 502) };
	}
}

async function issueToken(az: Azure) {
	const r = await callAzure(
		az.fetch,
		`https://${az.region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`,
		{ method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': az.key } }
	);
	if (r.fail) return r.fail;
	return reply(
		{
			token: await r.res.text(),
			region: az.region,
			expiresAt: new Date(az.now().getTime() + TOKEN_TTL_MS).toISOString()
		},
		200
	);
}

export async function handleSpeech(req: Request, deps: SpeechDeps): Promise<Response> {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (!(await deps.uid(req.headers.get('authorization'))))
		return reply({ error: 'unauthorized' }, 401);
	if (!deps.key || !deps.region) return reply({ error: 'speech not configured' }, 503);
	const az = { key: deps.key, region: deps.region, fetch: deps.fetch, now: deps.now };
	if (req.method !== 'POST') return reply({ error: 'method not allowed' }, 405);
	if (new URL(req.url).pathname.endsWith('/token')) return issueToken(az);
	return reply({ error: 'not found' }, 404);
}
