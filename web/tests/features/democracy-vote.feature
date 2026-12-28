Feature: Voting
  As a member of a community
  I want to vote in private and see that the votes were counted right
  So we can decide things together and trust the result

Background:
  Given these "users" rows:
  | uid | steps    |
  | Bea | 16777215 |
  | Dee | 16777215 |
  | Flo | 16777215 |
  | Hal | 16777215 |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now-9d | %now+2d |
  | 900002 | Last Vote   | %now-9d | %now-1d |
  And these "r_questions" rows:
  | id     | event  | type | text                | detail       | budget | optOrder |
  | 900011 | 900001 | M    | What color is best? | Look closely | 0      | N        |
  | 900012 | 900001 | Y    | Shall we?           |              | 0      | N        |
  And these "r_options" rows:
  | id     | question | text  | displayOrder |
  | 900021 | 900011   | red   | 0            |
  | 900022 | 900011   | green | 1            |
  | 900023 | 900011   | blue  | 2            |
  | 900024 | 900012   |       | 0            |

Rule: A voting member votes on one question after another

Scenario: A member votes on every question
  Given signed in as "Bea"
  When on page "community/democracy/vote"
  And click "agree"
  And click "btn-start"
  Then on page "community/democracy/vote/900011"
  And text "question": "What color is best?"
  And text "option-1": "red"

  When click "grade1-A"
  And click "minus1"
  And click "grade2-C"
  And click "veto3"
  And click "btn-save"
  Then error "Please give your reason for each veto."

  When input "text3": "It hurts the birds"
  And click "btn-save"
  Then on page "community/democracy/vote/900012"
  And these "votes" rows:
  | question | voter | option | grade | veto | text               |
  | 900011   | Bea   | 900021 | 11    | 0    |                    |
  | 900011   | Bea   | 900022 | 6     | 0    |                    |
  | 900011   | Bea   | 900023 | -2    | 1    | It hurts the birds |

  When click "yes"
  And click "btn-save"
  Then see "done"
  And text "status-1": "You voted"
  And text "status-2": "You voted"
  And these "r_ballots" rows:
  | question | voter | proxy |
  | 900011   | Bea   | Bea   |
  | 900012   | Bea   | Bea   |
  And count "r_ballots" is 2

Scenario: A member changes a vote and takes another back
  Given signed in as "Bea"
  And these "votes" rows:
  | question | voter | option | grade |
  | 900011   | Bea   | 900021 | 13    |
  | 900011   | Bea   | 900022 | 0     |
  | 900011   | Bea   | 900023 | -1    |
  | 900012   | Bea   | 900024 | 1     |
  When on page "community/democracy/vote/900011"
  Then checked "grade1-A"
  And checked "grade2-E"

  When click "grade1-D"
  And click "btn-save"
  Then on page "community/democracy/vote/900012"
  And checked "yes"
  And these "votes" rows:
  | question | voter | option | grade |
  | 900011   | Bea   | 900021 | 3     |
  | 900011   | Bea   | 900022 | 0     |

  When click "btn-clear"
  And click "btn-save"
  Then see "done"
  And text "status-2": "Not voted"
  And count "r_ballots" is 1

Scenario: A member votes on a budget
  Given signed in as "Bea"
  And these "r_questions" rows:
  | id     | event  | type | text         | budget | optOrder |
  | 900013 | 900001 | B    | Fund what?   | 5000   | N        |
  And these "r_options" rows:
  | id     | question | text   | displayOrder |
  | 900031 | 900013   | Food   | 0            |
  | 900032 | 900013   | Energy | 1            |
  | 900033 | 900013   | Arts   | 2            |
  When on page "community/democracy/vote/900013"
  And input "pct1": "50"
  And click "btn-save"
  Then error "Your percentages have to add up to 100. They add up to 50."

  When click "btn-share"
  And click "btn-save"
  Then see "done"
  And these "votes" rows:
  | question | voter | option | grade |
  | 900013   | Bea   | 900031 | 500   |
  | 900013   | Bea   | 900032 | 250   |
  | 900013   | Bea   | 900033 | 250   |

Scenario: A member votes on a range and writes an essay
  Given signed in as "Bea"
  And these "r_questions" rows:
  | id     | event  | type | text      | optOrder |
  | 900013 | 900001 | R    | How much? | N        |
  | 900014 | 900001 | E    | Why?      | N        |
  And these "r_options" rows:
  | id     | question | minimum | maximum |
  | 900031 | 900013   | 10      | 90      |
  | 900032 | 900014   | 0       | 0       |
  When on page "community/democracy/vote/900013"
  And input:
  | low | high |
  | 20  | 95   |
  And click "btn-save"
  Then error "Please choose a lowest and a highest amount, from 10 to 90."

  When input "high": "60"
  And click "btn-save"
  Then on page "community/democracy/vote/900014"

  When input "text1": "Because we can"
  And click "btn-save"
  Then see "done"
  And these "votes" rows:
  | question | voter | option | grade | gradeMax | text           |
  | 900013   | Bea   | 900031 | 20    | 60       |                |
  | 900014   | Bea   | 900032 | -1    | -1       | Because we can |

