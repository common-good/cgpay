<script module lang="ts">
  export type AcctItem = { id: string, name: string, current?: boolean, href?: string, onclick?: () => void } // neither href nor onclick: only shown
</script>

<script lang="ts">
  import Icon from './Icon.svelte'

  // The accounts a member can change to, the current one marked: the website's Change account page (links) and the store app's (buttons).
  let { accounts }: { accounts: AcctItem[] } = $props()
</script>

<ul class="list-rows card" data-testid="acct-list">
  {#each accounts as a}
    {@const row = { class: ['row-link', a.current && 'current'], 'data-testid': `acct-${a.id}`, 'aria-current': a.current || undefined }}
    <li>
      {#if a.href}<a {...row} href={a.href}>{@render inner(a)}</a>
      {:else if a.onclick}<button type="button" {...row} onclick={a.onclick}>{@render inner(a)}</button>
      {:else}<span {...row}>{@render inner(a)}</span>{/if}
    </li>
  {/each}
</ul>

{#snippet inner(a: AcctItem)}<span class="row-title">{a.name}</span><span class="row-end"><Icon name={a.current ? 'check' : 'chevron'} size={18} /></span>{/snippet}

<style>
  .row-title { flex: 1; }
  .current { color: var(--cg-green); }
  span.current { cursor: default; }
</style>
