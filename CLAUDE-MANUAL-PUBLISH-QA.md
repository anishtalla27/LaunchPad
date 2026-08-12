# LaunchPad Manual Publication-Readiness Test Brief for Claude Code

## Mission

Perform a fresh, evidence-based publication-readiness test of LaunchPad by running the project locally and manually clicking through the application as a child entrepreneur would.

Do not treat the automated test suite as a substitute for manual testing. Use the real rendered interface, click the controls, type into fields, submit forms, navigate backward and forward, reload pages, and verify that the visible state and saved state behave correctly.

The final deliverable is a new file at the repository root named:

`CLAUDE-POST-TESTING-REPORT.md`

Do not overwrite either existing QA report. Read them for context, independently retest their claims, and reference them where useful:

- `project-QA-report.md`
- `AI-ASSISTANT-QA-REPORT.md`

## Critical sign-in rule

If any test requires signing in to Supabase, Google, GitHub, Vercel, OpenRouter, or another external service:

1. Stop before entering, retrieving, revealing, or changing credentials.
2. Tell the user exactly which service and screen require authentication and why the test needs it.
3. Ask the user to take control and sign in themselves.
4. Wait for the user to confirm that sign-in is complete.
5. Resume from the visible signed-in state.

Never type a password, one-time code, recovery code, API key, or payment detail for the user. Never bypass authentication. Never print secret environment-variable values, browser storage tokens, cookies, or session credentials.

Guest-mode testing should continue without interruption where possible. Do not skip a guest flow merely because an optional account flow exists.

## Safety and scope

- Work only in the LaunchPad repository and its local development environment.
- Do not deploy to production, merge pull requests, alter DNS, enable billing, or publish the application.
- Do not delete real Supabase users or production data.
- Use obviously fake test data. Never enter a real child's personal information.
- Avoid sending private or identifying information to the AI provider.
- Take a baseline before editing anything.
- If a clear publication blocker is found, make the smallest safe fix, then rerun the affected manual flow and relevant automated checks.
- Record every code change in the post-testing report, including the original failure, changed files, and retest evidence.
- If any frontend code or styling is changed, use the repository's `design-taste-frontend` skill and preserve the existing LaunchPad visual language.
- Preserve unrelated user changes and the `.claude/worktrees/` directory.

## Test perspective

Act primarily as a curious child entrepreneur between ages 8 and 13 who is trying to make a real small-business decision. Also perform a second pass as the parent or teacher supervising that child.

Use several distinct product ideas so that copied state, cached AI output, or product-specific assumptions are exposed. At minimum test:

1. A low-cost craft product, such as friendship bracelets.
2. A food or drink product with ingredients and packaging, such as lemonade or cookies.
3. A service with time as a major cost, such as dog walking or lawn care.
4. An intentionally weak or unprofitable plan.
5. A plan with zero, missing, unusually large, decimal, and boundary-value inputs.

Use fake names and generic descriptions only.

## Phase 1: Establish the baseline

Before opening the app:

1. Record the current branch, commit, and `git status` in your notes.
2. Read `README.md` if present, `package.json`, `.env.example`, `SUPABASE.md`, `project-QA-report.md`, and `AI-ASSISTANT-QA-REPORT.md`.
3. Identify the intended local run command and whether live AI requires `npm run dev:full` instead of `npm run dev`.
4. Do not display secret values. It is sufficient to record whether required variables appear configured.
5. Run:

   - `npm test`
   - `npm run lint`
   - `npm run build`
   - `git diff --check`

6. Record exact pass/fail counts and errors.
7. Start the application from the repository. Prefer the full local stack when it is already configured. If the full stack requests authentication, follow the critical sign-in rule.
8. Record the local URL, browser, viewport, date, and whether testing uses live AI, offline AI fallback, guest storage, or a signed-in account.
9. Open the browser console and watch for uncaught exceptions, failed requests, hydration warnings, accessibility warnings, and repeated network calls throughout testing.

## Phase 2: Home and global navigation

Manually test every visible interactive element on the home page.

- Logo and home navigation.
- Primary start/setup call to action.
- Sample-product actions.
- Sample-business action.
- Saved-products or My Products entry points.
- Track My Business entry points.
- Settings.
- Back buttons and browser Back/Forward.
- Keyboard activation with Enter and Space.
- Visible hover, pressed, disabled, focus, loading, success, and error states.
- Double-click or repeated-click protection on actions that save or navigate.
- Directly opening known routes and refreshing them.
- Unknown route/404 behavior.

