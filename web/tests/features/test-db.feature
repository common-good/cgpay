Feature: Test database fixture
  As a developer
  I want each scenario to start from the default test accounts
  So that scenarios are independent of each other

  Scenario: Each scenario starts from the default accounts, which it can update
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

  Scenario: Account updates go where PHP puts them and read back decrypted
    Given these "users" rows:
    | uid | paper | task | bankAccount              | floor |
    | Bea | 1     | card | USkk21187028101234567890 | -4    |
    Then these "users" rows:
    | uid | paper | task | hasBank | floor | email         |
    | Bea | 1     | card | 1       | -4.00 | b@example.com |
