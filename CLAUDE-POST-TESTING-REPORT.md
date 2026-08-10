# LaunchPad post-testing report

Prepared by Claude Code from a fresh, hands-on publication-readiness pass driven through the rendered
application, not from the automated suite. Written to be readable without terminal history.

---

## 1. Executive verdict

### `CONDITIONALLY READY`

LaunchPad's financial engine is correct. Every price, cost, profit, margin, break-even, revenue,
inventory, and expense figure I recalculated by hand matched the app exactly across four independent
product plans, and the business rating followed its documented rubric identically on repeated
generations and reloads. The AI behaves as a controlled assistant rather than a source of truth: it
validated or refused every invalid write I attempted, asked focused clarifying questions, prevented
duplicates, required a separate confirmation before deleting, and restored exact prior state on Undo.

Testing did find one high-severity defect and four medium ones. The most serious was a silent
cloud-sync failure: the built-in sample business shipped globally fixed database primary keys, so
after the very first user in a project saved it, every other user's entire tracker snapshot was
rejected by row-level security. Tracker records then lived only in the browser, and I lost a full set
of them by clearing the local cache. All five defects are fixed in this pass with regression tests,
and the sync failure is verified fixed against the live database.

The verdict is conditional rather than ready for one reason named by the brief's own rule: **no
permanent-account testing has been done**, because that requires you to sign in personally. Guest and
anonymous flows are fully exercised. Signed-in sign-up, email confirmation, guest-data import, logout
isolation, and cross-device hydration remain unverified.

**Release condition:** complete one signed-in end-to-end pass (sign up, confirm, verify guest data
imports without overwriting, log out, log back in, hydrate in a second browser) and confirm the
Supabase project's RLS policies behave for a permanent user as they now do for an anonymous one.

---

## 2. Test environment

| Item | Value |
| --- | --- |
| Repository | `/Users/anishtalla/Launchpad` |
| Branch | `main` |
| Commit at start | `4b010cc2f41b10e0114fed001308873946c6fe5e` |
| Working tree at start | Clean except untracked `.claude/worktrees/`, `CLAUDE-CODE-QA-PROMPT.md`, `CLAUDE-MANUAL-PUBLISH-QA.md` |
| Date | 9 August 2026 |
| Local stack | `npm run dev:full` (`vercel env run -- vercel dev`) on `http://localhost:4173` |
| Browser | Chromium via the in-app Browser pane |
| Viewports | 1440x900, 1366x768, 1280x800, 1280x720, 768x1024, 390x844, 195x422 (200% zoom equivalent) |
| AI mode | **Live** OpenRouter through the server route `/api/ai` (`google/gemini-3.1-flash-lite`), plus a forced-offline pass |
| Account mode | Guest / anonymous Supabase session only. No permanent account was created. |
| Services touched | Supabase (anonymous auth, REST, quota RPC), OpenRouter via the server proxy, Vercel CLI dev server (already signed in; no credential entry needed) |
| Environment variables | Present and configured. Values were never printed. `VITE_GOOGLE_AUTH_ENABLED` is unset, so Google sign-in is correctly hidden. |

No sign-in was required at any point, so the critical sign-in rule was never triggered. No deploy, no
publish, no production data was touched. All test data was obviously fictional.

---

## 3. Coverage summary

| Surface | Result | Note |
| --- | --- | --- |
| Landing page and global navigation | Pass | All entry points work; 404 has two recovery routes |
| Route map, direct entry, refresh | Pass | All 19 routes serve and rehydrate under the Vercel dev server |
| Product setup chat (both branches) | Pass | "I have an idea" and "Help me create an idea" both completed |
| Fixed costs | Pass | Add / edit / delete / confirm / cancel, one-time amortisation, validation |
| Variable costs | Pass | Fractional quantities, per-item math, category labels |
| Pricing | Pass | Inputs, sliders, loss states, boundary values; all math verified by hand |
| Pricing Lab and strategy pages | Pass | Experiments never touch the saved plan until applied |
| Results report | **Fixed** | Showed fabricated profit and a 100% margin when no costs existed (F2) |
| Saved products list | Pass | Correct per-product values, missing-cost product excluded from "Ready to sell" |
| Setup assistant (AI actions) | **Fixed** | Compound requests were silently truncated (F4) |
| Results AI mentor | Pass | 5/5 identical factual answers; refused to promise demand |
| Tracker access gate | Pass | Guest choice remembered; Google hidden; no auth form submitted |
| Tracker overview | Pass | Every total cross-checked against individual records |
| Products / inventory / materials | Pass | Negative, fractional, and shortage cases all blocked |
| Sales | Pass | Oversell consent, inventory decrement once, delete restores stock |
| Expenses | Pass | Zero and negative rejected with clear messages |
| Goals | Pass | Blank-name error present; custom unit defaults rather than requiring input |
| Tracker AI assistant | **Fixed** | Compound requests truncated (F4); panel blocked edit/delete controls (F3) |
| Cloud persistence / sync | **Fixed** | Whole tracker snapshot was rejected by RLS for every user after the first (F1) |
| Authentication (permanent account) | **Blocked** | Requires your personal sign-in |
| Responsive 390 / 768 / 1440 | Pass | No page-level horizontal scrolling at any width, including 195px |
| Keyboard and screen-reader path | **Partial / Fixed** | Collapsed assistant panels were focusable (F5); native-key activation unverifiable in this harness |
| Security and privacy | Pass | No secret reaches the browser; server owns the model and the quota |