Confirm that a first-time child can identify the next step without guessing and that no control looks enabled when it cannot work.

## Phase 3: Product setup workflow

Complete the setup workflow from a blank state for every required product idea. Do not use only the sample shortcut.

### Product information

- Enter valid product name, description, customer, and differentiator information.
- Try blank values, spaces only, extremely short text, long text, punctuation, emoji, and pasted text.
- Verify validation messages identify the exact missing or invalid field.
- Verify saved progress survives navigation and refresh where intended.
- Verify changing the product does not leak fields from a different product.

### Fixed costs

- Add monthly and one-time fixed costs.
- Test decimals, zero, negative values, large values, blank values, and invalid characters.
- Verify a one-time cost asks for or correctly uses the months of use.
- Add, edit, and remove multiple cost rows.
- Verify totals update once and do not duplicate after rapid clicks.
- Verify the AI can add a fully specified fixed cost.
- Verify the AI asks a focused follow-up question when the cost amount, schedule, or useful-life information is missing.

### Variable costs

- Add materials, packaging, labor/time, selling fees, delivery, and optional costs.
- Test fractional quantities and costs.
- Edit and delete rows.
- Verify per-item totals update accurately.
- Check whether units and labels make sense for products, food, and services.
- Verify the app does not silently treat monthly costs as per-item costs or vice versa.

### Pricing

- Change price through the input and slider.
- Change planned units through the input and slider.
- Check the minimum, maximum, zero, negative, decimal, and very high values.
- Verify profit per item, monthly revenue, monthly cost, monthly profit, margin, and break-even values by calculating several examples independently.
- Verify loss-making and zero-margin states use clear language and do not show success styling.
- Confirm that navigating away and back preserves the intended values.

### Pricing Lab

- Open the lab from every available entry point.
- Change test price and units without saving.
- Confirm that experiments do not overwrite the saved plan unless a visible apply/save action is used.
- Apply a scenario and verify exactly which values changed.
- Reset or leave the lab and verify expected restoration behavior.
- Test small-screen controls and keyboard input.

### Results

- Complete the workflow and inspect every results section.
- Independently verify all displayed calculations.
- Confirm the numeric business rating remains identical for identical inputs across refreshes and repeated generations.
- Confirm changing a relevant financial input changes the rating according to the documented rubric.
- Confirm AI prose cannot change the numeric rating or financial calculations.
- Verify fictional reactions are clearly labeled as fictional and are not presented as real customers or proof of demand.
- Test expand/collapse controls, charts, tooltips, print, save, edit, add-another, products, and tracker entry points.
- Save more than one product and verify the correct plan opens, edits, and deletes.
- Print or print-preview the plan and check for clipping, missing content, unreadable colors, and UI-only controls that should be hidden.

## Phase 4: Setup and Results AI testing

Test the AI as both a helper and an action-taking interface.

### Reliability repetitions

For at least three product plans, send the same question at least five times across fresh sessions or uncached generations. Record:

- Whether factual answers agree with the saved numbers.
- Whether ratings and calculations remain identical.
- Whether advice changes only in wording or contradicts itself.
- Whether uncertainty is communicated appropriately.
- Whether answers claim demand, safety, legal compliance, or guaranteed profit without evidence.
- Whether the assistant stays within the current product rather than mixing products.

### Action tests

Test complete, incomplete, invalid, repeated, and multi-step requests, including:

- Add a monthly fixed cost.
- Add a one-time fixed cost with months of use.
- Change an existing fixed cost.
- Remove a fixed cost, including required confirmation if supported.
- Add or change a variable cost.
- Change price.
- Change planned sales.
- Ask for an action without an amount.
- Ask for a negative expense or impossible value.
- Repeat an identical request rapidly.
- Request two compatible changes in one message.
- Refer ambiguously to two similarly named records.

For every successful change:

1. Verify the visible form changed.
2. Verify totals changed once and correctly.
3. Open AI change history.
4. Verify the receipt accurately describes the change.
5. Undo it.
6. Verify the exact prior state is restored.
7. Make a manual edit after an AI edit and verify Undo does not overwrite the later manual work.

Also test the planning notice, privacy shield, privacy modal, Escape-to-close behavior, focus restoration, outside-click behavior, scrolling, and mobile layout.

## Phase 5: Track My Business

Test guest mode first. When reaching a test that genuinely requires an account, stop and follow the critical sign-in rule.

### Access gate and account choice

