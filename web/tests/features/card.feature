Feature: Print your card
  As a member or company manager
  I print my Common Good card from the dashboard's quick actions or the account menu
  So that I can pay with it, and sellers can see it is me

Rule: An active account with a photo gets the card from the member site

Scenario: An active member sees the card link among the quick actions
  Given signed in as "Dee"
  When on page ""
  Then link "quick-card" opens "card" in a new tab

Scenario: An active member with a photo gets the card
  Given signed in as "Dee"
  When fetch "card"
  Then location "php:print-rcard"

Scenario: A company manager with a photo gets the company card
  Given signed in as "Bea"
  And acting as "Cit"
  When fetch "card"
  Then location "php:print-rcard"

Rule: The card needs a photo first

Scenario: A member without a photo adds one, then goes on to the card
  Given signed in as "Dee"
  And these "u_photo" rows:
  | uid | hasPhoto |
  | Dee | 0        |
  When fetch "card"
  Then location "/settings/photo?then=card"

  When on page "settings/photo?then=card"
  And choose "android-chrome-512x512.png" for "photo-file"
  And click "btn-save"
  Then these "u_photo" rows:
  | uid | hasPhoto |
  | Dee | 1        |

Scenario: A company manager without a photo is told to add their own
  Given signed in as "Bea"
  And acting as "Cit"
  And these "u_photo" rows:
  | uid | hasPhoto |
  | Bea | 0        |
  When fetch "card"
  Then location "/"
  And cookie "cgpay-msg" is "info:The company card shows your own photo. Switch to your own account and add it there, then print the company card."

Rule: Only an active account has a card

Scenario: A member not yet active is told so
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok |
  | Dee | 0  |
  When fetch "card"
  Then location "/"
  And cookie "cgpay-msg" is "info:You can print your card once your account is active."
