Feature: Open a company account
  As a member with a company
  I describe it on one short form
  So that it has an account that I manage

Rule: A signed-in member's company is made at once, and its setup steps come next

Scenario: A member opens a company account
  Given signed in as "Bea"
  When on page "signup-co"
  Then see "co-manager"

  When input:
  | coType | fullName     | email          | zip   | phone        | selling | founded    | federalId  |
  | LLC    | Jan's Bakery | jb@example.com | 01301 | 413-555-0198 | bread   | 2020-01-15 | 04-3849283 |
  And click "agreementAccepted"
  And click "btn-save"
  Then on page "settings/fund"
  And these "signups" rows:
  | fullName     | email          | flags        | steps        | stepsLeft                                                    | signedBy | manager |
  | Jan's Bakery | jb@example.com | confirmed,co | signup agree | fund contact backing photo donate company crumbs verifyemail | Bea Two  | Bea Two |

Scenario: A member acting for a company opens another
  Given signed in as "Bea"
  And acting as "Cit"
  When on page "signup-co"
  And input:
  | coType | fullName     | email          | zip   | phone        | selling | founded    | federalId  |
  | LLC    | Jan's Bakery | jb@example.com | 01301 | 413-555-0198 | bread   | 2020-01-15 | 04-3849283 |
  And click "agreementAccepted"
  And click "btn-save"
  Then on page "settings/fund"
  And these "signups" rows:
  | fullName     | manager |
  | Jan's Bakery | Bea Two |

Rule: The answers are checked before anything is made

Scenario: A member leaves out the agreement and gives a short federal ID
  Given signed in as "Bea"
  When on page "signup-co"
  And input:
  | coType | fullName     | email          | zip   | phone        | selling | founded    | federalId |
  | LLC    | Jan's Bakery | jb@example.com | 01301 | 413-555-0198 | bread   | 2020-01-15 | 04-38492  |
  And click "btn-save"
  Then error "A federal ID number has 9 digits."
  And error "You must agree to continue."
  And count "signups" is 0

Scenario: The company sells only what every account may take
  Given signed in as "Bea"
  When on page "signup-co"
  And input:
  | coType | fullName     | email          | zip   | phone        | selling | founded    | federalId  |
  | LLC    | Jan's Bakery | jb@example.com | 01301 | 413-555-0198 | cash    | 2020-01-15 | 04-3849283 |
  And click "agreementAccepted"
  And click "btn-save"
  Then error "selling"
  And count "signups" is 0
