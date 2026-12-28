Feature: Menu links
  As a member
  I follow the links in the menus of the member site and the app
  So each one opens its page, with no error

Rule: Each menu link opens its page without an error, for an individual member, a company manager and an administrator

@timeout:300000
Scenario: Every link a member sees in the menus opens its page
  Given signed in as "Bea"
  And on PHP page "history"
  When click "menu-dashboard"
  Then on page ""

  Given on PHP page "history"
  When click "menu-invest-overview"
  Then on PHP page "invest/interest"

  Given on PHP page "history"
  When click "menu-history-transactions"
  Then on PHP page "history/transactions"

  Given on PHP page "history"
  When click "menu-history-recurring"
  Then on PHP page "history/recurring"

  Given on PHP page "history"
  When click "menu-history-pending-to"
  Then on PHP page "history/pending-to"

  Given on PHP page "history"
  When click "menu-history-pending-from"
  Then on PHP page "history/pending-from"

  Given on PHP page "history"
  When click "menu-history-statements"
  Then on PHP page "history/statements"

  Given on PHP page "history"
  When click "menu-history-notices"
  Then on PHP page "history/notices"

  Given on PHP page "history"
  When click "menu-history-tax-info"
  Then on PHP page "history/tax-info"

  Given on PHP page "history"
  When click "menu-community-invite"
  Then on PHP page "community/invite"

  Given on PHP page "history"
  When click "menu-community-stepup"
  Then on PHP page "community/stepup"

  Given on PHP page "history"
  When click "menu-community-crumbs"
  Then on page "community/crumbs"

  Given on PHP page "history"
  When click "menu-community-buy-credit"
  Then on PHP page "community/buy-credit"

  Given on PHP page "history"
  When click "menu-community-donate"
  Then on page "community/donate"

  Given on PHP page "history"
  When click "menu-community-coupons"
  Then on PHP page "community/coupons"

  Given on PHP page "history"
  When click "menu-community-posts"
  Then on PHP page "community/posts"

  Given on PHP page "history"
  When click "menu-community-data"
  Then on PHP page "community/data"

  Given on PHP page "history"
  When click "menu-community-events"
  Then on page "community/democracy"

  Given on PHP page "history"
  When click "menu-community-agreement"
  Then on PHP page "community/agreement"

  Given on PHP page "history"
  When click "menu-community-honors"
  Then on PHP page "community/honors"

  Given on PHP page "history"
  When click "menu-community-message"
  Then on PHP page "community/message"

  Given on PHP page "history"
  When click "menu-community-find-company"
  Then on PHP page "community/find-company"

  Given on PHP page "history"
  When click "menu-community-balance-sheet"
  Then on PHP page "community/balance-sheet"

  Given on PHP page "history"
  When click "menu-community-flags"
  Then on PHP page "community/flags"

  Given on PHP page "history"
  When click "menu-settings-contact"
  Then on page "settings/contact"

  Given on PHP page "history"
  When click "menu-settings-preferences"
  Then on page "settings/preferences"

  Given on PHP page "history"
  When click "menu-settings-notices"
  Then on PHP page "settings/notices"

  Given on PHP page "history"
  When click "menu-settings-security"
  Then on PHP page "settings/security"

  Given on PHP page "history"
  When click "menu-settings-fund"
  Then on page "settings/fund"

  Given on PHP page "history"
  When click "menu-settings-relations"
  Then on PHP page "settings/relations"

  Given on PHP page "history"
  When click "menu-settings-backing"
  Then on page "settings/backing"

  Given on PHP page "history"
  When click "menu-settings-proxies"
  Then on page "settings/proxies"

  Given on PHP page "history"
  When click "menu-settings-close"
  Then on page "close-account"

  Given on PHP page "history"
  When click "menu-show-email"
  Then on page "show-email"

  Given on page ""
  When click "nav-dashboard"
  Then on page ""

  Given on page ""
  When click "nav-history"
  Then on PHP page "history"

  Given on page ""
  When click "nav-community"
  Then on PHP page "community"

  Given on page ""
  When click "nav-settings"
  Then on PHP page "settings"

  Given on page ""
  When click "btn-acct-menu"
  And click "menu-accounts"
  Then on page "change-account"

  Given on page ""
  When click "btn-acct-menu"
  And click "menu-device"
  Then on page "device"

  Given on page ""
  When click "btn-acct-menu"
  And click "menu-feedback"
  Then on page "feedback"

  Given on page ""
  When click "btn-acct-menu"
  And click "menu-email"
  Then on page "show-email"

  Given on page ""
  When click "quick-settings"
  Then on PHP page "settings"

  Given on page ""
  When click "quick-support"
  Then on PHP page "help"

  Given on page ""
  When click "foot-donate"
  Then on page "community/donate"

  Given on page ""
  When click "foot-invite"
  Then on PHP page "community/invite"

  Given on page ""
  When click "foot-company"
  Then on page "signup-co"

  Given on page ""
  When click "foot-joint"
  Then on PHP page "prejoin"

  Given on page ""
  When click "foot-agreement"
  Then on PHP page "community/agreement"

  Given on page ""
  When click "foot-help"
  Then on PHP page "help"

  Given on PHP page "history"
  When click "menu-signout"
  Then on PHP page "signin"

