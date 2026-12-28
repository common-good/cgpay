<script lang="ts">
  import { fmtDay, plain } from '$lib/democracy'
  import { phpUrl } from '$lib/utils'

  let { data } = $props()
  const kept = $derived(data.questions.filter(q => q.result)), missing = $derived(data.questions.filter(q => !q.result))
  // PHP's page opens the comments and details with a script; here they are always open.
  const STYLE = `body { margin: 16px; font: 16px/1.5 system-ui, sans-serif; color: #1a1f1c; overflow-wrap: anywhere; } a.btn { display: none; }
    .well { padding-bottom: 16px; border-bottom: 1px solid #e1e6e1; } .comment, .detail { margin: 4px 0 8px 16px; color: #59615d; font-size: 14px; }
    blockquote { margin: 12px 0; } table { border-collapse: collapse; overflow-wrap: normal; } th, td { padding: 4px 8px; border: 1px solid #e1e6e1; text-align: right; }`
  const page = $derived(`<base target="_top"><style>${STYLE}</style>${kept.map(q => q.result).join('\n')}`)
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

  {#each missing as q, i (i)}
    <section class="card pad" data-testid="not-tallied"><b>{plain(q.text)}</b><p class="muted">These votes have not been counted yet. <a class="link" href={phpUrl(`community/events/do=results&eid=${data.event.id}`)}>Count them</a></p></section>
  {/each}
  {#if !data.questions.length}<p data-testid="no-questions">This vote had no questions.</p>{/if}
</main>

<style>
  .page-narrow { max-width: 960px; }
  .page-head { margin: 0; }
  iframe { display: block; width: 100%; height: 75vh; background: #fff; resize: vertical; }
</style>
