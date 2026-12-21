Feature: Menus and links
  As a member
  I use the header, its menus and the dashboard's links to get around
  So every one of them takes me to the right page, for the right account

Rule: The profile menu holds the account's quick actions

Scenario: A member opens the profile menu
  Given signed in as "Bea"
  And on page ""
  When click "btn-acct-menu"
  Then link "menu-accounts" goes to "change-account"
  And link "menu-card" opens "card" in a new tab
  And link "menu-feedback" goes to "feedback"
  And see "menu-signout"
  And see not "menu-settings"

Scenario: Feedback in the profile menu opens the feedback page
  Given signed in as "Bea"
  And on page ""
  When click "btn-acct-menu"
  And click "menu-feedback"
  Then on page "feedback"

Scenario: Sign out in the profile menu signs the member out
  Given signed in as "Bea"
  And on page ""
  When click "btn-acct-menu"
  And click "menu-signout"
  Then on page "login"
  And signed in as "nobody"

Rule: Change account lists the accounts the member may act for and switches to the one chosen

Scenario: A member who manages a company changes to it
  Given signed in as "Bea"
  And on page ""
  When click "btn-acct-menu"
  And click "menu-accounts"
  Then on page "change-account"
  And see "acct-NEWZPB"
  And see "acct-NEWZPC"

  When click "acct-NEWZPC"
  Then on page ""
  And signed in as "Cit"

Scenario: A member acting for the company changes back to their own account
  Given signed in as "Bea"
  And acting as "Cit"
  And on page "change-account"
  When click "acct-NEWZPB"
  Then on page ""
  And signed in as "Bea"

Scenario: A member with only their own account sees just that one
  Given signed in as "Dee"
  When on page "change-account"
  Then see "acct-NEWZPD"
  And see not "acct-NEWZPB"

Scenario: An admin types the account to change to
  Given signed in as "Abe"
  And on page "change-account"
  When input "input-who": "Dee Four"
  And click "btn-change"
  Then on PHP page "sadmin/summary"

Scenario: An admin types an account that does not exist
  Given signed in as "Abe"
  And on page "change-account"
  When input "input-who": "Nobody Atall"
  And click "btn-change"
  Then see "accounts-error"

Rule: In the store app the profile menu opens the app's own screens

Scenario: This device in the store app's profile menu opens the app's settings screen
  Given signed in as "Bea"
  And on page ""
  And in the store app
  When click "btn-acct-menu"
  And click "menu-settings"
  Then on page "settings"

Scenario: The store app's profile menu has the website's items, with Device Settings, and the header has no Scan item
  Given signed in as "Bea"
  And on page ""
  And in the store app
  When click "btn-acct-menu"
  Then link "menu-card" goes to "card"
  And link "menu-feedback" goes to "feedback"
  And see "menu-accounts"
  And see "menu-settings"
  And see "menu-signout"
  And see not "nav-app"

Scenario: Change account in the store app's profile menu opens the app's accounts screen
  Given signed in as "Bea"
  And on page ""
  And in the store app
  When click "btn-acct-menu"
  And click "menu-accounts"
  Then on page "accounts"

Rule: The header's menu goes to the member site's pages, behind a button on narrow screens; only one of it and the profile menu is open at a time

Scenario: A member sees the header's links
  Given signed in as "Bea"
  When on page ""
  Then link "nav-dashboard" goes to ""
  And link "nav-history" goes to "php:history"
  And link "nav-community" goes to "php:community"
  And link "nav-settings" goes to "php:settings"

Scenario: A company's header links to its company pages
  Given signed in as "Bea"
  And acting as "Cit"
  When on page ""
  Then link "nav-company" goes to "php:co"

Scenario: An admin's header links to the admin pages
  Given signed in as "Abe"
  When on page ""
  Then link "nav-admin" goes to "php:sadmin"

Scenario: On a narrow screen the menu button opens the menu
  Given signed in as "Bea"
  And narrow screen
  And on page ""
  When click "btn-menu"
  And click "nav-history"
  Then on PHP page "history"

Scenario: On a narrow screen opening the profile menu closes the menu
  Given signed in as "Bea"
  And narrow screen
  And on page ""
  When click "btn-menu"
  And click "btn-acct-menu"
  Then see "menu-feedback"
  And see not "nav-history"

Scenario: On a narrow screen opening the menu closes the profile menu
  Given signed in as "Bea"
  And narrow screen
  And on page ""
  When click "btn-acct-menu"
  And click "btn-menu"
  Then see "nav-history"
  And see not "menu-feedback"

Rule: The dashboard's quick actions and footer go to their pages; on narrow screens the profile menu holds the quick actions instead

Scenario: A member sees the quick actions
  Given signed in as "Bea"
  When on page ""
  Then link "quick-card" opens "card" in a new tab
  And link "quick-settings" goes to "php:settings"
  And link "quick-support" goes to "php:help"
  And see not "quick-grants"

Scenario: A fiscally sponsored company sees its grants among the quick actions
  Given signed in as "Flo"
  And acting as "Gis"
  When on page ""
  Then link "quick-grants" goes to "grants"

Scenario: On a narrow screen the dashboard has no quick actions
  Given signed in as "Bea"
  And narrow screen
  When on page ""
  Then see "balance"
  And see not "quick-actions"

Scenario: A member sees the footer's links
  Given signed in as "Bea"
  When on page ""
  Then link "foot-donate" goes to "php:community/donate"
  And link "foot-invite" goes to "php:community/invite"
  And link "foot-company" goes to "php:signup-co/relate=1"
  And link "foot-joint" goes to "php:prejoin"
  And link "foot-about" opens "https://commongood.earth/about-us" in a new tab
  And link "foot-agreement" goes to "php:community/agreement"
  And link "foot-security" opens "https://commongood.earth/about-us/privacy-and-security" in a new tab
  And link "foot-help" goes to "php:help"