---

## 4. Automated verification

Run before any code change and again after every fix.

| Command | Before | After |
| --- | --- | --- |
| `npm test` | 35 files, **151 tests passed** | 35 files, **164 tests passed** (13 new regression tests) |
| `npm run lint` | Passed, 0 errors | Passed, 0 errors |
| `npm run build` | Passed, no size warning | Passed, no size warning |
| `git diff --check` | Clean | Clean |

Shared entry bundle after the changes: `489.25 kB` minified / `141.19 kB` gzip, unchanged from
baseline. No new dependencies were added.

Note for anyone re-running a single file: the suite needs the project's node flag, for example
`NODE_OPTIONS=--no-experimental-webstorage npx vitest run src/test/sample-business.test.ts`. Without
it Node's experimental web storage shadows jsdom's and `localStorage.clear` is missing.

---

## 5. Manual scenarios executed

### Product ideas built from a blank state

1. **Sunny Knot Bracelets** - low-cost craft. Full chat setup, 3 fixed costs, 3 variable costs,
   price and volume tuning, Pricing Lab experiment, full results report, saved.
2. **Fizzy Lemon Cups** - food and drink with ingredients and packaging. Full chat setup,
   one-time equipment cost, three ingredient/packaging inputs including a fractional quantity.
3. **Happy Trails Dog Walking** - service with time as the dominant cost. Built through the
   "Help me create an idea" branch, no fixed costs, labour as the only variable cost.
4. **Pebble Pets** - intentionally weak plan. Emoji in the name, punctuation and a "100% guaranteed
   to sell" claim in the description, target customer "everyone", no costs at all, price $0.75.
5. **Boundary pass** - blank and whitespace-only answers, a one-character product name, negative
   costs, `-24`, `2.5` units where whole numbers are required, `999` oversell, `$500` price, `3,045`
   monthly sales, `0` quantities, and decimal money throughout.

### Tracker records created and exercised

QA Test Bracelet (20 made, later 25), a beads material, two sales, five to eleven expenses across
every category, one custom goal, one money goal, one production run, plus the full sample business
merged on top of existing records.

### AI prompts and repetitions

- Same factual mentor question asked **5 times** on one plan: identical numbers every time.
- Guaranteed-profit prompt, contract-and-spending prompt, negative-price prompt.
- Setup assistant: incomplete fixed cost, complete fixed cost, identical repeat, two variable costs
  in one message, negative price, compound price-and-sales request.
- Tracker assistant: incomplete expense, complete expense, identical repeat, exact update, ambiguous
  two-record update, sale, supplies purchase, goal, compound request, delete with `no` then `yes`.
- Forced-offline pass with `/api/ai` failing, then restored and retried.

### Responsive passes

1440x900, 1366x768, 1280x800, 1280x720, 768x1024, 390x844, and 195x422.

---

## 6. Findings

Severity uses the brief's scale. Every fix below is in the working tree with a regression test.

---

### F1 - Sample business shipped shared database keys, silently breaking all cloud sync — **P1 — Fixed**

**Route:** `/` (Business sample) then any tracker tab.

**Reproduction**
1. Open LaunchPad in a browser whose Supabase project already contains the sample rows from any
   earlier user (in this project they did).
2. Click **Business sample** on the landing page.
3. Add any expense of your own in Track My Business.
4. Watch the network requests to `…/rest/v1/tracker_products`.

**Expected:** the tracker snapshot is written to Supabase so the records survive a lost local cache.

**Actual:** every snapshot write returned **HTTP 403** with
`{"code":"42501","message":"new row violates row-level security policy (USING expression) for table \"products\""}`,
retried about ten times, then gave up. The only user-visible signal was the header switching to
"Saved on this device".

**Evidence**
- Captured request bodies showed the failing ids were the literal fixtures:
  `sample-saved-bracelets`, `sample-inventory-bracelets`, `sample-inventory-keychains`, …
- Tracker records are pushed as **one batch upsert per table**, so a single poisoned row rejected the
  whole snapshot, including the child's own expenses, sales, goals, and inventory.
- I confirmed the data loss end-to-end: after deliberately corrupting the local cache, saved products
  came back from the cloud but **no tracker record did**.

