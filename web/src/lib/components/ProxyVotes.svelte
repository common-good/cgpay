<script lang="ts">
  import { plain, voteText } from '$lib/democracy'
  import type { ProxyVote } from '$lib/server/proxies'

  // How a member's proxy and alternate voted on a question, for those who share their votes.
  type Props = { shared: ProxyVote[], type: string, options: { id: number, text: string }[] }
  let { shared, type, options }: Props = $props()
  const said = (p: ProxyVote, option: number) => { const v = p.votes.find(v => v.option === option); return v ? voteText(type, v) : '-' }
</script>

{#each shared as p, i (i)}
  <details data-testid="shared-{i + 1}">
    <summary data-testid="btn-shared-{i + 1}">See how {p.name}, your {p.alternate ? 'alternate' : 'proxy'}, voted</summary>
    {#if type === 'M' || type === 'B'}
      <ul>{#each options as o (o.id)}<li>{plain(o.text)}: <b>{said(p, o.id)}</b></li>{/each}</ul>
    {:else}<p><b>{said(p, options[0].id)}</b></p>{/if}
  </details>
{/each}
