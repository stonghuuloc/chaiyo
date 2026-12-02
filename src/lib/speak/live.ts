import { functionScorer, type Invoke } from './scorer';

const invoke: Invoke = async (name, opts) =>
	(await import('#lib/supabase.js')).supabase.functions.invoke(name, opts) as ReturnType<Invoke>;

export const liveScorer = functionScorer(invoke);
