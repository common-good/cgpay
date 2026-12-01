import { env } from '$env/dynamic/private'

// Where each store offers the app (iOS: APP_IOS_STORE_URL, empty until the app is in the App Store).
export const ANDROID_ID = 'earth.commongood.cgpay'
export const storeUrls = () => ({ android: `https://play.google.com/store/apps/details?id=${ANDROID_ID}`, ios: env.APP_IOS_STORE_URL ?? '' })