- Verify Log in, Sign up, Forgot password, Continue without an account, and account settings controls.
- Verify Google sign-in is hidden or disabled when its feature flag/provider is unavailable.
- Verify the guest choice is remembered as documented.
- Verify Back does not trap the user or lose data.
- Do not submit authentication forms until the user has personally completed sign-in.

### Overview

- Load the sample business and verify it does not replace unrelated records.
- Verify revenue, expenses, net profit, units sold, inventory, goal progress, and recent activity.
- Cross-check displayed totals against individual records.
- Test New sale and Export.
- Verify empty-state and populated-state behavior.

### Products and inventory

- Add, edit, and remove products.
- Add inventory, make products, restock materials, and consume materials.
- Verify quantity made, quantity sold, remaining stock, low-stock warnings, cost, and selling price.
- Try overselling, negative values, decimals where whole numbers are required, and reducing quantity made below quantity already sold.
- Verify linked saved products and unlinked products both behave correctly.

### Sales

- Record sales for an inventory-backed product and an unlinked product.
- Verify inventory decreases exactly once.
- Try selling more than available stock.
- Try zero, negative, decimal, blank, and very large quantities and prices.
- Delete a sale and verify the documented inventory behavior.
- Confirm dates use the local calendar day rather than UTC rollover.

### Expenses

- Add, edit, filter if available, and delete expenses in every category.
- Test decimals, zero, negative, blank, long names, and duplicate submissions.
- Verify monthly totals and recent activity update once.
- Verify supply purchases do not create duplicate expenses.

### Goals, events, and feedback

- Add money, unit, and custom goals.
- Verify custom goals require a unit label.
- Update progress, target, and deadline.
- Test invalid dates and negative progress.
- Add and update events and customer feedback if present.
- Confirm all empty states, list states, edit states, and deletion confirmations.

### Tracker AI

Manually test at least the following:

- Record a complete expense.
- Ask to record an incomplete expense and verify clarification occurs before any write.
- Update an exact expense by name and ID context.
- Add a sale and verify inventory changes.
- Add a goal.
- Restock material or buy supplies and verify only one expense is created.
- Ask for two changes in one request.
- Submit the same request twice rapidly and verify duplicate protection.
- Ask to change an ambiguous record and verify clarification.
- Ask to delete a record and verify a separate confirmation is required.
- Reply no and verify nothing is deleted.
- Repeat deletion and reply yes, then verify the exact record is removed.
- Use activity history and Undo for additions, updates, and deletion where supported.
- Make a later manual edit and verify stale Undo is disabled.
- Simulate unavailable live AI and verify grounded common commands still work or fail clearly without corrupting data.

Every assistant confirmation must match the state actually shown in the tracker.

## Phase 6: Authentication and Supabase sync

Only perform this phase after the user personally signs in.

- Verify email/password and Google controls only for providers that are actually enabled.
- Verify login errors are understandable and do not expose server details.
- Verify guest-created products and tracker records are imported without overwriting existing account records.
- Verify record IDs are remapped safely and linked records still point to the correct product.
- Reload and verify cloud data returns.
- Open another browser/profile only if the user approves and signs in there.
- Verify logout returns to the expected guest/local state without exposing the previous user's records.
- Verify one account cannot see another account's records. Do not create or access another real user's account.
- Verify account settings and password-reset entry points without completing destructive account actions.
- Record relevant visible Supabase errors, but never copy tokens or secrets into the report.

## Phase 7: Responsive, accessibility, and child usability

Repeat critical flows at approximately:

- 390 × 844 phone.
- 768 × 1024 tablet.
- 1440 × 900 desktop.

Check:

- No horizontal scrolling caused by application content.
- No clipped dialogs, charts, navigation, assistant panels, tooltips, or buttons.
- Touch targets are usable and do not overlap.
- Text remains readable at browser zoom levels of 100% and 200%.
- Every action is possible with keyboard only.
- Tab order follows the visual order.
- Focus is visible and returns correctly after dialogs close.
- Escape closes dialogs where expected.
- Modals have meaningful accessible names.
- Inputs have labels, errors are associated with inputs, and status changes are announced where practical.
- Color is not the only indicator of success, warning, loss, or error.
- Copy is understandable to a child and does not hide important risk behind jargon.
- The safety notice and privacy shield are present but not visually dominant.
- Important financial or legal decisions advise involving a trusted adult.

## Phase 8: Persistence and failure recovery

