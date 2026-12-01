<script lang="ts">
	import { CREDITS, type Group } from '#lib/credits/credits.js';
	import { m } from '#lib/paraglide/messages.js';
	import { resolve } from '$app/paths';

	const GROUPS: { id: Group; title: () => string; icon: string }[] = [
		{ id: 'icons', title: m.chy62s1_icons, icon: 'fill-cards' },
		{ id: 'data', title: m.chy62s1_data, icon: 'fill-book-open-text' },
		{ id: 'audio', title: m.chy62s1_audio, icon: 'fill-headphones' },
		{ id: 'fonts', title: m.chy62s1_fonts, icon: 'fill-pen' }
	];
</script>

<header
	class="sticky top-0 z-10 -mx-(--gutter) grid grid-cols-[44px_1fr_44px] items-center bg-background px-[calc(var(--gutter)-8px)] pt-[calc(env(safe-area-inset-top,0px)+8px)] pb-2"
>
	<a
		href={resolve('/(app)/(tabs)/me')}
		aria-label={m.chy53s1_back()}
		class="grid size-11 place-items-center rounded-full text-graphite"
	>
		<svg class="size-[22px] -scale-x-100 fill-current" aria-hidden="true"
			><use href="#i-regular-caret-right" /></svg
		>
	</a>
	<h1 class="text-center font-display text-title">{m.chy62s1_title()}</h1>
</header>
<div class="pb-12">
	{#each GROUPS as g (g.id)}
		<section
			data-part="credits-{g.id}"
			class="mt-6 border-t border-ruled-line pt-5 first:mt-2 first:border-t-0 first:pt-0"
		>
			<h2 class="font-display text-[19px] leading-[1.25] font-semibold">{g.title()}</h2>
			<ul
				class="mt-2 divide-y divide-ruled-line overflow-hidden rounded-[18px] border border-ruled-line bg-white/55"
			>
				{#each CREDITS.filter((c) => c.group === g.id) as c (c.id)}
					<li class="grid min-h-16 grid-cols-[40px_minmax(0,1fr)] items-center gap-3 px-4 py-2">
						<span class="grid size-10 place-items-center rounded-cell bg-shaded-paper text-ink">
							<svg class="size-[22px] fill-current" aria-hidden="true"
								><use href="#i-{g.icon}" /></svg
							>
						</span>
						<span class="min-w-0">
							<b class="block text-[16px] leading-[normal] font-semibold">{c.name}</b>
							<small class="mt-px block text-[13px] leading-[normal] text-pencil">{c.licence}</small
							>
							<small class="mt-px block text-[13px] leading-[normal] break-words text-faint-pencil"
								>{c.source}</small
							>
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>