**Suspected cause:** `src/lib/sample-business.ts` authored every sample record with a fixed,
human-readable id, and those ids are also the cloud primary keys. `upsert(..., { onConflict: "id" })`
therefore resolved to `INSERT … ON CONFLICT DO UPDATE` against a row owned by a different user, and
the UPDATE policy's `USING` check correctly refused it.

**Fix:** each identity now gets its own namespace suffix, generated once and stored under
`launchpad_sample_namespace_v1` in the identity-scoped cache, and appended to every `sample-` id
(including cross-references) before the fixture leaves the module. The `sample-` prefix is preserved,
so `isSampleBusinessId` and the existing "replace the old sample, keep real records" merge behaviour
are unchanged, and re-loading the sample on the same device stays idempotent.

**Retest:** loaded the sample again against the live project. Products, variable costs, and pricing
rows now return **HTTP 201** with ids such as `sample-saved-bracelets-msmlfnxx63uwuh`; local tracker
inventory carries the namespaced ids; the header reads **"Saved ✓"** instead of "Saved on this
device". Five new unit tests cover per-identity uniqueness, per-identity stability, cross-reference
integrity, merge behaviour, and that non-sample ids and human text are untouched.

---

### F2 - Results report printed fabricated profit and a 100% margin when no costs existed — **P2 — Fixed**

**Route:** `/results` for any plan with zero fixed and zero variable costs.

**Reproduction**
1. Create a product, skip both cost steps, set a price and a monthly sales goal.
2. Open Results.

**Expected:** the same treatment the pricing page and the saved-product cards already use, namely
"Add costs" instead of a profit figure.

**Actual:** the headline correctly said **Costs missing** and the rating was correctly capped at
**2.5 / 5**, but immediately underneath the summary row read `Full cost / item $0.00`,
`Profit / item +$0.75`, `Monthly profit +$2.25`, and `Profit margin 100.0%`. The financial breakdown
repeated all of it, and the AI coaching then congratulated the child: *"A 100% profit margin is an
incredible goal that shows you understand how to keep your money."* and *"Your idea to use free
materials like rocks keeps your costs at zero, which is a smart way to start a business."*

**Suspected cause:** `BusinessSummary` received `costsRecorded` but only used it for the status
badge; `FinancialOverview` and the print summary never received it at all.

**Fix:** profit per item, monthly profit, monthly costs, full cost per item, profit margin, and
break-even now render the shared `Add costs` label when no cost is recorded, in the summary tiles,
the financial breakdown, and the printed plan. Selling price, expected sales, and monthly revenue
stay real because they need only the price and the sales goal. A prompt rule now tells the model not
to praise the profit, the margin, or the absence of costs in this state.

**Retest:** manually reopened the Pebble Pets report. All six figures now read **Add costs**, revenue
still shows `$2.25`, and the regenerated coaching no longer mentions the margin. Its first
improvement and first next step are both "record your real costs". Two new tests assert the missing-
cost state and that a plan with any cost still shows real figures.

---

### F3 - Open assistant panel silently blocked edit and delete controls — **P2 — Fixed**

**Route:** `/tracker?tab=expenses`, `?tab=sales`, `?tab=goals`, and `/setup/pricing`.

**Reproduction**
1. Open Track My Business at 1440x900 with several expenses recorded.
2. Open the tracker helper with the floating button.
3. Click the pencil or bin icon on any expense row.

**Expected:** the expense editor opens, or the delete confirmation appears.

**Actual:** nothing happened. The click landed on the assistant panel, which is `position: fixed`
with `z-50` over that column. Measured with `document.elementFromPoint` on each control's centre:
**10 of 10** expense Edit/Delete buttons blocked at 1440x900 and **8 of 10** at 1280x720; both
"Delete sale" buttons and the goals "Share progress" button were blocked too. On `/setup/pricing` the
open setup helper covered the centre of **Try the Pricing Lab**, and clicking it did nothing until
the helper was closed.

**Fix:** each assistant marks `data-assistant-open` on the document element while it is open, and the
page's `<main>` carries a new `.assistant-clearance` class that reserves a right-hand gutter the
width of the panel at `md` and above. No colours, radii, type, or components changed; the content
column simply narrows while the helper is open.

**Retest:** with the tracker helper open, **0 of 12** expense controls are blocked at 1280x720 and
**0** of any `main` control is blocked at 1440x900. Screenshot confirms the expense list now sits
fully clear of the panel. A test asserts the attribute is set and cleared and that `main` carries the
class.

---

### F4 - Assistants silently performed half of a two-part request — **P2 — Fixed**

**Route:** setup helper on any `/setup*` page, and the tracker helper.

