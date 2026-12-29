Feature: Preferences
  As a member
  I choose roundups, electronic or printed statements, and a few privacy and payment settings
  So that my account works the way I want, and I agree to electronic statements

Rule: Saving the preferences completes the step and carries on with the member's remaining steps

Scenario: A new member saves preferences and goes on to the next step
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft               |
  | Dee | 0  | 0      | 0         | 0     | person | preferences donate fund |
  When on page "settings/preferences"
  And click "roundup"
  And click "statements-paper"
  And click "paper-free"
  And click "btn-save"
  Then on page "community/donate"
  And these "users" rows:
  | uid | roundup | paper | step_preferences | task   | stepsLeft   |
  | Dee | 1       | 1     | 1                | person | donate fund |

Scenario: The last step ends the task, which PHP finishes, activating a verified member
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | preferences |
  When on page "settings/preferences"
  And click "statements-electronic"
  And click "btn-consent"
  And click "btn-save"
  Then on page ""
  And see "notice-info"
  And these "users" rows:
  | uid | ok | member | step_preferences | task | stepsLeft |
  | Dee | 1  | 1      | 1                |      |           |

Rule: The link to close the account is here, quietly, but not during setup

Scenario: An active member goes to close the account
  Given signed in as "Dee"
  When on page "settings/preferences"
  And click "close-account"
  Then on page "close-account"

Scenario: A new member sees no link to close the account
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft               |
  | Dee | 0  | 0      | 0         | 0     | person | preferences donate fund |
  When on page "settings/preferences"
  Then see "step-progress"
  And see not "close-account"

Scenario: A dependent account sees no link to close the account
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | depends |
  | Dee | 1  | 1       |
  When on page "settings/preferences"
  Then see "btn-save"
  And see not "close-account"

Rule: A member who is already active can change preferences, and the changes are logged

Scenario: An active member changes preferences
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | roundup | paper | snap | steps |
  | Dee | 1  | 0       | 0     | 0    | 0     |
  When on page "settings/preferences"
  And click "roundup"
  And click "snap"
  And click "statements-electronic"
  And click "btn-consent"
  And click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | roundup | paper | snap |
  | Dee | 1       | 0     | 1    |
  And these "changes" rows:
  | rid | field | newValue | changedBy |
  | Dee | snap  | 1        | Dee       |

Rule: A company's preferences leave out the choices that are for individuals

Scenario: A company's agent sees no roundup, food assistance or search choice
  Given signed in as "Bea"
  And acting as "Cit"
  When on page "settings/preferences"
  Then see "statements-electronic"
  And see not "roundup"
  And see not "snap"

  When click "btn-advanced"
  Then see "secret"
  And see not "nosearch"

Rule: Statements have no default; electronic ones need consent to the IRS terms

Scenario: A member who has not chosen must choose before saving
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | paper | steps |
  | Dee | 1  | 0     | 0     |
  When on page "settings/preferences"
  Then unchecked "statements-electronic"
  And unchecked "statements-paper"

  When click "btn-save"
  Then error "Choose how you want to receive statements."

Scenario: A member consents to electronic statements
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | paper | steps |
  | Dee | 1  | 1     | 0     |
  When on page "settings/preferences"
  And click "statements-electronic"
  Then see "irs-disclaimer"
  And unchecked "statements-electronic"

  When click "btn-consent"
  Then checked "statements-electronic"

  When click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | paper |
  | Dee | 0     |

Scenario: A member cancels the consent, and nothing changes
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | paper | steps |
  | Dee | 1  | 1     | 0     |
  When on page "settings/preferences"
  And click "statements-electronic"
  And click "btn-consent-cancel"
  Then checked "statements-paper"
  And unchecked "statements-electronic"
  And see not "irs-disclaimer"

Scenario: Choosing electronic statements with the keyboard asks for consent too
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | paper | steps |
  | Dee | 1  | 1     | 0     |
  When on page "settings/preferences"
  And click "statements-paper"
  And press "ArrowUp"
  Then see "irs-disclaimer"
  And unchecked "statements-electronic"

Rule: A member who wants printed statements goes electronic after all, donates the monthly cost, or gets them at no charge

Scenario: A member asks for printed statements but does not choose how
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | paper | steps |
  | Dee | 1  | 0     | 0     |
  When on page "settings/preferences"
  Then see not "paper-ways"

  When click "statements-paper"
  Then see "paper-ways"
  And unchecked "paper-not"
  And unchecked "paper-donate"
  And unchecked "paper-free"

  When click "btn-save"
  Then error "Choose one of the three options for printed statements."

Scenario: A member asks for printed statements and accepts electronic ones after all
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | paper | steps |
  | Dee | 1  | 1     | 0     |
  When on page "settings/preferences"
  And click "paper-not"
  Then see "irs-disclaimer"

  When click "btn-consent"
  Then checked "statements-electronic"
  And see not "paper-ways"

  When click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | paper |
  | Dee | 0     |

Scenario: A member donates the monthly cost of printed statements, and later stops but keeps the statements
  Given signed in as "Bea"
  And these "users" rows:
  | uid | paper |
  | Bea | 0     |
  When on page "settings/preferences"
  And click "statements-paper"
  And click "paper-donate"
  And click "btn-save"
  Then on page ""
  And see "notice-info"
  And these "users" rows:
  | uid | paper |
  | Bea | 1     |
  And these "tx_timed" rows:
  | from | to | amount | period | purpose                         |
  | Bea  | CG | 10     | month  | donation for printed statements |

  When on page "settings/preferences"
  Then checked "paper-donate"

  When click "btn-save"
  Then on page ""
  And count "tx_timed" is 1

  When on page "settings/preferences"
  And click "paper-free"
  And click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | paper |
  | Bea | 1     |

  When on page "settings/preferences"
  Then checked "paper-free"

Scenario: A new member's donation for printed statements waits until the account is active, and the donate step leaves it alone
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft               |
  | Dee | 0  | 0      | 0         | 0     | person | preferences donate fund |
  When on page "settings/preferences"
  And click "statements-paper"
  And click "paper-donate"
  Then see not "need-bank"

  When click "btn-save"
  Then on page "community/donate"
  And see not "gift-was"
  And these "tx_requests" rows:
  | payer | payee | amount |
  | Dee   | CG    | 10     |

  When click "btn-save"
  Then on page "settings/fund"
  And these "tx_timed" rows:
  | from | to | amount | period | purpose                         | end   |
  | Dee  | CG | 10     | month  | donation for printed statements | %null |
  | Dee  | CG | 50     | year   | donation                        | %null |

Rule: The food assistance question explains itself in a popup

Scenario: A member reads about food assistance
  Given signed in as "Dee"
  When on page "settings/preferences"
  And click "btn-snap-info"
  Then see "food-dialog"

  When click "btn-food-close"
  Then see not "food-dialog"
