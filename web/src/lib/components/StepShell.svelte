<script lang="ts">
  import type { Snippet } from 'svelte'
  import { goNext, skipStep } from '$lib/steps'

  type Props = { title: string, step?: string, progress?: { n: number, of: number } | null, error?: string | null, saving?: boolean, label?: string, onsubmit: (e: SubmitEvent) => void, children: Snippet, foot?: Snippet }
  let { title, step, progress = null, error = null, saving = false, label = 'Save', onsubmit, children, foot }: Props = $props()
  let skipping = $state(false), skipError = $state<string | null>(null)

  async function skip() {
    skipping = true
    const r = await skipStep(step!)
    if ('next' in r) goNext(r.next)
    else [skipError, skipping] = [r.error, false]
  }
</script>

<main class="auth">
  <div class="auth-card" role="region" aria-labelledby="step-h1">
    <div class="auth-head">
      {#if progress}<p class="muted progress" data-testid="step-progress">Step {progress.n} of {progress.of}</p>{/if}
      <h1 id="step-h1">{title}</h1>
    </div>

    <form class="stack" {onsubmit} novalidate>
      {@render children()}

      {#if error ?? skipError}
        <p class="alert alert-error" role="alert">{error ?? skipError}</p>
      {/if}

      <button type="submit" class="btn btn-primary btn-block" data-testid="btn-save" disabled={saving || skipping}>{saving ? 'Saving...' : label}</button>
      {#if step && progress && progress.n < progress.of}
        <button type="button" class="btn btn-ghost btn-block" data-testid="btn-skip" title="Leave this step for last" onclick={skip} disabled={saving || skipping}>Skip for now</button>
      {/if}
    </form>
    {@render foot?.()}
  </div>
</main>

<style>
  .progress { margin: 0 0 var(--sp-1); font-size: var(--fs-sm); }
</style>
