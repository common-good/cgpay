import type { PageServerLoad } from './$types'
import { PAGE_SIZE, adminMembers, pageNum } from '$lib/server/php-admin'

export const load: PageServerLoad = async ({ parent, url, cookies }) => {
  await parent() // the layout's check comes first
  const page = pageNum(url), q = (url.searchParams.get('q') ?? '').trim()
  return { ...await adminMembers(cookies, page, q), page, q, pageSize: PAGE_SIZE }
}
