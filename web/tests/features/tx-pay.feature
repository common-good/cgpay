Feature: Pay and charge
  As a member
  I can pay or charge another member by typing who, the amount and what for
  So I need not go to the member site's page

Rule: A payment is confirmed, sent at once and reported on the dashboard

Scenario: A member pays another member, picking a suggestion
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And input:
  | input-amount | input-description |
  | 10           | lunch             |
  And click "btn-submit"
  And click "btn-yes"
  Then on page ""
  And see "notice-info"
  And these "txs" rows:
  | uid1 | uid2 | amt | for2  |
  | Bea  | Dee  | 10  | lunch |

Scenario: A member on a slow phone presses Pay twice before the page's scripts have loaded
  Given signed in as "Bea"
  And scripts take 3 seconds to load
  And on page "tx/pay"
  When input:
  | input-who | input-amount | input-description |
  | Dee Four  | 10           | lunch             |
  And click "btn-submit"
  And click "btn-submit"
  Then see "btn-yes"
  And count "txs" is 0

  When click "btn-yes"
  Then on page ""
  And count "txs" is 1

Scenario: Picking a suggestion does not go on to the confirmation, even with the amount typed first
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-amount": "10"
  And input "input-who": "Dee F"
  And click "who-1"
  Then text "input-who": "Dee Four"
  And see not "btn-yes"

  When click "isGift"
  And input "input-description": "lunch"
  And click "btn-submit"
  Then see "btn-yes"

Scenario: A member pays a company, and For starts as the first thing it sells
  Given signed in as "Dee"
  And on page "tx/pay"
  When input "input-who": "Citre"
  And click "who-1"
  Then text "input-description": "groceries"
  And see "desc-choices"

  When click "desc-2"
  And input "input-amount": "12"
  And click "btn-submit"
  And click "btn-yes"
  Then on page ""
  And these "txs" rows:
  | uid1 | uid2 | amt | for2  |
  | Dee  | Cit  | 12  | gifts |

Scenario: A name that matches several accounts asks which one
  Given signed in as "Bea"
  And on page "tx/pay"
  When input:
  | input-who | input-amount | input-description |
  | e o       | 10           | lunch             |
  And click "btn-submit"
  Then see "which"

  When click "which-2"
  And click "btn-yes"
  Then on page ""
  And these "txs" rows:
  | uid1 | uid2 | amt |
  | Bea  | Dee  | 10  |

Scenario: A member says No at the confirmation
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And input:
  | input-amount | input-description |
  | 10           | lunch             |
  And click "btn-submit"
  And click "btn-no"
  Then on page "tx/pay"
  And count "txs" is 0

Scenario: Nobody matches what the member typed
  Given signed in as "Bea"
  And on page "tx/pay"
  When input:
  | input-who   | input-amount | input-description |
  | Nobody Here | 10           | lunch             |
  And click "btn-submit"
  Then see "tx-error"
  And count "txs" is 0

Scenario: A non-member's email address is refused for now
  Given signed in as "Bea"
  And on page "tx/pay"
  When input:
  | input-who            | input-amount | input-description |
  | nobody@example.com   | 10           | lunch             |
  And click "btn-submit"
  Then see "tx-error"
  And see not "btn-yes"
  And count "txs" is 0

Scenario: A payment cannot be both a donation and a loan
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And input:
  | input-amount | input-description |
  | 10           | lunch             |
  And click "isGift"
  And click "isLoan"
  And click "btn-submit"
  Then see "tx-error"
  And see not "btn-yes"
  And count "txs" is 0

Rule: A payment can wait for a date, or repeat; PHP keeps the schedule and makes each one when it is due

Scenario: A member schedules a payment for later
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And click "btn-delay"
  And input:
  | input-amount | input-description | input-start |
  | 10           | rent              | %ymd+3d     |
  And click "btn-submit"
  And click "btn-yes"
  Then on page ""
  And see "notice-info"
  And these "tx_timed" rows:
  | from | to  | amount | period | periods | purpose | start    |
  | Bea  | Dee | 10     | once   | 1       | rent    | %now0+3d |
  And count "txs" is 0

Scenario: A member sets up a weekly payment, and the first one goes now
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And click "btn-repeat"
  And select "input-period": "weeks"
  And input:
  | input-amount | input-description |
  | 5            | lessons           |
  And click "btn-submit"
  And click "btn-yes"
  Then on page ""
  And these "tx_timed" rows:
  | from | to  | amount | period | periods | purpose |
  | Bea  | Dee | 5      | week   | 1       | lessons |
  And these "txs" rows:
  | uid1 | uid2 | amt | for2    |
  | Bea  | Dee  | 5   | lessons |

