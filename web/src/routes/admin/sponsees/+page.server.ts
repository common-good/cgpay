import type { PageServerLoad } from './$types'
import { PAGE_SIZE, adminSponsees, pageNum } from '$lib/server/php-admin'

export const load: PageServerLoad = async ({ parent, url, cookies }) => {
  await parent() // the layout's check comes first
  const page = pageNum(url)
  return { ...await adminSponsees(cookies, page), page, pageSize: PAGE_SIZE }
}
