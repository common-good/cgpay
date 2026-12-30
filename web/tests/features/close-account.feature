Feature: Close my account on the web
  As a member
  I can close my account on a public web page, signed in or not
  So I can leave without the app (the app stores link this page).

  /close-account names CGPay and Common Good and says what closing does. Signed in, the member closes with the password;
  signed out, the page emails a link to the account's email address, which opens the page to close without one.
  The rules are PHP's (Acct::close), the same as in the store app.

Rule: Signed out, the page sends a link and says the same thing whether or not the account exists

Scenario: Someone signed out asks for a link
  When on page "close-account"
  And input "input-identifier": "Dee Four"
  And click "btn-send-link"
  Then see "link-sent"

Scenario: Someone opens an expired or bad link
  When on page "close-account?c=junk"
  Then see "close-error"
  And see "btn-send-link"

Rule: Signed in, the page says what closing does and closes with the password

Scenario: A member with no transactions deletes the account
  Given these "users" rows:
  | uid | balance |
  | Dee | 0       |
  And signed in as "Dee"
  When on page "close-account"
  And input "input-password": "k"
  And click "btn-close"
  Then see "close-done"
  And count "users" is 8

Scenario: A member with a balance and no bank gives it to Common Good
  Given these "users" rows:
  | uid | balance |
  | Dee | 0       |
  And these "txs" rows:
  | uid1 | uid2 | amt | for1  | for2  | created |
  | Bea  | Dee  | 20  | lunch | lunch | %now-1d |
  And signed in as "Dee"
  When on page "close-account"
  Then see "link-bank"

  When input "input-password": "k"
  And click "btn-close-donate"
  Then see "close-done"
  And these "users" rows:
  | uid | ok | balance |
  | Dee | 0  | 0       |

Scenario: A member with a negative balance confirms the bank, and the account waits for the draw
  Given these "users" rows:
  | uid | balance |
  | Dee | 0       |
  And these "txs" rows:
  | uid1 | uid2 | amt | for1  | for2  | created |
  | Dee  | Bea  | 30  | lunch | lunch | %now-1d |
  And these "users" rows:
  | uid | bankAccount | floor |
  | Dee | USkk9000004 | 0     |
  And signed in as "Dee"
  When on page "close-account"
  And input "input-password": "k"
  And click "btn-close-draw"
  Then see "close-done"
  And these "txs2" rows:
  | payee | amount | completed |
  | Dee   | 30     | 0         |
  And these "users" rows:
  | uid | ok |
  | Dee | 1  |
