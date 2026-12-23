<script lang="ts">
  import { invalidateAll } from '$app/navigation'
  let { data } = $props()
  let shown = $state('') // the id of the open email

  const when = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })
  const page = (body: string) => `<base target="_top">${body}` // a link opens in place of this page
</script>

<svelte:head><title>Show email</title></svelte:head>

<main class="page-narrow" data-testid="emails">
  <h1>Show email</h1>
  <p class="muted">This server sends no email. Here are the newest messages it would have sent, newest first.</p>
  <button class="btn" data-testid="btn-refresh" onclick={() => invalidateAll()}>Refresh</button>
  {#each data.emails as m, i (m.id)}
    <section class="card">
      <button class="head" data-testid="email-{i + 1}" aria-expanded={shown === m.id} onclick={() => shown = shown === m.id ? '' : m.id}>
        <strong data-testid="email-subject-{i + 1}">{m.subject}</strong>
        <span>To: {m.to}</span>
        <span class="muted">{when.format(m.time * 1000)}</span>
      </button>
      {#if shown === m.id}
        <div class="more muted">
          {#if m.cc}<span>Cc: {m.cc}</span>{/if}
          {#if m.also}<span>A copy to: {m.also}</span>{/if}
          {#if m.reply}<span>Reply to: {m.reply}</span>{/if}
          {#if m.files.length}<span>Attached: {m.files.join(', ')}</span>{/if}
        </div>
        <!-- Members write part of some emails: no scripts, and no access to this site's page or cookies. -->
        <iframe title={m.subject} data-testid="email-body" sandbox="allow-top-navigation-by-user-activation allow-popups allow-popups-to-escape-sandbox" srcdoc={page(m.body)}></iframe>
      {/if}
    </section>
  {:else}
    <p data-testid="no-emails">No emails yet.</p>
  {/each}
</main>

<style>
  .page-narrow { max-width: 760px; }
  .page-narrow > .btn { justify-self: start; }
  .card { overflow: hidden; }
  .head { display: grid; gap: 2px; width: 100%; padding: var(--sp-3) var(--sp-4); border: 0; background: none; color: inherit; font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
  .more { display: grid; gap: 2px; padding: 0 var(--sp-4) var(--sp-3); font-size: var(--fs-sm); overflow-wrap: anywhere; }
  iframe { display: block; width: 100%; height: 60vh; border: 0; border-top: 1px solid var(--cg-border); background: #fff; resize: vertical; }
</style>
