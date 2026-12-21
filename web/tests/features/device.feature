Feature: This device
  As a member
  I choose settings for the phone or browser I am using, not for my account
  So a shared or trusted device works the way I want there, without changing anything elsewhere

Rule: The profile menu opens This device

Scenario: A member opens This device from the profile menu
  Given signed in as "Bea"
  And on page ""
  When click "btn-acct-menu"
  Then link "menu-device" goes to "device"

Rule: Trusting this device is kept by the member site, for this browser and this member

Scenario: A member trusts this device, then stops trusting it
  Given signed in as "Bea"
  And on page "device"
  When click "set-trust"
  Then count "device_trust" is 1

  When reload
  Then checked "set-trust"

  When click "set-trust"
  Then count "device_trust" is 0

  When reload
  Then unchecked "set-trust"

Rule: A lock asks for the password before changing account or this device's settings, and before it is turned off

Scenario: A member locks this device's settings
  Given signed in as "Bea"
  And on page "device"
  When click "set-lockSettings"
  And reload
  Then see "pass-gate"
  And see not "set-trust"

  When input "input-pass": "wrong"
  And click "btn-unlock"
  Then see "pass-error"

  When input "input-pass": "k"
  And click "btn-unlock"
  Then see "set-trust"
  And checked "set-lockSettings"

Scenario: Turning a lock off asks for the password
  Given signed in as "Bea"
  And on page "device"
  When click "set-lockAccount"
  And click "set-lockAccount"
  Then see "pass-gate"

  When input "input-pass": "k"
  And click "btn-unlock"
  Then unchecked "set-lockAccount"

Scenario: A member locks changing account on this device
  Given signed in as "Bea"
  And on page "device"
  When click "set-lockAccount"
  And on page "change-account"
  Then see "pass-gate"
  And see not "acct-NEWZPC"

  When input "input-pass": "k"
  And click "btn-unlock"
  Then see "acct-NEWZPC"

Scenario: A member with only their own account has no lock on changing account
  Given signed in as "Dee"
  When on page "device"
  Then see "set-lockSettings"
  And see not "set-lockAccount"
