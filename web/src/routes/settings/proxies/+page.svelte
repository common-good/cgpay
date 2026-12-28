<script lang="ts">
  import ShareVotes from '$lib/components/ShareVotes.svelte'
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'
  import { proxiesErr } from '$lib/proxies'
  import { phpUrl } from '$lib/utils'

  let { data } = $props()
  const v = $state({ proxy1: data.proxy1, proxy2: data.proxy2 })
  let error = $state<string | null>(null), saving = $state(false)
  const groups = $derived([...new Set(data.choices.map(c => c.group))].map(g => ({ name: g, people: data.choices.filter(c => c.group === g) })))

  async function submit(e: Event) {
    e.preventDefault()
    if ((error = proxiesErr(v.proxy1, v.proxy2))) return
    saving = true
    const r = await saveStep('proxies', v)
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.proxies} - Common Good</title></svelte:head>

{#snippet pick(id: 'proxy1' | 'proxy2', label: string, hint: string)}
  <div class="field">
    <label for={id}>{label}</label>
    <select {id} data-testid={id} aria-describedby="{id}-hint" bind:value={v[id]}>
      <option value={0}>(choose someone)</option>
      {#each groups as g (g.name)}
        <optgroup label={g.name}>
          {#each g.people as p (p.uid)}<option value={p.uid}>{p.name}{p.shares ? ' (shares votes)' : ''}</option>{/each}
        </optgroup>
      {/each}
    </select>
    <small class="field-hint" id="{id}-hint">{hint}</small>
  </div>
{/snippet}

<StepShell title={STEP_TITLES.proxies} step="proxies" progress={data.progress} {error} {saving} onsubmit={submit}>
  <p><b>Direct democracy</b> is at the heart of the Common Good design. In each community, members meet to discuss and decide on funding priorities for the greater good.</p>
  <p>You choose a person in your community as your ongoing representative (proxy): someone you know and trust. Whenever you don't vote, your proxy's vote counts double (one vote for them and one for you). If your proxy also fails to vote, your alternate votes for you.</p>
  <details>
    <summary>More</summary>
    <p>Everyone's voice is counted, whether or not they vote directly -- one person, one vote. If neither your proxy nor your alternate votes, your proxy's own proxy votes for all of you, and so on.</p>
    <p>Our community's most trusted representatives (chosen by many people to be their proxy) will meet in person to research and debate specific issues. These "Trustees" do not decide broad policy issues -- all members decide those. Instead, Trustees oversee public discussions, choose wording for questions to be voted on, take action as directed by the members, and make sure that the system is running smoothly.</p>
    <p>There is no way for anyone to tell who has chosen you as their proxy. And <i>your proxy does NOT have access</i> to your Common Good account, bank account, or personal information.</p>
  </details>

  {#if data.alone}
    <p class="alert alert-info" data-testid="no-local-proxy">There is nobody in your area to choose yet, so the system assigned you placeholders for now. You can change your choices at any time.</p>
  {:else if data.region}
    <p class="alert alert-info" data-testid="few-choices">You are outside any organized Common Good community, so your choices are limited until more people sign up in your area. You can change them before your community votes on anything.</p>
  {/if}

  {#if data.choices.some(c => c.shares)}<p class="muted">"Shares votes" means that if you choose this person, you can see how they voted.</p>{/if}

  {@render pick('proxy1', 'Proxy', 'Who will vote on your behalf when you don\'t vote directly?')}
  {@render pick('proxy2', 'Alternate', 'Who will vote on your behalf if your proxy doesn\'t vote either?')}

  <p><small>You can change your choices at any time. If you don't see the people you want, choose someone else (or a placeholder) for now, and {data.ok ? '' : 'once your account is approved '}<a href={phpUrl('community/invite')}>invite</a> who you most want to represent you.</small></p>
</StepShell>

{#if data.sharing !== null && !data.progress}<div class="below"><ShareVotes on={data.sharing} /></div>{/if}

<style>
  .below { width: 100%; max-width: 480px; margin: 0 auto; padding: 0 var(--gutter); }
</style>
