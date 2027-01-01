Feature: Close my account in the store app
  As a member
  I can close my account in the store app
  So I can leave without writing to Common Good (the app stores require a way to do it in the app).

  As on the website, the Preferences page (under Settings in the menu) ends with a "Close this account" link; This device, which is about
  the phone and not the account, has none. The close-account page first says what closing does to this account, then closes it with the member's password. The rules are PHP's (Acct::close):
  an account with no transactions is deleted; any other is closed, its records kept; a positive balance goes to the bank.

Background:
  Given store app has no account

Rule: The way to closing the account is the Preferences page, not This device

Scenario: A member finds it from the menu
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "nav-settings"
  Then on PHP page "settings"

  When click "menu-settings-preferences"
  Then on page "settings/preferences"

  When click "close-account"
  Then on page "close-account"
  And see "close-plan"

Scenario: This device does not offer it
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  Then on page "settings"
  And see not "Close my account"

Rule: The website's page says what closing does and closes with the password

Scenario: A member with no transactions deletes the account
  Given these "users" rows:
  | uid | balance |
  | Dee | 0       |
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  Then on page ""

  When on page "settings/preferences"
  And click "close-account"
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
  Then on page ""

  When on page "settings/preferences"
  And click "close-account"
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
  Then on page ""

  When on page "settings/preferences"
  And click "close-account"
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
  Then on page ""

  When on page "settings/preferences"
  And click "close-account"
  Then see "btn-close-ask"

  When input "input-password": "k"
  And click "btn-close-ask"
  Then see "close-done"

  When click "btn-close-leave"
  Then on page ""
