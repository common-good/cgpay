import { appProxy } from '$lib/server/app-api'

// Undo a transaction of the account by its id (one made on the web, on another phone, or by the other party); PHP decides what undoing it does (see cgpayUndo).
export const POST = appProxy('undo', ['token', 'actorId', 'xid'])
