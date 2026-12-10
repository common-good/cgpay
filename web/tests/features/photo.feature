Feature: Photo
  As a member
  I give a photo of myself, cropped to fit the card
  So that sellers can see it is me when I pay with my QR code or card

Rule: An individual member's photo comes after activation, asked for on the dashboard

Scenario: An active member without a photo is asked for one on the dashboard
  Given signed in as "Dee"
  And these "u_photo" rows:
  | uid | hasPhoto |
  | Dee | 0        |
  When on page ""
  Then see "photo-card"

Scenario: An active member with a photo is not asked for one
  Given signed in as "Dee"
  When on page ""
  Then see not "photo-card"

Scenario: An active member adds a photo and goes back to the dashboard
  Given signed in as "Dee"
  And these "u_photo" rows:
  | uid | hasPhoto |
  | Dee | 0        |
  When on page "settings/photo"
  And choose "android-chrome-512x512.png" for "photo-file"
  And click "btn-rotate"
  And click "btn-save"
  Then on page ""
  And see "notice-info"
  And see not "photo-card"
  And these "u_photo" rows:
  | uid | hasPhoto | hasThumb |
  | Dee | 1        | 1        |

Rule: Saving the photo completes the step in a task that has it

Scenario: A member saves a photo and goes on to the next step
  Given signed in as "Dee"
  And these "u_photo" rows:
  | uid | hasPhoto |
  | Dee | 0        |
  And these "users" rows:
  | uid | steps | task | stepsLeft  |
  | Dee | 0     | card | photo fund |
  When on page "settings/photo"
  And choose "android-chrome-512x512.png" for "photo-file"
  And click "btn-save"
  Then on page "settings/fund"
  And these "users" rows:
  | uid | step_photo | task | stepsLeft |
  | Dee | 1          | card | fund      |
  And these "u_photo" rows:
  | uid | hasPhoto | hasThumb |
  | Dee | 1        | 1        |

Scenario: A member who already has a photo can go on without choosing another
  Given signed in as "Dee"
  And these "users" rows:
  | uid | steps | task | stepsLeft  |
  | Dee | 0     | card | photo fund |
  When on page "settings/photo"
  Then see "photo-now"

  When click "btn-save"
  Then on page "settings/fund"
  And these "users" rows:
  | uid | step_photo | stepsLeft |
  | Dee | 1          | fund      |

Scenario: A member must choose a photo when there is none yet
  Given signed in as "Dee"
  And these "u_photo" rows:
  | uid | hasPhoto |
  | Dee | 0        |
  And these "users" rows:
  | uid | steps | task | stepsLeft  |
  | Dee | 0     | card | photo fund |
  When on page "settings/photo"
  And click "btn-save"
  Then error "Choose a photo."
  And these "users" rows:
  | uid | step_photo | stepsLeft  |
  | Dee | 0          | photo fund |

Rule: A company's photo is larger and wide

Scenario: A company manager adds the company's photo
  Given signed in as "Bea"
  And acting as "Cit"
  And these "u_photo" rows:
  | uid | hasPhoto |
  | Cit | 0        |
  When on page "settings/photo"
  And choose "android-chrome-512x512.png" for "photo-file"
  And click "btn-save"
  Then on page ""
  And these "u_photo" rows:
  | uid | hasPhoto | hasThumb |
  | Cit | 1        | 1        |
