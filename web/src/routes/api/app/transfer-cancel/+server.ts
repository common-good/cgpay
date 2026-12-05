import { appProxy } from '$lib/server/app-api'

// Cancel the account's bank transfers one way (way: in or out) that have not gone to the bank yet, from the Transfer sheet (see cgpayTransferCancel).
export const POST = appProxy('transfer-cancel', ['token', 'actorId', 'way'])
