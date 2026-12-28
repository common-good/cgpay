Feature: Sign in
  As a member
  I can sign in to cgpay with my account ID and password
  So that I can see my account

Background:
  Given signed in as "nobody"

Rule: A member signs in with the right password and is turned away with a wrong one

Scenario: Someone runs the app, not signed in
  Then on page "login"
  And see "btn-signin"
  And see "lnk-signup"
  And see "lnk-reset"
  And see "topnav"

Scenario: In the store app the sign-in page shows the brand once and fills the screen
  Given in the store app
  Then on page "login"
  And see not "topnav"
  And see "btn-signin"

Scenario: A member signs in
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""
  And signed in as "Bea"

Scenario: A member on a slow phone signs in before the page's scripts have loaded
  Given scripts take 3 seconds to load
  And on page "login"
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""
  And signed in as "Bea"

Scenario: Someone tries to sign in with a wrong password
  When input:
  | identifier | password |
  | Bea Two    | badpw    |
  And click "btn-signin"
  Then error "Invalid account ID or password."
  And on page "login"
  And signed in as "nobody"

Scenario: Someone tries to sign in as the site's admin account with a wrong password
  When input:
  | identifier | password |
  | admin      | badpw    |
  And click "btn-signin"
  Then error "Invalid account ID or password."
  And on page "login"
  And signed in as "nobody"

Scenario: Someone who forgot their password asks for a new one
  When click "lnk-reset"
  Then on page "reset"

Rule: A member with MFA also gives the passcode we email, unless this browser is trusted for the account

Scenario: A member with MFA signs in with the emailed passcode
  Given MFA on for "Bea"
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then see "code"
  And signed in as "nobody"
  And count "signin_codes" is 1

  When passcode emailed
  And input "code": "%passcode"
  And click "btn-confirm"
  Then on page ""
  And signed in as "Bea"
  And count "device_trust" is 0

Scenario: A wrong passcode is refused
  Given MFA on for "Bea"
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And input "code": "00000000"
  And click "btn-confirm"
  Then error "That passcode is not right."
  And see "code"
  And signed in as "nobody"

Scenario: A trusted browser skips the passcode the next time
  Given MFA on for "Bea"
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And passcode emailed
  And input "code": "%passcode"
  And click "trust"
  And click "btn-confirm"
  Then on page ""
  And count "device_trust" is 1

  When click "btn-acct-menu"
  And click "menu-signout"
  Then on page "login"

  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""
  And signed in as "Bea"
  And count "signin_codes" is 1

Scenario: A browser trusted on the member site skips the passcode here too
  Given MFA on for "Bea"
  And these "device_trust" rows:
  | uid | key                                                              |
  | Bea | 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef |
  And browser cookie "cgDevice" is "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""
  And signed in as "Bea"
  And count "signin_codes" is 0

Rule: The sign-in page is ready to type into, and the reset link is the last tab stop

Scenario: Someone tabs through the sign-in page
  Then focus on "identifier"

  When press "Tab" 4 times
  Then focus on "lnk-reset"
