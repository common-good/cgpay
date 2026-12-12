Feature: The IRS checks the member's SSN
  As Common Good
  I have the IRS check that each member's legal name and SSN match its records (TIN Matching), at signup and in a daily run
  So that the 1099-K forms we file carry correct SSNs

# The test server's fake IRS answers by the SSN's last 4 digits: 0003 no match, 0002 not issued, anything else a match.

Background:
  Given the IRS is up

Rule: The SSN typed at the identity step goes to the IRS at once, and its answer is kept for the staff

Scenario: The IRS matches the member's name and SSN
  Given signed in as "Dee"
  And these "users" rows:
  | uid | steps | task   | stepsLeft        | federalId | dob | legalName | ssnData |
  | Dee | 0     | person | verifyid contact |           |     |           |         |
  And Stripe answers for "Dee" with row:
  | status   | first | last | dob        | ssn  |
  | verified | Dee   | Four | 1990-03-04 | 6789 |
  When on page "settings/verifyid"
  And input:
  | legalName | dob        | federalId   |
  | Dee Four  | 1990-03-04 | 123-45-6789 |
  And click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | step_ssn | stepsLeft | irsCode |
  | Dee | 1        | contact   | 0       |
  And count "tin_checks" is 0

Scenario: The IRS does not match the member's name and SSN, so the ssn step waits for a correction
  Given signed in as "Eli"
  And these "users" rows:
  | uid | steps | task   | stepsLeft        | federalId | dob | legalName | ssnData |
  | Eli | 0     | person | verifyid contact |           |     |           |         |
  And Stripe answers for "Eli" with row:
  | status   | first | last | dob        | ssn  |
  | verified | Eli   | Five | 1990-03-04 | 0003 |
  When on page "settings/verifyid"
  And input:
  | legalName | dob        | federalId   |
  | Eli Five  | 1990-03-04 | 123-45-0003 |
  And click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | step_verifyid | step_ssn | stepsLeft   | irsCode | ssnOff |
  | Eli | 1             | 0        | contact ssn | 3       | 0      |

Rule: What the IRS did not answer waits for the daily run

Scenario: The IRS is down when the member types the SSN, and answers in the daily run
  Given the IRS is down
  And signed in as "Hal"
  And these "users" rows:
  | uid | steps | task   | stepsLeft        | federalId | dob | legalName | ssnData |
  | Hal | 0     | person | verifyid contact |           |     |           |         |
  And Stripe answers for "Hal" with row:
  | status   | first | last | dob        | ssn  |
  | verified | Hal   | Ate  | 1990-03-04 | 6789 |
  When on page "settings/verifyid"
  And input:
  | legalName | dob        | federalId   |
  | Hal Ate   | 1990-03-04 | 123-45-6789 |
  And click "btn-save"
  Then on page "settings/contact"
  And these "tin_checks" rows:
  | uid | how    | status | tries |
  | Hal | signup | wait   | 1     |
  And these "users" rows:
  | uid | irsCode |
  | Hal |         |

  When the IRS is up
  And the daily IRS run
  Then reply row:
  | sent | down |
  | 1    | 0    |
  And these "users" rows:
  | uid | irsCode |
  | Hal | 0       |
  And count "tin_checks" is 0
