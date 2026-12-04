Feature: Close my account
  As a member
  I can ask, in the store app, to close my account
  So I can leave without writing to Common Good (the app stores require a way to do it in the app).

  App Settings has a "Close my account" item. The request goes to the member's community administrator, who settles the balance and any pending payments, then closes the account; the app stays signed in until then.

Rule: The request is confirmed on a screen of its own

Scenario: A member asks to close the account
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "btn-close-account"
  Then on page "close"

  When click "btn-close-request"
  Then see "close-sent"

Scenario: A member changes their mind
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "btn-close-account"
  And click "btn-close-cancel"
  Then on page "settings"

Rule: With no connection the app says asking needs one

Scenario: A member asks offline
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "btn-close-account"
  And network off
  And click "btn-close-request"
  Then see "close-error"
  And on page "close"
