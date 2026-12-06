Feature: Setup steps
  As a new member
  I see how many setup steps I have left and where I am among them
  So that I can finish opening my account, even after leaving partway

Rule: The dashboard shows a new account's steps left and leads to the next one

Scenario: A new member whose next step is on the member site goes there
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft        |
  | Dee | 0  | 0      | 0         | 0     | person | donate fund      |
  And on page ""
  Then text "setup-left": "2"

  When click "setup-card"
  Then on PHP page "community/donate"

Scenario: A new member whose next step is on this site goes there
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft          |
  | Dee | 0  | 0      | 0         | 0     | person | preferences donate |
  And on page ""
  When click "setup-card"
  Then on page "settings/preferences"
  And text "step-progress": "Step 1 of 2"

Scenario: A member with no task left sees no setup card
  Given signed in as "Bea"
  When on page ""
  Then see "balance"
  And see not "setup-card"

Rule: A step page shows the step's place among the steps of the task

Scenario: A step later in the list shows its place
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft                  |
  | Dee | 0  | 0      | 0         | 0     | person | contact preferences donate |
  When on page "settings/preferences"
  Then text "step-progress": "Step 2 of 3"

Scenario: An active member changing a setting sees no step count
  Given signed in as "Bea"
  When on page "settings/preferences"
  Then see "btn-save"
  And see not "step-progress"

Rule: A step can be left for last, unless it is the last one left

Scenario: A new member skips a step for now
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft          |
  | Dee | 0  | 0      | 0         | 0     | person | preferences donate |
  When on page "settings/preferences"
  And click "btn-skip"
  Then on PHP page "community/donate"
  And these "users" rows:
  | uid | stepsLeft          | step_preferences |
  | Dee | donate preferences | 0                |

Scenario: A new member on the last step left cannot skip it
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | preferences |
  When on page "settings/preferences"
  Then see not "btn-skip"

Rule: After the last step left, the member site finishes the task and activates the account if it qualifies; the dashboard says so

Scenario: A new member saves the last step left
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | preferences |
  And on page "settings/preferences"
  When click "btn-save"
  Then on page ""
  And see "notice-info"
  And these "users" rows:
  | uid | ok | member | task |
  | Dee | 1  | 1      |      |
