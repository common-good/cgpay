Feature: Close my account in the store app
  As a member
  I can close my account in the store app
  So I can leave without writing to Common Good (the app stores require a way to do it in the app).

  This device has a "Close my account" item. It opens the website's close-account page, signed in from
  the app's token. The page first says what closing does to this account, then closes it with the member's password. The rules are PHP's (Acct::close):
  an account with no transactions is deleted; any other is closed, its records kept; a positive balance goes to the bank.

Background:
  Given store app has no account

Rule: This device's Close my account opens the website's page, which says what closing does and closes with the password

Scenario: A member with no transactions deletes the account
  Given these "users" rows:
  | uid | balance |
  | Dee | 0       |
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "btn-close-account"
  Then on page "close-account"
  And see "close-plan"

  When input "input-password": "k"
  And click "btn-close"
  Then see "close-done"
  And count "users" is 8

  When click "btn-close-leave"
  Then on page "signin"

Scenario: A member with a balance and a bank closes the account
  Given these "users" rows:
  | uid | balance |
  | Dee | 0       |
  And these "txs" rows:
  | uid1 | uid2 | amt | for1  | for2  | created |
  | Bea  | Dee  | 20  | lunch | lunch | %now-1d |
  And these "users" rows:
  | uid | bankAccount |
  | Dee | USkk9000004 |
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "btn-close-account"
  And input "input-password": "k"
  And click "btn-close"
  Then see "close-done"
  And these "txs2" rows:
  | payee | amount |
  | Dee   | -20    |
  And these "users" rows:
  | uid | ok | balance |
  | Dee | 0  | 0       |

Scenario: A member gives the wrong password
  Given these "users" rows:
  | uid | balance |
  | Dee | 0       |
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "btn-close-account"
  And input "input-password": "wrong"
  And click "btn-close"
  Then see "close-error"
  And these "users" rows:
  | uid | ok |
  | Dee | 1  |

Scenario: The only manager of a company is sent to staff
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "btn-close-account"
  Then see "btn-close-ask"

  When input "input-password": "k"
  And click "btn-close-ask"
  Then see "close-done"

  When click "btn-close-leave"
  Then on page ""

Rule: With no connection the app says closing is not available

Scenario: A member opens Close my account offline
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And network off
  And click "btn-close-account"
  Then text "msg": "Not available: the internet cannot be reached right now."
  And on page "home"
