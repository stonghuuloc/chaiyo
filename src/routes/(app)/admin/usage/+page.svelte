<script lang="ts">
	import { afterNavigate, invalidate, snapshot } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		gateRows,
		lessonLabel,
		reminderBlocks,
		saveDays,
		sectionBars
	} from '#lib/admin/usage-view.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let inApp = false;
	afterNavigate(({ from, type }) => {
		inApp ||= from !== null && type !== 'popstate';
	});
	snapshot({
		capture: () => inApp,
		restore: (value) => {
			inApp = value;
		}
	});

	function back(e: MouseEvent) {
		if (!inApp) return;
		e.preventDefault();
		history.back();
	}

	let days = $derived(data.days);

	function pick(d: 7 | 30) {
		if (d === days) return;
		days = d;
		saveDays(localStorage, d);
		void invalidate('app:admin-usage');
	}

	const range = $derived(data.days === 7 ? m.chy55s3_last7() : m.chy55s3_last30());
	const gates = $derived(gateRows(data.usage.gates));
	const dropoff = $derived(
		data.usage.dropoff.map((row) => ({ lesson: lessonLabel(row.lesson), bars: sectionBars(row) }))
	);
	const channels = $derived(reminderBlocks(data.reminders));
	const active = $derived([
		{ label: m.chy55s3_today(), n: data.usage.active.today },
		{ label: m.chy55s3_d7(), n: data.usage.active.d7 },
		{ label: m.chy55s3_d30(), n: data.usage.active.d30 }
	]);

	const card = 'mt-3 overflow-hidden rounded-[18px] border border-ruled-line bg-white/55';
	const cell = 'px-4 py-3 text-right first:text-left';
	const th = `${cell} text-[12.5px] font-semibold text-pencil`;
	const sectionClass = 'mt-6 border-t border-ruled-line pt-5';
	const sub = 'mt-[2px] text-[14px] leading-[normal] text-pencil';
</script>

<div
	data-part="top-bar"
	class="sticky top-0 -mx-(--gutter) grid grid-cols-[44px_1fr_44px] items-center bg-notebook-paper px-3 py-2"
>
	<a
		href={resolve('/(app)/(tabs)/me')}
		onclick={back}
		aria-label={m.chy52s1_back()}
		class="grid size-11 place-items-center rounded-full text-graphite"
	>
		<svg class="size-[22px] -scale-x-100 fill-current" aria-hidden="true">
			<use href="#i-regular-caret-right" />
		</svg>
	</a>
	<span class="text-center font-display text-title">{m.chy50s3_usage()}</span>
	<span></span>
</div>

<span
	data-part="admin-badge"
	class="mt-2 inline-flex items-center gap-[5px] rounded-full border border-ruled-line bg-shaded-paper px-2.5 py-1 text-[12px] leading-[normal] font-semibold text-graphite"
>
	<svg class="size-3.5 fill-current" aria-hidden="true"><use href="#i-fill-shield" /></svg>
	{m.chy54s1_badge()}
</span>
<h1 class="mt-3 font-display text-headline leading-[1.25] font-bold">{m.chy50s3_usage()}</h1>
<p
	data-part="usage-note"
	class="mt-4 rounded-cell border border-ruled-line bg-shaded-paper px-4 py-3 text-[14px] leading-[normal] text-graphite"
>
	{m.chy55s3_few()}
</p>

<div
	data-part="usage-range"
	role="group"
	aria-label={m.chy55s3_range()}
	class="mt-4 grid grid-cols-2 rounded-full border border-ruled-line bg-shaded-paper p-[3px]"
>
	{#each [{ d: 7, label: m.chy55s3_d7() }, { d: 30, label: m.chy55s3_d30() }] as const as o (o.d)}
		<button
			type="button"
			aria-pressed={o.d === days}
			onclick={() => pick(o.d)}
			class="min-h-11 rounded-full text-[15px] font-semibold {o.d === days
				? 'bg-ink text-notebook-paper'
				: 'text-pencil'}">{o.label}</button
		>
	{/each}
</div>

