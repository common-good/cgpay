Feature: The agreement and email check steps
  As a member, or the manager of a new company
  I sign the Agreement and prove the email address, when signup did not already do it, and hear when signup is complete
  So that the account can be activated, and I know when I can use it

Rule: The Agreement step is for a member who has not signed

Scenario: A member signs the Agreement and goes on to the next step
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft     | signed | signedBy |
  | Dee | 0  | 0      | 0         | 0     | person | agree contact | 0      |          |
  When on page "community/agreement"
  And click "btn-save"
  Then error "You must agree to continue."

  When click "agreementAccepted"
  And click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | signedBy | step_agree | stepsLeft |
  | Dee | Dee Four | 1          | contact   |

Scenario: A member who already signed sees the text
  Given signed in as "Dee"
  When on page "community/agreement"
  Then on PHP page "community/agreement"

Rule: The email check step says where the link went, and sends it again

Scenario: A company corrects its address and has the link sent again
  Given signed in as "Bea"
  And acting as "Cit"
  And these "users" rows:
  | uid | ok | member | activated | steps | task | stepsLeft   |
  | Cit | 0  | 0      | 0         | 0     | co   | verifyemail |
  When on page "settings/verifyemail"
  And input:
  | email          |
  | nope           |
  And click "btn-save"
  Then error "That email address is not valid."

  When input:
  | email          |
  | jb@example.com |
  And click "btn-save"
  Then see "sent"
  And these "users" rows:
  | uid | email          | step_verifyemail | stepsLeft   |
  | Cit | jb@example.com | 0                | verifyemail |

Scenario: A member whose address is verified goes to the contact page
  Given signed in as "Dee"
  When on page "settings/verifyemail"
  Then on page "settings/contact"

Rule: After the last step the dashboard says once that signup is complete, and whether the account is ready to use

Scenario: A new member who needs no approval finishes signup, then changes a setting
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | preferences |
  When on page "settings/preferences"
  And click "statements-electronic"
  And click "btn-consent"
  And click "btn-save"
  Then on page ""
  And text "msg": "Your information has been saved. Your signup is complete, and your account is ready to use. You can now pay and receive payments. Thank you for joining us!"
  And these "users" rows:
  | uid | ok | member | task | stepsLeft |
  | Dee | 1  | 1      |      |           |

  When on page "settings/preferences"
  And click "btn-save"
  Then on page ""
  And text "msg": "Your information has been saved."

Scenario: A new member whom staff must approve finishes signup
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | federalId | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         |           | 0     | person | preferences |
  When on page "settings/preferences"
  And click "statements-electronic"
  And click "btn-consent"
  And click "btn-save"
  Then on page ""
  And text "msg": "Your information has been saved. Your signup is complete. Your account will be ready to use as soon as a staff member approves it. You will get an email then."
  And these "users" rows:
  | uid | ok | member | task |
  | Dee | 0  | 1      |      |
