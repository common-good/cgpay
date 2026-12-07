Feature: Identity verification
  As a new member
  I give my legal name, birth date, and my social security number or a photo of my ID
  So that Common Good can verify who I am, as the law requires of a money services business

Background:
  Given signed in as "Dee"
  And these "users" rows:
  | uid | steps | task   | stepsLeft        | federalId | dob | legalName |
  | Dee | 0     | person | verifyid contact |           |     |           |

Rule: The SSN and birth date are saved, the member goes on, and confirms the SSN at the end (no SSN check service yet)

Scenario: A member gives the SSN and birth date
  When on page "settings/verifyid"
  And input:
  | legalName      | federalId   | dob        |
  | Dee Four Smith | 123-45-6789 | 1990-03-04 |
  And click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | step_verifyid | stepsLeft   | legalName      | hasFederalId | hasDob | yob  | underage |
  | Dee | 1             | contact ssn | Dee Four Smith | 1            | 1      | 1990 | 0        |

Scenario: A member under 21 is marked underage
  When on page "settings/verifyid"
  And input:
  | federalId   | dob      |
  | 123-45-6789 | %ymd-19y |
  And click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | underage |
  | Dee | 1        |

Scenario: A member must give a whole SSN
  When on page "settings/verifyid"
  And input:
  | federalId | dob        |
  | 123-45    | 1990-03-04 |
  And click "btn-save"
  Then error "That is not a valid social security number."
  And these "users" rows:
  | uid | step_verifyid | hasFederalId |
  | Dee | 0             | 0            |

Rule: A photo of an ID is saved for the staff to check, instead of the SSN

Scenario: A member uploads a photo of an ID
  When on page "settings/verifyid"
  And click "method-id"
  And input:
  | idType           | dob        |
  | Driver's license | 1990-03-04 |
  And choose "android-chrome-512x512.png" for "id-file"
  Then see "id-chosen"

  When click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | step_verifyid | hasFederalId | hasDob |
  | Dee | 1             | 0            | 1      |

Rule: Once the SSN is verified, the member cannot redo the step

Scenario: A member whose SSN is verified goes to the dashboard
  Given these "users" rows:
  | uid | steps | stepsLeft |
  | Dee | 8     | contact   |
  When on page "settings/verifyid"
  Then on page ""