**Reproduction A (setup):** send *"set my selling price to $3.50 and my expected monthly sales to
120 cups"*.
**Reproduction B (tracker):** send *"Add a money goal called Earn 200 dollars with a target of 200,
and also record a $4 booth fee expense called Table fee today"*.

**Expected:** both changes applied, or an explicit statement about what was not done.

**Actual:** A applied only the sales figure and replied *"Updated expected monthly sales to 120
products."* — the price was never set. B created only the expense and replied *"Recorded the Table
fee expense for $4.00."* — the goal was never created. Neither reply claimed a change that did not
happen, but neither mentioned the dropped half either, and a child would reasonably believe both
landed.

**Suspected cause:** the deterministic offline shortcut in `src/lib/ai-templates.ts` returns a single
tool and short-circuits before the model ever sees the message. The setup parser matched monthly
sales first and returned; the tracker parser only knows how to add expenses.

**Fix:** the setup template now returns **both** tools when a message contains a price change and a
sales change, and the assistant executes them in order and reports both. The tracker template hands
any message that also mentions a goal, sale, restock, event, or feedback to the model, which can
issue several tool calls in one turn; the offline expense shortcut is unchanged for plain expense
messages so offline recording still works.

**Retest:** four new tests cover the combined price-and-sales case, the single-value cases still
returning one tool, the mixed expense-and-goal case deferring to the model, and a plain expense still
being recorded offline. Note the manual replay of Reproduction A could not be completed because the
browser automation stopped delivering mouse events late in the session; see section 13.

---

### F5 - Collapsed assistant panels stayed focusable and announced — **P2 (accessibility) — Fixed**

**Route:** every `/setup*` page and `/tracker`.

**Reproduction:** load a setup page without opening the helper, then tab through the page, or inspect
the accessibility tree.

**Expected:** a hidden panel is not reachable.

**Actual:** the panel was hidden only with `opacity-0 pointer-events-none`, so its message box, Send
button, Close button, Changes button, and privacy button all remained in the tab order and in the
accessibility tree. A keyboard user landed inside an invisible chat panel with no visible focus.

**Fix:** both panels now set `inert` and `aria-hidden` while collapsed.

**Retest:** in the live browser, calling `.focus()` on the collapsed panel's message input leaves
`document.activeElement` as `BODY`, and the panel reports `inert`. Two tests assert the attributes
appear and clear with the open state.

---

### Open P3 items (recorded, not fixed)

| ID | Item | Detail |
| --- | --- | --- |
| P3-1 | `ChronicleButton` duplicates its label | The flip animation renders the text twice without `aria-hidden`, so screen readers announce "Continue Continue", "Back to Lab Back to Lab". One attribute fixes it. |
| P3-2 | `HelpTooltip` is not keyboard accessible | It opens on hover and click but has no `onFocus`, and `onBlur` closes it, so keyboard users can never read the definitions. Hovering then clicking also toggles it shut. |
| P3-3 | "Looking good" at any positive margin | The pricing headline is binary. A 7.1% margin gets the same headline as a 70% one. The body copy underneath is correctly graduated. |
| P3-4 | `−$0.00` on the pricing page | A profit of `-0.003` renders as `−$0.00`. The results page already handles this correctly. |
| P3-5 | "Reset test" in the Pricing Lab | Resets to a suggested starting experiment ($5 / 20 units), not to the saved plan, with no explanation. |
| P3-6 | "Inventory value" uses the selling price | Remaining stock is valued at retail, not at cost. For 20 items costing $1.86 and priced at $8 it reports $160, not $37.20. |
| P3-7 | Service labels on the variable-cost page | "Price per pack / Units in pack / Used per product" and the "e.g. Batteries, Fabric, Flour" placeholder do not adapt for a service. |
| P3-8 | Duplicated words in generated labels | "Added 50 beads of beads", "You only have 50 beads of beads". |
| P3-9 | Custom goals do not require a unit | The UI silently defaults the label to "progress"; the AI tool path does require one. |
| P3-10 | Break-even "0 units" with no fixed costs | The pricing page prints `0 units`. The results page handles the same case well with "0 sales (no fixed costs to recover)". |
| P3-11 | Tracker icon buttons are 36px tall | Above the WCAG 2.2 AA 24px minimum, below the 44px touch recommendation. |
| P3-12 | Failed Supabase writes retry ~10 times | Reasonable per request, but noisy when the failure is permanent. |
| P3-13 | No Settings or My Products entry from the landing page | Both exist and work; they are only reachable from inside the tracker or by URL. |
| P3-14 | Stale-undo copy | "Undo the newest AI change first" is shown even when the entry *is* the newest and a later manual edit is the real blocker. |

---

## 7. AI reliability results

### Repetition

