Feature: Tip
  As a restaurant
  I offer the customer a tip after each charge
  So the customer can add a tip to what they pay, as with a card.

  A company turns this on with Tips on PHP's company settings page (CO_TIP). The Transaction Summary then has a Tip button,
  as PHP's old card scanner had. The tip is sent with the charge, and PHP keeps it as a second entry of the same transaction.
  Citre's Tips setting is on in every scenario but one.

Background:
  Given these "u_company" rows:
  | uid | coFlags |
  | Cit | tip     |
  And signed in as "Bea"
  And acting as "Cit"

Rule: A company with the Tips setting offers the customer a tip, sent with the charge

Scenario: A customer adds a percent tip
  When scan "Dee" to "charge"
  And input:
  | input-amount | input-description |
  | 100          | food!             |
  And click "btn-submit"
  And click "btn-tip"
  Then see "tip-title"
  And text "tip-amount": "100.00"

  When click "tip-20"
  Then text "messageText": "Total charge including tip is $120.00. Okay?"

  When click "btn1"
  Then see "tx-summary"
  And text "amount": "100.00"
  And text "tip-added": "20.00"
  And text "tip-total": "120.00"
  And see not "btn-tip"

  When click "btn-done"
  Then these "txs" rows:
  | uid1 | uid2 | amt    | for2        |
  | Dee  | Cit  | 100.00 | food!       |
  | Dee  | Cit  | 20.00  | tip (20.0%) |

Scenario: A customer types a tip amount
  When scan "Dee" to "charge"
  And input:
  | input-amount | input-description |
  | 40           | food!             |
  And click "btn-submit"
  And click "btn-tip"
  And click "tip-dollars"
  And pad "600"
  And click "btn-tip-ok"
  Then text "messageText": "Total charge including tip is $46.00. Okay?"

  When click "btn1"
  And click "btn-done"
  Then these "txs" rows:
  | uid1 | uid2 | amt   | for2        |
  | Dee  | Cit  | 40.00 | food!       |
  | Dee  | Cit  | 6.00  | tip (15.0%) |

Scenario: A customer types a tip percent
  When scan "Dee" to "charge"
  And input:
  | input-amount | input-description |
  | 50           | food!             |
  And click "btn-submit"
  And click "btn-tip"
  And click "tip-pct"
  And input "input-tip-pct": "18"
  And click "btn-tip-ok"
  Then text "messageText": "Total charge including tip is $59.00. Okay?"

  When click "btn1"
  Then text "tip-added": "9.00"

Scenario: A customer chooses no tip
  When scan "Dee" to "charge"
  And input:
  | input-amount | input-description |
  | 100          | food!             |
  And click "btn-submit"
  And click "btn-tip"
  And click "tip-none"
  Then see "tx-summary"
  And see not "tip-added"
  And see "btn-tip"

  When click "btn-done"
  Then count "txs" is 1

Scenario: A customer thinks twice about the total
  When scan "Dee" to "charge"
  And input:
  | input-amount | input-description |
  | 100          | food!             |
  And click "btn-submit"
  And click "btn-tip"
  And click "tip-25"
  And click "btn2"
  Then see "tip-title"
  And see not "messageText"

Rule: The Tip button is only for a company with the setting, charging for goods

Scenario: A company without the Tips setting charges
  Given these "u_company" rows:
  | uid | coFlags |
  | Cit |         |
  When scan "Dee" to "charge"
  And input:
  | input-amount | input-description |
  | 100          | food!             |
  And click "btn-submit"
  Then see "tx-summary"
  And see not "btn-tip"

Scenario: A company charges for cash
  When scan "Dee" to "charge"
  And click "cash"
  And input "input-amount": "20"
  And click "btn-submit"
  Then see "tx-summary"
  And see not "btn-tip"

Rule: A tip cannot take the charge past what the customer may spend

Scenario: A tip too big for the customer's balance
  Given these "users" rows:
  | uid | balance | floor |
  | Dee | 110     | 0     |
  When scan "Dee" to "charge"
  And input:
  | input-amount | input-description |
  | 100          | food!             |
  And click "btn-submit"
  And click "btn-tip"
  And click "tip-20"
  Then text "messageText": "This transaction is limited to $110.00."

  When click "btn1"
  And click "tip-dollars"
  And pad "1000"
  And click "btn-tip-ok"
  Then text "messageText": "Total charge including tip is $110.00. Okay?"

Rule: Offline, the tip goes with the queued charge

Scenario: A customer adds a tip offline, and it is sent when the connection returns
  Given in the store app
  And camera shows "Dee"
  And store app opens its home
  When network off
  And scan "Dee" to "charge"
  And click "btn1"
  And input:
  | input-amount | input-description |
  | 100          | food!             |
  And click "btn-submit"
  And click "btn-tip"
  And click "tip-15"
  And click "btn1"
  Then text "tip-added": "15.00"

  When click "btn-done"
  Then count "txs" is 0

  When network on
  Then these "txs" rows:
  | uid1 | uid2 | amt    | for2        |
  | Dee  | Cit  | 100.00 | food!       |
  | Dee  | Cit  | 15.00  | tip (15.0%) |

Rule: The dashboard shows a charge with its tip, and undoing it reverses the tip too

Scenario: A company sees a charge with its tip, and undoes it
  When scan "Dee" to "charge"
  And input:
  | input-amount | input-description |
  | 100          | food!             |
  And click "btn-submit"
  And click "btn-tip"
  And click "tip-20"
  And click "btn1"
  And click "btn-done"
  Then on page ""
  And see "tx-tip"

  When click "btn-undo"
  And click "btn-undo-go"
  Then these "txs" rows:
  | uid1 | uid2 | amt     | for2        |
  | Dee  | Cit  | -100.00 | food!       |
  | Dee  | Cit  | -20.00  | tip (20.0%) |
