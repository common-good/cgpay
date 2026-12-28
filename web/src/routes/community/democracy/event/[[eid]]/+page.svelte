<script lang="ts">
  import { EVENT_TYPES, QUESTION_TYPES, eventErr, plain } from '$lib/democracy'
  import { goNext, post } from '$lib/steps'

  let { data } = $props()
  const was = data.event, title = was ? 'Edit event' : 'Add an event'
  const v = $state(was ? { ...was } : { id: 0, type: '', event: '', details: '', start: '', end: '' })
  let error = $state<string | null>(null), saving = $state(false)

  async function submit(e: Event) {
    e.preventDefault()
    const input = { ...v, event: v.event.trim() }
    if ((error = eventErr(input, Date.now() / 1000, was))) return
    saving = true
    const r = await post('/api/democracy/event', input)
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{title} - Common Good</title></svelte:head>

<main class="page-narrow stack">
  <header class="page-head">
    <a class="link" href="/community/democracy" data-testid="btn-back">Community Democracy</a>
    <h1>{title}</h1>
    <p>{data.ctty}</p>
  </header>

  {#if data.over}<p class="alert alert-info" data-testid="over">This event is over, so it cannot be changed.</p>
  {:else if data.fixed}<p class="alert alert-info" data-testid="fixed">People have begun to vote, so the questions, the type and the start cannot be changed.</p>{/if}

  <form class="card pad stack" onsubmit={submit} novalidate>
    <fieldset class="field stack" disabled={data.over}>
      <div class="field">
        <label for="type">Type</label>
        <select id="type" data-testid="type" bind:value={v.type} disabled={data.fixed}>
          <option value="">(choose)</option>
          {#each Object.entries(EVENT_TYPES) as [k, name] (k)}<option value={k}>{name}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label for="event">Name</label>
        <input id="event" data-testid="event" maxlength="255" bind:value={v.event} aria-describedby="event-hint" />
        <small class="field-hint" id="event-hint">Short and descriptive, for example: Voting on 3 questions</small>
      </div>
      <div class="field">
        <label for="details">Details</label>
        <textarea id="details" data-testid="details" rows="5" bind:value={v.details}></textarea>
      </div>
      <div class="field">
        <label for="start">First day</label>
        <input id="start" data-testid="start" type="date" bind:value={v.start} disabled={data.fixed} />
      </div>
      <div class="field">
        <label for="end">Last day</label>
        <input id="end" data-testid="end" type="date" bind:value={v.end} aria-describedby="end-hint" />
        <small class="field-hint" id="end-hint">The event ends at midnight at the end of this day.</small>
      </div>
      {#if error}<p class="alert alert-error" role="alert">{error}</p>{/if}
      {#if !data.over}<button type="submit" class="btn btn-primary btn-block" data-testid="btn-save" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>{/if}
    </fieldset>
  </form>

  {#if was?.type === 'V'}
    <h2>Questions</h2>
    {#if data.questions.length}
      <ul class="list-rows card">
        {#each data.questions as q, i (q.id)}
          <li><a class="row-link" href="/community/democracy/event/{was.id}/question/{q.id}" data-testid="btn-question-{i + 1}">
            <span class="row-text"><span class="row-title" data-testid="question-{i + 1}">{plain(q.text)}</span><span class="row-sub">{QUESTION_TYPES[q.type as 'M'] ?? ''}</span></span>
          </a></li>
        {/each}
      </ul>
    {:else}<p data-testid="no-questions">There are no questions yet.</p>{/if}
    {#if !data.fixed && !data.over}<a class="btn btn-secondary" href="/community/democracy/event/{was.id}/question" data-testid="btn-add-question">Add a question</a>{/if}
  {/if}

  {#if data.voting}
    <h2>Who has voted</h2>
    <p data-testid="voted">{data.voting.voted} of {data.voting.voted + data.voting.not.length} voting members have voted themselves. {data.over ? 'If anyone their proxies lead to voted, that person voted for the others.' : 'Nobody can see how.'}</p>
    {#if data.voting.not.length}<details><summary data-testid="btn-not-voted">Who has not ({data.voting.not.length})</summary><p data-testid="not-voted">{data.voting.not.join(', ')}</p></details>{/if}
  {/if}
</main>

<style>
  .page-narrow { max-width: 760px; }
  .page-head { margin: 0; }
  h2 { font-size: var(--fs-md); margin: 0; }
  fieldset.stack { display: flex; gap: var(--sp-4); }
</style>
