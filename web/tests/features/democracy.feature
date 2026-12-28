Feature: Community democracy
  As a member of a community
  I want to see what my community is deciding and what it has decided
  So I can take part

Rule: A voting member sees the community's current event and its past ones

Scenario: A voting member looks while a vote is open
  Given signed in as "Bea"
  And these "users" rows:
  | uid | steps    |
  | Bea | 16777215 |
  And these "r_events" rows:
  | id     | type | event        | details             | start   | end    |
  | 900001 | V    | Old Vote     |                     | %now-9d | %now-2d |
  | 900002 | P    | Call Round 1 |                     | %now-9d | %now-3d |
  | 900003 | V    | Annual Vote  | See <b>the plan</b> | %now-1d | %now+1d |
  | 900004 | I    | Spring Meet  |                     | %now+2d | %now+3d |
  When on page "community/democracy"
  Then text "current-event": "Annual Vote"
  And text "current-details": "See the plan"
  And link "btn-vote" goes to "php:community/events/vote=1"
  And text "coming-1": "Spring Meet"
  And text "past-1": "Old Vote"
  And text "past-2": "Call Round 1"
  And link "btn-results-1" goes to "community/democracy/results/900001"
  And see not "btn-results-2"
  And see not "btn-add-event"

Scenario: A voting member looks before the vote opens
  Given signed in as "Bea"
  And these "users" rows:
  | uid | steps    |
  | Bea | 16777215 |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now+1d | %now+2d |
  When on page "community/democracy"
  Then text "current-event": "Annual Vote"
  And see not "btn-vote"
  And see "no-past"

Scenario: A voting member looks when nothing is planned
  Given signed in as "Bea"
  And these "users" rows:
  | uid | steps    |
  | Bea | 16777215 |
  When on page "community/democracy"
  Then see "no-current"
  And see "no-past"

Rule: Only a person who has done the voting steps takes part, and only for that person

Scenario: A member with voting steps left is led to them
  Given signed in as "Dee"
  And these "users" rows:
  | uid | steps |
  | Dee | 0     |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now-1d | %now+1d |
  When on page "community/democracy"
  Then link "btn-vote-steps" goes to "php:scraps/vote"
  And see not "current"

Scenario: A member acting for a company cannot vote for it
  Given signed in as "Bea"
  And acting as "Cit"
  And these "users" rows:
  | uid | steps    |
  | Cit | 16777215 |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now-1d | %now+1d |
  When on page "community/democracy"
  Then see "cannot-vote"
  And see not "btn-vote"

  When click "btn-switch"
  Then signed in as "Bea"

Rule: The results of a past vote show as they were counted

Scenario: A voting member reads the results of a vote
  Given signed in as "Bea"
  And these "users" rows:
  | uid | steps    |
  | Bea | 16777215 |
  And these "r_events" rows:
  | id     | event    | start   | end     |
  | 900001 | Old Vote | %now-9d | %now-2d |
  And these "r_questions" rows:
  | event  | text                | type | result                                                                                         |
  | 900001 | What Color is Best? | M    | <h4>Question 1: What Color is Best?</h4> 5 voters <a class="btn">comments</a><div>I like red</div> |
  | 900001 | What Size is Best?  | M    |                                                                                                |
  When on page "community/democracy"
  And click "btn-results-1"
  Then on page "community/democracy/results/900001"
  And text "event": "Old Vote"
  And frame "results" shows "What Color is Best?"
  And frame "results" shows "I like red"
  And frame "results" runs no scripts
  And see "not-tallied"

Scenario: Nobody reads the results of an open vote or of another community's vote
  Given signed in as "Bea"
  And these "users" rows:
  | uid | steps    |
  | Bea | 16777215 |
  And these "r_events" rows:
  | id     | ctty            | event     | start   | end     |
  | 900001 | -2              | Open Vote | %now-1d | %now+1d |
  | 900002 | -26742000000001 | Theirs    | %now-9d | %now-2d |
  When on page "community/democracy/results/900001"
  Then see "There are no results of that vote to show."

  When on page "community/democracy/results/900002"
  Then see "There are no results of that vote to show."

Rule: Someone who manages votes can add and change events

Scenario: A vote manager sees the links to edit
  Given signed in as "Abe"
  And these "users" rows:
  | uid | steps    |
  | Abe | 16777215 |
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now-1d | %now+1d |
  When on page "community/democracy"
  Then link "btn-edit-current" goes to "php:community/events/event/do=edit&eid=900001"
  And link "btn-add-event" goes to "php:community/events/event/do=add"
