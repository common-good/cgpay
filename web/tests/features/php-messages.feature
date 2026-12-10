Feature: PHP messages on node pages
  As a member
  I see the message the member site leaves for me when it sends me to a page here
  So I know what happened, on the page I land on

Rule: A message PHP leaves before sending the member here shows once, above the page

Scenario: A member who asks the member site for a page that does not exist is told so on the dashboard
  Given signed in as "Bea"
  When on PHP page "no-such-page"
  Then on page ""
  And see "php-msg-status"

  When reload
  Then on page ""
  And see not "php-msg-status"

Scenario: A member dismisses the message
  Given signed in as "Bea"
  And on PHP page "no-such-page"
  When click "php-msg-close"
  Then see not "php-msg-status"
