# Deep Line: Working Rules

Deep Line is a mobile-first, offline PWA for Kegel 3-point targeting: it calculates feet, eyes, and focal point, including deep lines with off-lane focal points. The full spec is in `docs/spec.md`. Read it before any task.

## Process
- **Plan before you code.** At the start of each phase, write a short plan (files, functions, tests) and wait for my approval.
- **Build in the phases in spec §12, in order.** Stop at the end of each phase and summarize what changed, what's tested, and the open questions.
- Phase 1 (geometry) has to be approved before any UI code exists.

## Hard rules
1. **Don't invent bowling facts.** Spec §3 is the only source for what Kegel's method says. Label everything else in the UI as an app extension. If you need a fact or constant the spec doesn't give, stop and ask.
2. **Keep geometry pure.** `src/geometry/` imports nothing from UI, storage, or framework code. Every displayed number comes from it.
3. **Golden tests are fixed.** Never modify `src/geometry/__tests__/golden.test.ts` after Phase 1 is approved. If a golden test seems wrong, stop and tell me why. Don't change the code to fit the test, and don't change the test to fit the code.
4. **Never clamp coordinates** to boards 1–39. Points off the lane are valid and get a location label.
5. **Missing input means a named gap, not a guess.** If a measurement such as laydown offset or drift is missing, return a structured "missing: X" result.
6. **Validation never throws.** Every input returns either a result or a structured error, and never produces NaN or Infinity.
7. **Use glossary terms exactly** (spec §2). The exit point and the actual breakpoint are different things, everywhere. A target at the arrows and a visual target at another distance are different measurements.
8. **No network calls, analytics, or login.**

## Conventions
- TypeScript strict mode. Vitest plus fast-check.
- All math uses handed x (board 1 = the ball-side gutter). Convert to absolute x only in the render layer.
- Constants live in one config module (spec §4). No magic numbers anywhere else.
- Before you call a phase done, run `npm test` and `npm run build`.
