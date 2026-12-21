Feature: Confirming or correcting the SSN
  As a new member whose SSN could not be checked, or whose name and SSN the IRS could not match
  I type the SSN again, or correct my legal name and SSN
  So that Common Good has the right SSN for the tax forms it files

# The test server's fake IRS answers by the SSN's last 4 digits: 0003 no match, 0002 not issued, anything else a match.

Rule: The IRS's no-match asks for the legal name and SSN; typing them again sets no risk, and the IRS checks them at once

Scenario: A member corrects the name and SSN the IRS could not match
  Given the IRS is up
  And signed in as "Eli"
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

  When on page "settings/ssn"
  Then see "irs-notice"

  When input:
  | legalName   | federalId   |
  | Eli Five Jr | 123-45-6789 |
  And click "btn-save"
  Then these "users" rows:
  | uid | legalName   | step_ssn | stepsLeft | irsCode | ssnOff |
  | Eli | Eli Five Jr | 1        | contact   | 0       | 0      |

Rule: Typing the same SSN again marks it as possibly wrong, as on the PHP page (node can compare only before activation: then the SSN is V-encrypted)

Scenario: A member confirms the SSN by typing the same one again
  Given the IRS is down
  And signed in as "Dee"
  And these "users" rows:
  | uid | activated |
  | Dee | 0         |
  And these "users" rows:
  | uid | steps | task   | stepsLeft | federalId | ssnData |
  | Dee | 0     | person | ssn       | 123456789 |         |
  When on page "settings/ssn"
  Then see "Confirm your SSN"

  When input "federalId": "123-45-6789"
  And click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | step_ssn | ssnOff | hasFederalId |
  | Dee | 1        | 1      | 1            |

Scenario: A member types a different SSN when asked to confirm it
  Given the IRS is down
  And signed in as "Dee"
  And these "users" rows:
  | uid | activated |
  | Dee | 0         |
  And these "users" rows:
  | uid | steps | task   | stepsLeft | federalId | ssnData |
  | Dee | 0     | person | ssn       | 123456789 |         |
  When on page "settings/ssn"
  And input "federalId": "123-45-6780"
  And click "btn-save"
  Then these "users" rows:
  | uid | step_ssn | ssnOff |
  | Dee | 1        | 0      |

Rule: When the birth date is what failed, the member types it again

Scenario: A member confirms the birth date by typing the same one again
  Given the IRS is down
  And signed in as "Dee"
  And these "users" rows:
  | uid | activated |
  | Dee | 0         |
  And these "users" rows:
  | uid | steps | task   | stepsLeft | dob       | ssnError      |
  | Dee | 0     | person | ssn       | 636526800 | bad birthdate |
  When on page "settings/ssn"
  Then see "Confirm your birth date"

  When input "dob": "1990-03-04"
  And click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | step_ssn | dobOff |
  | Dee | 1        | 1      |

Rule: Once the SSN is verified, the member cannot redo it here

Scenario: A member whose SSN is verified goes to the dashboard instead
  Given signed in as "Dee"
  And these "users" rows:
  | uid | steps | federalId |
  | Dee | 8     | 123456789 |
  When on page "settings/ssn"
  Then on page ""
