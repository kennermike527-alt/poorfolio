# 04 — Component Spec

## 1) Top Bar
- Props: portfolioLabel, onPortfolioPress, onSearchPress, onAddPress, onOverflowPress
- Height: 56
- Priority: utility only
- Rule: no loud destructive actions in-line

## 2) Summary Block
- Fields: totalValue, dayDeltaAbs, dayDeltaPct, costBasis, allTimeAbs
- Typographic hierarchy: totalValue > dayDelta > meta
- Numbers must use tabular style

## 3) Range Selector
- Options: 1D, 7D, 30D, ALL
- Compact segmented style
- No thick outlines or high-contrast pills

## 4) Performance Chart
- Scrubbable line + subtle area fill
- Show active point + minimal axis labels
- No bar visualization on Home

## 5) Holding Row (preview)
- Left: symbol + name
- Right: value + 24h + allocation
- Entire row tappable to detail

## 6) Watch Row
- Left: symbol + name
- Right: price + 24h
- Detail tap target

## 7) Inline Warning Strip
- Triggered by feed/sync degradation
- One line max on Home
- Warn without blocking interaction

## 8) Bottom Nav
- Equal-width tabs
- Active via subtle tonal fill + text color shift
- No bordered chunky tab blocks

## 9) Asset Detail Summary Card
- Fields: held amount, value, avg buy, P/L, 24h
- Actions: Add Position / Set Alert

## 10) Transaction Row
- Fields: amount, buy date, buy price, current impact
- Actions: edit/delete
- Destructive action visually demoted

## 11) Alert Rule Row
- Fields: symbol, condition, target, mode, status
- Actions: pause/resume/delete

## 12) Input Field
- Dense, readable, dark surface
- Consistent radius and border
- Inline validation messaging

## Component anti-patterns
- No sentiment avatars in financial summary
- No decorative ring/progress-only blocks without actionable context
- No multi-layer card stacks for one data point
