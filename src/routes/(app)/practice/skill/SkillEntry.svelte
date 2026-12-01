<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { resolve } from '$app/paths';
	import type { GradeOutcome } from '#lib/grade/client.js';
	import type { GradeInput } from '#lib/grade/handler.js';
	import Button from '#lib/ui/Button.svelte';
	import DoanFlow from './DoanFlow.svelte';
	import { ENTRIES, noteFor, type SkillKey } from './skills';

	let {
		k,
		level,
		lv,
		grade
	}: {
		k: SkillKey;
		level?: number;
		lv?: number;
		grade?: (input: GradeInput) => Promise<GradeOutcome>;
	} = $props();

	const entry = $derived(ENTRIES[k]);
	const writing = $derived(
		k === 'doan' && level !== undefined && level >= 3 && grade !== undefined
	);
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

	<p
		data-part="demo-note"
		class="rounded-cell border border-dashed border-ruled-line p-4 text-graphite"
	>
		{noteFor(k, level, lv)}
	</p>

	{#if writing && level !== undefined && grade}
		<DoanFlow {level} {grade} />
		<Button variant="outline" href={resolve('/(app)/(tabs)/practice')}>{m.skill_back()}</Button>
	{:else}
		<Button href={resolve('/(app)/(tabs)/practice')} caret>{m.skill_back()}</Button>
	{/if}
</article>
