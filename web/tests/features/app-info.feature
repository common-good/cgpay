Feature: Store app dashboard data
  As a member using the store app
  I want the app to have my balance and recent transactions, and to undo and cancel from it
  So its dashboard works as the website's does, and offline too

Rule: The app gets the dashboard's data with every transaction of the past week, or the last 20 if there are more of those

Scenario: The store app gets the dashboard data of a busy week
  Given these "txs" rows:
  | uid1 | uid2 | amt | for1    | for2    | created  |
  | Bea  | Dee  | 99  | old     | old     | %now-8d  |
  | Bea  | Dee  | 1   | lunch1  | lunch1  | %now-1h  |
  | Bea  | Dee  | 2   | lunch2  | lunch2  | %now-2h  |
  | Bea  | Dee  | 3   | lunch3  | lunch3  | %now-3h  |
  | Bea  | Dee  | 4   | lunch4  | lunch4  | %now-4h  |
  | Bea  | Dee  | 5   | lunch5  | lunch5  | %now-5h  |
  | Bea  | Dee  | 6   | lunch6  | lunch6  | %now-6h  |
  | Bea  | Dee  | 7   | lunch7  | lunch7  | %now-7h  |
  | Bea  | Dee  | 8   | lunch8  | lunch8  | %now-8h  |
  | Bea  | Dee  | 9   | lunch9  | lunch9  | %now-9h  |
  | Bea  | Dee  | 10  | lunch10 | lunch10 | %now-10h |
  | Bea  | Dee  | 11  | lunch11 | lunch11 | %now-11h |
  | Bea  | Dee  | 12  | lunch12 | lunch12 | %now-12h |
  | Bea  | Dee  | 13  | lunch13 | lunch13 | %now-13h |
  | Bea  | Dee  | 14  | lunch14 | lunch14 | %now-14h |
  | Bea  | Dee  | 15  | lunch15 | lunch15 | %now-15h |
  | Bea  | Dee  | 16  | lunch16 | lunch16 | %now-16h |
  | Bea  | Dee  | 17  | lunch17 | lunch17 | %now-17h |
  | Bea  | Dee  | 18  | lunch18 | lunch18 | %now-18h |
  | Bea  | Dee  | 19  | lunch19 | lunch19 | %now-19h |
  | Bea  | Dee  | 20  | lunch20 | lunch20 | %now-20h |
  | Bea  | Dee  | 21  | lunch21 | lunch21 | %now-21h |
  And signed in as "Bea"
  And in the store app
  When post "app/info":
  | token  | actorId |
  | %token | K6VMDCB |
  Then reply row:
  | http | name    | txs.length | txs.0.description | txs.0.byMe | bank.bankId | summary.pendingTransferIn | menu.3   |
  | 200  | Bea Two | 21         | lunch1            | %true      | AAAAJV      | 0                         | Settings |

Scenario: The store app gets the dashboard data of a quiet week
  Given these "txs" rows:
  | uid1 | uid2 | amt | for1   | for2   | created  |
  | Dee  | Bea  | 30  | old    | old    | %now-30d |
  | Bea  | Dee  | 5   | coffee | coffee | %now-1d  |
  And signed in as "Bea"
  And in the store app
  When post "app/info":
  | token  | actorId |
  | %token | K6VMDCB |
  Then reply row:
  | http | txs.length | txs.1.description | txs.1.byMe |
  | 200  | 2          | old               | %false     |

Scenario: The store app's token must be good
  Given signed in as "Bea"
  And in the store app
  When post "app/info":
  | token   | actorId |
  | made-up | K6VMDCB |
  Then reply row:
  | http | error     |
  | 401  | bad-token |

Rule: The app undoes a transaction and cancels transfers through the same server rules as the website

Scenario: The store app undoes a payment made on the website
  Given these "txs" rows:
  | uid1 | uid2 | amt   | for1   | for2   | created |
  | Bea  | Dee  | 12.50 | coffee | coffee | %now-3n |
  And these "users" rows:
  | uid | balance |
  | Dee | 100     |
  And signed in as "Bea"
  And in the store app
  When post "app/info":
  | token  | actorId |
  | %token | K6VMDCB |
  Then reply row:
  | http | txs.0.description |
  | 200  | coffee            |

  Given var "xid" is reply "txs.0.xid"
  When post "app/undo":
  | token  | actorId | xid  |
  | %token | K6VMDCB | %xid |
  Then reply row:
  | http | ok    | outcome  |
  | 200  | %true | reversed |
  And these "txs" rows:
  | uid1 | uid2 | amt    |
  | Bea  | Dee  | -12.50 |

Scenario: The store app cancels the transfers from the bank
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Bea | 300     | USkk21187028101234567890 |
  And signed in as "Bea"
  And on page ""
  When click "btn-transfer"
  And click "dir-from"
  And input "amount": "100"
  And click "btn-transfer-go"
  Then text "msg": "Your request to transfer $100.00 from your bank is in. It may take up to 4 business days."

  Given in the store app
  When post "app/transfer-cancel":
  | token  | actorId | way |
  | %token | K6VMDCB | in  |
  Then reply row:
  | http | ok    | canceled |
  | 200  | %true | 1        |
  And count "txs2" is 0

Rule: A sponsored account's transfer to the bank from the store app carries a category, as on the website

Scenario: The store app gets a sponsored account's categories for a transfer
  Given signed in as "Flo"
  And in the store app
  When post "app/info":
  | token  | actorId  |
  | %token | L6VMDCG0 |
  Then reply row:
  | http | name    | bank.cats.length |
  | 200  | Gisette | 25               |

Scenario: The store app sends a sponsored account's transfer to the bank with a category
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Gis | 300     | USkk21187028101234567890 |
  And signed in as "Flo"
  And in the store app
  And var "at" is "%now"
  And var "proof" is the hash of "L6VMDCG0-50.00AAAAJV%at"
  When post "app/tx":
  | token  | actorId  | otherId | amount | description   | created | proof  | offline | pending | cat  |
  | %token | L6VMDCG0 | AAAAJV  | -50    | bank transfer | %at     | %proof | %false  | %false  | 9100 |
  Then reply row:
  | http | ok    |
  | 200  | %true |
  And these "txs2" rows:
  | payee | amount |
  | Gis   | -50    |

Scenario: The store app's transfer for a sponsored account waits for a category
  Given these "users" rows:
  | uid | balance | bankAccount              |
  | Gis | 300     | USkk21187028101234567890 |
  And signed in as "Flo"
  And in the store app
  And var "at" is "%now"
  And var "proof" is the hash of "L6VMDCG0-50.00AAAAJV%at"
  When post "app/tx":
  | token  | actorId  | otherId | amount | description   | created | proof  | offline | pending |
  | %token | L6VMDCG0 | AAAAJV  | -50    | bank transfer | %at     | %proof | %false  | %false  |
  Then reply row:
  | http | ok     | message            |
  | 200  | %false | Choose a category. |
  And count "txs2" is 0
