<script lang="ts">
  import ProxyVotes from '$lib/components/ProxyVotes.svelte'
  import { plain, voteText } from '$lib/democracy'

  let { data } = $props()
  const type = $derived(data.question.type), named = $derived(type === 'M' || type === 'B')
  const cell = (b: typeof data.ballots[0], option: number) => { const v = b.votes.find(v => v.option === option); return v ? voteText(type, v) : '-' }
</script>

<svelte:head><title>All ballots - Common Good</title></svelte:head>

<main class="page-narrow stack">
  <header class="page-head">
    <a class="link" href="/community/democracy/results/{data.event.id}" data-testid="btn-back">Results</a>
    <h1>{plain(data.question.text)}</h1>
  </header>
  <p>These are all the ballots, each under a code instead of a name. {#if data.code}Yours is <b data-testid="my-code">{data.code}</b>: only you are shown that. Check that it says what you voted.{:else}You did not vote on this question yourself.{/if}</p>
  <p class="muted">A ballot counts once for its voter and once for each person that voter was a proxy for. How many that is stays out of this list, because it could tell whose ballot it is.</p>
  <ProxyVotes shared={data.shared} {type} options={data.options} />
  <div class="card scroll">
    <table data-testid="ballots">
      <thead><tr><th>Code</th>{#each data.options as o (o.id)}<th>{named ? plain(o.text) : 'Vote'}</th>{/each}</tr></thead>
      <tbody>
        {#each data.ballots as b (b.code)}
          <tr class:mine={b.code === data.code} data-testid={b.code === data.code ? 'my-ballot' : undefined}><td><code>{b.code}</code></td>{#each data.options as o (o.id)}<td>{cell(b, o.id)}</td>{/each}</tr>
        {/each}
      </tbody>
    </table>
  </div>
</main>

<style>
  .page-narrow { max-width: 960px; }
  .page-head { margin: 0; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--fs-sm); }
  th, td { padding: var(--sp-2) var(--sp-3); text-align: left; border-bottom: 1px solid var(--cg-border); }
  .mine { background: var(--cg-green-soft); font-weight: 600; }
</style>
