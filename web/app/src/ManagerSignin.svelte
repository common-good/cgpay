<script lang="ts">
  import Sheet from '$lib/components/Sheet.svelte'

  // A locked cash register asks for a manager: scan a manager's card (works offline too, for a card that unlocked this phone online before), or type the password of the member signed in here (owner).
  let { owner = '', onscan, onpassword, oncancel, error = '', busy = false }: { owner?: string, onscan: () => void, onpassword: (password: string) => void, oncancel: () => void, error?: string, busy?: boolean } = $props()
  let typing = $state(false), password = $state('')
</script>

<Sheet title="Manager Sign-in" onclose={oncancel}>
  <div class="stack" data-testid="manager-signin">
    <p>Menus, settings, and payments (including refunds) are available only to a manager.</p>
    {#if error}<p class="alert alert-error" role="alert" data-testid="unlock-error">{error}</p>{/if}
    {#if typing}
      <form class="stack" onsubmit={e => { e.preventDefault(); onpassword(password) }}>
        <div class="field">
          <label for="mgr-password">Password{owner ? ` of ${owner}` : ''}</label>
          <input id="mgr-password" type="password" data-testid="password" bind:value={password} autocomplete="current-password" />
        </div>
        <button class="btn btn-primary btn-block" data-testid="btn-unlock" disabled={busy || !password}>Unlock</button>
      </form>
    {:else}
      <button class="btn btn-primary btn-block" data-testid="btn-scan-in" onclick={onscan} disabled={busy}>Scan-in</button>
      <button class="btn btn-secondary btn-block" data-testid="btn-password" onclick={() => typing = true}>Password{owner ? ` of ${owner}` : ''}</button>
    {/if}
    <button class="btn btn-ghost btn-block" data-testid="btn-cancel-manager" onclick={oncancel}>Cancel</button>
  </div>
</Sheet>
