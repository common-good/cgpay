<script lang="ts">
  import ProxyVotes from '$lib/components/ProxyVotes.svelte'
  import { canVeto, gradeParts, isBlank, plain, voteErr, type VoteIn } from '$lib/democracy'
  import { goNext, post } from '$lib/steps'
  import { BLANK } from '$lib/tally'

  let { data } = $props()
  const LETTERS = 'ABCDE', HOME = '/community/democracy/vote'
  const q = data.question, type = q.type, one = type === 'R' || type === 'Y' || type === 'E' // just one option, unnamed
  /** The votes as the form holds them: a letter and a sign, or numbers that may still be empty. */
  const open = (v: VoteIn) => {
    const none = v.grade === BLANK, { i, sign } = gradeParts(v.grade)
    return { ...v, letter: none || type !== 'M' ? '' : LETTERS[4 - i], sign: none ? 0 : sign, pct: none ? null : v.grade / 10, low: none ? null : v.grade, high: v.gradeMax === BLANK ? null : v.gradeMax, yes: none ? '' : v.grade ? 'yes' : 'no', noting: !!v.text }
  }
  type Vote = Omit<ReturnType<typeof open>, 'pct' | 'low' | 'high'> & Record<'pct' | 'low' | 'high', number | null>
  const votes = $state<Vote[]>(data.votes.map(open))
  let error = $state<string | null>(null), saving = $state(false)

  function grade(v: Vote) {
    if (type === 'M') return v.letter ? (4 - LETTERS.indexOf(v.letter)) * 3 + v.sign : BLANK
    if (type === 'B') return v.pct === null ? BLANK : Math.round(v.pct * 10)
    return type === 'R' ? v.low ?? BLANK : type === 'Y' && v.yes ? Number(v.yes === 'yes') : BLANK
  }
  const input = () => votes.map((v): VoteIn => ({ option: v.option, veto: v.veto, text: v.text.trim(), grade: v.veto && type !== 'R' ? BLANK : grade(v), gradeMax: type === 'R' ? v.high ?? BLANK : BLANK }))
  const given = $derived(Math.round(votes.reduce((s, v) => s + (v.veto ? 0 : (v.pct ?? 0) * 10), 0)) / 10)
  const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 })

  /** Divide what is left evenly among the options without a share or, if there are none, start again with equal shares. */
  function shareEvenly() {
    const all = votes.filter(v => !v.veto), empty = all.filter(v => !v.pct), l = empty.length && given < 100 ? empty : all
    const left = l === all ? 1000 : 1000 - Math.round(given * 10), each = Math.floor(left / l.length)
    l.forEach((v, i) => { v.pct = (each + (i < left - each * l.length ? 1 : 0)) / 10 })
  }

  function clear() { for (const v of votes) Object.assign(v, { letter: '', sign: 0, pct: null, low: null, high: null, yes: '', veto: false, text: '', noting: false }) }

  async function submit(e: Event) {
    e.preventDefault()
    const l = input()
    if ((error = isBlank(l) ? null : voteErr(type, l, data.options[0]))) return
    saving = true
    const r = await post('/api/democracy/ballot', { question: q.id, asked: data.asked, votes: l })
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>Vote - Common Good</title></svelte:head>

<main class="page-narrow stack">
  <header class="page-head">
    <a class="link" href={HOME} data-testid="btn-back">{data.event.name}</a>
    <p class="muted" data-testid="count">Question {data.n} of {data.of}</p>
    <h1 data-testid="question">{plain(q.text)}</h1>
  </header>
  {#if q.detail}<p class="details" data-testid="detail">{plain(q.detail)}</p>{/if}
  {#if q.linkDiscussion}<p><a class="link" href={q.linkDiscussion} target="_blank" rel="noopener noreferrer" data-testid="btn-discussion">Read the discussion</a></p>{/if}
  {#if type === 'M'}<p class="muted">Grade each option from A (best) to E (worst). You can leave some without a grade.</p>
  {:else if type === 'B'}<p class="muted">There is {money(q.budget)} to budget. Say what percentage each option should get.</p>
  {:else if type === 'R'}<p class="muted">Choose the lowest and the highest amount you find acceptable, from {money(data.options[0].min)} to {money(data.options[0].max)}.</p>{/if}

  <ProxyVotes shared={data.shared} {type} options={data.options} />

  <form class="stack" onsubmit={submit} novalidate>
    {#each data.options as o, i (o.id)}
      {@const v = votes[i]}
      {@const n = i + 1}
      <section class="card pad stack" aria-label={one ? 'Your vote' : plain(o.text)}>
        {#if !one}
          <div>
            <h2 data-testid="option-{n}">{plain(o.text)}</h2>
            {#if type === 'B' && (o.min || o.max)}<p class="muted">{[o.min && `needs at least ${money(o.min)}`, o.max && `can use at most ${money(o.max)}`].filter(Boolean).join(', ')}</p>{/if}
          </div>
        {/if}
        {#if o.detail}<details><summary>Details</summary><p class="details">{plain(o.detail)}</p></details>{/if}

        {#if type === 'M' && !v.veto}
          <div class="grades">
            <div class="segmented letters" role="radiogroup" aria-label="Grade">
              {#each LETTERS as l (l)}<label><input type="radio" name="grade{n}" value={l} data-testid="grade{n}-{l}" bind:group={v.letter} onchange={() => v.sign = 0} /> {l}{v.letter === l ? ['-', '', '+'][v.sign + 1] : ''}</label>{/each}
            </div>
            {#if v.letter}
              <div class="signs">
                <button type="button" class="btn btn-secondary" aria-label="Minus" aria-pressed={v.sign === -1} disabled={v.letter === 'E'} data-testid="minus{n}" onclick={() => v.sign = v.sign === -1 ? 0 : -1}>-</button>
                <button type="button" class="btn btn-secondary" aria-label="Plus" aria-pressed={v.sign === 1} data-testid="plus{n}" onclick={() => v.sign = v.sign === 1 ? 0 : 1}>+</button>
              </div>
            {/if}
          </div>
        {:else if type === 'B' && !v.veto}
          <div class="field">
            <label for="pct{n}">Percent</label>
            <input id="pct{n}" data-testid="pct{n}" type="number" inputmode="decimal" min="0" max="100" step="0.1" bind:value={v.pct} />
            {#if v.pct}<small class="field-hint">{money(q.budget * v.pct / 100)}</small>{/if}
          </div>
        {:else if type === 'R'}
          <div class="pair">
            <div class="field"><label for="low">Lowest</label><input id="low" data-testid="low" type="number" inputmode="numeric" min={o.min} max={o.max} step="1" bind:value={v.low} /></div>
            <div class="field"><label for="high">Highest</label><input id="high" data-testid="high" type="number" inputmode="numeric" min={o.min} max={o.max} step="1" bind:value={v.high} /></div>
          </div>
        {:else if type === 'Y'}
          <div class="segmented" role="radiogroup" aria-label="Your vote">
            {#each [['yes', 'Yes'], ['no', 'No']] as [k, name] (k)}<label><input type="radio" name="yes" value={k} data-testid={k} bind:group={v.yes} /> {name}</label>{/each}
          </div>
        {/if}

        {#if canVeto(type)}
          <label class="check"><input type="checkbox" data-testid="veto{n}" bind:checked={v.veto} /> <span>{type === 'R' ? 'Veto every amount outside this range' : 'Veto'}{v.veto ? '. A veto says this would be wrong, not just unwise.' : ''}</span></label>
        {/if}
        {#if v.veto || v.noting || type === 'E'}
          <div class="field">
            <label for="text{n}">{v.veto ? 'Your reason for the veto' : type === 'E' ? 'Your answer' : 'Comment'}</label>
            <textarea id="text{n}" data-testid="text{n}" rows={type === 'E' ? 10 : 3} bind:value={v.text} aria-describedby="text{n}-hint"></textarea>
            <small class="field-hint" id="text{n}-hint">Everyone in your community can read this when the polls close, without your name.</small>
          </div>
        {:else}<button type="button" class="link-button" data-testid="btn-comment{n}" onclick={() => v.noting = true}>Add a comment</button>{/if}
      </section>
    {/each}

    {#if type === 'B'}
      <div class="label-row"><b data-testid="given">{given}% of 100% given</b><button type="button" class="link-button" data-testid="btn-share" onclick={shareEvenly}>Share the rest evenly</button></div>
    {/if}
    {#if error}<p class="alert alert-error" role="alert">{error}</p>{/if}
    <button type="submit" class="btn btn-primary btn-block" data-testid="btn-save" disabled={saving}>{saving ? 'Saving...' : data.n < data.of ? 'Save and go on' : 'Save'}</button>
    <div class="label-row">
      {#if data.prev}<a class="link" href="{HOME}/{data.prev}" data-testid="btn-prev">Previous question</a>{:else}<span></span>{/if}
      <button type="button" class="link-button" data-testid="btn-clear" onclick={clear}>Clear all, so my proxy votes for me</button>
    </div>
  </form>
</main>

<style>
  .page-narrow { max-width: 760px; }
  .page-head { margin: 0; }
  h1, h2 { overflow-wrap: anywhere; }
  h2 { font-size: var(--fs-md); margin: 0; }
  .details { white-space: pre-line; overflow-wrap: anywhere; }
  .grades { display: flex; flex-wrap: wrap; gap: var(--sp-3); align-items: center; }
  .letters { flex: 1 1 240px; }
  .signs { display: flex; gap: var(--sp-2); }
  .signs [aria-pressed='true'] { background: var(--cg-green); color: #fff; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-4); }
</style>