Scenario: A scheduled payment needs its date
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And click "btn-delay"
  And input "input-start": ""
  And input:
  | input-amount | input-description |
  | 10           | rent              |
  And click "btn-submit"
  Then see "tx-error"
  And see not "btn-yes"
  And count "tx_timed" is 0

Scenario: A loan cannot be repeated
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And click "isLoan"
  And click "btn-repeat"
  And input:
  | input-amount | input-description |
  | 10           | until Friday      |
  And click "btn-submit"
  Then see "tx-error"
  And see not "btn-yes"
  And count "tx_timed" is 0

Rule: An admin who may edit transactions may date a payment up to 3 months earlier, as on the member site's form

Scenario: An admin who may edit transactions dates a payment earlier
  Given these "admins" rows:
  | uid | can    |
  | Abe | editTx |
  And signed in as "Abe"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And click "btn-delay"
  And input:
  | input-amount | input-description | input-start |
  | 10           | rent              | %ymd-10d    |
  And click "btn-submit"
  And click "btn-yes"
  Then on page ""
  And these "txs" rows:
  | uid1 | uid2 | amt | for2 | created   |
  | Abe  | Dee  | 10  | rent | %now0-10d |
  And count "tx_timed" is 0

Scenario: A member's payment cannot be dated earlier
  Given signed in as "Bea"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And click "btn-delay"
  And input:
  | input-amount | input-description | input-start |
  | 10           | rent              | %ymd-10d    |
  And click "btn-submit"
  Then see not "btn-yes"
  And count "txs" is 0

Rule: An admin who may record transactions with non-members goes to the member site's form for one

Scenario: An admin who may record transactions with non-members has a link to pay one
  Given these "admins" rows:
  | uid | can         |
  | Abe | nonmemberTx |
  And signed in as "Abe"
  When on page "tx/pay"
  Then link "php-tx" goes to "php:tx/pay/nonmember=1"

  When click "php-tx"
  Then see not "Who:"
  And see "Full Name:"

Scenario: An admin who may record transactions with non-members has a link to charge one
  Given these "admins" rows:
  | uid | can         |
  | Abe | nonmemberTx |
  And signed in as "Abe"
  When on page "tx/charge"
  Then link "php-tx" goes to "php:tx/charge/nonmember=1"

Scenario: A member has no link for non-members
  Given signed in as "Bea"
  When on page "tx/pay"
  Then see not "php-tx"

Rule: A charge is an invoice the other member is asked to pay

Scenario: A company charges a member, and For starts as the first thing it sells
  Given signed in as "Bea"
  And acting as "Cit"
  And on page "tx/charge"
  Then text "input-description": "groceries"

  When input "input-who": "Dee F"
  And click "who-1"
  And input "input-amount": "25"
  And click "btn-submit"
  And click "btn-yes"
  Then on page ""
  And these "tx_requests" rows:
  | payer | payee | amount | purpose   |
  | Dee   | Cit   | 25     | groceries |
  And count "txs" is 0

Rule: An account whose transactions get a category chooses one; a sponsored account chooses when it pays

Scenario: A sponsored account pays with a category
  Given signed in as "Flo"
  And acting as "Gis"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And select "input-cat": "Payroll"
  And input:
  | input-amount | input-description |
  | 30           | wages             |
  And click "btn-submit"
  And click "btn-yes"
  Then on page ""
  And these "txs" rows:
  | uid1 | uid2 | amt | for1  | cat1 |
  | Gis  | Dee  | 30  | wages | 9100 |

Scenario: A sponsored account's payment waits for a category
  Given signed in as "Flo"
  And acting as "Gis"
  And on page "tx/pay"
  When input "input-who": "Dee F"
  And click "who-1"
  And input:
  | input-amount | input-description |
  | 30           | wages             |
  And click "btn-submit"
  Then see not "btn-yes"
  And count "txs" is 0

Rule: Signed out, the form asks to sign in

Scenario: A member who is signed out opens the form
  When on page "tx/pay"
  Then on page "login"

Rule: The dashboard's Pay and Receive open the form

Scenario: Without a camera, the dashboard's Pay and Receive open the form
  Given signed in as "Bea"
  When camera "absent"
  Then pay and charge go to "form"
