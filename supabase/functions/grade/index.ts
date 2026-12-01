import { createClient } from '@supabase/supabase-js';
import { anthropicFromEnv } from '#lib/grade/anthropic.js';
import { handleGrade } from '#lib/grade/handler.js';

const client = createClient(
	Deno.env.get('SUPABASE_URL')!,
	Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

const model = anthropicFromEnv((k) => Deno.env.get(k));

Deno.serve((req) =>
	handleGrade(req, {
		async uid(auth) {
			const jwt = auth?.replace(/^Bearer /i, '');
			if (!jwt) return null;
			const { data } = await client.auth.getUser(jwt);
			return data.user?.id ?? null;
		},
		async level(learnerId) {
			const { data, error } = await client
				.from('profiles')
				.select('hsk')
				.eq('learner_id', learnerId)
				.maybeSingle();
			if (error) throw new Error(error.message);
			return data?.hsk ?? null;
		},
		async take(learnerId) {
			const { data, error } = await client.rpc('grade_take', { p_learner: learnerId, p_cap: 50 });
			if (error) throw new Error(error.message);
			return data === true;
		},
		model
	})
);
