<script lang="ts">
  import { fmtDay, plain } from '$lib/democracy'
  import { phpUrl } from '$lib/utils'

  let { data } = $props()
  let agreed = $state(false)
  const begun = $derived(data.questions.some(q => q.voted)), left = $derived(data.questions.filter(q => !q.voted).length)
  const page = (id: number) => `/community/democracy/vote/${id}`
</script>

<svelte:head><title>Vote - Common Good</title></svelte:head>

<main class="page-narrow stack">
  <header class="page-head">
    <a class="link" href="/community/democracy" data-testid="btn-back">Community Democracy</a>
    <h1>{data.event?.name ?? 'Vote'}</h1>
    {#if data.event}<p>{data.event.ctty}. Polls close at midnight at the end of {fmtDay(data.event.end)}.</p>{/if}
  </header>

  {#if !data.event}
    <p data-testid="no-vote">There is no vote open in your community now.</p>
  {:else if data.why === 'steps'}
    <p class="alert alert-info" data-testid="not-voter"><span>You have some steps left to become a Common Good voting member. <a class="link" href={phpUrl('scraps/vote')}>Continue</a></span></p>
  {:else if data.why}
    <p class="alert alert-warn" data-testid="cannot-vote"><span>{data.why === 'co' ? 'Companies cannot vote.' : 'You cannot vote on behalf of someone else.'} <a class="link" href={phpUrl(`change-account/acct=${data.agent}`)} data-testid="btn-switch">Switch to your personal account</a></span></p>
  {:else if !data.questions.length}
    <p data-testid="no-questions">This vote has no questions yet.</p>
  {:else}
    {#if data.done}
      <p class="alert alert-ok" data-testid="done"><span><b>{left ? 'That was the last question.' : 'Thank you for voting!'}</b> The results will be here when the polls close. Until then you can change any of your votes.{left ? ' Your proxy votes for you on the questions you leave blank.' : ''}</span></p>
    {/if}
    {#if !begun && !data.done}
      <section class="card pad stack">
        <p>Before you vote, please make sure you are happy with your <a class="link" href="/settings/proxies" data-testid="btn-proxies">proxy choices</a>. Your proxy votes for you on any question you leave blank.</p>
        <p>Please keep in mind that you are acting on behalf of the community. You have a responsibility to vote according to what best serves the greater good. In most cases, your interests will be aligned with those of the community. But if there is a conflict, the community comes first.</p>
        <label class="check"><input type="checkbox" data-testid="agree" bind:checked={agreed} /> I agree.</label>
        <a class="btn btn-primary" class:off={!agreed} aria-disabled={!agreed} href={agreed ? page(data.questions[0].id) : undefined} data-testid="btn-start">Vote now</a>
      </section>
    {:else}
      <ul class="list-rows card">
        {#each data.questions as q, i (q.id)}
          <li><a class="row-link" href={page(q.id)} data-testid="btn-question-{i + 1}">
            <span class="row-text"><span class="row-title">{plain(q.text)}</span><span class="row-sub" data-testid="status-{i + 1}">{q.voted ? 'You voted' : 'Not voted'}</span></span>
          </a></li>
        {/each}
      </ul>
    {/if}
    <details>
      <summary>Is my vote secret?</summary>
      <p>Community administrators can see whether you voted, but not how. Your votes are stored encrypted and without your name, so reading the database shows neither how anyone voted nor how the vote is going. Only this site's own software can match a voter to a ballot, to let you change your votes and to count your proxies: someone in control of both the database and the site's secret key could do that too.</p>
      <p>When the polls close, everyone's votes are listed by code. Only you are shown which code is yours, so you can check that your votes were counted as you cast them. Your comments are shown without your name.</p>
    </details>
  {/if}
</main>

<style>
  .page-narrow { max-width: 760px; }
  .page-head { margin: 0; }
  .off { opacity: .5; cursor: not-allowed; }
</style>
