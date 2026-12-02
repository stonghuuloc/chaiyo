<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { GradeOutcome } from '#lib/grade/client.js';
	import type { GradeInput } from '#lib/grade/handler.js';
	import type { GradeResult } from '#lib/grade/rubric.js';
	import { PROMPTS } from '#lib/grade/prompts.js';
	import Button from '#lib/ui/Button.svelte';

	let { level, grade }: { level: number; grade: (input: GradeInput) => Promise<GradeOutcome> } =
		$props();

	let text = $state('');
	let phase = $state<'write' | 'sending' | 'result'>('write');
	let result = $state<GradeResult | null>(null);
	let error = $state<'limit' | 'failed' | null>(null);

	const count = $derived([...text.trim()].length);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (count === 0 || phase === 'sending') return;
		phase = 'sending';
		error = null;
		const outcome = await grade({ kind: 'doan', level, prompt: 'weekend', text });
		if (outcome.ok) {
			result = outcome.result;
			phase = 'result';
		} else {
			error = outcome.reason;
			phase = 'write';
		}
	}
</script>

<section class="flex flex-col gap-4">
	<div
		data-part="prompt"
		class="flex flex-col gap-1 rounded-cell border border-ruled-line bg-white p-4"
	>
		<p class="text-label text-pencil">{m.chy58s1_prompt_label()}</p>
		<p lang="zh" class="text-headline">{PROMPTS.weekend}</p>
		<p>{m.skill_doan_sample_gloss()}</p>
	</div>

	{#if phase === 'result' && result}
		<div
			data-part="result"
			class="flex flex-col gap-4 rounded-cell border border-ruled-line bg-white p-4"
		>
			<div class="flex items-baseline gap-3">
				<h2 class="font-display text-headline">
					{m.chy58s1_score({ score: result.score })}
				</h2>
				<span data-part="label" class="text-label text-pencil">{m.chy58s1_label()}</span>
			</div>
			<ol class="flex flex-col gap-3">
				{#each result.sentences as row, i (i)}
					<li data-part="sentence" data-ok={String(row.ok)} class="flex flex-col gap-1">
						<p
							lang="zh"
							class={[
								'text-title',
								!row.ok && 'underline decoration-lantern-red decoration-wavy underline-offset-4'
							]}
						>
							{row.text}
						</p>
						<span class="flex items-center gap-1 text-label text-pencil">
							<svg class="size-4 fill-current" aria-hidden="true"
								><use href={row.ok ? '#i-bold-check' : '#i-regular-x'} /></svg
							>
							{row.ok ? m.chy58s1_ok() : m.chy58s1_fix()}
						</span>
						<p class="text-graphite">{row.feedback_vi}</p>
					</li>
				{/each}
			</ol>
			<Button onclick={() => (phase = 'write')}>{m.chy58s1_retry()}</Button>
		</div>
	{:else}
		<form class="flex flex-col gap-3" onsubmit={submit}>
			<textarea
				bind:value={text}
				lang="zh"
				maxlength="400"
				rows="5"
				aria-label={m.chy58s1_input_label()}
				class="w-full rounded-action border border-ruled-line bg-white/50 p-3 text-title text-ink"
			></textarea>
			<p data-part="count" class="text-right text-label text-pencil">
				{m.chy58s1_count({ n: count })}
			</p>
			{#if error}
				<p data-part="error" role="alert" class="text-graphite">
					{error === 'limit' ? m.chy58s1_limit() : m.chy58s1_failed()}
				</p>
			{/if}
			<Button type="submit" disabled={count === 0 || phase === 'sending'}>
				{phase === 'sending' ? m.chy58s1_sending() : m.chy58s1_submit()}
			</Button>
		</form>
	{/if}
</section>
