// Tell the staff something, through PHP's /cgpay/tell (the same notice r\tellAdmin sends). Never throws:
// a notice that fails to send must not undo what the member just saved.

import { callPhp } from './php-client'

export async function tellAdmin(message: string, topic: string, uid: number) {
  try {
    const r = await callPhp('/cgpay/tell', { body: { to: 'admin', message: message.slice(0, 200), topic, uid } })
    if (!r.ok) console.warn('[php-tell] PHP refused the notice:', r.status)
  } catch (e) {
    console.warn('[php-tell] notice not sent:', e)
  }
}
