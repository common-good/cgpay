Feature: Sign up
  As someone new to Common Good
  I can create an account with my name, email, phone, ZIP, and the Agreement
  So that I can start using the service

Background:
  Given signed in as "nobody"

Rule: A visitor sees the sign-up form

Scenario: A visitor sees the sign-up fields
  When on page "signup"
  Then see "fullName"
  And see "email"
  And see "phone"
  And see "zip"
  And see "source"
  And see "btn-signup"

Scenario: A visitor outside the US is sent to support
  When on page "signup"
  And click "not-us"
  Then see "Accounts outside the US are not supported yet."
  And see "support@commongood.earth"
  And disabled "btn-signup"

  When click "not-us"
  And click "btn-signup"
  Then error "Please enter your full name."

Scenario: A link fills in the sign-up fields
  When on page "signup?fullName=Zelda Phasezero&zip=01301&source=a flyer"
  Then text "fullName": "Zelda Phasezero"
  And text "zip": "01301"
  And text "source": "a flyer"

Rule: Validation stops a submit with missing or malformed fields

Scenario: Empty submit shows a field error on every required field
  When on page "signup"
  And click "btn-signup"
  Then error "Please enter your full name."
  And error "Please enter your email address."
  And error "Please enter your phone number."
  And error "Please enter your ZIP code."
  And on page "signup"

Rule: A visitor opens an account and finishes it from the emailed link

Scenario: A visitor signs up, sets a password from the emailed link, and goes on to the first setup step left
  When on page "signup"
  And input:
  | fullName        | email                | phone        | zip   |
  | Zelda Phasezero | zelda.p0@example.com | 413-555-0199 | 01301 |
  And click "btn-signup"
  Then on page "signup/check-email"
  And these "signups" rows:
  | fullName        | email                | phone        | flags | risks | steps  | stepsLeft                                                        | signed |
  | Zelda Phasezero | zelda.p0@example.com | +14135550199 |       | rents | signup | agree verifyid contact preferences donate fund verifyemail | 0      |

  When signup code emailed to "zelda.p0@example.com"
  And on page "signup/verify?qid=%qid&code=%code"
  And click "btn-verify"
  And input:
  | password        | confirm         |
  | Tr0ub4dor&3xyz! | Tr0ub4dor&3xyz! |
  And click "agreement"
  And click "btn-set-password"
  Then on page "settings/verifyid"
  And these "signups" rows:
  | email                | flags | steps                    | stepsLeft                                      | signed | signedBy        |
  | zelda.p0@example.com |       | signup verifyemail agree | verifyid contact preferences donate fund       | !0     | Zelda Phasezero |

  When on page ""
  Then signed in as "Zelda Phasezero"

Scenario: A visitor sets a password without agreeing to the Agreement
  When on page "signup"
  And input:
  | fullName        | email                | phone        | zip   |
  | Zelda Phasezero | zelda.p0@example.com | 413-555-0199 | 01301 |
  And click "btn-signup"
  Then on page "signup/check-email"

  When signup code emailed to "zelda.p0@example.com"
  And on page "signup/verify?qid=%qid&code=%code"
  And click "btn-verify"
  And input:
  | password        | confirm         |
  | Tr0ub4dor&3xyz! | Tr0ub4dor&3xyz! |
  And click "btn-set-password"
  Then error "You must agree to continue."
  And on page "signup/password"
  And these "signups" rows:
  | email                | steps  | signed |
  | zelda.p0@example.com | signup | 0      |

Rule: A visitor can describe a company first; it is made, with them as its manager, once their own account is ready

Scenario: A visitor describes a company, opens a personal account, and goes on to the company's setup steps
  When on page "signup-co"
  And input:
  | coType | fullName     | email          | zip   | phone        | selling | founded    | federalId  |
  | LLC    | Jan's Bakery | jb@example.com | 01301 | 413-555-0198 | bread   | 2020-01-15 | 04-3849283 |
  And click "agreementAccepted"
  And click "btn-save"
  Then on page "signup"
  And see "co-notice"
  And count "signups" is 0

  When reload
  Then see "co-notice"

  When input:
  | fullName        | email                | phone        | zip   |
  | Zelda Phasezero | zelda.p0@example.com | 413-555-0199 | 01301 |
  And click "btn-signup"
  Then on page "signup/check-email"
  And count "signups" is 1

  When signup code emailed to "zelda.p0@example.com"
  And on page "signup/verify?qid=%qid&code=%code"
  And click "btn-verify"
  And input:
  | password        | confirm         |
  | Tr0ub4dor&3xyz! | Tr0ub4dor&3xyz! |
  And click "agreement"
  And click "btn-set-password"
  Then on page "settings/fund"
  And these "signups" rows:
  | fullName        | email                | flags        | steps                    | stepsLeft                                                    | signedBy        | manager         |
  | Zelda Phasezero | zelda.p0@example.com |              | signup verifyemail agree | verifyid contact preferences donate fund                     | Zelda Phasezero |                 |
  | Jan's Bakery    | jb@example.com       | confirmed,co | signup agree             | fund contact backing photo donate company crumbs verifyemail | Zelda Phasezero | Zelda Phasezero |

Rule: A visitor who came by an invitation's link is linked to the member who invited them

Scenario: A visitor signs up from an invitation and says who referred them
  Given these "r_invites" rows:
  | inviter | email                | code   |
  | Bea     | zelda.p0@example.com | codeZ1 |
  When on page "signup?code=codeZ1"
  And input:
  | fullName        | email                | phone        | zip   | source  |
  | Zelda Phasezero | zelda.p0@example.com | 413-555-0199 | 01301 | a flyer |
  And click "btn-signup"
  Then on page "signup/check-email"
  And these "signups" rows:
  | fullName        | helper | flags     | source  |
  | Zelda Phasezero | Bea    | confirmed | a flyer |
  And these "r_invites" rows:
  | inviter | code   | invitee |
  | Bea     | codeZ1 | !0      |

Rule: A signed-in member can open an account for a new partner, joined to theirs

Scenario: A member opens a joint account for someone new
  Given signed in as "Dee"
  When on page "signup?joint=1"
  Then see "joint-notice"

  When input:
  | fullName        | email                | phone        | zip   |
  | Zelda Phasezero | zelda.p0@example.com | 413-555-0199 | 01301 |
  And click "btn-signup"
  Then on page "signup/check-email"
  And these "signups" rows:
  | fullName        | email                | phone        | stepsLeft                                                  |
  | Zelda Phasezero | zelda.p0@example.com | +14135550199 | agree verifyid contact preferences donate fund verifyemail |
  And these "users" rows:
  | uid | jid |
  | Dee | !0  |

Rule: An email already in use cannot open another account

Scenario: A visitor signs up with the email of an existing member
  When on page "signup"
  And input:
  | fullName  | email         | phone        | zip   |
  | Bea Again | b@example.com | 413-555-0198 | 01301 |
  And click "btn-signup"
  Then error "That email address is already in use. Sign in, or reset your password if you forgot it."
  And count "signups" is 0
