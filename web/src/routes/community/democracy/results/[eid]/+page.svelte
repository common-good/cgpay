<script lang="ts">
  import VoteResult from '$lib/components/VoteResult.svelte'
  import { fmtDay, plain } from '$lib/democracy'
  import { phpUrl } from '$lib/utils'

  let { data } = $props()
  const kept = $derived(data.questions.filter(q => q.html)), counted = $derived(data.questions.filter(q => q.result)), missing = $derived(data.questions.filter(q => !q.html && !q.result))
  // PHP's page opens the comments and details with a script; here they are always open.
  const STYLE = `body { margin: 16px; font: 16px/1.5 system-ui, sans-serif; color: #1a1f1c; overflow-wrap: anywhere; } a.btn { display: none; }
    .well { padding-bottom: 16px; border-bottom: 1px solid #e1e6e1; } .comment, .detail { margin: 4px 0 8px 16px; color: #59615d; font-size: 14px; }
    blockquote { margin: 12px 0; } table { border-collapse: collapse; overflow-wrap: normal; } th, td { padding: 4px 8px; border: 1px solid #e1e6e1; text-align: right; }`
  const page = $derived(`<base target="_top"><style>${STYLE}</style>${kept.map(q => q.html).join('\n')}`)
</script>

<svelte:head><title>Results: {data.event.event} - Common Good</title></svelte:head>

<main class="page-narrow">
  <a class="link" href="/community/democracy" data-testid="btn-back">Community Democracy</a>
  <header class="page-head">
    <h1 data-testid="event">{data.event.event}</h1>
    <p>{data.ctty}, {fmtDay(data.event.start)} to {fmtDay(data.event.end)}</p>
  </header>

  <!-- Members' comments are in these results: no scripts, and no access to this site's page or cookies. -->
  {#if kept.length}<iframe class="card" title="Results" data-testid="results" sandbox="allow-top-navigation-by-user-activation allow-popups allow-popups-to-escape-sandbox" srcdoc={page}></iframe>{/if}

  {#each counted as q, i (q.id)}
    <section class="card pad stack" data-testid="counted">
      <h2>{plain(q.text)}</h2>
      <VoteResult result={q.result!} options={q.options} budget={q.budget} />
      <a class="link" href="/community/democracy/results/{data.event.id}/{q.id}" data-testid="btn-ballots-{i + 1}">{q.code ? 'Check that your vote was counted' : 'See all the ballots'}</a>
    </section>
  {/each}

  {#each missing as q (q.id)}
    <section class="card pad" data-testid="not-counted"><b>{plain(q.text)}</b>
      {#if !q.cast}<p class="muted">Nobody voted on this question.</p>
      {:else}<p class="muted">These votes have not been counted yet. {#if !q.sealed}<a class="link" href={phpUrl(`community/events/do=results&eid=${data.event.id}`)}>Count them</a>{/if}</p>{/if}
    </section>
  {/each}
  {#if !data.questions.length}<p data-testid="no-questions">This vote had no questions.</p>{/if}
</main>

<style>
  .page-narrow { max-width: 960px; }
  .page-head { margin: 0; }
  section { min-width: 0; } /* so a wide table scrolls inside its card */
  h2 { font-size: var(--fs-md); margin: 0; overflow-wrap: anywhere; }
  iframe { display: block; width: 100%; height: 75vh; background: #fff; resize: vertical; }
</style>