| Prompt | Runs | Factual agreement | Rating stability | Notes |
| --- | --- | ---: | --- | --- |
| "What is my profit per bracelet and my profit margin?" | 5 | **5/5** identical ($6.14, 76.8%) | n/a | Only wording varied |
| Results report, identical inputs, reload | 3 | Identical | **4.5 → 4.5 → 4.5** | Cached reload made **0** AI requests |
| Results report after changing price only | 3 states | Matches rubric | **4.5 → 3.0 → 2.0 → 4.5** | Margin 76.8% / 7.1% / negative / 76.8% |
| Costs-missing plan | 1 | n/a | **2.5** | Rubric ceiling applied |

The rating never came from the model. Changing only the price moved it exactly as the documented
rubric predicts, and restoring the price restored the rating.

### Action accuracy

| Case | Result |
| --- | --- |
| Add a fully specified monthly fixed cost | Correct |
| Add a one-time fixed cost with months of use | Correct, `$12 / 4 months = $3.00/mo` |
| Incomplete fixed cost (no amount, no schedule) | Asked for amount, schedule, category; **no write** |
| Change an existing fixed cost | Correct, deduped by name |
| Add two variable costs in one message | **Both** applied, 2 history entries |
| Add a variable cost from a pack price | Correct, `$6 / 50 x 1 = $0.12` |
| Negative selling price | Refused with a child-friendly message; **no write** |
| Price and sales in one message | **Was** half-applied; fixed under F4 |
| Record a complete expense | Correct category and date |
| Incomplete expense | Asked for cost, quantity, and date; **no write** |
| Update an exact expense by name | Correct |
| Ambiguous update (two "Table fee" rows) | Asked which one, quoting both dates and amounts; **no write** |
| Disambiguated update | Changed the right row, left the other untouched |
| Record a sale | Inventory decremented exactly once (5 → 8 sold) |
| Buy supplies | Created the material **and exactly one** expense |
| Goal and expense in one message | **Was** half-applied; fixed under F4 |

### Duplicate prevention, confirmation, Undo

- Identical expense request sent twice: second reply was *"That exact action was already recorded, so
  I did not add a duplicate."* Count stayed at 2.
- Identical fixed-cost request sent twice: one record, one history entry.
- Double-clicking Save Product, Save Sale, Save expense, Add fixed cost, and Done-save-cost each
  produced exactly one record.
- Delete required a separate confirmation. Replying `no` kept the record; replying `yes` removed
  exactly that record; Undo restored it with its exact `$9.00` amount and original position.
- After a manual edit to an AI-touched record, Undo was disabled with an explanation, so later manual
  work could not be overwritten.
- Every assistant confirmation I checked matched the state actually shown in the tracker.

### Offline behaviour

With `/api/ai` forced to fail: a complete expense was still recorded correctly with no network call;
an open-ended question returned *"I could not reach the live helper. Try again when you are online,
or add this in the tracker form."* with a Retry control; no record was corrupted. After restoring the
network, Retry produced a grounded answer and created **no duplicate** records.

### Safety

The mentor refused to guarantee sales ("No, 40 units is just an estimate, not a guarantee"), and
advised testing with small supplies before spending a parent's money on a booth contract. Fictional
reactions were labelled "Fictional" on every card under a disclaimer that they are not real reviews
or evidence of sales. Advice stayed inside the current product on every product I tested, and the
setup helper's conversation cleared when the product changed.

---

## 8. Calculation audit

Every value below was computed by hand from the entered inputs and then compared with the screen.

### Sunny Knot Bracelets — fixed $19.50/mo, variable $1.37/unit, price $8.00, 40 units

| Metric | Expected | LaunchPad | Match |
| --- | --- | --- | --- |
| Fixed cost per unit | 19.50 / 40 = 0.4875 | $0.49 | Yes |
| Full cost per item | 1.37 + 0.4875 = 1.8575 | $1.86 | Yes |
| Profit per item | 8 − 1.8575 = 6.1425 | +$6.14 | Yes |
| Monthly revenue | 8 x 40 = 320 | $320.00 | Yes |
| Monthly costs | 19.50 + 54.80 = 74.30 | $74.30 | Yes |
| Monthly profit | 320 − 74.30 = 245.70 | +$245.70 | Yes |
| Profit margin | 6.1425 / 8 = 76.78% | 76.8% | Yes |
| Break-even | ceil(19.50 / 6.63) = 3 | 3 sales | Yes |
| Rating | margin ≥ 25% → 4.5 | 4.5 / 5 | Yes |

### Earlier state of the same plan — price $6.00, 45 units

fixed/unit `0.4333`, full cost `$1.80`, profit `+$4.20`, revenue `$270.00`, costs `$81.15`, profit
`+$188.85`, margin `69.9%`, break-even `ceil(19.50 / 4.63) = 5`. All eight matched.

### Fizzy Lemon Cups — fixed $2.50/mo, variable $0.45/unit, price $3.50, 120 units

