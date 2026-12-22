Feature: Backing promise and sharing
  As a member, or the manager of a company
  I promise to back my community's credit and share a little of what I receive
  So that the community can invest, lend and make grants

Rule: The dashboard asks an active company to share, then for its picture, then for a backing promise

Scenario: A company does what the dashboard asks, one request at a time
  Given signed in as "Bea"
  And acting as "Cit"
  And these "users" rows:
  | uid | steps |
  | Cit | 0     |
  When on page ""
  And click "crumbs-card"
  Then on page "community/crumbs"

  When input:
  | crumbs |
  | 1.5%   |
  And click "btn-save"
  Then on page ""
  And see "notice-info"
  And these "users" rows:
  | uid | crumbs | step_crumbs |
  | Cit | 0.015  | 1           |

  When click "logo-card"
  Then on page "settings/photo"

  When choose "android-chrome-512x512.png" for "photo-file"
  And click "btn-save"
  Then on page ""

  When click "backing-card"
  Then on page "settings/backing"

  When select "amtChoice": "$100"
  And click "btn-save"
  Then on page ""
  And see "notice-info"
  And see not "crumbs-card"
  And see not "logo-card"
  And see not "backing-card"
  And these "users" rows:
  | uid | backing | step_backing |
  | Cit | 100.00  | 1            |

Scenario: A person is not asked for them
  Given signed in as "Dee"
  And these "users" rows:
  | uid | steps |
  | Dee | 0     |
  When on page ""
  Then see "btn-pay"
  And see not "crumbs-card"
  And see not "backing-card"

Rule: The answers are checked, and nothing changes until they are right

Scenario: A company gives a percentage that is too big, then none
  Given signed in as "Bea"
  And acting as "Cit"
  When on page "community/crumbs"
  And input:
  | crumbs |
  | 101    |
  And click "btn-save"
  Then error "The percentage cannot be more than 100."

  When input:
  | crumbs |
  |        |
  And click "btn-save"
  Then error "Please type a percentage"

Scenario: A member promises less than a dollar
  Given signed in as "Dee"
  When on page "settings/backing"
  And select "amtChoice": "Other"
  And input:
  | amount |
  | 0      |
  And click "btn-save"
  Then error "The amount must be at least $1."

Rule: A lower promise waits for the renewal date; a higher one counts at once, in place of a lower one that was waiting

Scenario: A member lowers the promise, then raises it
  Given signed in as "Dee"
  And these "users" rows:
  | uid | backing | backingDate |
  | Dee | 100     | %now0-3m   |
  When on page "settings/backing"
  And select "amtChoice": "$20"
  And click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | backing | backingDate | backingNext |
  | Dee | 100.00  | %now0-3m   | 20.00       |

  When on page "settings/backing"
  And select "amtChoice": "$500"
  And click "btn-save"
  Then on page ""
  And these "users" rows:
  | uid | backing | backingDate | backingNext |
  | Dee | 500.00  | %now0       |             |
