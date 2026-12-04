Feature: Card scans
  As Common Good
  I want a card scanned with a phone's camera app to offer CGPay
  So that every card advertises the app, and the card's account is credited as the source

Background:
  Given signed in as "nobody"

Rule: A card scan records the card's account (its regular QID) and lands on the app page

  Scenario: A card scan records the card's account
    When on page "c=K6vmDCB"
    Then on page "get-app"
    And cookie "ad" is "c:NEWZPB"

  Scenario: A card scan adds to the sources already recorded
    When on page "a=cge2606"
    Then on page "welcome"

    When on page "c=L6VMDCB1"
    Then on page "get-app"
    And cookie "ad" is "a:cge2606 c:NEWZPB-B"

  Scenario: Something that is not a card records nothing
    When on page "c=8101"
    Then on page "get-app"
    And cookie "ad" is ""

Rule: The app page offers the right store, and on Android opens the app if it is there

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
