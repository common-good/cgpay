Feature: Test database fixture
  As a developer
  I want each scenario to start from the default test accounts
  So that scenarios are independent of each other

  Scenario: The PHP test endpoint is reachable, resets data and updates users
    Given these "users" rows:
    | uid | fullName |
    | Abe | Abe One  |
    Then count "txs" is 0

  Scenario: Relations and invoices set up for a scenario can be read back
    Given these "u_relations" rows:
    | main | other | permission |
    | Dee  | Eli   | manage     |
    And these "tx_requests" rows:
    | payer | payee | amount | purpose | status   |
    | Abe   | Bea   | 12.50  | food    | approved |
    Then these "u_relations" rows:
    | main | other | permission | otherNum |
    | Cit  | Bea   | manage     | 1        |
    | Dee  | Eli   | manage     | 1        |
    And these "tx_requests" rows:
    | payer | payee | amount | purpose | status | goods |
    | Abe   | Bea   | 12.50  | food    | 0      | 0     |
