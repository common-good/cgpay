const envOf = (phpBase: string) => { try { return new URL(phpBase).hostname.split('.')[0] } catch { return '' } }

/** Whether this site is the demo env (its PHP host is demo.<domain>), where no money is real. */
export const isDemoSite = (phpBase = '') => envOf(phpBase) === 'demo'

/** Whether this site's server sends no email but shows it (Show email): test, dev or a developer's own machine. PHP decides for itself too. */
export const keepsEmail = (phpBase = '') => ['test', 'dev', 'localhost'].includes(envOf(phpBase))