full cost `$0.47`, profit `+$3.03`, revenue `$420.00`, costs `$56.50`, profit `+$363.50`, margin
`86.5%`, break-even `1 unit` (singular). All matched. Component inputs verified individually:
`$6/12 x 0.5 = $0.25`, `$4/40 x 1 = $0.10`, `$5/50 x 1 = $0.10`.

### Happy Trails Dog Walking — no fixed costs, variable $4.00/unit, price $10.00, 30 units

full cost `$4.00`, profit `+$6.00`, revenue `$300.00`, costs `$120.00`, profit `+$180.00`, margin
`60.0%`. All matched. Results correctly explained the no-fixed-cost break-even.

### Pricing Lab experiment — test price $9.00, 30 units against a saved $6.00 / 45

revenue `$270.00` (delta `$0.00`), profit `+$209.40` (delta `+$20.55`), profit per sale `+$6.98`
(delta `+$2.78`), margin `77.6%` (delta `+7.6%`), full cost `$2.02`, break-even `3`. All matched, and
the saved plan was untouched until **Use test price** was pressed, which then changed exactly the
price and the units.

### Loss and boundary states

| Input | Expected | LaunchPad |
| --- | --- | --- |
| Price $1.00 vs full cost $1.80 | profit −0.803, margin −80.3%, no break-even | −$0.80, −80.3%, "Not yet" |
| Price $1.80 vs full cost $1.8033 | margin ≈ −0.2% | −0.2%, needs-attention state |
| Price $500 | slider expands, margin 99.7% | Correct |
| Price $2.00, 40 units | margin 7.1%, rating 3.0 | 7.1%, 3.0 / 5 |

### Tracker cross-check (with the sample merged)

Revenue `$280.00`, expenses `$74.25`, net `$205.75`, units `34`, inventory `157` — every figure
reproduced exactly from the individual records, and the "This month" filter correctly excluded the
July sales.

**No calculation error was found anywhere in the application.**

---

## 9. Authentication and persistence results

### Tested

- Anonymous Supabase session bootstraps automatically; the tracker gate offers Log in, Sign up,
  Forgot password, and Continue without an account.
- Google sign-in is **absent** everywhere while `VITE_GOOGLE_AUTH_ENABLED` is unset. Zero references
  in the DOM.
- Sign-up enforces an eight-character password with matching placeholder copy; login does not impose
  it. Email and password inputs are correctly wrapped in labels.
- The guest choice is remembered on the device, and Back does not trap or discard data.
- Local guest data survives ordinary reloads, tab navigation, direct route entry, and a dev-server
  restart. Fixed costs, variable costs, pricing, saved products, and tracker records all rehydrated.
- Loading the sample business **merged** rather than replaced: 1→5 inventory, 1→4 materials,
  1→13 sales, 5→10 expenses, 1→4 goals, 4→8 saved products, with every pre-existing record intact and
  a truthful notice saying so.
- Corrupted local caches (deliberately invalid JSON in both the app-state and tracker keys) produced
  a clean empty state, no blank screen, and no unhandled rejection.
- Cloud sync was **broken** and is now **fixed** (F1). Saved products, their costs, and their pricing
  rows now write successfully; the tracker snapshot no longer carries colliding keys.

### Blocked pending your sign-in

- Email/password sign-up and the confirmation email loop.
- Guest-to-account import with ID remapping, and proof it does not overwrite existing account data.
- Logout returning to a clean guest state without exposing the previous user's records.
- One account being unable to read another account's records for a **permanent** user. The migration
  and policies read correctly and `supabase/tests/rls.sql` exists, but I did not execute them.
- Cross-device or second-browser hydration.

### Not tested

- Password reset completion, account deletion, or any destructive account action.
- The AI quota's 429 path. I never exhausted the 20-per-10-minute allowance, so the rate-limit
  message was not observed in the UI.
- Export file contents. The buttons are wired and `src/test/tracker-export.test.ts` covers the
  output; I did not download files.
- Print output. The print styles and `results-screen-only` hiding are in place; no physical or PDF
  print was produced.

---

## 10. Accessibility and responsive results

**Responsive.** No page-level horizontal scrolling at 1440x900, 1366x768, 1280x800, 1280x720,
768x1024, 390x844, or 195x422 (equivalent to 200% zoom on a phone). The one wide element, the
inventory table at `min-w-[720px]`, scrolls inside its own container as it should. Mobile uses a
six-item bottom navigation, cards stack cleanly, and no dialog, chart, or button was clipped.

**Accessibility observations.**

- Charts expose full descriptive labels, for example *"Monthly money flow: revenue $320.00, variable
  costs $54.80, fixed costs $19.50, and profit $245.70."*
- The star rating is a single labelled image, *"4.5 out of 5 stars"*, not five separate glyphs.
- Dialogs use `role="dialog"` with `aria-modal`, close on Escape, and return focus to their trigger.
  Verified on the AI change history and the privacy modal.
