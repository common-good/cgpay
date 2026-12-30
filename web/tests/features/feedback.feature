Feature: Feedback
  As a member
  I can send Common Good a message from the account menu, on the live site and in the store app
  So my ideas, praise and problems reach a person.

  The message goes to the member's community administrator, as from the member site's help form.

Rule: The live site's Feedback is a form of its own

Scenario: A member sends feedback on the live site
  Given signed in as "Bea"
  When click "btn-acct-menu"
  And click "menu-feedback"
  Then see "feedback-form"
  And see not "log-note"

  When input "input-message": "Nice work!"
  And click "btn-send"
  Then see "feedback-sent"

Rule: The store app's Feedback opens the website's form, signed in

Scenario: A member sends feedback from the store app
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  Then on page "home"

  When click "btn-acct-menu"
  And click "menu-feedback"
  Then see "feedback-form"

  When input "input-message": "Nice work!"
  And click "btn-send"
  Then see "feedback-sent"

Rule: The app's recent log goes with feedback from the store app, so the tech team can see what went wrong

Scenario: A member sends feedback from the app's home after the app could not reach the server
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  Then on page "home"

  When network off
  And click "btn-acct-menu"
  And click "menu-feedback"
  Then see "msg"

  When network on
  And click "btn-acct-menu"
  And click "menu-feedback"
  Then see "log-note"

  When input "input-message": "It stopped working for a while."
  And click "btn-send"
  Then see "feedback-sent"
  And sent "feedback" with "log"
  And sent "feedback" with "version"

Scenario: A member sends feedback from the live dashboard's menu in the app
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  Then on page "home"

  When network off
  And click "btn-acct-menu"
  And click "menu-feedback"
  Then see "msg"

  When network on
  And on page ""
  And click "btn-acct-menu"
  And click "menu-feedback"
  Then on page "feedback"
  And see "log-note"

  When input "input-message": "It stopped working for a while."
  And click "btn-send"
  Then see "feedback-sent"
  And sent "feedback" with "log"

Rule: With no connection the app says Feedback is not available

Scenario: A member opens Feedback with no connection
  Given signed in as "Bea"
  And in the store app
  When store app opens its home
  Then on page "home"

  When network off
  And click "btn-acct-menu"
  And click "menu-feedback"
  Then text "msg": "Not available: the internet cannot be reached right now."
  And on page "home"

Scenario: The connection goes after a slow answer, and a member opens Feedback
  Given signed in as "Bea"
  And in the store app
  And server takes 2 seconds to answer "info"
  When store app opens its home
  Then on page "home"

  When network off
  And click "btn-acct-menu"
  And click "menu-feedback"
  Then text "msg": "Not available: the internet cannot be reached right now."

Scenario: A member opens Feedback with no connection and nothing kept on the phone
  Given signed in as "Bea"
  And in the store app
  And server answers "info" with an error page
  When store app opens its home
  Then see "no-dash"

  When network off
  And click "btn-acct-menu"
  And click "menu-feedback"
  Then text "notice": "Not available: the internet cannot be reached right now."
  And see not "no-dash"
