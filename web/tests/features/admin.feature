Feature: Admin dashboard
  As a regional administrator
  I see counts and lists of the accounts on the new site
  So that I can see how Common Good is doing and go on to any account

Rule: The dashboard is for regional admins who may see accounts

Scenario: An admin opens the dashboard from the header
  Given signed in as "Abe"
  And on page ""
  When click "nav-admin"
  Then on page "admin"
  And see "tile-members"
  And see "tile-sponsees"
  And see "tile-transactions"
  And see "tile-grants"

Scenario: A member who is not an admin cannot open the dashboard
  Given signed in as "Bea"
  When on page "admin"
  Then see not "tile-members"
  And see not "nav-admin"

Scenario: A visitor who is not signed in is sent to sign in
  Given signed in as "nobody"
  When on page "admin"
  Then on page "login"

Rule: The lists link each account to its page on the member site

Scenario: An admin finds a member and opens the account
  Given signed in as "Abe"
  And on page "admin/members?q=Bea Two"
  Then text "member-name": "Bea Two"

  When click "member-name"
  Then on PHP page "sadmin/summary"

Scenario: A page number that is not a number shows the first page
  Given signed in as "Abe"
  When on page "admin/members?page=abc"
  Then see "members-table"

Scenario: An admin sees the sponsored accounts
  Given signed in as "Abe"
  When on page "admin/sponsees"
  Then text "sponsee-name": "Gisette"
