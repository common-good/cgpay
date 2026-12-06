Feature: Get the app
  As Common Good
  I want a page that offers CGPay from the right store
  So that anyone who scans a card or follows a link can install or open the app

Background:
  Given signed in as "nobody"

Rule: The page offers the right store, and on Android opens the app if it is there

  Scenario: A computer sees the Play Store and the iPhone note
    When on page "get-app"
    Then see "lnk-android"
    And see "ios-soon"
    And see not "lnk-open"

  Scenario: An Android phone can open the app
    Given on an Android phone
    When on page "get-app"
    Then see "lnk-open"
    And see "lnk-android"
    And see not "ios-soon"
