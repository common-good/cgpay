Feature: Moving from the legacy app
  As a member with the legacy CGPay app on my phone
  I move to the store app without signing in again
  So I keep paying and charging as before, for the same account, in the same mode.

  The last version of the legacy app uploads what waits to send, then opens a one-time link (/moved?c=...).
  A phone with the store app opens it there, signed in for the legacy app's one account only.

Rule: The store app opens signed in for the legacy app's one account, with both sign-in locks on

Scenario: A member's phone moves to the store app
  Given legacy app on "Bea" asks to move
  When legacy link opens in the "store app"
  Then on page ""
  And signed in as "Bea"
  And these "app_tokens" rows:
  | uid | onlyAcct |
  | Bea | Bea      |
  And these "app_migrations" rows:
  | uid | account |
  | Bea | Bea     |

  When store app opens
  And click "btn-acct-menu"
  And click "menu-settings"
  Then on page "unlock"

  When input "password": "k"
  And click "btn-unlock"
  Then on page "settings"
  And checked "set-lockSettings"
  And see not "set-lockAccount"

Scenario: A company's cash register moves and stays a cash register
  Given legacy app on "Bea/Cit" asks to move with row:
  | selfServe | payOk |
  | false     | scan  |
  When legacy link opens in the "store app"
  Then on page "scan"
  And these "app_tokens" rows:
  | uid | onlyAcct | lockedTo |
  | Bea | Cit      | Cit      |

Scenario: A self-serve cash register stays self-serve
  Given legacy app on "Bea/Cit" asks to move with row:
  | selfServe | payOk |
  | true      | never |
  When legacy link opens in the "store app"
  And click "btn-back"
  Then on page "home"
  And see "btn-self-pay"

Scenario: The link works only once
  Given legacy app on "Bea" asks to move
  And post "app/claim":
  | code   | label |
  | %moved | Pixel |
  When legacy link opens in the "store app"
  Then on page "signin"
  And error "That link from the old app has expired or was used already. Sign in with your password."

Rule: On Android, the store app's first run opens the legacy app in a browser sheet and claims the move by its own nonce

Scenario: The store app claims by the nonce it gave the legacy app
  Given legacy app on "Bea" asks to move with row:
  | nonce                            |
  | 0123456789abcdef0123456789abcdef |
  When post "app/claim":
  | nonce                            | label |
  | 0123456789abcdef0123456789abcdef | Pixel |
  Then reply row:
  | http | uid | account |
  | 200  | Bea | Bea     |

Scenario: The legacy app found nothing to move and says so in the browser sheet
  When on page "moved?n=0123456789abcdef0123456789abcdef&none=1"
  Then see "moved-back"
  And see not "btn-web"

Rule: Without the store app, the browser offers the app, and a personal account can go on to its dashboard

Scenario: A phone without the store app goes on in the browser
  Given legacy app on "Bea" asks to move
  When legacy link opens in the "browser"
  Then see "lnk-play"

  When click "btn-web"
  Then on page ""
  And signed in as "Bea"

Scenario: A cash register cannot go on in the browser
  Given legacy app on "Bea/Cit" asks to move with row:
  | selfServe | payOk |
  | false     | scan  |
  When legacy link opens in the "browser"
  And click "btn-web"
  Then see "moved-error"
