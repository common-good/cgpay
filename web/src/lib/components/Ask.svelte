<script lang="ts">
  import Sheet from './Sheet.svelte'

  // A question with two answers or, without onno, a message with only OK (which then takes Enter; a question needs a deliberate choice).
  // Closing the sheet any other way means no (or OK). ids: the data-testids of the text and the two buttons.
  type Props = { text: string, onyes: () => void, onno?: () => void, yes?: string, no?: string, ids?: [string, string, string] }
  let { text, onyes, onno, yes = onno ? 'Yes' : 'OK', no = 'No', ids = ['question', 'btn-yes', 'btn-no'] }: Props = $props()
</script>

<Sheet title={text} titleId={ids[0]} onclose={onno ?? onyes}>
  <div class="btns">
    <button class="btn btn-primary" data-testid={ids[1]} data-focus={onno ? undefined : ''} onclick={onyes}>{yes}</button>
    {#if onno}<button class="btn btn-secondary" data-testid={ids[2]} onclick={onno}>{no}</button>{/if}
  </div>
</Sheet>
