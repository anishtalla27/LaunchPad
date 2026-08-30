# Editions and branches

LaunchPad ships as **two editions of one codebase**. They are the same product
with the same features and the same code — the only intended difference is which
logo they carry.

| | Little CEOs edition | Public edition |
| --- | --- | --- |
| Branch | `codex/launchpad-release` | `codex/launchpad-public` |
| Brand | Little CEOs Foundation | Standalone LaunchPad |
| Logo asset | `logo.png` (raster, repo root) | `public/brand/launchpad-logo.svg` + `launchpad-mark.svg` |
| How it renders | `import logo from "../../logo.png"` | `import { BrandLogo } from "@/components/ui/brand-logo"` |
| Extra brand files | `stand.png`, `stand2.png`, `stand.backup.png` | `src/components/ui/brand-logo.tsx` |

## The rule

**Every functional change must land on both branches. No branding may cross
between them.**

A feature, bug fix, test, refactor, doc update, dependency bump, or config change
belongs on both. If you only push it to one, the editions silently drift and the
next person has to work out which branch is correct.

The reverse is equally important: never carry `logo.png` (or the `stand*.png`
files) onto the public branch, and never carry `BrandLogo` / `public/brand/*` onto
the Little CEOs branch. That is the one thing the two editions are allowed to
disagree about.

## Files that are allowed to differ

Only these carry branding. Treat every other file as "must be identical".

```
logo.png                              stand.png  stand2.png  stand.backup.png
public/brand/launchpad-logo.svg       public/brand/launchpad-mark.svg
public/favicon.svg                    index.html          (icon + OG tags)
src/components/ui/brand-logo.tsx
DESIGN.md                             ("Brand identity" section only)
```

Plus the ~12 files that import the logo. These differ **only** on their import
line and the logo element itself; the rest of each file must stay in sync:

```
src/components/TrackerAccessGate.tsx        src/pages/AuthCallbackPage.tsx
src/components/results/results-report.tsx   src/pages/LegalPage.tsx
src/components/ui/background-paths.tsx      src/pages/NotFoundPage.tsx
src/components/ui/hero-1.tsx                src/pages/PricingStrategiesPage.tsx
src/components/ui/hero-1-demo.tsx           src/pages/PricingStrategyPage.tsx
src/components/ui/setup-workspace-shell.tsx src/pages/SettingsPage.tsx
                                            src/pages/SetupPage.tsx
```

## Porting a change

Cherry-pick, so the branding stays put:

```bash
git checkout codex/launchpad-public
git cherry-pick <sha-from-release>
```

If the commit touches one of the logo-importing files above, the cherry-pick will
conflict on the import line. Keep the **target branch's** logo import and take
your own changes for everything else.

Check the two editions differ only by branding:

```bash
git diff --stat origin/codex/launchpad-release origin/codex/launchpad-public
```

Anything in that output that is not on the allowed-to-differ list is drift, and
should be ported.

## Known drift (2026-08-29)

The public branch is currently **ahead** on work that never reached the Little
CEOs branch. This is not branding and should be ported back:

- `src/components/ui/setup-assistant-trigger.tsx` — exists only on public
- `src/components/ui/setup-flow-assistant.tsx` — ~53 lines
- `src/components/ui/tracker-assistant.tsx` — ~56 lines
- `src/index.css` — ~31 lines
- `src/pages/StitchTrackerPage.tsx`, `src/components/ui/account-deletion-dialog.tsx`,
  `src/components/ui/delete-confirm-dialog.tsx`
- Extra tests in `src/test/pricing-redesign.test.tsx`,
  `src/test/setup-assistant-safety.test.tsx`, `src/test/tracker-events-form.test.tsx`

The deterministic AI evaluation work (`src/lib/business-evaluation.ts` and the
results pipeline) is on **both** branches and is in sync.
