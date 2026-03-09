# Poorfolio — Android Design Kit (Material 3 + Product-Grade Prompt Pack)

Use this as the standard input brief for any AI-assisted UI redesign.

---

## 1) Design mandate (non-negotiable)

Design as a **senior Android product design lead** using:
- Android mobile design guidance
- Material 3 components/patterns
- Material design tokens (no random hardcoded styling)

Priority order:
1. Financial clarity/trust
2. Graph-first hierarchy
3. Android nativeness
4. Emotional feedback as secondary layer
5. Adaptive behavior (compact/medium/expanded)

---

## 2) Official source bundle to provide first

- Android mobile UI design hub
- Material 3 system docs
- Material components docs
- Material Theme Builder
- Material Symbols
- Android window size classes guidance

---

## 3) Quality constraints (hard rules)

- Adaptive by default (compact/medium/expanded)
- Edge-to-edge with inset-safe interactive zones
- Android-appropriate nav patterns:
  - compact: bottom nav (3–5 top-level destinations)
  - larger screens: rail/pane adaptation
- Accessibility floor:
  - minimum 48dp targets
  - high contrast (4.5:1 small text, 3:1 large text)
- Motion only when it clarifies hierarchy/state
- Tokenized styling (spacing/radius/color/typography tokens)

---

## 4) Product goals for Poorfolio

- Chart is the primary surface
- Remove “AI dashboard grid” smell
- One strong hero surface over many weak boxes
- Keep dark mode premium and legible
- Wojak remains **secondary** emotional state indicator
- Preserve numerical trust (value/PnL/date always primary)

---

## 5) Anti-goals

- No generic SaaS card grid
- No noisy neon gimmicks without hierarchy
- No iOS-clone patterns on Android
- No decorative motion without state meaning
- No top-heavy navigation on compact screens

---

## 6) Master prompt (paste to AI)

```text
Act as a senior Android product designer and design director.
You are designing the home screen for a crypto portfolio app on Android.
Your job is not to make a generic “modern dashboard.”
Your job is to create a native-feeling Android experience that is visually distinctive, emotionally engaging, and materially consistent.

Hard constraints:
- Use current Android mobile design guidance and Material 3 as the design system
- Design mobile-first for Android phones, but define adaptations for compact / medium / expanded window sizes
- Use edge-to-edge layout correctly
- Use Material 3 components, color roles, design tokens, and Material Symbols
- Use Android-native navigation patterns
- Respect accessibility: 48dp minimum touch targets, strong contrast, readable hierarchy
- Prioritize transitions and motion only when they clarify hierarchy or state

Product goals:
- The chart must be the hero
- Remove the “AI-generated dashboard” feeling
- Replace many weak cards with one cohesive hero surface
- Create a premium dark theme that still feels Android-native
- Keep financial trust and legibility
- Make the product feel crypto-native without becoming cheesy

Signature interaction:
- User scrubs across the chart
- Date, portfolio value, and PnL vs today update live
- A minimalist Wojak-style face changes expression based on PnL state
- Wojak is secondary emotional feedback, never the primary source of meaning

Visual direction:
- graph-first hierarchy
- low box count
- strong balance hierarchy
- tonal surfaces instead of random gradients
- expressive but restrained color
- clear containment and pane logic
- premium dark mode
- native Android feel
- emotionally responsive, not childish

Anti-goals:
- no generic SaaS dashboard grid
- no too-many-cards layout
- no fake futuristic crypto neon spam
- no excessive glassmorphism
- no tiny tap targets
- no top-heavy navigation
- no decorative motion without meaning
- no iOS-clone styling

Design requirements:
- Primary navigation should feel correct for Android compact screens
- Define how the layout changes for larger screens / foldables
- Use edge-to-edge safely with inset-aware tappable zones
- Keep primary actions one-hand reachable
- Use one dominant hero area, not many competing widgets
- Use typography, spacing, and color to create obvious visual hierarchy
- Use motion to reinforce chart scrubbing and state changes

Output in this exact order:
1. Product design concept in one paragraph
2. Screen architecture
3. Text wireframe
4. Visual style system
5. Component list
6. Navigation model
7. Adaptive behavior for compact / medium / expanded sizes
8. Motion and interaction states
9. Accessibility checklist
10. Self-critique of weak points
11. Improved revised version after critique

Be opinionated. Do not default to a generic dashboard.
Explain why each major design choice improves the product.
```

---

## 7) Critique prompt (always run second)

```text
Now critique your own design like a principal Android designer.
Be harsh.
Check for:
- generic dashboard smell
- too many boxes
- weak hierarchy
- poor Android nativeness
- misuse of Material 3
- poor compact-screen ergonomics
- insufficient adaptive behavior
- edge-to-edge mistakes
- motion without purpose
- accessibility risks
- overuse of gimmicks
- Wojak overpowering financial information

Then produce a revised version that is more distinctive, more Android-native,
and more emotionally compelling while remaining trustworthy.
```

---

## 8) Reference brief template (attach each run)

- Project: Android crypto portfolio app
- Audience: Retail crypto users with frequent check-ins
- Core emotion: Tension + satisfaction + clarity
- Primary JTBD: Understand status instantly, then inspect performance
- Signature mechanic: Chart scrub + reactive Wojak
- Must preserve: Trust, readability, Android nativeness, performance clarity
- Must avoid: Generic card-grid template, noisy crypto clichés
- Reference set attached:
  - wallet/balance examples
  - chart-first portfolio examples
  - dashboard examples
  - anti-reference examples

---

## 9) “Banger” definition for Android (team alignment)

A banger Android design is:
- native before flashy
- expressive before decorative
- cohesive before modular
- hierarchical before busy
- adaptive before fixed
- memorable before gimmicky

---

## 10) Poorfolio-specific implementation direction

- Keep chart dominant (hero ~60% visual weight)
- Keep value/PnL top-left hierarchy
- Keep Wojak lower-right or integrated as secondary reactive element
- Bottom nav 3–5 destinations on compact; rail on larger layouts
- Material 3 tonal surfaces + dynamic-color compatibility
- Inset-safe edge-to-edge controls
- Token-driven styling over ad-hoc colors/radii/spacing
