Feature: Donate
  As a member
  I give to Common Good, usually as a recurring gift (a new member's only kind)
  So that the Common Good Economy can grow, and I am part of that

Rule: A new member chooses a recurring gift, or none, and goes on to the next step

Scenario: A new member makes a recurring gift
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | donate fund |
  And on page "community/donate"
  When select "amtChoice": "Half Brick .. $25"
  And select "period": "monthly"
  And click "btn-save"
  Then on page "settings/fund"
  And these "users" rows:
  | uid | step_donate | task   | stepsLeft |
  | Dee | 1           | person | fund      |
  And these "tx_timed" rows:
  | from | to | amount | period | purpose  |
  | Dee  | CG | 25     | month  | donation |
  And these "tx_requests" rows:
  | payer | payee | amount |
  | Dee   | CG    | 25     |

Scenario: A new member gives an amount not listed, in honor of someone
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | donate fund |
  And on page "community/donate"
  When select "amtChoice": "Water ... (other)"
  And input "amount": "12.50"
  And click "btn-honor"
  And input "honored": "Jane Do"
  And click "btn-save"
  Then on page "settings/fund"
  And these "tx_timed" rows:
  | from | to | amount | period |
  | Dee  | CG | 12.5   | year   |
  And these "r_honors" rows:
  | uid | honor | honored |
  | Dee | honor | Jane Do |

Scenario: A new member gives nothing for now
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | donate fund |
  And on page "community/donate"
  When select "amtChoice": "Water ... (other)"
  And input "amount": "0"
  And click "btn-save"
  Then on page "settings/fund"
  And these "users" rows:
  | uid | step_donate | stepsLeft |
  | Dee | 1           | fund      |
  And count "tx_timed" is 0

Scenario: A new member types an amount that is not a number
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | donate fund |
  And on page "community/donate"
  When select "amtChoice": "Water ... (other)"
  And input "amount": "lots"
  And click "btn-save"
  Then error "The amount must be a number."
  And these "users" rows:
  | uid | step_donate | stepsLeft   |
  | Dee | 0           | donate fund |

Rule: The page explains why a gift must recur, without losing what the member has filled in

Scenario: A new member asks why there is no one-time gift
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | donate fund |
  When on page "community/donate"
  Then link "why-no-once" opens "php:help/why-no-one-time-option" in a new tab

Rule: An active member can give at any time, and the dashboard thanks them

Scenario: An active member makes a recurring gift
  Given signed in as "Bea"
  And on page "community/donate"
  When click "btn-save"
  Then on page ""
  And see "notice-info"
  And these "tx_timed" rows:
  | from | to | amount | period |
  | Bea  | CG | 50     | year   |
