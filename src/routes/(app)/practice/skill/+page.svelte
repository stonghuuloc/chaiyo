<script lang="ts">
	import { gradeDoan, gradeNoi, type NoiInput } from '#lib/grade/client.js';
	import type { GradeInput } from '#lib/grade/handler.js';
	import { learnerLedger } from '#lib/learner/index.js';
	import { supabase } from '#lib/supabase.js';
	import { publishedHsk } from '#lib/social/stats.js';
	import { thiLevel } from '#lib/mock/index.js';
	import { currentLevel, type State } from '#lib/study/index.js';
	import SkillEntry from './SkillEntry.svelte';
	import { mockList } from './skills';

	let { data } = $props();

	let study = $state<State | null>(null);

	$effect(() => {
		const session = data.session;
		study = null;
		if (!session) return;
		let live = true;
		let off = () => {};
		learnerLedger(session)
			.then((ledger) => {
				if (!live) return;
				study = ledger.state();
				off = ledger.subscribe((next) => (study = next));
			})
			.catch(() => {});
		return () => {
			live = false;
			off();
		};
	});
</script>

<SkillEntry
	k={data.k}
	level={study
		? data.k === 'doan'
			? publishedHsk(study)
			: data.k === 'thi'
				? thiLevel(study)
				: currentLevel(study)
		: undefined}
	lv={data.lv}
	grade={data.session
		? (input: GradeInput) =>
				gradeDoan((body) => supabase.functions.invoke('grade', { body }), input)
		: undefined}
	mocks={study && data.k === 'thi' ? mockList(study, data.lv ?? thiLevel(study)) : undefined}
	gradeNoi={data.session
		? (input: NoiInput) => gradeNoi((body) => supabase.functions.invoke('grade', { body }), input)
		: undefined}
/>
