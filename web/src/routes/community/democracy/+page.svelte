<script lang="ts">
  import { fmtDay, plain } from '$lib/democracy'
  import { phpUrl } from '$lib/utils'
  import type { CtEvent } from '$lib/server/democracy'

  let { data } = $props()
  const TYPES = { I: 'In person', V: 'Vote', G: 'Grading', P: 'Call for proposals' }
  // Votes have their results here; grading results are still a PHP page; the other kinds have none.
  const results = (e: CtEvent) => e.type === 'V' ? `/community/democracy/results/${e.id}` : e.type === 'G' ? phpUrl(`community/events/do=results&eid=${e.id}`) : ''
  const edit = (args: string) => phpUrl(`community/events/event/do=${args}`)
</script>

<svelte:head><title>Community Democracy - Common Good</title></svelte:head>

{#snippet rows(events: CtEvent[], id: string)}
  <ul class="list-rows card" data-testid={id}>
    {#each events as e, i (e.id)}
      <li class="event">
        <div class="row-text">
          <span class="row-title" data-testid="{id}-{i + 1}">{e.event}</span>
          <span class="row-sub">{TYPES[e.type] ?? 'Event'}, {fmtDay(e.start)} to {fmtDay(e.end)}</span>
        </div>
        {#if data.voter && data.admin}<a class="link" href={edit(`edit&eid=${e.id}`)} data-testid="btn-edit-{id}-{i + 1}">Edit</a>{/if}
        {#if id === 'past' && results(e)}<a class="link" href={results(e)} data-testid="btn-results-{i + 1}">Results</a>{/if}
      </li>
    {/each}
  </ul>
{/snippet}

<main class="page-narrow">
  <header class="page-head">
    <h1>Community Democracy</h1>
    <p data-testid="ctty">{data.ctty}</p>
  </header>

  {#if !data.voter}
    <p class="alert alert-info" data-testid="not-voter"><span>You have some steps left to become a Common Good voting member. <a class="link" href={phpUrl('scraps/vote')} data-testid="btn-vote-steps">Continue</a></span></p>
  {:else}
    {#if data.current}
      {@const e = data.current}
      {@const open = e.start <= data.now}
      <section class="card pad stack" data-testid="current">
        <div class="row-text">
          <h2 data-testid="current-event">{e.event}</h2>
          <p class="muted">{TYPES[e.type] ?? 'Event'}, {open ? 'open now' : `from ${fmtDay(e.start)}`} to {fmtDay(e.end)}</p>
        </div>
        {#if e.details}<p class="details" data-testid="current-details">{plain(e.details)}</p>{/if}
        {#if open && (e.type === 'V' || e.type === 'G')}
          {#if data.why}
            <p class="alert alert-warn" data-testid="cannot-vote"><span>{data.why === 'co' ? 'Companies cannot vote.' : 'You cannot vote on behalf of someone else.'} <a class="link" href={phpUrl(`change-account/acct=${data.agent}`)} data-testid="btn-switch">Switch to your personal account</a></span></p>
          {:else}
            <a class="btn btn-primary" href={phpUrl('community/events/vote=1')} data-testid="btn-vote">{e.type === 'V' ? 'Vote' : 'Grade the proposals'}</a>
          {/if}
        {/if}
        {#if data.admin}<a class="link" href={edit(`edit&eid=${e.id}`)} data-testid="btn-edit-current">Edit</a>{/if}
      </section>
    {:else}
      <p data-testid="no-current">There are no upcoming events scheduled in your community at this time.</p>
    {/if}

    {#if data.coming.length}
      <h2>Coming up</h2>
      {@render rows(data.coming, 'coming')}
    {/if}

    <h2>Past events</h2>
    {#if data.past.length}{@render rows(data.past, 'past')}
    {:else}<p data-testid="no-past">There have not yet been any events in your community.</p>{/if}
    {#if data.admin}<a class="btn btn-secondary" href={edit('add')} data-testid="btn-add-event">Add an event</a>{/if}
  {/if}
</main>

<style>
  .page-narrow { max-width: 760px; }
  .page-head { margin: 0; }
  h2 { font-size: var(--fs-md); }
  .event { display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-3) var(--sp-4); overflow-wrap: anywhere; }
  .details { white-space: pre-line; overflow-wrap: anywhere; }
</style>
