Feature: Contact information
  As a member
  I give where I live and how to reach me, and change it when it changes
  So that my community can reach me, and my account can be verified

Rule: A new member gives only what signup did not ask: where they live, for how long, and whether they own or rent

Scenario: A new member gives their address and goes on to the next step
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft                  |
  | Dee | 0  | 0      | 0         | 0     | person | contact preferences donate |
  When on page "settings/contact"
  And input:
  | address   | city    | state         | zip   | years | months |
  | 2 elm st. | amherst | Massachusetts | 01002 | 2     | 3      |
  And click "owns-own"
  And click "btn-save"
  Then on page "settings/preferences"
  And these "users" rows:
  | uid | fullName | step_contact | stepsLeft          |
  | Dee | Dee Four | 1            | preferences donate |

Scenario: A new member sees name, email and phone without being asked again
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft         |
  | Dee | 0  | 0      | 0         | 0     | person | contact donate    |
  When on page "settings/contact"
  Then see "who"
  And see not "fullName"
  And text "step-progress": "Step 1 of 2"
  And see "btn-skip"

Rule: The physical address cannot be a post office box, and the phone must be a real number

Scenario: A member gives a post office box as where they live
  Given signed in as "Bea"
  When on page "settings/contact"
  And input "address": "PO Box 5"
  And click "btn-save"
  Then error "cannot be a Post Office box"

Scenario: A member gives a bad phone number
  Given signed in as "Bea"
  When on page "settings/contact"
  And input "phone": "123"
  And click "btn-save"
  Then error "not a proper phone number"

Rule: Changing the email address takes the member's password, and changes to an active account are logged

Scenario: A member changes the email address without the password
  Given signed in as "Bea"
  When on page "settings/contact"
  And input "email": "bea.new@example.com"
  And click "btn-save"
  Then error "Type your password"

Scenario: A member changes name and email with the password
  Given signed in as "Bea"
  When on page "settings/contact"
  And input:
  | fullName    | email               | pass |
  | Bea Twofold | bea.new@example.com | k    |
  And click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | fullName    | name       |
  | Bea | Bea Twofold | beatwofold |
  And these "changes" rows:
  | rid | field    | oldValue | newValue    | changedBy |
  | Bea | fullName | Bea Two  | Bea Twofold | Bea       |

Scenario: A member whose password is argon2id changes the email address with it
  Given these "users" rows:
  | uid | argonPass |
  | Bea | k         |
  And signed in as "Bea"
  When on page "settings/contact"
  And input:
  | email               | pass |
  | bea.new@example.com | k    |
  And click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | email               |
  | Bea | bea.new@example.com |

Scenario: A company manager changes the company's city
  Given signed in as "Bea"
  And acting as "Cit"
  When on page "settings/contact"
  And input "city": "Ashfield"
  And click "btn-save"
  Then on page ""
  And these "changes" rows:
  | rid | field | newValue | changedBy |
  | Cit | city  | Ashfield | Bea       |