Rule: Only a voting member votes, only for themselves, and only while the polls are open

Scenario: A member acting for a company cannot vote
  Given signed in as "Bea"
  And acting as "Cit"
  And these "users" rows:
  | uid | steps    |
  | Cit | 16777215 |
  When on page "community/democracy/vote"
  Then see "cannot-vote"

  When post "democracy/ballot":
  | question |
  | 900012   |
  Then reply row:
  | http | message                   |
  | 400  | This account cannot vote. |

Scenario: A member with voting steps left cannot vote
  Given signed in as "Eli"
  When on page "community/democracy/vote"
  Then see "not-voter"

  When on page "community/democracy/vote/900012"
  Then see "There is no such question to vote on now."

Scenario: A member votes on a question that changed meanwhile, or whose polls are closed
  Given signed in as "Bea"
  And these "r_questions" rows:
  | id     | event  | type | text        |
  | 900013 | 900002 | Y    | Should we?  |
  When on page "community/democracy/vote"
  And post "democracy/ballot":
  | question | asked            |
  | 900012   | 0123456789abcdef |
  Then reply row:
  | http | message                                                                                             |
  | 400  | This question was changed since you opened it. Please reload the page and look at it again. |

  When post "democracy/ballot":
  | question | asked |
  | 900013   | x     |
  Then reply row:
  | http | message                    |
  | 400  | There is no such question. |
  And count "r_ballots" is 0

Rule: Votes are counted once, when the polls have closed, with everyone's proxies

Scenario: A member reads the results and checks their own ballot
  Given signed in as "Bea"
  And these "r_questions" rows:
  | id     | event  | type | text       |
  | 900013 | 900002 | M    | Which one? |
  | 900014 | 900002 | Y    | Really?    |
  | 900015 | 900002 | Y    | Truly?     |
  And these "r_options" rows:
  | id     | question | text | displayOrder |
  | 900031 | 900013   | this | 0            |
  | 900032 | 900013   | that | 1            |
  | 900033 | 900014   |      | 0            |
  And these "votes" rows:
  | question | voter | option | grade | veto | text       |
  | 900013   | Bea   | 900031 | 9     | 0    |            |
  | 900013   | Bea   | 900032 | 13    | 0    | So pretty  |
  | 900013   | Dee   | 900031 | 12    | 0    |            |
  | 900013   | Dee   | 900032 | 3     | 0    |            |
  | 900014   | Dee   | 900033 | 0     | 0    |            |
  And these "r_proxies" rows:
  | person | proxy | priority |
  | Flo    | Hal   | 1        |
  | Flo    | Bea   | 2        |
  | Hal    | Flo   | 1        |
  | Hal    | Eli   | 2        |
  When on page "community/democracy/results/900002"
  And click "btn-comments"
  Then see "So pretty"
  And see "2 voted themselves, and their votes counted for 2 more who had chosen them as proxies."
  And see "Nobody voted on this question."
  And see "No 100%"

  When click "btn-ballots-1"
  Then on page "community/democracy/results/900002/900013"
  And see "my-code"
  And see "A+"

Scenario: The hourly count comes before anyone looks, and later changes of proxies do not change it
  Given signed in as "Bea"
  And these "r_questions" rows:
  | id     | event  | type | text    |
  | 900013 | 900002 | Y    | Really? |
  And these "r_options" rows:
  | id     | question |
  | 900031 | 900013   |
  And these "votes" rows:
  | question | voter | option | grade |
  | 900012   | Bea   | 900024 | 1     |
  | 900013   | Bea   | 900031 | 1     |
  When the hourly vote count
  Then reply row:
  | counted | failed |
  | 1       | 0      |

  When these "r_proxies" rows:
  | person | proxy | priority |
  | Flo    | Bea   | 1        |
  And the hourly vote count
  Then reply row:
  | counted | failed |
  | 0       | 0      |

  When on page "community/democracy/results/900002"
  Then see "1 voted themselves."

Rule: A vote manager sees who has voted but not how

Scenario: A vote manager looks who has not voted
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  And these "votes" rows:
  | question | voter | option | grade |
  | 900012   | Bea   | 900024 | 1     |
  When on page "community/democracy/event/900001"
  And click "btn-not-voted"
  Then text "not-voted": "Dee Four, Flo Six, Hal Ate"

Rule: Emailed and older links lead to the vote

Scenario: A member follows an emailed link, not signed in
  Given signed in as "nobody"
  When on page "community/democracy/vote"
  Then on page "login?to=/community/democracy/vote"

  When input:
  | identifier | password |
  | Bea Two    | k        |
  And click "btn-signin"
  Then on page "community/democracy/vote"
  And see "btn-start"

Scenario: A signed-in member follows an old voting link
  Given signed in as "Bea"
  When on PHP page "community/events/vote=1"
  Then on page "community/democracy/vote"

  When on PHP page "community/events/do=results&eid=900002"
  Then on page "community/democracy/results/900002"