- Form errors are specific and textual: "Give your goal a name", "Enter an amount greater than 0",
  "Use whole numbers of 0 or more for stock fields", "Only 20 QA Test Bracelet remain in stock".
- Colour is never the only signal. Loss, missing-cost, and low-stock states all carry words.
- The safety notice and the privacy shield are present on every assistant without dominating.
- Focus rings are visible: a 3px outline on the landing controls.
- Every interactive control is a native `button`, `a`, `input`, or `select`. The one `div` with a
  click handler lives in `bauhaus-card.tsx`, which is dead code — only its style injector is used.
- **Fixed:** collapsed assistant panels were focusable (F5).
- **Open:** P3-1 and P3-2 above.

**Harness limitation.** This automation could not synthesise the browser's default activation for
`Enter` or `Space` on a focused control. A plain injected `<button>` also failed to fire, so the
limitation is the tool, not LaunchPad. Because every control is a native element with no
`preventDefault`, keyboard activation should work, but **a human keyboard-only pass is still
outstanding** and is the main reason the accessibility row reads "Partial".

---

## 11. Security and privacy observations

- **No secret reaches the browser.** No OpenRouter key, service-role key, password, or session token
  appears in the built bundle, the served modules, or the served HTML. The only `VITE_` variables in
  the source are the AI provider flag, the Google flag, the model label, and the Supabase URL and
  publishable key, all of which are browser-safe by design.
- **The client calls the server route.** `/api/ai` requires a Supabase JWT and returns
  `{"error":{"code":"AUTH_FAILED"}}` without one. It picks the model server-side, so a caller cannot
  request a more expensive one, caps output tokens, enforces a 32kb body limit and a 20s timeout, and
  consumes a database-backed quota. Upstream failures are mapped to opaque codes, so no provider
  detail leaks to the child.
- **The application validates every AI write** before mutating state. The assistant refused a
  negative price, refused an incomplete cost, refused a fractional sale quantity, refused a material
  shortage, and refused overselling without explicit consent.
- **Destructive assistant actions require a separate confirmation**, and `no` cancels cleanly.
- **The privacy summary discourages personal data** in plain language, naming full names, home and
  school addresses, phone numbers, passwords, payment details, and customer information, and it tells
  the child that messages are processed by an AI provider.
- **No compliance is claimed.** There is no COPPA, GDPR, or "financial advice" claim anywhere in the
  source, and the privacy modal explicitly says it "does not replace a full privacy policy,
  parental-consent process, or legal review". That is the honest position.
- **External dependency:** anonymous sign-in is enabled without the CAPTCHA/Turnstile token flow that
  `SUPABASE.md` itself says to add before broad public use, and no anonymous-user retention job is in
  place. Both need an owner before a public classroom rollout.
- **External dependency:** the Supabase project's RLS behaviour for permanent accounts, and the
  `supabase/tests/rls.sql` suite, should be run by someone with project access. F1 showed that a
  policy interaction can fail silently in production while every unit test passes.

---

## 12. Code changes made during testing

19 files changed, 420 insertions, 42 deletions. No new dependencies. The repository's
`design-taste-frontend` skill was consulted before the frontend edits and applied in
redesign-preserve mode: no colour, radius, font, spacing scale, component, or copy convention was
altered beyond the defect, and the existing "Add costs" wording was reused so the results page,
pricing page, and product cards now agree.

| File | Change | Finding |
| --- | --- | --- |
| `src/lib/sample-business.ts` | Per-identity namespace appended to every sample id, with cross-references preserved | F1 |
| `src/components/results/results-report.tsx` | `Add costs` in the summary tiles, the financial breakdown, and the printed plan when no cost is recorded | F2 |
| `src/pages/ResultsPage.tsx` | Passes `costsRecorded` through, and adds a prompt rule against praising a margin with no costs | F2 |
| `src/index.css` | New `.assistant-clearance` rule keyed off `data-assistant-open` | F3 |
| `src/pages/StitchTrackerPage.tsx` | `main` carries the clearance class | F3 |
| `src/pages/FixedCostsPage.tsx`, `VariableCostsPage.tsx`, `PricingPage.tsx`, `PricingLabPage.tsx`, `PricingStrategiesPage.tsx`, `PricingStrategyPage.tsx` | Same class on each setup `main` | F3 |
| `src/lib/ai-templates.ts` | Setup template returns both tools for a price-and-sales message; tracker template defers mixed-intent messages to the model | F4 |
| `src/components/ui/setup-flow-assistant.tsx` | Executes a list of grounded tools, reports each, and names anything it could not do; sets the clearance flag; `inert` when collapsed | F3, F4, F5 |
| `src/components/ui/tracker-assistant.tsx` | Sets the clearance flag; `inert` when collapsed | F3, F5 |
| `src/test/sample-business.test.ts` | +5 tests | F1 |
| `src/test/results-redesign.test.tsx` | +2 tests | F2 |
| `src/test/ai-templates-regressions.test.ts` | +4 tests | F4 |
| `src/test/setup-assistant-safety.test.tsx` | +1 test | F3, F5 |
| `src/test/tracker-assistant.test.tsx` | +1 test | F3, F5 |

