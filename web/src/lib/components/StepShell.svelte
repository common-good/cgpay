<script lang="ts">
  // The frame of an account-setup step page: how far along the member is, the title, the step's own fields, any error, and the save button.
  import type { Snippet } from 'svelte'

  type Props = { title: string, progress?: { n: number, of: number } | null, error?: string | null, saving?: boolean, label?: string, onsubmit: (e: SubmitEvent) => void, children: Snippet }
  let { title, progress = null, error = null, saving = false, label = 'Save', onsubmit, children }: Props = $props()
</script>

<main class="auth">
  <div class="auth-card" role="region" aria-labelledby="step-h1">
    <div class="auth-head">
      {#if progress}<p class="muted progress" data-testid="step-progress">Step {progress.n} of {progress.of}</p>{/if}
      <h1 id="step-h1">{title}</h1>
    </div>

    <form class="stack" {onsubmit} novalidate>
      {@render children()}

      {#if error}
        <p class="alert alert-error" role="alert">{error}</p>
      {/if}

      <button type="submit" class="btn btn-primary btn-block" data-testid="btn-save" disabled={saving}>{saving ? 'Saving...' : label}</button>
    </form>
  </div>
</main>

<style>
  .progress { margin: 0 0 var(--sp-1); font-size: var(--fs-sm); }
</style>
