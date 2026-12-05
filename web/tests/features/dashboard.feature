Feature: Dashboard
  As a member
  I see my balance, my recent activity and the member site's menu when I sign in
  So I know where my account stands and can go on from there

Rule: Recent activity lists the account's completed transactions, newest first, with the other party and what it was for

Scenario: A member sees a payment they made and one they received
  Given these "txs" rows:
  | uid1 | uid2 | amt   | for1           | for2           | created |
  | Bea  | Dee  | 12.50 | pizza lunch    | pizza lunch    | %now-2h |
  | Dee  | Bea  | 30    | split firewood | split firewood | %now-1h |
  And signed in as "Bea"
  And on page ""
  Then see "balance"
  And see "pizza lunch"
  And see "split firewood"
  And see "Dee Four"

Rule: The header links to the member site's pages

Scenario: A member sees the menu
  Given signed in as "Bea"
  And on page ""
  Then see "nav-history"
  And see "nav-community"
  And see "btn-acct-menu"
