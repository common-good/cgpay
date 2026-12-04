// The dashboard's data (GET /api/me/info), as the web app and the store app show it.

export type InfoTx = {
  xid: number              // 0 for pending invoices
  pending: boolean
  amount: number           // signed: positive = received, negative = paid
  counterparty: string     // best name of the other party
  description: string
  created: number          // unix seconds
}

export type InfoSummary = {
  pendingPay: number          // $ I owe (sum of pending tx_requests where I'm payer)
  pendingReceive: number      // $ owed to me (sum of pending tx_requests where I'm payee)
  pendingPayCount: number     // how many of each (the list in txs may show fewer)
  pendingReceiveCount: number
  pendingTransferIn: number   // $ coming to my bank (sum of txs2 where payee=me, completed=0)
  pendingTransferOut: number  // $ leaving my bank (sum of txs2 where payer=me, completed=0)
}

export type InfoResponse = {
  uid: number
  name: string       // bestName: fullName falling back to login name
  loginName: string  // raw users.name (the login handle)
  balance: number
  sponsored: boolean // true when this is a fiscally sponsored partner (u_company.coFlags bit CO_SPONSORED)
  summary: InfoSummary
  txs: InfoTx[]
}

