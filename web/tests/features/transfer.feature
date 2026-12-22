Feature: Transfer
  As a member
  I want to move money between my Common Good account and my bank from the dashboard
  So I need not go to another page for it

Rule: The Transfer tile opens a sheet that asks for a transfer from or to the member's bank

Scenario: A member asks for a transfer from their bank
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Bea | 300     | USkk21187028101234567890 |
  And signed in as "Bea"
  And on page ""
  When click "btn-transfer"
  And click "dir-from"
  And input "amount": "100"
  And click "btn-transfer-go"
  Then text "msg": "Your request to transfer $100.00 from your bank is in. It may take up to 4 business days."
  And see "Pending: $100.00 in"
  And page scrolls
  And these "txs2" rows:
  | payee | amount | deposit |
  | Bea   | 100    | 0       |

Scenario: A member asks for more than they have to go to their bank
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Bea | 50      | USkk21187028101234567890 |
  And signed in as "Bea"
  And on page ""
  When click "btn-transfer"
  And click "dir-to"
  And input "amount": "80"
  And click "btn-transfer-go"
  Then text "transfer-err": "The most you can transfer to your bank today is $50.00."
  And count "txs2" is 0

Scenario: A member without a bank account is offered to connect one
  Given these "users" rows:
  | uid | bankAccount |
  | Bea | %null       |
  And signed in as "Bea"
  And on page ""
  When click "btn-transfer"
  Then see "no-bank"
  And see "btn-connect-bank"

Scenario: A fiscally sponsored account can transfer only to its bank
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Gis | 300     | USkk21187028101234567890 |
  And signed in as "Flo"
  And acting as "Gis"
  And on page ""
  When click "btn-transfer"
  Then see "dir-to"
  And see not "dir-from"

Scenario: A fiscally sponsored account chooses a category for a transfer to its bank
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Gis | 300     | USkk21187028101234567890 |
  And signed in as "Flo"
  And acting as "Gis"
  And on page ""
  When click "btn-transfer"
  And select "transfer-cat": "Payroll"
  And input "amount": "50"
  And click "btn-transfer-go"
  Then see "notice-info"
  And these "txs2" rows:
  | payee | amount |
  | Gis   | -50    |

Scenario: A fiscally sponsored account's transfer waits for a category
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Gis | 300     | USkk21187028101234567890 |
  And signed in as "Flo"
  And acting as "Gis"
  And on page ""
  When click "btn-transfer"
  And input "amount": "50"
  And click "btn-transfer-go"
  Then see "transfer-err"
  And count "txs2" is 0

Rule: Transfers that have not gone to the bank can be canceled from the sheet

Scenario: A member cancels a transfer from their bank
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Bea | 300     | USkk21187028101234567890 |
  And signed in as "Bea"
  And on page ""
  When click "btn-transfer"
  And click "dir-from"
  And input "amount": "100"
  And click "btn-transfer-go"
  Then text "msg": "Your request to transfer $100.00 from your bank is in. It may take up to 4 business days."

  When click "btn-transfer"
  And click "btn-cancel-in"
  Then text "msg": "Your transfer from your bank is canceled."
  And count "txs2" is 0
  And see not "Pending: $100.00 in"