<section data-part="usage-active" class={sectionClass}>
	<h2 class="font-display text-[19px] leading-[1.3] font-semibold">{m.chy55s3_active_h2()}</h2>
	<p class={sub}>{m.chy55s3_active_sub()}</p>
	<div class={card}>
		<table class="w-full text-[15px] leading-[normal] tabular-nums">
			<thead>
				<tr
					><th class={th}>{m.chy55s3_col_range()}</th><th class={th}>{m.chy55s3_col_learners()}</th
					></tr
				>
			</thead>
			<tbody>
				{#each active as r, i (r.label)}
					<tr class={i > 0 ? 'border-t border-ruled-line' : ''}>
						<td class={cell}>{r.label}</td>
						<td class={cell}><b class="font-bold">{r.n}</b></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<section data-part="usage-gates" class={sectionClass}>
	<h2 class="font-display text-[19px] leading-[1.3] font-semibold">{m.chy55s3_gate_h2()}</h2>
	<p class={sub}>{m.chy55s3_gate_sub({ range })}</p>
	<div class={card}>
		<table class="w-full text-[15px] leading-[normal] tabular-nums">
			<thead>
				<tr>
					<th class={th}>{m.chy55s3_col_lesson()}</th>
					<th class={th}>{m.chy55s3_col_runs()}</th>
					<th class={th}>{m.chy55s3_col_fails()}</th>
					<th class={th}>{m.chy55s3_col_ratio()}</th>
				</tr>
			</thead>
			<tbody>
				{#each gates as g, i (i)}
					<tr class={i > 0 ? 'border-t border-ruled-line' : ''}>
						<td class={cell}>{g.label}</td>
						<td class={cell}>{g.runs}</td>
						<td class={cell}>{g.fails}</td>
						<td class={cell}><b class="font-bold">{g.ratio}</b></td>
					</tr>
				{:else}
					<tr><td colspan="4" class="{cell} text-pencil">{m.chy55s3_gate_none()}</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<section data-part="usage-dropoff" class={sectionClass}>
	<h2 class="font-display text-[19px] leading-[1.3] font-semibold">{m.chy55s3_drop_h2()}</h2>
	<p class={sub}>{m.chy55s3_drop_sub({ range })}</p>
	{#each dropoff as lesson, i (i)}
		<h3 class="mt-4 font-sans text-[13.5px] leading-[normal] font-semibold text-pencil">
			{m.chy55s3_drop_h3({ lesson: lesson.lesson })}
		</h3>
		<div class={card}>
			<ul data-part="bars" class="px-4 py-2">
				{#each lesson.bars as b (b.id)}
					{@render bar(b, 'grid-cols-[92px_minmax(0,1fr)_30px]')}
				{/each}
			</ul>
		</div>
	{:else}
		<p class="mt-3 text-[14px] text-pencil">{m.chy55s3_drop_none()}</p>
	{/each}
</section>

<section data-part="usage-reminders" class={sectionClass}>
	<h2 class="font-display text-[19px] leading-[1.3] font-semibold">{m.chy55s3_rem_h2()}</h2>
	<p class={sub}>{m.chy55s3_rem_sub({ range })}</p>
	{#each channels as c (c.channel)}
		<div data-part="channel" class="mt-3">
			<b class="flex items-center gap-2 text-[15px] leading-[normal] font-semibold">
				<svg class="size-[18px] fill-current text-graphite" aria-hidden="true"
					><use href="#i-{c.icon}" /></svg
				>
				{c.name}
			</b>
			<div class="mt-2 overflow-hidden rounded-[18px] border border-ruled-line bg-white/55">
				<ul data-part="bars" data-kind="rem" class="px-4 py-2">
					{#each c.bars as b (b.label)}
						{@render bar(b, 'grid-cols-[70px_minmax(0,1fr)_30px]')}
					{/each}
				</ul>
			</div>
		</div>
	{/each}
	<p data-part="usage-caveat" class="mt-3 text-[13px] text-pencil">{m.chy55s3_caveat()}</p>
</section>

{#snippet bar(b: { label: string; n: number; width: number }, cols: string)}
	<li class="grid {cols} min-h-[38px] items-center gap-3 text-[14px] leading-[normal]">
		<span>{b.label}</span>
		<span data-part="bar" class="h-2.5 overflow-hidden rounded-[5px] bg-ruled-line">
			<i class="block h-full rounded-[5px] bg-ink" style:width="{b.width}%"></i>
		</span>
		<b class="text-right font-bold tabular-nums">{b.n}</b>
	</li>
{/snippet}
