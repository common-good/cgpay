Feature: Connect a bank account
  As a member
  I connect my checking account and choose automatic refills, or change or remove them later
  So that I can move funds into and out of my account easily

Rule: A new member connects a bank account during setup, or leaves it for later

Scenario: A new member connects a bank account without refills
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | fund donate |
  When on page "settings/fund"
  And input:
  | routingNumber | bankAccount |
  | 211870281     | 1234        |
  And click "refills-no"
  And click "btn-save"
  Then on PHP page "community/donate"
  And these "users" rows:
  | uid | step_fund | refill | bankOk | stepsLeft |
  | Dee | 1         | 0      | 0      | donate    |

  When on page "settings/fund"
  Then text "bank": "xxxxxx1234"

Scenario: A new member connects a bank account with refills
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | fund donate |
  When on page "settings/fund"
  And input:
  | routingNumber | bankAccount  |
  | 211870281     | 123456789012 |
  And click "refills-yes"
  And input:
  | target | achMin | saveWeekly |
  | 200    | 30     | 5          |
  And click "btn-save"
  Then on PHP page "community/donate"
  And these "users" rows:
  | uid | refill | minimum | saveWeekly |
  | Dee | 1      | 200     | 5          |

Scenario: A new member gives a routing number that is not a bank's
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | fund donate |
  When on page "settings/fund"
  And input:
  | routingNumber | bankAccount |
  | 987654321     | 1234        |
  And click "btn-save"
  Then error "US bank routing numbers are 9 digits"

Scenario: A new member leaves the bank account for later
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft   |
  | Dee | 0  | 0      | 0         | 0     | person | fund donate |
  When on page "settings/fund"
  And click "btn-not-now"
  Then on PHP page "community/donate"
  And these "users" rows:
  | uid | step_fund | stepsLeft |
  | Dee | 0         | donate    |

Scenario: A new member whose last step left is the bank account cannot leave it for later
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task   | stepsLeft |
  | Dee | 0  | 0      | 0         | 0     | person | fund      |
  When on page "settings/fund"
  Then see not "btn-not-now"
  And see "routingNumber"

Rule: After setup, connecting is a choice, and a target balance means nothing without a bank

Scenario: A member connects a bank account later, then removes it
  Given signed in as "Bea"
  When on page "settings/fund"
  And click "connect-yes"
  And input:
  | routingNumber | bankAccount |
  | 211870281     | 5678        |
  And click "refills-yes"
  And input "target": "150"
  And click "btn-save"
  Then these "users" rows:
  | uid | refill | minimum |
  | Bea | 1      | 150     |

  When on page "settings/fund"
  And click "btn-remove"
  Then these "users" rows:
  | uid | refill | minimum | saveWeekly |
  | Bea | 0      | 0       | 0          |

Scenario: A member with no bank clears a leftover target balance
  Given signed in as "Bea"
  And these "users" rows:
  | uid | minimum | saveWeekly |
  | Bea | 100     | 5          |
  When on page "settings/fund"
  Then text "old-target": "$100 (plus $5 weekly)"

  When click "btn-clear"
  Then these "users" rows:
  | uid | minimum | saveWeekly |
  | Bea | 0       | 0          |
  And see not "old-target"

Scenario: A member with no bank and no target sees no target
  Given signed in as "Bea"
  When on page "settings/fund"
  Then see not "old-target"
  And see "connect-yes"

Scenario: A company manager connects the company's bank with weekly cashouts
  Given signed in as "Bea"
  And acting as "Cit"
  When on page "settings/fund"
  And click "connect-yes"
  And input:
  | routingNumber | bankAccount |
  | 211870281     | 4321        |
  And click "cashout-1"
  And click "refills-no"
  And click "btn-save"
  Then these "users" rows:
  | uid | cashoutW | cashoutM | refill |
  | Cit | 1        | 0        | 0      |

Rule: A joint account keeps its bank, target and refills in the account with the lower number

Scenario: The second member of a joint account connects a bank account
  Given these "users" rows:
  | uid | jid |
  | Abe | Bea |
  | Bea | Abe |
  And signed in as "Bea"
  When on page "settings/fund"
  And click "connect-yes"
  And input:
  | routingNumber | bankAccount |
  | 211870281     | 123         |
  And click "refills-yes"
  And input:
  | target | achMin | saveWeekly |
  | 300    | 100    | 2          |
  And click "btn-save"
  Then these "users" rows:
  | uid | refill | minimum | saveWeekly |
  | Abe | 1      | 300     | 2          |
  | Bea | 0      | 0       | 0          |
