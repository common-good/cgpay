Feature: Company information
  As the manager of a new company account
  I say what the company does and sells, its categories, size and founding
  So that customers can find it and its payments are described well

Rule: Saving the company information completes the step and carries on with the company's remaining steps

Scenario: A new company fills in its information and goes on to the next step
  Given signed in as "Bea"
  And acting as "Cit"
  And these "users" rows:
  | uid | ok | member | activated | steps | task | stepsLeft    |
  | Cit | 0  | 0      | 0         | 0     | co   | company fund |
  When on page "settings/company"
  And input:
  | shortDesc        | selling              | employees | gross | founded    |
  | groceries & more | Groceries            | 4         | 85000 | 2020-05-01 |
  And select "cats": "-- Visual Artists"
  And click "private"
  And click "btn-save"
  Then on page "settings/fund"
  And these "u_company" rows:
  | uid | shortDesc        | selling   | employees | gross    | founded    | staleNudge |
  | Cit | groceries & more | groceries | 4         | 85000.00 | 1588305600 | 7          |
  And these "r_user_industries" rows:
  | uid | iid |
  | Cit | 16  |
  And these "users" rows:
  | uid | step_company | task | stepsLeft |
  | Cit | 1            | co   | fund      |

Scenario: A company fills in the advanced settings too
  Given signed in as "Bea"
  And acting as "Cit"
  And these "users" rows:
  | uid | ok | member | activated | steps | task | stepsLeft    |
  | Cit | 0  | 0      | 0         | 0     | co   | company fund |
  When on page "settings/company"
  And click "btn-advanced"
  And input:
  | shortDesc | selling   | employees | gross | founded    | description     | staleNudge | giftThanks   |
  | groceries | groceries | 4         | 85000 | 2020-05-01 | We sell *food*. | 0          | Many thanks! |
  And click "btn-save"
  Then on page "settings/fund"
  And these "u_company" rows:
  | uid | shortDesc | description     | staleNudge | giftThanks   |
  | Cit | groceries | We sell *food*. | 0          | Many thanks! |

Scenario: A company that never nudges stays that way when it saves its information
  Given signed in as "Bea"
  And acting as "Cit"
  And these "u_company" rows:
  | uid | staleNudge |
  | Cit | 0          |
  When on page "settings/company"
  And input:
  | shortDesc | selling   | employees | gross | founded    |
  | groceries | groceries | 4         | 85000 | 2020-05-01 |
  And click "btn-save"
  Then these "u_company" rows:
  | uid | shortDesc | staleNudge |
  | Cit | groceries | 0          |

Rule: The fields are checked before anything is saved

Scenario: A company leaves out its short description
  Given signed in as "Bea"
  And acting as "Cit"
  And these "users" rows:
  | uid | ok | member | activated | steps | task | stepsLeft    |
  | Cit | 0  | 0      | 0         | 0     | co   | company fund |
  When on page "settings/company"
  And input:
  | shortDesc | selling   | employees | gross | founded    |
  |           | groceries | 4         | 85000 | 2020-05-01 |
  And click "btn-save"
  Then error "Please give a short description of what the company does."
  And these "users" rows:
  | uid | step_company | stepsLeft    |
  | Cit | 0            | company fund |

Scenario: A company sells only what every account may take
  Given signed in as "Bea"
  And acting as "Cit"
  When on page "settings/company"
  And input:
  | shortDesc | selling | employees | gross | founded    |
  | groceries | cash    | 4         | 85000 | 2020-05-01 |
  And click "btn-save"
  Then error "Please say what you sell."

Rule: Only a company has this page

Scenario: A person's account has no company information page
  Given signed in as "Dee"
  When on page "settings/company"
  Then on page ""
