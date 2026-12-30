Feature: Store app home
  As a member using the store app
  I want its home to be the website's dashboard, online and offline
  So the app works as the website does, except that what needs the internet says so when there is none

Rule: The app's home is the website's dashboard, with the same header and menus

Scenario: A member opens the app's home
  Given these "users" rows:
  | uid | balance |
  | Bea | 300     |
  And signed in as "Bea"
  And in the store app
  When store app opens its home
  Then on page "home"
  And text "hi": "Hi, Bea Two"
  And text "balance": "$300.00"
  And see "nav-history"
  And see "btn-transfer"
  And see not "as-of"

Scenario: A member opens History from the app's home
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  And click "nav-history"
  Then on PHP page "history"

Scenario: A member opens the live dashboard from the app's home
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  And click "nav-dashboard"
  Then on page ""
  And see not "as-of"

Rule: Offline, the home shows the data the app kept from the last time, as of then

Scenario: A member opens the app's home with no connection
  Given these "users" rows:
  | uid | balance |
  | Bea | 300     |
  And signed in as "Bea"
  And in the store app
  When store app opens its home
  Then text "balance": "$300.00"

  Given these "users" rows:
  | uid | balance |
  | Bea | 250     |
  When network off
  And reload
  Then on page "home"
  And text "balance": "$300.00"
  And see "as-of"
  And see "btn-pay"

Rule: An account that is not set up yet goes on to the website

Scenario: A member whose account is not set up yet goes on to the website to finish
  Given these "users" rows:
  | uid | steps |
  | Dee | 0     |
  And store app has no account
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  Then on page ""

  When store app opens its home
  Then see "btn-finish-setup"
  And see not "no-dash"

  When click "btn-finish-setup"
  Then on page ""

Rule: Offline, what needs the internet says it is not available

Scenario: A member opens History with no connection
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  Then see "balance"

  When network off
  And click "nav-history"
  Then text "msg": "Not available: the internet cannot be reached right now."
  And on page "home"

Scenario: A member asks to print their card with no connection
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  Then see "balance"

  When network off
  And click "btn-acct-menu"
  And click "menu-card"
  Then text "msg": "Not available: the internet cannot be reached right now."

Scenario: A member asks to type a payment with no connection
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  Then see "balance"

  When network off
  And click "btn-pay"
  And click "btn-type"
  Then text "type-offline": "Not available: the internet cannot be reached right now."

Rule: The home's account menu has the website's items

Scenario: A member opens the account menu on the app's home
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  And click "btn-acct-menu"
  Then see "menu-accounts"
  And see "menu-card"
  And see "menu-settings"
  And see "menu-feedback"
  And see "menu-signout"

Rule: The Transfer tile asks for a transfer at once, or offline when the connection is back

Scenario: A member asks for a transfer from their bank in the app
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Bea | 300     | USkk21187028101234567890 |
  And signed in as "Bea"
  And in the store app
  When store app opens its home
  And click "btn-transfer"
  And click "dir-from"
  And input "amount": "100"
  And click "btn-transfer-go"
  Then text "msg": "Your request to transfer $100.00 from your bank is in. It may take up to 4 business days."
  And these "txs2" rows:
  | payee | amount | deposit |
  | Bea   | 100    | 0       |

Scenario: A member asks for a transfer to their bank with no connection
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Bea | 300     | USkk21187028101234567890 |
  And signed in as "Bea"
  And in the store app
  When store app opens its home
  Then see "balance"

  When network off
  And click "btn-transfer"
  And click "dir-to"
  And input "amount": "40"
  And click "btn-transfer-go"
  Then text "msg": "Your transfer request will be sent when there is a connection."
  And see "queued"
  And count "txs2" is 0

  When network on
  Then these "txs2" rows:
  | payee | amount | deposit |
  | Bea   | -40    | 0       |
  And see not "queued"

Scenario: A fiscally sponsored account chooses a category for a transfer with no connection
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Gis | 300     | USkk21187028101234567890 |
  And signed in as "Flo"
  And acting as "Gis"
  And in the store app
  When store app opens its home
  Then see "balance"

  When network off
  And click "btn-transfer"
  And select "transfer-cat": "Payroll"
  And input "amount": "50"
  And click "btn-transfer-go"
  Then see "queued"

  When network on
  Then these "txs2" rows:
  | payee | amount |
  | Gis   | -50    |
  And see not "queued"

Rule: Offline, a transaction the app still holds can be undone from the home

Scenario: A company undoes a charge it made with no connection, before it was sent
  Given signed in as "Bea"
  And acting as "Cit"
  And in the store app
  And camera shows "Dee"
  When store app opens its home
  Then see "balance"

  When network off
  And scan "Dee" to "charge"
  And click "btn1"
  And input:
  | input-amount | input-description |
  | 12.34        | food!             |
  And click "btn-submit"
  And click "btn-done"
  Then on page "home"
  And see "queued"

  When click "btn-undo-last"
  And click "btn-undo-yes"
  Then see not "queued"

  When network on
  And wait 2 seconds
  Then count "txs" is 0
