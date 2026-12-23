<script lang="ts">
  import type { Snippet } from 'svelte'
  import SiteHeader from '$lib/components/SiteHeader.svelte'
  import type { Item } from '$lib/components/AcctMenu.svelte'

  // The website's header and page around a home screen that is not the dashboard: a locked cash register's, or the one with nothing to show yet.
  // gate: called instead of opening the account menu (a locked cash register asks for a manager first).
  type Props = { name: string, photo: string | null, items: Item[], gate?: () => void, acctOpen?: boolean, banner?: Snippet, children: Snippet }
  let { name, photo, items, gate, acctOpen = $bindable(false), banner, children }: Props = $props()
</script>

<div class="home" data-screen="home">
  {@render banner?.()}
  <SiteHeader {name} {photo} {items} {gate} bind:acctOpen />
  <main class="container stack">{@render children()}</main>
</div>

<style>
  .home { min-height: 100dvh; display: flex; flex-direction: column; }
  main { max-width: 480px; }
</style>
