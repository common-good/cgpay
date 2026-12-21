Feature: Close my account in the store app
  As a member
  I can close my account in the store app
  So I can leave without writing to Common Good (the app stores require a way to do it in the app).

  Device Settings has a "Close my account" item. The screen first says what closing does to this account (the same words as the
  close-account web page, from $lib/close-account), then closes it with the member's password. The rules are PHP's (Acct::close):
  an account with no transactions is deleted; any other is closed, its records kept; a positive balance goes to the bank.

Background:
  Given store app has no account

Rule: The screen says what closing does, then closes with the password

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
  Then on page "close"
  And see "close-plan"

  When input "input-close-password": "k"
  And click "btn-close-confirm"
  Then see "close-done"
  And count "users" is 8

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
  And input "input-close-password": "k"
  And click "btn-close-confirm"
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
  And input "input-close-password": "wrong"
  And click "btn-close-confirm"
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

Scenario: A member changes their mind
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "btn-close-account"
  And click "btn-close-cancel"
  Then on page "settings"

Rule: With no connection the screen says closing needs one

Scenario: A member opens Close my account offline
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And network off
  And click "btn-close-account"
  Then see "close-error"
  And on page "close"