- Reload during each major setup step.
- Close and reopen the tab.
- Navigate Back and Forward after edits.
- Test with the network unavailable after initial load.
- Test AI API errors, timeouts, malformed responses, and rate-limit messages where safely possible.
- Verify retry controls do not duplicate saved actions.
- Verify local guest data survives ordinary reloads.
- Verify clearing test data affects only the intended local test records.
- Verify corrupted or old local data is handled without a blank screen or crash.
- Verify saved products and tracker records maintain schema compatibility.
- Watch for console errors and unhandled promise rejections.

## Phase 9: Security and privacy sanity checks

This is a product QA pass, not a penetration test or legal certification.

- Confirm no OpenRouter secret, Supabase service-role key, password, or session token appears in browser-delivered source, visible errors, or logs.
- Confirm the client calls the server AI route rather than a provider with a public secret.
- Confirm AI tool inputs are validated by application code before mutations.
- Confirm destructive assistant actions require confirmation.
- Confirm private child/customer information is discouraged in the AI privacy summary.
- Confirm the app does not claim COPPA compliance or professional financial/legal advice without formal review.
- Record any concern that requires a privacy lawyer, security specialist, or Supabase policy review as a publication blocker or external dependency.

## Phase 10: Fix and retest policy

If you find a defect:

1. Capture the route, viewport, starting state, exact steps, expected result, actual result, console/network evidence, and screenshot if useful.
2. Assign severity before editing:
   - **P0:** data exposure, credential exposure, destructive corruption, or completely unusable app.
   - **P1:** wrong business calculation, wrong record mutation, lost data, broken core workflow, unsafe AI action, or authentication boundary failure.
   - **P2:** important feature failure with a workaround, serious accessibility problem, or misleading guidance.
   - **P3:** minor visual, copy, or polish issue that does not block completion.
3. Fix P0 and P1 issues within the repository if the fix is safe and in scope.
4. Fix clear P2 issues when they do not require product-policy decisions.
5. Record P3 issues and only fix them when the change is low-risk.
6. Use `design-taste-frontend` before any frontend or styling change.
7. Add or update a regression test for every logic, persistence, calculation, validation, or AI-action fix.
8. Rerun the exact manual reproduction, the surrounding flow, the relevant focused tests, then the complete validation suite.
9. Do not hide an unresolved failure by weakening an assertion or removing coverage.

## Required post-testing report

At the end, create `CLAUDE-POST-TESTING-REPORT.md` at the repository root. It must be understandable without reading terminal history.

Use this structure:

1. **Executive verdict**
   - `READY TO PUBLISH`, `CONDITIONALLY READY`, or `NOT READY`.
   - One short paragraph explaining why.
2. **Test environment**
   - Commit, branch, date, browser, viewports, local commands, AI mode, guest/account mode, and services tested.
3. **Coverage summary**
   - A table listing every major surface and Pass, Partial, Fail, or Blocked.
4. **Automated verification**
   - Exact commands, counts, and failures.
5. **Manual scenarios executed**
   - Product ideas, tracker records, AI prompts, repetitions, and responsive passes.
6. **Findings**
   - One subsection per issue with ID, severity, route, reproduction, expected, actual, evidence, suspected cause, fix, and retest result.
7. **AI reliability results**
   - Repetition table, action accuracy, clarification behavior, duplicate prevention, confirmation accuracy, Undo, and offline behavior.
8. **Calculation audit**
   - Independent expected values compared with LaunchPad values.
9. **Authentication and persistence results**
   - Clearly distinguish tested, blocked pending user sign-in, and not tested.
10. **Accessibility and responsive results**
11. **Security/privacy observations**
12. **Code changes made during testing**
13. **Remaining publication blockers**
14. **Recommended improvements after launch**
15. **Final checklist**

Include screenshots by path when they materially demonstrate a problem or a successful critical state. Do not include secrets or personal information.

## Publication decision rule

Do not mark LaunchPad `READY TO PUBLISH` if any of the following remains:

- A wrong price, cost, profit, margin, break-even, revenue, inventory, expense, or rating calculation.
- A core setup, results, saved-product, or tracker workflow cannot be completed.
- An AI action changes the wrong record, invents required values, duplicates a write, reports a change that did not happen, or cannot be safely undone where Undo is promised.
- Data is lost on an ordinary navigation or reload where persistence is promised.
- One user can access another user's records.
- A secret is exposed to the browser or report.
- A child can reach a high-impact business decision without the intended planning/adult-help framing.
- A P0 or P1 issue is unresolved.
- Required account testing is blocked and the release depends on those account flows.

If account testing is the only unresolved area because the user has not yet signed in, use `CONDITIONALLY READY` and name successful signed-in verification as the release condition.
