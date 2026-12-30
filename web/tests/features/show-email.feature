Feature: Show email
  As a tester on a server that sends no email (test or dev)
  I want to see the emails it would have sent
  So I can check them, and use the codes and links in them

Rule: The page shows the newest emails, whole, with codes and links that work

Scenario: A member who forgot the password takes the reset code from Show email
  Given signed in as "nobody"
  And on page "reset"
  When input "identifier": "Bea"
  And click "btn-send-code"
  Then on page "reset/verify"

  When var "code" is the code in the newest email
  And input "code": "%code"
  And click "btn-verify"
  Then on page "reset/password"

Rule: An email cannot run scripts, since members write part of some

Scenario: A tester opens an email
  Given signed in as "Bea"
  And on page "feedback"
  When input "input-message": "zzHello"
  And click "btn-send"
  Then see "feedback-sent"

  When on page "show-email"
  And click "email-1"
  Then email shows "zzHello"
  And email runs no scripts

Rule: Show email is in the profile menu, and in the header when nobody is signed in

Scenario: A signed-in member opens Show email
  Given signed in as "Bea"
  And on page ""
  When click "btn-acct-menu"
  And click "menu-email"
  Then on page "show-email"

Scenario: A visitor opens Show email
  Given signed in as "nobody"
  And on page "login"
  When click "nav-email"
  Then on page "show-email"

Scenario: A member opens Show email from the website in the store app
  Given signed in as "Bea"
  And on page ""
  And in the store app
  When click "btn-acct-menu"
  And click "menu-email"
  Then on page "show-email"

Scenario: A member opens Show email from the store app's home
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  And click "btn-acct-menu"
  And click "menu-email"
  Then on page "show-email"

Scenario: A member asks for Show email with no connection
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  Then see "balance"

  When network off
  And click "btn-acct-menu"
  And click "menu-email"
  Then text "msg": "Not available: the internet cannot be reached right now."
