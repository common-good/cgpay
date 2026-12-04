import { env } from '$env/dynamic/private'
import { ANDROID_ID } from './app-stores'

// What the phones need to open this site's /moved links in it (Android App Links, iOS Universal Links).
// ANDROID_CERT_SHA256: the app's signing certificate fingerprints, comma-separated; APPLE_APP_ID: TEAMID.earth.commongood.cgpay. Unset: no links.
const list = (s?: string) => (s ?? '').split(',').map(v => v.trim()).filter(Boolean)

export const assetLinks = () => {
  const fps = list(env.ANDROID_CERT_SHA256)
  return fps.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: ANDROID_ID, sha256_cert_fingerprints: fps } }] : null
}

export const appleLinks = () => {
  const ids = list(env.APPLE_APP_ID)
  return ids.length ? { applinks: { details: [{ appIDs: ids, components: [{ '/': '/moved', '?': { c: '?*' } }] }] } } : null
}
