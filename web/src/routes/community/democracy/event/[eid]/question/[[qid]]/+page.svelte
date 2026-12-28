<script lang="ts">
  import Ask from '$lib/components/Ask.svelte'
  import { OPT_ORDERS, QUESTION_TYPES, VETO_PCT, hasOptions, hasVetoLimit, questionErr, type OptionIn, type QuestionIn } from '$lib/democracy'
  import { goNext, post } from '$lib/steps'

  let { data } = $props()
  const blank = (): OptionIn => ({ id: 0, text: '', detail: '', min: 0, max: 0, mandatory: false })
  const was = data.question, title = was ? 'Edit question' : 'Add a question', eventPage = `/community/democracy/event/${data.event.id}`
  const v = $state<QuestionIn>(was ? { ...was, options: was.options.map(o => ({ ...o })) } : { id: 0, event: data.event.id, type: '', text: '', detail: '', linkDiscussion: '', budget: 0, vetoPct: VETO_PCT, optOrder: 'S', options: [blank(), blank()] })
  let error = $state<string | null>(null), saving = $state(false), asking = $state(false)

  /** What the form says, without options left entirely empty, or only the first one's numbers when the type has no options. */
  function input(): QuestionIn {
    const options = v.options.map(o => ({ ...o, text: o.text.trim(), min: o.min || 0, max: o.max || 0 })) // an emptied number box holds null
    return { ...v, text: v.text.trim(), linkDiscussion: v.linkDiscussion.trim(), budget: v.budget || 0, options: hasOptions(v.type) ? options.filter(o => o.text || o.detail || o.min || o.max || o.mandatory) : options.slice(0, 1) }
  }

  async function send(what: string, body: object) {
    saving = true
    const r = await post(`/api/democracy/${what}`, body)
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }

  function submit(e: Event) {
    e.preventDefault()
    const q = input()
    if (!(error = questionErr(q))) send('question', q)
  }

  function chooseType() { while (v.options.length < (hasOptions(v.type) ? 2 : 1)) v.options.push(blank()) }
</script>

<svelte:head><title>{title} - Common Good</title></svelte:head>

{#snippet number(o: OptionIn | QuestionIn, k: string, id: string, label: string)}
  <div class="field">
    <label for={id}>{label}</label>
    <input {id} data-testid={id} type="number" inputmode="numeric" min="0" step="1" bind:value={(o as Record<string, any>)[k]} />
  </div>
{/snippet}

<main class="page-narrow stack">
  <header class="page-head">
    <a class="link" href={eventPage} data-testid="btn-back">{data.event.name}</a>
    <h1>{title}</h1>
  </header>

  {#if data.fixed}<p class="alert alert-info" data-testid="fixed">The questions cannot be changed once people have begun to vote.</p>{/if}

  <form class="card pad stack" onsubmit={submit} novalidate>
    <fieldset class="field stack" disabled={data.fixed}>
      <div class="field">
        <label for="type">Type</label>
        <select id="type" data-testid="type" bind:value={v.type} onchange={chooseType}>
          <option value="">(choose)</option>
          {#each Object.entries(QUESTION_TYPES) as [k, name] (k)}<option value={k}>{name}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label for="text">Question</label>
        <input id="text" data-testid="text" bind:value={v.text} />
      </div>
      <div class="field">
        <label for="detail">Details</label>
        <textarea id="detail" data-testid="detail" rows="4" bind:value={v.detail}></textarea>
      </div>
      <div class="field">
        <label for="linkDiscussion">Link to a discussion (optional)</label>
        <input id="linkDiscussion" data-testid="linkDiscussion" type="url" placeholder="https://" bind:value={v.linkDiscussion} />
      </div>
      {#if v.type === 'B'}{@render number(v, 'budget', 'budget', 'How much there is to budget')}{/if}
      {#if v.type === 'R'}
        <div class="pair">{@render number(v.options[0], 'min', 'min1', 'Lowest amount')}{@render number(v.options[0], 'max', 'max1', 'Highest amount')}</div>
      {/if}

      {#if hasVetoLimit(v.type)}
        <div class="field">
          <label for="vetoPct">Veto limit (percent of the voters)</label>
          <input id="vetoPct" data-testid="vetoPct" type="number" inputmode="decimal" min="0.1" max="100" step="0.1" bind:value={v.vetoPct} aria-describedby="vetoPct-hint" />
          <small class="field-hint" id="vetoPct-hint">{v.type === 'B' ? 'An option gets nothing if this many people veto it, voting themselves or through a proxy.' : 'Shows which amounts this many people veto, voting themselves or through a proxy.'}</small>
        </div>
      {/if}

      {#if hasOptions(v.type)}
        <h2>Options</h2>
        {#each v.options as o, i (o)}
          <section class="option stack" aria-label="Option {i + 1}">
            <div class="field">
              <div class="label-row">
                <label for="option{i + 1}">Option {i + 1}</label>
                <button type="button" class="link-button" data-testid="btn-remove-option{i + 1}" onclick={() => v.options.splice(i, 1)}>Remove</button>
              </div>
              <input id="option{i + 1}" data-testid="option{i + 1}" bind:value={o.text} />
            </div>
            <div class="field">
              <label for="optdetail{i + 1}">Details</label>
              <textarea id="optdetail{i + 1}" data-testid="optdetail{i + 1}" rows="2" bind:value={o.detail}></textarea>
            </div>
            {#if v.type === 'B'}
              <div class="pair">{@render number(o, 'min', `min${i + 1}`, 'Minimum')}{@render number(o, 'max', `max${i + 1}`, 'Maximum (0 for none)')}</div>
              <label class="check"><input type="checkbox" data-testid="mandatory{i + 1}" bind:checked={o.mandatory} /> Has to get at least that much</label>
            {/if}
          </section>
        {/each}
        <button type="button" class="btn btn-secondary" data-testid="btn-add-option" onclick={() => v.options.push(blank())}>Add an option</button>
        <div class="field">
          <label for="optOrder">Order of the options on the ballot</label>
          <select id="optOrder" data-testid="optOrder" bind:value={v.optOrder}>
            {#each Object.entries(OPT_ORDERS) as [k, name] (k)}<option value={k}>{name}</option>{/each}
          </select>
        </div>
      {/if}

      {#if error}<p class="alert alert-error" role="alert">{error}</p>{/if}
      {#if !data.fixed}
        <button type="submit" class="btn btn-primary btn-block" data-testid="btn-save" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        {#if was}<button type="button" class="btn btn-ghost btn-block" data-testid="btn-remove" disabled={saving} onclick={() => asking = true}>Remove this question</button>{/if}
      {/if}
    </fieldset>
  </form>
</main>

{#if asking}
  <Ask text="Remove this question and its options?" onno={() => asking = false} onyes={() => { asking = false; send('remove-question', { id: v.id, event: v.event }) }} />
{/if}

<style>
  .page-narrow { max-width: 760px; }
  .page-head { margin: 0; }
  h2 { font-size: var(--fs-md); margin: 0; }
  fieldset.stack { display: flex; gap: var(--sp-4); }
  .option { border-top: 1px solid var(--cg-border); padding-top: var(--sp-4); }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-4); align-items: end; }
</style>
