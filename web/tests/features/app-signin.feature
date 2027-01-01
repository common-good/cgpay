Feature: Store app sign-in
  As a member with the store app on my phone
  I sign in once, on the same form as the website's, and stay signed in
  So I do not type my password again, and a lost phone can be cut off.

  The app keeps a token instead of a password or a cookie (the tests use the browser's storage where the phone has its Keychain or Keystore).
  PHP checks the password and the emailed passcode, and keeps only a hash of the token.

Rule: With no account on the phone the app opens on its own sign-in screen, even with no connection

Scenario: The app starts with no account
  When store app has no account
  Then on page "signin"
  And see "btn-signin"
  And see "lnk-signup"
  And see "lnk-reset"
  And see not "btn-pay"
  And count "app_tokens" is 0

Scenario: Forgot password opens the live site's reset flow
  Given store app has no account
  When click "lnk-reset"
  Then on page "reset"

Scenario: The sign-in screen shows with no connection, and says so when asked to sign in
  Given network off
  When store app has no account
  And input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then error "No connection. Connect to the internet to sign in."
  And on page "signin"

Scenario: The DEMO bar on the sign-in screen starts below the phone's status bar
  Given phone has a status bar
  And store app built for demo
  When store app has no account
  Then on page "signin"
  And below the status bar "demo-mark"

Rule: In the app, the website's sign-in page gives way to the app's own, which signs in the app and not only the website

Scenario: The website sends a signed-out visitor to sign in
  Given store app has no account
  When on page "settings/preferences"
  Then on page "signin"
  And see not "topnav"

Scenario: A member still signed in to the app lands on its home
  Given signed in as "Bea"
  And in the store app
  When on page "login"
  Then on page "home"
  And see "Hi, Bea"

Scenario: A member signed out of every device signs in again
  Given signed in as "Bea"
  And in the store app
  And all devices signed out for "Bea"
  When on page "login"
  Then on page "signin"

Rule: The right password signs the app in and opens the member's dashboard

Scenario: A member signs in
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""
  And signed in as "Bea"
  And count "app_tokens" is 1
  And these "app_tokens" rows:
  | uid | label   | trusted | revoked |
  | Bea | web app | 0       |         |

Scenario: A wrong password gets nothing
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | wrong    |
  And click "btn-signin"
  Then error "Invalid account ID or password."
  And on page "signin"
  And count "app_tokens" is 0

Scenario: An account not yet set up cannot sign in to the app
  Given these "users" rows:
  | uid | flags |
  | Bea | 0     |
  And store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then error "This account cannot sign in yet."
  And count "app_tokens" is 0

Scenario: A company cannot sign in to the app
  Given store app has no account
  When input:
  | identifier | password |
  | Citre      | k        |
  And click "btn-signin"
  Then error "Invalid account ID or password."
  And count "app_tokens" is 0

Scenario: The app stays signed in when it is opened again
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  When store app opens
  Then on page ""
  And signed in as "Bea"
  And count "app_tokens" is 1

Scenario: With no connection the app opens on its own home screen
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  When network off
  And store app opens
  Then on page "home"
  And text "hi": "Hi, Bea Two"
  And see "btn-pay"

Rule: A member with multi-factor authentication also gives the passcode PHP emails

Scenario: The member gives the emailed passcode
  Given MFA on for "Bea"
  And store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then see "code"
  And count "app_tokens" is 0

  When passcode emailed
  And input "code": "%passcode"
  And click "btn-confirm"
  Then on page ""
  And signed in as "Bea"
  And count "app_tokens" is 1

Scenario: A wrong passcode is refused
  Given MFA on for "Bea"
  And store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And input "code": "00000000"
  And click "btn-confirm"
  Then error "That code is not right."
  And count "app_tokens" is 0

Scenario: A trusted device skips the passcode the next time
  Given MFA on for "Bea"
  And store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And passcode emailed
  And input "code": "%passcode"
  And click "trust"
  And click "btn-confirm"
  Then on page ""

  When click "btn-acct-menu"
  And click "menu-signout"
  Then on page "signin"

  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""
  And count "app_tokens" is 2

Rule: Signing out ends the token and forgets the account on the phone

Scenario: A member signs out from the dashboard's account menu, which also signs out of the live site
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  When click "btn-acct-menu"
  And click "menu-signout"
  Then on page "signin"
  And these "app_tokens" rows:
  | uid | revoked |
  | Bea | !       |

  When store app opens
  Then on page "signin"

  When on page ""
  Then signed in as "nobody"

Scenario: A member signs out from the app's home screen with no connection
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  When network off
  And store app opens
  And click "btn-acct-menu"
  And click "menu-signout"
  Then on page "signin"

Scenario: A token signed out on the server signs the app out the next time it opens
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  When all devices signed out for "Bea"
  And store app opens
  Then on page "signin"
  And these "app_tokens" rows:
  | uid | label   | revoked |
  | Bea | web app | !       |

Scenario: Signing out one device leaves it trusted for the passcode
  Given signed in as "Bea"
  And in the store app
  And these "app_tokens" rows:
  | uid | trusted |
  | Bea | 1       |
  When post "app/revoke":
  | token  |
  | %token |
  Then reply row:
  | http | revoked |
  | 200  | 1       |
  And these "app_tokens" rows:
  | uid | trusted | revoked |
  | Bea | 1       | !       |

Scenario: Signing out everywhere ends the trust of every device
  Given signed in as "Bea"
  And in the store app
  And these "app_tokens" rows:
  | uid | trusted |
  | Bea | 1       |
  When post "app/revoke":
  | token  | everywhere |
  | %token | 1          |
  Then reply row:
  | http | revoked |
  | 200  | 1       |
  And these "app_tokens" rows:
  | uid | trusted | revoked |
  | Bea | 0       | !       |

Scenario: A made-up or signed-out token is refused and changes nothing
  Given signed in as "Bea"
  And in the store app
  When post "app/revoke":
  | token   |
  | made-up |
  Then reply row:
  | http | error     |
  | 401  | bad-token |
  And these "app_tokens" rows:
  | uid | revoked |
  | Bea |         |

Rule: A member with transactions still waiting to send is warned before signing out, and can cancel

Scenario: A member cancels signing out
  Given signed in as "Bea"
  And acting as "Cit"
  And in the store app
  And camera shows "Dee"
  When store app opens its home
  Then text "hi": "Hi, Citre"

  When network off
  And scan "Dee" to "charge"
  And click "btn1"
  And input:
  | input-amount | input-description |
  | 234.50       | food!             |
  And click "btn-submit"
  And click "btn-done"
  And click "btn-acct-menu"
  And click "menu-signout"
  Then see "signout-warning"
  And see "queued"

  When click "btn-cancel-signout"
  Then see not "signout-warning"
  And on page "home"
  And see "queued"

Scenario: A member signs out anyway and the waiting transactions are dropped
  Given signed in as "Bea"
  And acting as "Cit"
  And in the store app
  And camera shows "Dee"
  When store app opens its home
  Then text "hi": "Hi, Citre"

  When network off
  And scan "Dee" to "charge"
  And click "btn1"
  And input:
  | input-amount | input-description |
  | 234.50       | food!             |
  And click "btn-submit"
  And click "btn-done"
  And click "btn-acct-menu"
  And click "menu-signout"
  And click "btn-signout-anyway"
  Then on page "signin"

  When network on
  And reload
  Then on page "signin"
  And count "txs" is 0

Rule: The live dashboard opens signed in from the token, with no sign-in on the live site

Scenario: The home's Dashboard menu item opens the live site as the member
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  When store app opens its home
  Then on page "home"

  When click "nav-dashboard"
  Then on page ""
  And signed in as "Bea"

Scenario: A one-time link opens the live site once, and the code is marked used
  Given signed in as "Bea"
  And in the store app
  When post "app/enter":
  | token  |
  | %token |
  Then count "app_codes" is 1
  And these "app_codes" rows:
  | uid | dest      | usedAt |
  | Bea | dashboard |        |

  When open reply "url"
  Then on page ""
  And signed in as "Bea"
  And these "app_codes" rows:
  | uid | usedAt |
  | Bea | !      |

Scenario: A one-time link used a second time opens nothing
  Given signed in as "Bea"
  And in the store app
  And post "app/enter":
  | token  |
  | %token |
  And open reply "url"
  When open reply "url"
  Then see "This link has expired. Open it again from the app."
  And count "app_codes" is 1

Scenario: A one-time link opens nothing after a minute
  Given signed in as "Bea"
  And in the store app
  And post "app/enter":
  | token  |
  | %token |
  And these "app_codes" rows:
  | uid | expires    |
  | Bea | %now-1m |
  When open reply "url"
  Then see "This link has expired. Open it again from the app."
  And these "app_codes" rows:
  | uid | usedAt |
  | Bea |        |

Rule: The account menu changes the account the app acts for, and can make it the one that comes up after signing in on this phone

Scenario: A member changes account from the dashboard's menu
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  When click "btn-acct-menu"
  And click "menu-accounts"
  Then on page "accounts"

  When click "acct-Citre"
  Then on page "scan"
  And these "app_tokens" rows:
  | uid | lockedTo |
  | Bea | Cit      |

Scenario: The default account comes up after signing in again
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-accounts"
  And click "dft"
  And click "acct-Citre"
  Then on page "scan"

  When click "btn-back"
  And click "btn-acct-menu"
  And click "btn-password"
  And input "password": "k"
  And click "btn-unlock"
  And click "menu-signout"
  Then on page "signin"

  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page "scan"

Scenario: A member changes account with no connection
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  When network off
  And store app opens
  And click "btn-acct-menu"
  And click "menu-accounts"
  And click "acct-Citre"
  Then on page "scan"

  When click "btn-back"
  Then text "acct": "Account: Citre"

Scenario: An admin types the account to act for
  Given store app has no account
  When input:
  | identifier | password |
  | Abe One    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-accounts"
  And input "who": "Dee Four"
  And click "btn-use"
  Then on page ""
  And signed in as "Dee"

Scenario: A member who is not an admin only chooses from their accounts
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-accounts"
  Then see "acct-list"
  And see not "who"

Rule: The app's settings stay on the phone. Two locks ask for the password: one before changing account (only with more than one account), one before changing settings. Turning a lock off needs the password; turning it on does not

Scenario: A member chooses the front camera
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  Then on page "settings"
  And unchecked "set-frontCamera"

  When click "set-frontCamera"
  Then checked "set-frontCamera"

  When store app opens
  And click "btn-acct-menu"
  And click "menu-settings"
  Then checked "set-frontCamera"

Scenario: With the account lock on, changing account asks for the password
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "set-lockAccount"
  Then checked "set-lockAccount"

  When store app opens
  And click "btn-acct-menu"
  And click "menu-accounts"
  Then on page "unlock"

  When input "password": "wrong"
  And click "btn-unlock"
  Then error "That password is not right."
  And on page "unlock"

  When input "password": "k"
  And click "btn-unlock"
  Then on page "accounts"

Scenario: The account lock does not guard the settings
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "set-lockAccount"
  Then checked "set-lockAccount"

  When store app opens
  And click "btn-acct-menu"
  And click "menu-settings"
  Then on page "settings"
  And checked "set-lockAccount"
  And unchecked "set-lockSettings"

Scenario: Turning the account lock off asks for the password
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "set-lockAccount"
  Then checked "set-lockAccount"

  When store app opens
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "set-lockAccount"
  Then on page "unlock"

  When input "password": "k"
  And click "btn-unlock"
  Then on page "settings"
  And unchecked "set-lockAccount"

Scenario: With the settings lock on, opening settings asks for the password, and then a lock turns off without asking again
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "set-lockSettings"
  Then checked "set-lockSettings"

  When store app opens
  And click "btn-acct-menu"
  And click "menu-accounts"
  Then on page "accounts"

  When store app opens
  And click "btn-acct-menu"
  And click "menu-settings"
  Then on page "unlock"

  When input "password": "k"
  And click "btn-unlock"
  Then on page "settings"

  When click "set-lockSettings"
  Then on page "settings"
  And unchecked "set-lockSettings"

Scenario: A member with one account has no account lock
  Given store app has no account
  When input:
  | identifier | password |
  | Dee Four   | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  Then on page "settings"
  And see "set-lockSettings"
  And see not "set-lockAccount"

Scenario: With the settings lock on and no connection, settings stay locked
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "set-lockSettings"
  Then checked "set-lockSettings"

  When network off
  And store app opens
  And click "btn-acct-menu"
  And click "menu-settings"
  And input "password": "k"
  And click "btn-unlock"
  Then error "No connection. Connect to the internet to unlock."
  And on page "unlock"

Rule: Typing "demo" and "pass" on the sign-in screen signs in to a fresh demo account (for store reviewers)

Scenario: A reviewer types demo and pass
  Given server is demo
  And store app has no account
  When input:
  | identifier | password |
  | demo       | pass     |
  And click "btn-signin"
  Then on page ""
  And see "Hi, Demo"
  And count "app_tokens" is 0

Scenario: A tester types demo and pass in an app built for demo
  Given server is demo
  And store app built for demo
  And store app has no account
  When input:
  | identifier | password |
  | demo       | pass     |
  And click "btn-signin"
  Then on page ""
  And see "Hi, Demo"

  When store app opens
  Then on page ""
  And see "Hi, Demo"

Scenario: A phone's keyboard adds a capital and a space to demo and pass
  Given server is demo
  And store app has no account
  When input:
  | identifier | password |
  | Demo%_     | Pass%_   |
  And click "btn-signin"
  Then on page ""
  And see "Hi, Demo"

Scenario: A tester goes to Reset password and back before typing demo and pass
  Given server is demo
  And store app built for demo
  And store app has no account
  When click "lnk-reset"
  Then on page "reset"

  When click "lnk-signin"
  Then on page "signin"

  When input:
  | identifier | password |
  | demo       | pass     |
  And click "btn-signin"
  Then on page ""
  And see "Hi, Demo"

Scenario: Demo and pass do nothing where there is no demo
  Given store app has no account
  When input:
  | identifier | password |
  | demo       | pass     |
  And click "btn-signin"
  Then error "Sign in failed. Try again."
  And on page "signin"

Rule: Signing out also ends the sign-in the app keeps for its other env

Scenario: A member who switched to demo signs out of both envs
  Given store app has no account
  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page ""

  Given server is demo
  When scan "Abe test card" to "charge"
  And click "btn-switch"
  Then on page ""
  And signed in as "Abe"

  When click "btn-acct-menu"
  And click "menu-signout"
  Then on page "signin"
  And these "app_tokens" rows:
  | uid | revoked |
  | Bea | !       |
  | Abe | !       |

Rule: The live site hands the app's screens no credentials (the app has its own, from its token)

Scenario: The dashboard's Pay and Charge open the app's screens with the intent alone
  Given signed in as "Bea"
  When in the store app
  Then pay and charge go to "bundled screens"

Rule: When the live site acts for another account than the app does, the app changes to it

Scenario: A member acting for their own account on the live site taps Pay while the app acts for Citre
  Given signed in as "Bea"
  And in the store app
  And store app acts as "Cit"
  When click "btn-pay"
  Then on page "tx-start"
  And see not "acct-warning"

  When click "btn-back"
  Then on page "home"
  And text "hi": "Hi, Bea Two"

Rule: When a lock stands in the way (the account lock, or a cash register's), the app does not change by itself but asks: go on with its own account, change account, or cancel

Scenario: A member acting for their own account on the live site taps Pay while the app acts for Citre, with the account lock on
  Given signed in as "Bea"
  And in the store app
  And store app acts as "Cit"
  And store app opens its home
  And click "btn-acct-menu"
  And click "menu-settings"
  And click "set-lockAccount"
  Then checked "set-lockAccount"

  When on page ""
  And click "btn-pay"
  Then see "acct-warning"

  When click "btn-acct-switch"
  Then on page "unlock"

Scenario: A member acting for Citre on the live site taps Pay while the app acts for the member, and goes on
  Given signed in as "Bea"
  And in the store app
  And acting as "Cit"
  And store app acts as "Bea"
  When click "btn-pay"
  Then see "acct-warning"
  And on page "home"

  When click "btn-acct-proceed"
  Then on page "tx-start"

Scenario: A member acting for Citre on the live site taps Pay while the app acts for the member, and changes account
  Given signed in as "Bea"
  And in the store app
  And acting as "Cit"
  And store app acts as "Bea"
  When click "btn-pay"
  And click "btn-acct-change"
  Then on page "accounts"

Scenario: A member acting for Citre on the live site taps Pay while the app acts for the member, and cancels
  Given signed in as "Bea"
  And in the store app
  And acting as "Cit"
  And store app acts as "Bea"
  When click "btn-pay"
  And click "btn-acct-cancel"
  Then on page ""

Scenario: A member acting for Citre on the live site taps Pay while the app acts for the member, and switches to Citre
  Given signed in as "Bea"
  And in the store app
  And acting as "Cit"
  And store app acts as "Bea"
  When click "btn-pay"
  And click "btn-acct-switch"
  Then on page "scan"

Scenario: A member taps Pay while the app acts for the same account as the live site
  Given signed in as "Bea"
  And in the store app
  When click "btn-pay"
  Then on page "tx-start"
  And see not "acct-warning"
