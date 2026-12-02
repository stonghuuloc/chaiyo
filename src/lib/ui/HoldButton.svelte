<script lang="ts">
	import type { Cta } from '#lib/lesson/types.js';
	import Button from './Button.svelte';

	let { cta }: { cta: Cta | null } = $props();

	let pressed = false;
	let swallow = false;

	function endHold() {
		if (!pressed) return;
		pressed = false;
		swallow = true;
		cta?.hold?.onrelease();
	}
</script>

<svelte:window onblur={() => endHold()} />
<svelte:document onvisibilitychange={() => document.hidden && endHold()} />

<div
	role="presentation"
	class={cta?.hold ? 'touch-none select-none' : ''}
	onpointerdown={(e) => {
		swallow = false;
		if (!cta?.hold) return;
		e.preventDefault();
		(e.target as Element).setPointerCapture?.(e.pointerId);
		pressed = true;
		cta.hold.onpress();
	}}
	onpointerup={() => endHold()}
	onpointercancel={() => endHold()}
	onfocusout={() => endHold()}
	onkeydown={(e) => {
		if (e.key !== ' ' && e.key !== 'Enter') return;
		if (pressed) {
			e.preventDefault();
			return;
		}
		swallow = false;
		if (!cta?.hold) return;
		e.preventDefault();
		if (e.repeat) return;
		pressed = true;
		cta.hold.onpress();
	}}
	onkeyup={(e) => {
		if ((e.key !== ' ' && e.key !== 'Enter') || !pressed) return;
		e.preventDefault();
		endHold();
	}}
	onclickcapture={(e) => {
		if (!swallow) return;
		swallow = false;
		e.stopPropagation();
		e.preventDefault();
	}}
	oncontextmenu={(e) => {
		if (cta?.hold) e.preventDefault();
	}}
>
	<Button caret={cta?.caret} disabled={!cta || cta.disabled} onclick={cta?.onclick}>
		{cta?.label ?? ''}
	</Button>
</div>
<p class="mt-2 min-h-5 text-center text-label text-graphite">{cta?.hint ?? ''}</p>
