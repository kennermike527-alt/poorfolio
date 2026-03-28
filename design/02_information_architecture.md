# 02 — Information Architecture

## Primary nav (bottom tabs)
- Home
- Add
- Watch
- Alerts

## Home
Purpose: daily portfolio check.
Contains:
- top bar (portfolio switcher, search, add, overflow)
- summary block (total value, 24h delta, cost basis/all-time)
- compact range selector
- performance chart (line/area)
- top holdings preview (3–5)
- movers preview (3–5)
- tiny sync footnote
Must never include:
- heavy diagnostics panel
- gimmick widgets

## Add
Purpose: quickly add transaction for tracked assets.
Contains:
- search/select asset
- amount, buy price, date
- validation + submit

## Watch
Purpose: scan non-held assets quickly.
Contains:
- watchlist rows
- price + 24h move + detail shortcut
- retry state when feed degraded

## Alerts
Purpose: create/manage rules and view triggers.
Contains:
- rule builder
- active rules list
- recent trigger timeline

## Secondary / overlays
- Asset Detail (overlay)
  - per-asset summary
  - tx history
  - edit/delete transaction
  - add position / set alert shortcuts

## Action prioritization rules
- Primary action on Home: inspect holding/mover.
- Primary action on Add: save transaction.
- Primary action on Alerts: create/manage rules.
- Logout/settings are secondary and hidden under overflow.

## Buried vs always visible
Always visible on Home:
- total value
- 24h change
- holdings preview
- movers preview
- last update status

Never buried > 3 taps:
- add transaction
- set alert
- open asset detail
- view watchlist
