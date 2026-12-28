Feature: Editing democratic events
  As someone who manages votes for a community
  I want to set up events and their questions
  So the community can decide things together

Rule: A vote manager sets up events for the community

Scenario: A vote manager adds a vote
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  When on page "community/democracy/event"
  And select "type": "Vote"
  And input:
  | event       | details       | start   | end     |
  | Annual Vote | Three choices | %ymd+2d | %ymd+9d |
  And click "btn-save"
  Then see "no-questions"
  And these "r_events" rows:
  | ctty | type | event       | details       | start    |
  | -2   | V    | Annual Vote | Three choices | %now0+2d |

Scenario: A vote manager gives an event days that cannot be
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  When on page "community/democracy/event"
  And select "type": "In person"
  And input:
  | event       | start   | end     |
  | Spring Meet | %ymd+9d | %ymd+2d |
  And click "btn-save"
  Then error "The event cannot end before it starts."
  And count "r_events" is 0

Rule: A vote has questions, each with its options

Scenario: A vote manager adds a multiple choice question
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now+1d | %now+9d |
  When on page "community/democracy/event/900001/question"
  And select "type": "Multiple choice"
  And click "btn-add-option"
  And input:
  | text                | option1 | optdetail1  | option2 | option3 |
  | What color is best? | red     | Easy to see | blue    | green   |
  And click "btn-remove-option2"
  And click "btn-save"
  Then on page "community/democracy/event/900001"
  And text "question-1": "What color is best?"
  And these "r_questions" rows:
  | event  | type | text                | optOrder |
  | 900001 | M    | What color is best? | S        |
  And these "r_options" rows:
  | text  | detail      | displayOrder |
  | red   | Easy to see | 0            |
  | green |             | 1            |
  And count "r_options" is 2

Scenario: A vote manager changes a budget question
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now+1d | %now+9d |
  And these "r_questions" rows:
  | id     | event  | type | text           | budget | optOrder |
  | 900011 | 900001 | B    | Fund which how | 1000   | N        |
  And these "r_options" rows:
  | id     | question | text   | displayOrder |
  | 900021 | 900011   | Food   | 0            |
  | 900022 | 900011   | Energy | 1            |
  When on page "community/democracy/event/900001/question/900011"
  And input:
  | budget | min1 | max2 | vetoPct |
  | 5000   | 600  | 3000 | 7.5     |
  And click "mandatory1"
  And click "btn-save"
  Then on page "community/democracy/event/900001"
  And these "r_questions" rows:
  | id     | budget | minVeto |
  | 900011 | 5000   | 0.075   |
  And these "r_options" rows:
  | id     | text   | minimum | maximum | mandatory |
  | 900021 | Food   | 600     | 0       | 1         |
  | 900022 | Energy | 0       | 3000    | 0         |

Scenario: A vote manager removes a question
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now+1d | %now+9d |
  And these "r_questions" rows:
  | id     | event  | type | text      |
  | 900011 | 900001 | Y    | Shall we? |
  And these "r_options" rows:
  | id     | question |
  | 900021 | 900011   |
  When on page "community/democracy/event/900001/question/900011"
  And click "btn-remove"
  And click "btn-yes"
  Then on page "community/democracy/event/900001"
  And see "no-questions"
  And count "r_questions" is 0
  And count "r_options" is 0

Rule: What people are voting on stays as it is

Scenario: A vote manager looks at a question after someone began to vote
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now-1d | %now+9d |
  And these "r_questions" rows:
  | id     | event  | type | text      |
  | 900011 | 900001 | Y    | Shall we? |
  And these "r_ballots" rows:
  | question | voter |
  | 900011   | Bea   |
  When on page "community/democracy/event/900001/question/900011"
  Then see "fixed"
  And see not "btn-save"

  When post "democracy/question":
  | id     | event  | type | text          |
  | 900011 | 900001 | Y    | Shall we not? |
  Then reply row:
  | http | message                                                        |
  | 400  | People have begun to vote, so the questions cannot be changed. |
  And these "r_questions" rows:
  | id     | text      |
  | 900011 | Shall we? |

Rule: Only the community's own vote managers edit its events

Scenario: A member without the permission tries to edit
  Given signed in as "Bea"
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now+1d | %now+9d |
  When on page "community/democracy/event/900001"
  Then see "You cannot edit events for this community."

  When post "democracy/event":
  | id     | type | event  | start   | end     |
  | 900001 | V    | Hacked | %ymd+1d | %ymd+3d |
  Then reply row:
  | http | message                                    |
  | 400  | You cannot edit events for this community. |
  And these "r_events" rows:
  | id     | event       |
  | 900001 | Annual Vote |

Scenario: A vote manager tries to edit another community's event
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  And these "r_events" rows:
  | id     | ctty            | event  | start   | end     |
  | 900001 | -26742000000001 | Theirs | %now+1d | %now+9d |
  When on page "community/democracy/event/900001"
  Then see "There is no such event."

  When post "democracy/event":
  | id     | type | event  | start   | end     |
  | 900001 | V    | Hacked | %ymd+1d | %ymd+3d |
  Then reply row:
  | http | message                 |
  | 400  | There is no such event. |
  And these "r_events" rows:
  | id     | event  |
  | 900001 | Theirs |

Rule: The old addresses lead to the new pages

Scenario: A vote manager follows an old link to a question
  Given signed in as "Abe"
  And these "admins" rows:
  | uid | can        |
  | Abe | manageVote |
  And these "r_events" rows:
  | id     | event       | start   | end     |
  | 900001 | Annual Vote | %now+1d | %now+9d |
  And these "r_questions" rows:
  | id     | event  | type | text      |
  | 900011 | 900001 | Y    | Shall we? |
  When on PHP page "community/events/question/qid=900011"
  Then on page "community/democracy/event/900001/question/900011"