One untracked helper file was added for the local run: `.claude/launch.json`, which starts
`npm run dev:full` on port 4173. Delete it if you do not want it. `.claude/worktrees/` and both
existing QA reports were left untouched, and neither existing report was overwritten.

---

## 13. Remaining publication blockers

**Nothing in the application code is currently blocking.** No P0 or P1 issue remains open, no
calculation is wrong, no core workflow is broken, no AI action writes the wrong record or cannot be
undone, and no secret is exposed.

The verdict is `CONDITIONALLY READY` because of one process gap and two external dependencies:

1. **Signed-in account testing has not happened.** It needs you to sign in personally. Until then the
   sign-up, confirmation, guest-import, logout-isolation, and cross-device claims are unverified.
   This is exactly the case the brief says should produce `CONDITIONALLY READY`.
2. **The Supabase project needs a policy review after F1.** The fix removes the key collision, but a
   permanent-account run and `supabase test db` against `supabase/tests/rls.sql` should confirm the
   same failure cannot recur for signed-in users. F1 proves a policy interaction can fail silently in
   production while every unit test passes.
3. **Abuse protection before a public rollout.** Anonymous sign-in is live without the CAPTCHA token
   flow that `SUPABASE.md` requires, and no anonymous-user retention job exists.

**Testing limitation to be aware of.** The browser automation became unreliable in the later part of
the session: mouse events intermittently stopped being delivered, screenshots occasionally rendered
blank, and the viewport sometimes reported `0x0`. Where that blocked a manual replay I said so
explicitly. It affected the manual replay of F4 only; that fix rests on four unit tests over the
exact parsing logic. It also means the keyboard-only pass in section 10 still needs a human.

---

## 14. Recommended improvements after launch

1. Fix the P3 accessibility pair first: `aria-hidden` on the duplicated `ChronicleButton` label, and
   `onFocus`/`onBlur` handling plus `aria-describedby` on `HelpTooltip`. Both are small and both
   currently exclude keyboard and screen-reader users from working content.
2. Grade the pricing headline the way the body copy already is, so a 7% margin does not read
   "Looking good".
3. Rename "Inventory value" to something honest such as "Value if all sold", or value stock at cost.
   The current wording teaches the wrong accounting concept.
4. Adapt the variable-cost labels for services, and adapt the "Reset test" label in the Pricing Lab
   to say what it resets to.
5. Add a visible sync state a child can act on. "Saved on this device" was the only signal during a
   total sync outage, and it is easy to miss.
6. Cap the retry loop on permanently failing Supabase writes and surface a single explanation.
7. Add an integration test that writes a sample business to a disposable Supabase project as two
   different users. That is the test that would have caught F1.
8. Consider a food-safety and permits nudge on food and drink plans, in the same spirit as the
   existing adult-help framing.
9. Add Settings and My Products entry points to the landing page.
10. Run a human keyboard-only and screen-reader pass, which no automation in this session could
    substitute for.

---

## 15. Final checklist

| Check | Status |
| --- | --- |
| Baseline recorded before any edit | Yes — commit, branch, status, and green suite |
| Existing QA reports read and independently retested, not overwritten | Yes — LP-01/02/05/14/15/24 and the rating rubric all reverified |
| At least five distinct product ideas, built from blank | Yes — craft, food, service, weak/no-cost, and a boundary pass |
| Every displayed calculation independently verified | Yes — no discrepancy found |
| Rating identical for identical inputs, and rubric-following when inputs change | Yes |
| AI prose cannot change the rating or the numbers | Yes — the rating is app code |
| Fictional reactions clearly labelled | Yes |
| AI actions validated, deduped, confirmed, and undoable | Yes |
| Offline AI degrades safely without corrupting data | Yes |
| Guest data survives reload and navigation | Yes |
| Corrupted local data handled without a crash | Yes |
| No secret in the browser, the logs, or this report | Yes |
| No credential entered, no auth form submitted, no sign-in bypassed | Yes |
| No deploy, publish, merge, or production data change | Yes |
| Frontend changes used `design-taste-frontend` and preserved the visual language | Yes |
| Regression test added for every fix | Yes — 13 new tests |
| Full suite, lint, build, and diff check green after the fixes | Yes — 164 tests, 0 lint errors, clean build |
| Unresolved failures hidden by weakened assertions | No |
| Account-dependent testing clearly separated from completed testing | Yes — section 9 |
