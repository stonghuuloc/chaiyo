<script lang="ts">
	import { onMount } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { applyUpdate, inLesson, watchUpdate } from '#lib/pwa/update.js';
	import { updateToast } from '#lib/pwa/update-toast.svelte.js';
	import Toast from '#lib/ui/Toast.svelte';
	import { page } from '$app/state';

	let worker = $state<ServiceWorker | null>(null);
	let closed = $state(false);
	const open = $derived(!!worker && !closed && !inLesson(page.route.id));

	onMount(() =>
		watchUpdate(
			'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
			document,
			(w) => {
				worker = w;
			}
		)
	);

	$effect(() => {
		updateToast.open = open;
		return () => {
			updateToast.open = false;
		};
	});
</script>

{#if worker}
	{@const waiting = worker}
	<Toast
		{open}
		placement="top"
		duration={10000}
		message={m.chy61s2_ready()}
		actionLabel={m.chy61s2_reload()}
		onaction={() => applyUpdate(navigator.serviceWorker, waiting, () => location.reload())}
		onclose={() => (closed = true)}
	/>
{/if}
