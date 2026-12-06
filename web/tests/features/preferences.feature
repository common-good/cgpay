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
  And click "btn-save"
  Then on PHP page "community/donate"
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

Rule: The food assistance question explains itself in a popup

Scenario: A member reads about food assistance
  Given signed in as "Dee"
  When on page "settings/preferences"
  And click "btn-snap-info"
  Then see "food-dialog"

  When click "btn-food-close"
  Then see not "food-dialog"
