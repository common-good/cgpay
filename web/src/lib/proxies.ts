/** What is wrong with these choices of proxy and alternate (account ids; 0 or NaN is none), in the browser and again on the server. */
export function proxiesErr(proxy1: number, proxy2: number): string | null {
  if (!proxy1 || !proxy2) return 'You need to choose both a proxy and an alternate.'
  return proxy1 === proxy2 ? 'Your proxy and your alternate must be two different people.' : null
}
