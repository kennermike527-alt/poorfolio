# Motion Experiment Plan (2-week)

## Goal
Validate that purposeful motion improves completion, perceived quality, and engagement without hurting accessibility or performance.

## Scope (initial journey)
- Journey: Portfolio management (open app -> refresh -> add position -> check watchlist/share)
- Motion variants in scope:
  1. Press/tap microfeedback + light haptic
  2. Tab/content transition smoothing
  3. Pull-to-refresh feedback + loading skeletons

## Hypotheses
- **H1:** Motion feedback reduces uncertainty -> higher task completion, fewer repeated taps.
- **H2:** Better loading UX (skeleton + pull-to-refresh confirmation) reduces perceived waiting friction.
- **H3:** Optional celebratory effects at key success moments increase delight/short-term return rate (with strict throttling).

## Metrics
### Primary
- Add-position completion rate
- Time-to-complete core journey
- Repeat-tap rate on primary controls

### Guardrails
- Crash-free sessions
- Render/commit spikes (RN DevTools Profiler)
- Frame smoothness/jank
- Battery/CPU regression (Android Studio/Xcode profiling passes)

### Accessibility pass/fail
- Reduced motion preference correctly disables non-essential motion
- No flash/strobe behavior
- Motion never carries critical meaning alone

## Rollout plan
1. Internal QA only
2. 5% audience (if feature flag infra available)
3. Evaluate 3-7 days
4. Roll to 50%, then 100% if guardrails hold

## Mermaid flowchart

```mermaid
flowchart TD
  A[Select one core journey] --> B[Pick 3 microinteractions]
  B --> C[Define tokens + reduced-motion behavior]
  C --> D[Implement baseline + variant]
  D --> E[Instrument completion/time/jank]
  E --> F[QA: a11y + perf]
  F --> G{Pass guardrails?}
  G -- No --> H[Tune or rollback]
  H --> F
  G -- Yes --> I[Ship to 5%]
  I --> J[Evaluate 3-7 days]
  J --> K{Win?}
  K -- Yes --> L[Roll 50% then 100%]
  K -- No --> M[Iterate hypothesis or disable]
```

## Tooling checklist by platform
- **Web:** Chrome DevTools Performance + Lighthouse animation checks
- **React:** React Profiler for render/commit cost
- **React Native:** RN DevTools Profiler (render timing)
- **Android:** Android Studio Profiler / traces
- **iOS:** Xcode Instruments (hitches/responsiveness)
- **Flutter:** Flutter DevTools frame timeline

## Success criteria (example)
- Primary metric improves (e.g., +X% completion or -Y% time)
- No meaningful regression in guardrails
- Accessibility checks remain green
