// After the last step left, PHP's /cgpay/step-done finishes the setup task and activates the account when it qualifies,
// with PHP's own rules, email and first bank transfer. url is the PHP path of a step still left ('' if none), message the
// text for the member. null when PHP cannot be reached or refuses: the caller then sends the browser to PHP's step-done page.

import { callPhp } from './php-client'

export type StepDone = { url: string, message: string }

export async function phpStepDone(uid: number, step: string): Promise<StepDone | null> {
  try {
    const r = await callPhp<Partial<StepDone>>('/cgpay/step-done', { body: { uid, step } })
    if (r.ok && typeof r.data?.url === 'string') return { url: r.data.url, message: typeof r.data.message === 'string' ? r.data.message : '' }
    console.error('[php-step-done] PHP refused:', r.ok ? 'bad reply' : r.status)
  } catch (e) {
    console.error('[php-step-done]', e)
  }
  return null
}
