Feature: Grantor suggestions
  As a sponsored company
  I type a grantor's name when I report a grant
  So that a grantor I reported before is offered, and I do not retype the address

Rule: Grantors already reported are offered by name

Scenario: A grantor reported before is suggested
  Given signed in as "Flo"
  And acting as "Gis"
  And on page "grants/new"
  And input:
  | grantor      | amount | by    | address   | city   | state | zip   |
  | Gina Grantor | 1000   | Check | 1 Main St | Boston | MA    | 02108 |
  And click "btn-report"
  And on page "grants/new"
  When input "grantor": "Gin"
  Then text "suggest-name": "Gina Grantor"

Scenario: A name nobody has given a grant under is not suggested
  Given signed in as "Flo"
  And acting as "Gis"
  And on page "grants/new"
  When input "grantor": "Zed"
  Then see not "suggest-name"