@timeout:120000
Scenario: A company manager's menus add the company's links, and each opens its page
  Given signed in as "Bea"
  And acting as "Cit"
  And on PHP page "history"
  When click "menu-history-company-reports"
  Then on PHP page "history/company-reports"

  Given on PHP page "history"
  When click "menu-co-cgbutton"
  Then on PHP page "co/cgbutton"

  Given on PHP page "history"
  When click "menu-co-coupons"
  Then on PHP page "co/coupons"

  Given on PHP page "history"
  When click "menu-co-accredit"
  Then on PHP page "co/accredit"

  Given on PHP page "history"
  When click "menu-co-relations"
  Then on PHP page "co/relations"

  Given on PHP page "history"
  When click "menu-co-reports"
  Then on PHP page "co/reports"

  Given on PHP page "history"
  When click "menu-co-settings"
  Then on PHP page "co/settings"

  Given on PHP page "history"
  When click "menu-settings-company"
  Then on PHP page "settings/company"

  Given on page ""
  When click "nav-company"
  Then on PHP page "co"

@timeout:120000
Scenario: Each link in an administrator's admin menu opens its page
  Given signed in as "Abe"
  And on PHP page "history"
  When click "menu-sadmin-panel"
  Then on PHP page "sadmin/panel"

  Given on PHP page "history"
  When click "menu-sadmin-hours"
  Then on PHP page "sadmin/hours"

  Given on PHP page "history"
  When click "menu-sadmin-followup"
  Then on PHP page "sadmin/followup"

  Given on PHP page "history"
  When click "menu-sadmin-member-list"
  Then on PHP page "sadmin/member-list"

  Given on PHP page "history"
  When click "menu-sadmin-deposits"
  Then on PHP page "sadmin/deposits"

  Given on PHP page "history"
  When click "menu-sadmin-make-community"
  Then on PHP page "sadmin/make-community"

  Given on PHP page "history"
  When click "menu-sadmin-cats"
  Then on PHP page "sadmin/cats"

  Given on PHP page "history"
  When click "menu-sadmin-groups"
  Then on PHP page "sadmin/groups"

  Given on PHP page "history"
  When click "menu-sadmin-rules"
  Then on PHP page "sadmin/rules"

  Given on PHP page "history"
  When click "menu-sadmin-timed"
  Then on PHP page "sadmin/timed"

  Given on PHP page "history"
  When click "menu-sadmin-people"
  Then on PHP page "sadmin/people"

  Given on PHP page "history"
  When click "menu-sadmin-handy"
  Then on PHP page "sadmin/handy"

  Given on PHP page "history"
  When click "menu-sadmin-php"
  Then on PHP page "sadmin/php"

  Given on page ""
  When click "nav-admin"
  Then on PHP page "sadmin"

  Given on PHP page "history"
  When click "menu-sadmin-new-member"
  Then on PHP page "sadmin/new-member"
