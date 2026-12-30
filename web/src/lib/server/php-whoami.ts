// Server-to-server call to cgmembers /cgpay/whoami.
// Given a session id (the value of the SSESS... cookie), return who owns it,
// and (when asked) take the messages PHP has waiting for that session.
// See cgmembers/rcredits/forms/cgpay/whoami.inc for the PHP side.

import { callPhp, PhpCallError } from './php-client'

export type WhoamiUser = {
  uid: number // the account being acted on
  agent: number // the signed-in user (same as uid unless managing another account)
  manage: boolean // the agent may change this account's settings
  qid: string
  name: string
  sponsored: boolean
  admin: boolean
  menu: string[]
  register: boolean // a store app cash register's session: it ends when the register locks again
  accounts: { qid: string, name: string }[] // the accounts the agent may switch to, the agent's own first (empty for search and a cash register)
  search: boolean // an admin who switches by typing an account instead of choosing from a list
}

export type PhpMessage = { type: string; text: string } // type is status, error or warning; text is plain text

/**
 * Whoami results carry their failure mode: `no_session` means "the ssid was
 * missing or PHP said 401 - the user is not signed in", while `php_error`
 * covers configuration, network, and unexpected-response cases. Callers can
 * render as anonymous in both cases; the split gives logs enough signal to
 * tell "everything's fine, user isn't signed in" from "PHP is unreachable".
 */
export type WhoamiResult =
  | { ok: true; user: WhoamiUser; messages: PhpMessage[] }
  | { ok: false; reason: 'no_session' | 'php_error' }

type WhoamiRaw = { uid: unknown; agent?: unknown; manage?: unknown; qid?: unknown; name: unknown; sponsored?: unknown; admin?: unknown; menu?: unknown; register?: unknown; accounts?: unknown; search?: unknown; messages?: unknown }

const isMsg = (m: any): m is PhpMessage => typeof m?.type === 'string' && typeof m?.text === 'string'
const isAcct = (a: any): a is WhoamiUser['accounts'][number] => typeof a?.qid === 'string' && typeof a?.name === 'string'

/**
 * Ask PHP who owns the session. With messages true, PHP also hands over (and forgets) the messages
 * waiting in it, so only the caller that shows them should ask.
 */
export async function phpWhoami(ssid: string | undefined | null, messages = false): Promise<WhoamiResult> {
  if (!ssid) return { ok: false, reason: 'no_session' }

  try {
    const result = await callPhp<WhoamiRaw>('/cgpay/whoami', {
      method: 'POST',
      body: { ssid, messages }
    })

    if (!result.ok) {
      // 401 from PHP = valid response, just no session for this ssid.
      return { ok: false, reason: result.status === 401 ? 'no_session' : 'php_error' }
    }

    const data = result.data
    if (typeof data.uid !== 'number' || typeof data.name !== 'string') {
      console.warn('[php-whoami] response missing uid or name:', data)
      return { ok: false, reason: 'php_error' }
    }

    return {
      ok: true,
      user: {
        uid: data.uid,
        agent: typeof data.agent === 'number' ? data.agent : data.uid,
        manage: !!data.manage,
        qid: typeof data.qid === 'string' ? data.qid : '',
        name: data.name,
        sponsored: !!data.sponsored,
        admin: !!data.admin,
        menu: Array.isArray(data.menu) ? data.menu.filter((s: unknown): s is string => typeof s === 'string') : [],
        register: !!data.register,
        accounts: Array.isArray(data.accounts) ? data.accounts.filter(isAcct).map(({ qid, name }) => ({ qid, name })) : [],
        search: !!data.search
      },
      messages: Array.isArray(data.messages) ? data.messages.filter(isMsg) : []
    }
  } catch (e) {
    if (e instanceof PhpCallError) {
      console.warn(`[php-whoami] ${e.kind}: ${e.message}`)
    } else {
      console.error('[php-whoami] unexpected error:', e)
    }
    return { ok: false, reason: 'php_error' }
  }
}
