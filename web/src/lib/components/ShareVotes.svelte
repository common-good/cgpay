<script lang="ts">
  import { post } from '$lib/steps'

  // Whether the people a member represents (as their proxy) may see how the member votes.
  // ask: the question, for a member who can now be chosen as a proxy and has not answered yet; else a box to check or uncheck.
  // on: the answer so far. onanswer: called when an answer is saved.
  type Props = { ask?: boolean, on?: boolean, onanswer?: () => void }
  let { ask = false, on = false, onanswer }: Props = $props()
  let error = $state<string | null>(null), saving = $state(false)

  async function save(share: boolean) {
    saving = true
    const r = await post('/api/democracy/share', { share })
    saving = false
    if ('error' in r) { error = r.error; return }
    [error, on] = [null, share]
    onanswer?.()
  }
</script>

<section class="card pad stack" data-testid={ask ? 'share-card' : 'share-votes'} aria-labelledby="share-h2">
  <h2 id="share-h2">{ask ? 'People can now choose you as their proxy' : 'If people choose you as their proxy'}</h2>
  <p>When someone who chose you does not vote, your vote counts for them too. {ask ? 'May the people you represent see how you vote?' : ''}</p>
  <p class="muted">Anyone in your community can choose you, and nobody is told who chose whom. So saying yes is like letting everyone in your community see your votes, past ones too, for as long as you leave it on. {ask ? 'You can change this later on the Proxies page.' : ''}</p>
  {#if ask}
    <div class="btns">
      <button type="button" class="btn btn-secondary" data-testid="btn-share-no" disabled={saving} onclick={() => save(false)}>No, keep my votes private</button>
      <button type="button" class="btn btn-secondary" data-testid="btn-share-yes" disabled={saving} onclick={() => save(true)}>Yes, they may see them</button>
    </div>
  {:else}
    <label class="check"><input type="checkbox" data-testid="shareVotes" checked={on} disabled={saving} onchange={e => save(e.currentTarget.checked)} /> People I represent may see my votes</label>
  {/if}
  {#if error}<p class="alert alert-error" role="alert">{error}</p>{/if}
</section>

<style>
  section { margin-bottom: var(--sp-4); }
  h2 { font-size: var(--fs-md); margin: 0; }
  .btns { display: flex; flex-wrap: wrap; gap: var(--sp-3); }
  .btns .btn { flex: 1 1 200px; }
</style>
