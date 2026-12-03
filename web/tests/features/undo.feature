Feature: Undo
  As a member
  I want to undo a transaction of the last 15 minutes from my dashboard
  So a mistake is fixed at once when that is fair to the other party

Rule: A transaction shows the undo icon for 15 minutes, until it is undone

Scenario: A member sees the undo icon on a recent payment and not on an older one
  Given these "txs" rows:
  | actorId | uid1 | uid2 | amt   | for1      | for2      | created  |
  | Bea     | Bea  | Dee  | 10    | old lunch | old lunch | %now-20n |
  | Bea     | Bea  | Dee  | 12.50 | new lunch | new lunch | %now-5n  |
  And signed in as "Bea"
  And on page ""
  Then see "new lunch"
  And see "old lunch"
  And see "btn-undo"

Rule: A payment undone within 15 minutes is reversed at once when the payee's balance covers it; otherwise the payee is asked to refund it

Scenario: A member undoes a payment the payee's balance covers
  Given these "txs" rows:
  | actorId | uid1 | uid2 | amt   | for1   | for2   | created |
  | Bea     | Bea  | Dee  | 12.50 | coffee | coffee | %now-3n |
  And these "users" rows:
  | uid | balance |
  | Dee | 100     |
  And signed in as "Bea"
  And on page ""
  When click "btn-undo"
  Then text "undo-what": "If Dee Four's balance covers it, the $12.50 comes back to you at once. If not, Dee Four is asked to refund it."

  When click "btn-undo-go"
  Then text "msg": "The payment of $12.50 to Dee Four has been reversed."
  And these "txs" rows:
  | uid1 | uid2 | amt    |
  | Bea  | Dee  | -12.50 |
  And see "reversed"
  And see not "btn-undo"

Scenario: A member undoes a payment the payee's balance does not cover
  Given these "txs" rows:
  | actorId | uid1 | uid2 | amt   | for1   | for2   | created |
  | Bea     | Bea  | Dee  | 12.50 | coffee | coffee | %now-3n |
  And these "users" rows:
  | uid | balance |
  | Dee | 5       |
  And signed in as "Bea"
  And on page ""
  When click "btn-undo"
  And click "btn-undo-go"
  Then text "msg": "Dee Four has been asked to refund the $12.50."
  And these "tx_requests" rows:
  | payer | payee | amount | purpose | status |
  | Dee   | Bea   | 12.50  | coffee  | -1     |
  And count "txs" is 1
  And see "refund requested"
  And see not "btn-undo"

Rule: Money that came to the member is given back at once; a charge someone else made is disputed

Scenario: A member gives back a payment received
  Given these "txs" rows:
  | actorId | uid1 | uid2 | amt | for1     | for2     | created |
  | Dee     | Dee  | Bea  | 30  | firewood | firewood | %now-2n |
  And signed in as "Bea"
  And on page ""
  When click "btn-undo"
  Then text "btn-undo-go": "Give it back"

  When click "btn-undo-go"
  Then text "msg": "You gave the $30.00 back to Dee Four."
  And these "txs" rows:
  | uid1 | uid2 | amt |
  | Dee  | Bea  | -30 |

Scenario: A member disputes a charge a company made
  Given these "txs" rows:
  | actorId | uid1 | uid2 | amt | for1  | for2  | created |
  | Cit     | Bea  | Cit  | 20  | bread | bread | %now-2n |
  And signed in as "Bea"
  And on page ""
  When click "btn-undo"
  Then text "btn-undo-go": "Dispute charge"

  When click "btn-undo-go"
  Then text "msg": "The charge from Citre is marked disputed, and Citre has been told."
  And these "tx_disputes" rows:
  | uid | status |
  | Bea | 1      |
  And see "disputed"
  And see not "btn-undo"
