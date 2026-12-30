// main's sites are members. and pay.members.: main. and pay.main. only redirect there, and a redirect turns the app's POSTs into GETs.
export const hostOf = (e: string) => `${e === 'main' ? 'members' : e}.commongood.earth`
