<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { resolve } from '$app/paths';
	import type { GradeOutcome, NoiInput, NoiOutcome } from '#lib/grade/client.js';
	import type { GradeInput } from '#lib/grade/handler.js';
	import Button from '#lib/ui/Button.svelte';
	import DoanFlow from './DoanFlow.svelte';
	import NoiFlow from './NoiFlow.svelte';
	import { ENTRIES, noteFor, type MockRow, type SkillKey } from './skills';

	let {
		k,
		level,
		lv,
		grade,
		mocks,
		gradeNoi
	}: {
		k: SkillKey;
		level?: number;
		lv?: number;
		grade?: (input: GradeInput) => Promise<GradeOutcome>;
		mocks?: { open: boolean; rows: MockRow[] };
		gradeNoi?: (input: NoiInput) => Promise<NoiOutcome>;
	} = $props();

	const entry = $derived(ENTRIES[k]);
	const writing = $derived(
		k === 'doan' && level !== undefined && level >= 3 && grade !== undefined
	);

	const list = $derived(mocks?.open ? mocks.rows : []);
	const MODES = [
		{ key: 'exam', label: m.chy56s1_mode_exam, sub: m.chy56s1_mode_exam_sub },
		{ key: 'practice', label: m.chy56s1_mode_practice, sub: m.chy56s1_mode_practice_sub }
	] as const;
	let mode = $state<'exam' | 'practice'>('exam');
	const speaking = $derived(k === 'noi' && gradeNoi !== undefined);
	const note = $derived(noteFor(k, level, lv, grade !== undefined || gradeNoi !== undefined));
</script>

<article data-k={k} class="flex flex-col gap-4 pb-8">
	<header class="flex flex-col gap-2">
		<span class="text-label text-pencil">{entry.label()}</span>
		<span class="mt-2 grid size-16 place-items-center rounded-action bg-white text-ink">
			<svg class="size-[34px] fill-current" aria-hidden="true"><use href="#{entry.icon}" /></svg>
		</span>
		<h1 class="mt-2 font-display text-headline">{entry.title()}</h1>
		<p class="text-graphite">{entry.lead()}</p>
	</header>

	<ol class="flex flex-col [counter-reset:n]">
		{#each entry.steps as step, i (i)}
			<li
				class="relative border-t border-ruled-line py-3 pl-10 [counter-increment:n] before:absolute before:top-3 before:left-0 before:grid before:size-[26px] before:place-items-center before:rounded-pill before:bg-shaded-paper before:text-label before:font-bold before:text-graphite before:content-[counter(n)]"
			>
				{step()}
			</li>
		{/each}
	</ol>

	<div
		data-part="sample"
		class="flex flex-col gap-1 rounded-cell border border-ruled-line bg-white p-4"
	>
		<p class="text-label text-pencil">{entry.sample.label()}</p>
		<p lang="zh" class="text-headline">{entry.sample.hanzi()}</p>
		<p>{entry.sample.gloss()}</p>
	</div>

	{#if list.length}
		<ul data-part="mock-list" class="flex list-none flex-col gap-2">
			{#each list as row (row.id)}
				<li
					data-part="mock-row"
					data-id={row.id}
					class="grid min-h-16 grid-cols-[44px_minmax(0,1fr)] items-center gap-3 rounded-action border border-ruled-line bg-white/55 px-4 py-3"
				>
					<span class="grid size-11 place-items-center rounded-cell bg-shaded-paper">
						<svg class="size-6 fill-current text-graphite" aria-hidden="true"
							><use href="#i-fill-diploma" /></svg
						>
					</span>
					<span>
						<b class="block font-semibold">{row.title}</b>
						<small class="mt-0.5 block text-[13px] text-pencil">{row.sub}</small>
						{#if row.best !== undefined}
							<small data-part="best" class="mt-0.5 block text-[13px] text-graphite"
								>{m.chy56s1_best()} <b class="font-semibold">{row.best}/200</b></small
							>
						{/if}
					</span>
				</li>
			{/each}
			<li>
				<div
					data-part="mock-official"
					role="group"
					aria-disabled="true"
					aria-label={m.chy56s1_official()}
					class="grid min-h-16 grid-cols-[44px_minmax(0,1fr)] items-center gap-3 rounded-action border border-dashed border-ruled-line px-4 py-3"
				>
					<span class="grid size-11 place-items-center rounded-cell bg-shaded-paper">
						<svg class="size-6 fill-current text-faint-pencil" aria-hidden="true"
							><use href="#i-fill-lock-simple" /></svg
						>
					</span>
					<span>
						<b class="block font-semibold text-pencil">{m.chy56s1_official()}</b>
						<small class="mt-0.5 block text-[13px] text-pencil">{m.chy56s1_official_soon()}</small>
					</span>
				</div>
			</li>
		</ul>
		<div
			data-part="modes"
			role="group"
			aria-label={m.chy56s1_modes()}
			class="grid grid-cols-2 gap-2"
		>
			{#each MODES as item (item.key)}
				<button
					type="button"
					class="mode rounded-cell border-2 border-ruled-line bg-white p-3 text-left aria-pressed:border-ink"
					data-m={item.key}
					aria-pressed={mode === item.key}
					onclick={() => (mode = item.key)}
				>
					<b class="block text-[15px] font-semibold">{item.label()}</b>
					<small class="mt-0.5 block text-[12.5px] leading-[1.35] text-pencil">{item.sub()}</small>
				</button>
			{/each}
		</div>
	{:else if note !== null}
		<p
			data-part="demo-note"
			class="rounded-cell border border-dashed border-ruled-line p-4 text-graphite"
		>
			{note}
		</p>
	{/if}

	{#if list.length}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve()d path plus a query -->
		<a
			data-part="start"
			href={resolve('/(app)/practice/mock/[level]', { level: String(lv ?? level) }) +
				'?mode=' +
				mode}
			class="rounded-full bg-lantern-red p-4 text-center font-bold text-white"
			>{m.chy56s2_start()}</a
		>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{:else if writing && level !== undefined && grade}
		<DoanFlow {level} {grade} />
		<Button variant="outline" href={resolve('/(app)/(tabs)/practice')}>{m.skill_back()}</Button>
	{:else if speaking && level !== undefined && gradeNoi}
		<NoiFlow {level} grade={gradeNoi} />
		<Button variant="outline" href={resolve('/(app)/(tabs)/practice')}>{m.skill_back()}</Button>
	{:else}
		<Button href={resolve('/(app)/(tabs)/practice')} caret>{m.skill_back()}</Button>
	{/if}
</article>
