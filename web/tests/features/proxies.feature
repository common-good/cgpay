Feature: Proxies
  As a member who may miss a vote
  I choose who votes for me
  So that my voice counts anyway

Rule: A member chooses a proxy and an alternate, two different people

Scenario: A member chooses both, then changes one
  Given signed in as "Bea"
  And on page "settings/proxies"
  When input:
  | proxy1   | proxy2  |
  | Dee Four | Flo Six |
  And click "btn-save"
  Then on page ""
  And see "notice-info"
  And these "r_proxies" rows:
  | person | proxy | priority |
  | Bea    | Dee   | 1        |
  | Bea    | Flo   | 2        |
  And these "users" rows:
  | uid | step_proxies |
  | Bea | 1            |

  When on page "settings/proxies"
  And select "proxy1": "Hal Ate"
  And click "btn-save"
  Then on page ""
  And these "r_proxies" rows:
  | person | proxy | priority |
  | Bea    | Hal   | 1        |
  | Bea    | Flo   | 2        |
  And count "r_proxies" is 2

Scenario: A member makes choices that do not work
  Given signed in as "Bea"
  And on page "settings/proxies"
  When select "proxy1": "Dee Four"
  And click "btn-save"
  Then error "You need to choose both a proxy and an alternate."

  When select "proxy2": "Dee Four"
  And click "btn-save"
  Then error "Your proxy and your alternate must be two different people."
  And count "r_proxies" is 0

Rule: Only an active person of the community can be chosen, and only a person chooses

Scenario: Someone asks for a company, a closed account or themselves as proxy
  Given signed in as "Bea"
  And these "users" rows:
  | uid | ok |
  | Hal | 0  |
  And on page "settings/proxies"
  When post "step/proxies":
  | proxy1         | proxy2         |
  | 26742000017293 | 26742000017294 |
  Then reply row:
  | http | message                             |
  | 400  | Please choose people from the lists. |

  When post "step/proxies":
  | proxy1         | proxy2         |
  | 26742000017298 | 26742000017294 |
  Then reply row:
  | http | message                             |
  | 400  | Please choose people from the lists. |

  When post "step/proxies":
  | proxy1         | proxy2         |
  | 26742000017292 | 26742000017294 |
  Then reply row:
  | http | message                             |
  | 400  | Please choose people from the lists. |
  And count "r_proxies" is 0

Scenario: A company has no proxies
  Given signed in as "Bea"
  And acting as "Cit"
  When on page "settings/proxies"
  Then see "That page is for individual accounts only."

Rule: Choosing proxies is a step toward voting

Scenario: A new member chooses proxies and goes on to the next step
  Given signed in as "Dee"
  And these "users" rows:
  | uid | ok | member | activated | steps | task | stepsLeft       |
  | Dee | 0  | 0      | 0         | 0     | vote | proxies backing |
  And on page ""
  When click "setup-card"
  Then on page "settings/proxies"
  And text "step-progress": "Step 1 of 2"

  When input:
  | proxy1  | proxy2  |
  | Bea Two | Flo Six |
  And click "btn-save"
  Then on page "settings/backing"
  And these "r_proxies" rows:
  | person | proxy | priority |
  | Dee    | Bea   | 1        |
  | Dee    | Flo   | 2        |

Rule: A proxy's votes stay private unless the proxy shares them

Scenario: A member who can be chosen as a proxy is asked once, and shares
  Given signed in as "Dee"
  And these "users" rows:
  | uid | steps    |
  | Bea | 16777215 |
  | Dee | 16777215 |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now-1d | %now+2d |
  And these "r_questions" rows:
  | id     | event  | type | text      |
  | 900011 | 900001 | Y    | Shall we? |
  And these "r_options" rows:
  | id     | question |
  | 900021 | 900011   |
  And these "votes" rows:
  | question | voter | option | grade | text      |
  | 900011   | Dee   | 900021 | 1     | Oh please |
  | 900011   | Flo   | 900021 | 0     |           |
  And these "r_proxies" rows:
  | person | proxy | priority |
  | Bea    | Dee   | 1        |
  | Bea    | Flo   | 2        |
  When on page ""
  And click "btn-share-yes"
  Then see not "share-card"
  And these "users" rows:
  | uid | shareVotes |
  | Dee | 1          |

  When reload
  Then see "balance"
  And see not "share-card"

  When signed in as "Bea"
  And on page "community/democracy/vote/900011"
  And click "btn-shared-1"
  Then see "See how Dee Four, your proxy, voted"
  And see "yes"
  And see not "shared-2"
  And see not "Oh please"

  When on page "settings/proxies"
  And select "proxy1": "Dee Four (shares votes)"
  And select "proxy2": "Hal Ate"
  And click "btn-save"
  Then on page ""
  And these "r_proxies" rows:
  | person | proxy | priority |
  | Bea    | Dee   | 1        |
  | Bea    | Hal   | 2        |

Scenario: A member keeps votes private, then changes that on the Proxies page
  Given signed in as "Dee"
  When on page ""
  And click "btn-share-no"
  Then see not "share-card"
  And these "users" rows:
  | uid | shareVotes |
  | Dee | 0          |

  When on page "settings/proxies"
  Then unchecked "shareVotes"

  When click "shareVotes"
  And reload
  Then checked "shareVotes"
  And these "users" rows:
  | uid | shareVotes |
  | Dee | 1          |

Scenario: Nobody is asked, or answers, for a company
  Given signed in as "Bea"
  And acting as "Cit"
  When on page ""
  Then see "balance"
  And see not "share-card"

  When post "democracy/share":
  | share |
  | true  |
  Then reply row:
  | http | message                |
  | 400  | Companies do not vote. |
