Feature: Identity verification
  As a new member
  I give my legal name and birth date, and have my social security number checked by Stripe, or give it or a photo of my ID
  So that Common Good can verify who I am, as the law requires of a money services business

# The IRS's SSN check (TIN Matching) is in tin-check.feature: here the fake IRS does not answer, so these scenarios are about Stripe's check alone.
Background:
  Given the IRS is down
  And signed in as "Dee"
  And these "users" rows:
  | uid | steps | task   | stepsLeft        | federalId | dob | legalName | ssnData |
  | Dee | 0     | person | verifyid contact |           |     |           |         |

Rule: The member types the SSN here; Stripe checks the name, birth date and the SSN's last 4, and a verified check finishes the identity step

Scenario: Stripe verifies the member
  Given Stripe answers for "Dee" with row:
  | status   | first | last | dob        | ssn  |
  | verified | Dee   | Four | 1990-03-04 | 6789 |
  When on page "settings/verifyid"
  And input:
  | legalName      | dob        | federalId   |
  | Dee Four Smith | 1990-03-04 | 123-45-6789 |
  And click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | step_verifyid | step_ssn | stepsLeft | legalName      | hasFederalId | hasDob | yob  | ssnCheck | ssnError |
  | Dee | 1             | 1        | contact   | Dee Four Smith | 1            | 1      | 1990 | verified |          |

Scenario: Stripe verifies someone whose name does not match the member's
  Given Stripe answers for "Dee" with row:
  | status   | first | last  | dob        | ssn  |
  | verified | Al    | Smith | 1990-03-04 | 6789 |
  When on page "settings/verifyid"
  And input:
  | dob        | federalId   |
  | 1990-03-04 | 123-45-6789 |
  And click "btn-save"
  Then see "method-ssn"
  And these "users" rows:
  | uid | step_verifyid | hasFederalId | ssnCheck | ssnError                  |
  | Dee | 0             | 1            | mismatch | Last name does not match. |

Scenario: Stripe verifies someone with other last 4 digits of the SSN
  Given Stripe answers for "Dee" with row:
  | status   | first | last | dob        | ssn  |
  | verified | Dee   | Four | 1990-03-04 | 1234 |
  When on page "settings/verifyid"
  And input:
  | dob        | federalId   |
  | 1990-03-04 | 123-45-6789 |
  And click "btn-save"
  Then see "method-ssn"
  And these "users" rows:
  | uid | step_verifyid | ssnCheck | ssnError            |
  | Dee | 0             | mismatch | SSN does not match. |

Scenario: Stripe is still checking when its screen closes, so the member goes on and the ssn step waits for the answer
  Given Stripe answers for "Dee" with row:
  | status     |
  | processing |
  When on page "settings/verifyid"
  And input:
  | dob        | federalId   |
  | 1990-03-04 | 123-45-6789 |
  And click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | step_verifyid | step_ssn | stepsLeft   | hasFederalId | ssnCheck   |
  | Dee | 1             | 0        | contact ssn | 1            | processing |

  When Stripe answers for "Dee" with row:
  | status   | first | last | dob        | ssn  |
  | verified | Dee   | Four | 1990-03-04 | 6789 |
  Then these "users" rows:
  | uid | step_ssn | stepsLeft | hasFederalId | ssnCheck |
  | Dee | 1        | contact   | 1            | verified |

Scenario: Stripe cannot verify the member, who may try again
  Given Stripe answers for "Dee" with row:
  | status         | code               |
  | requires_input | id_number_mismatch |
  When on page "settings/verifyid"
  And input:
  | dob        | federalId   |
  | 1990-03-04 | 123-45-6789 |
  And click "btn-save"
  Then see "method-stripe"
  And see "method-ssn"
  And these "users" rows:
  | uid | step_verifyid | ssnCheck | ssnError                        |
  | Dee | 0             | failed   | Stripe says id_number_mismatch. |

Scenario: A member under 21 is marked underage
  When on page "settings/verifyid"
  And input:
  | dob      | federalId   |
  | %ymd-19y | 123-45-6789 |
  And click "btn-save"
  Then these "users" rows:
  | uid | underage | hasDob |
  | Dee | 1        | 1      |

Rule: After a try with Stripe, the member may go on without Stripe's check; the SSN is kept unchecked, the staff are told, and the member confirms it at the end

Scenario: A member closes Stripe's screen and goes on without Stripe's check
  When on page "settings/verifyid"
  And input:
  | legalName      | dob        | federalId   |
  | Dee Four Smith | 1990-03-04 | 123-45-6789 |
  And click "btn-save"
  Then see "method-ssn"

  When click "method-ssn"
  And click "btn-save"
  Then on page "settings/contact"
  And these "users" rows:
  | uid | step_verifyid | stepsLeft   | legalName      | hasFederalId | hasDob | yob  | ssnCheck | ssnError                          |
  | Dee | 1             | contact ssn | Dee Four Smith | 1            | 1      | 1990 | open     | Typed in without the Stripe check. |

Scenario: A member must give a whole SSN
  When on page "settings/verifyid"
  And input:
  | dob        | federalId |
  | 1990-03-04 | 123-45    |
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

Rule: Only Stripe can tell how a check went: the webhook refuses a call without Stripe's signature

Scenario: A call to the webhook without a signature
  When post "stripe/identity":
  | id   |
  | evt1 |
  Then reply row:
  | http |
  | 400  |

Rule: Once the SSN is verified, the member cannot redo the step

Scenario: A member whose SSN is verified goes to the dashboard
  Given these "users" rows:
  | uid | steps | stepsLeft |
  | Dee | 8     | contact   |
  When on page "settings/verifyid"
  Then on page ""
