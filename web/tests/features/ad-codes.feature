Feature: Ad codes and card scans
  As Common Good
  I want every ad code (cg4.us QR codes and links) and card scan to record where a visitor came from
  So that signup can credit every source the visitor touched

Background:
  Given signed in as "nobody"

Rule: An ad code or card scan records its source and lands on the welcome page

  Scenario: A cg4.us code in upper case is recorded
    When on page "A=CGE2606"
    Then on page "welcome"
    And cookie "ad" is "a:cge2606"

  Scenario: Sources add up, most recent last
    When on page "a=first"
    Then on page "welcome"

    When on page "Q=xyz123"
    Then on page "welcome"
    And cookie "ad" is "a:first q:XYZ123"

  Scenario: A card scan records the card's account
    When on page "c=K6vmDCB"
    Then on page "welcome"
    And cookie "ad" is "c:NEWZPB"

  Scenario: Something that is not a card records nothing
    When on page "c=8101"
    Then on page "welcome"
    And cookie "ad" is ""
