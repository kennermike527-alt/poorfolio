# 06 — Screen Contracts + QA Checklist

## Home (must-have contract)
Above fold must include:
1. top bar
2. total value
3. 24h change
4. compact range selector
5. performance chart
6. at least 2 holding rows

Must not include:
- mood/sentiment widgets
- diagnostics as large block
- glow/neon effects
- bar chart for performance

QA checklist:
- [ ] total value contrast passes in dark mode
- [ ] day delta visible without scrolling
- [ ] chart reads as performance trend, not volume bars
- [ ] holdings rows are tappable and consistent
- [ ] sync state appears only as subtle footnote/warning strip

## Add screen contract
- Search/select coin is first action.
- Submit button disabled until valid fields.
- Date validation explicit.

QA:
- [ ] invalid numbers blocked
- [ ] invalid date blocked
- [ ] add success updates Home totals

## Watch screen contract
- Primary purpose is scan speed.
- Rows consistent with Home style.

QA:
- [ ] feed-degraded state shows compact warning + retry
- [ ] no oversized decorative cards

## Alerts screen contract
- Rule creation + active rules + recent triggers in one flow.

QA:
- [ ] one-time alerts auto-disable on trigger
- [ ] repeat alerts respect cooldown
- [ ] trigger history capped and clearable

## Asset Detail contract
- Asset summary above transaction history.
- Edit/delete available per transaction.

QA:
- [ ] edits recalc portfolio instantly
- [ ] delete recalc works
- [ ] add position shortcut pre-fills asset

## Cross-screen quality gates
- [ ] one UI accent hue only
- [ ] green/red only for P/L direction
- [ ] no all-caps label overload
- [ ] no chunky tab chrome
- [ ] high-frequency actions reachable <=3 taps
