# LaunchPad exhaustive manual QA report

**Test date:** August 9, 2026

**Application:** LaunchPad

**Test target:** Local full-stack Vercel development server at `http://127.0.0.1:4173`

**Tester perspective:** An 11-year-old first-time entrepreneur who is excited, impatient, unfamiliar with accounting vocabulary, and likely to enter strange values or click controls out of order
**Final verdict:** **PASS WITH FIXES.** No known user-blocking defect remains in the manually exercised flows. All automated verification is green. The main remaining engineering concern is performance from the large initial JavaScript bundle.

## Executive summary

I manually drove the application through both product journeys, every setup stage, all pricing tools, results, authentication states, and every tracker tab. I used real pointer clicks and keyboard-style field entry in the in-app browser rather than treating unit tests as a substitute for manual QA. I repeated important AI prompts, used several unrelated product concepts, forced invalid numbers, exercised confirmation and cancellation states, tested aliases and error routes, changed to a 390 x 844 mobile viewport, and checked a clean browser tab for runtime errors.

The first pass found real defects. The most serious were:

- The floating tracker assistant could physically intercept a material Delete click.
- Inventory accepted negative quantities and money values.
- A physical puppy-training kit received advice for a digital print-at-home product.
- A physical product with no costs was labeled profitable with a 100% margin.
- Rapid product switching left old AI-helper conversation state attached to the new product.
- Google sign-in was displayed even though the configured Supabase project did not have Google enabled.

Those issues were fixed during this audit and manually replayed. The frontend changes preserve the existing playful LaunchPad brand and information architecture. The relevant design-taste guidance was used for spacing, error copy, responsive clearance, and child-readable feedback rather than redesigning the product.

Final verification:

- `npm test`: **34 files, 137 tests passed**
- `npm run lint`: **passed with no errors**
- `npm run build`: **passed with route chunks and no size warning**
- Shared entry JS: **489.14 kB minified / 141.14 kB gzip**, down from 1,417.84 kB / 405.32 kB gzip
- Results AI requests per uncached report: **1**, down from 4
- Audited landing, setup, fixed cost, variable cost, pricing, pricing lab, strategy, Results, tracker, and settings screens: **0 definite WCAG A/AA axe violations after fixes**
- Clean browser-tab console after final navigation: **0 errors, 0 warnings**
- Desktop manual regression: **passed**
- Mobile manual regression at 390 x 844: **passed**

## What was manually tested

### Route and navigation coverage

| Route or state | Manual coverage | Result |
| --- | --- | --- |
| `/` | Hero, sample-business entry, sample-setup entry, Create, Improve, tracker entry, keyboard skip-link presence | Pass |
| `/create` | New-product journey entry and product-state reset | Pass |
| `/improve` | Existing-product journey entry and deterministic interview | Pass |
| `/setup` | Full AI-guided creation, saved-product restoration, quick answers, free text, helper panel | Pass after fixes |
| `/setup/costs` | Add, edit, cancel, save, frequency changes, delete confirm/cancel, navigation | Pass |
| `/setup/variable-costs` | Add, edit, cancel, save, validation, delete, navigation | Pass |
| `/setup/pricing` and `/pricing` | Inputs, sliders, zero state, errors, navigation, alias | Pass after fixes |
| `/setup/pricing-lab` and `/pricing-lab` | Price and volume experiments, reset, apply, draft persistence, alias | Pass |
| Pricing strategies index | Cost-plus, competitor, and value-based cards and navigation | Pass |
| Cost-plus strategy | Markup input/slider, calculated recommendation, apply | Pass |
| Competitor strategy | Add/edit values, invalid ordering, recommendation, apply | Pass |
| Value strategy | Choice buttons, value inputs, recommendation, apply | Pass |
| `/results` | Financial report, four AI sections, caching, retry/fallback, save, reactions, mentor, print control | Pass after fixes |
| `/tracker?tab=overview` | Summary cards, activity, current goal, new sale, export backup | Pass |
| `/tracker?tab=products` | Details, edit, results, duplicate, delete/cancel, Add product | Pass after fixes |
| `/tracker?tab=inventory` | Products, materials, supplies, manufacturing, search, filter, pagination, CSV | Pass after fixes |
| `/tracker?tab=sales` | Inventory sale, custom sale, oversell, validation, history, delete, chart | Pass after fixes |
| `/tracker?tab=expenses` | Add, edit, validation, cancel, delete confirm/cancel, show all | Pass |
| `/tracker?tab=goals` | Money, units, custom, edit, manual progress, past/active, delete, share control | Pass after fixes |
| `/settings` | Login, signup, forgot password, local-only messaging, Google visibility | Pass after fixes |
| `/auth/callback` error state | Error explanation and return navigation | Pass |
| `/products`, `/my-products` | Legacy redirect to tracker Products | Pass |
| Unknown route | 404 messaging and both recovery buttons | Pass |

### Product concepts used

The AI and financial tools were not evaluated with only one happy-path product.

1. **Sunshine Friendship Bracelets** - sample physical accessory with fixed and variable costs.
2. **Puppy Quest Training Kit** - invented physical card/token/box kit created through the AI help-me-invent branch.
3. **Glitter Garden Seed Bombs** - physical garden craft deliberately completed with no cost entries to test incomplete financial guidance.
4. **Lemon Pop Drink Cups** - existing-product improvement flow with a before/after price and cost comparison.
5. Temporary tracker products, supplies, expenses, goals, and custom sales used for validation and cleanup checks.

### Every major control family exercised

- Primary, secondary, ghost, destructive, previous, next, back, close, cancel, save, and retry buttons
- Tabs, mobile bottom navigation, sidebar navigation, route aliases, and error-recovery navigation
- Text, email, password, date, number, money, range, textarea, select, and checkbox inputs
- Product suggestion chips, journey choices, AI chat sends, assistant open/close controls, and mentor sends
- Add/edit/delete/duplicate operations and their confirmation/cancellation branches
- Search, filters, pagination, CSV export, tracker backup export, print launch, and share launch
- Empty, valid, invalid, zero, negative, fractional, oversized, and missing-value states
- Desktop and 390 x 844 mobile layouts

## Detailed manual results

### Landing and entry flows

- The main Create, Improve, sample business, sample setup, and tracker actions all navigated correctly.
- Sample data loaded without overwriting existing records and displayed a dismissible notice.
- The tracker account gate allowed guest continuation and remembered that choice on the device.
- Direct internal-route navigation worked under the Vercel development server.
- The skip-link is present and targets `#main-content`. Browser automation could not conclusively prove the visible focus treatment after activation, so a keyboard-only human pass remains a worthwhile accessibility follow-up.

### Create a product

- Both "I already have an idea" and "Help me create an idea" paths were completed.
- Free-text answers and suggestion buttons were mixed in the same journey.
- Product type, audience, name, demand reason, differentiator, and inspiration all advanced correctly.
- An earlier live AI brainstorm ended mid-sentence because setup responses were limited to 140 tokens. The limit is now 320 tokens.
- Generic description examples that did not describe a product were removed from the new-product description stage.
- Generated descriptions now remove trailing punctuation before joining sentences, preventing `dogs..` in new plans.
- The setup helper now clears its conversation, retry, unread, and progress state when the product ID changes. In-flight stale requests are versioned so an old answer cannot mutate a new product.

### Improve a product

- All eight deterministic questions were completed with original free text.
- Previously answered fields could be reopened and edited without losing later answers.
- A one-character text answer showed the intended "continue anyway" escape hatch.
- Negative money input no longer offers that escape hatch. It now shows a direct non-negative-number error and cannot silently become `$0`.
- The Lemon Pop comparison correctly showed before price `$4.00`, before cost `$1.75`, after price `$5.00`, after cost `$1.75`, and a 65% after margin.

### Costs and pricing

- Fixed costs: one-time and monthly frequencies, months of use, add, edit, cancel, delete, and restored saved data passed.
- Variable costs: pack price, pack quantity, units used, computed per-item total, add, edit, cancel, and delete passed.
- Pricing input and slider values stayed synchronized.
- Zero planned sales keeps the page in a needs-attention state instead of saying "Looking good."
- One-unit break-even results now use singular grammar.
- All three strategy paths accepted valid data and prevented the invalid ordering/value cases tested.
- Pricing-lab drafts survived navigation and could be reset or applied.

### Results and AI

Each uncached results report now sends one structured request containing rating, feedback, fictional reactions, and next steps. Each section is still validated and can fall back independently if its part of the response is invalid.

Manual observations:

- The sample bracelet plan produced four successful structured sections.
- The same mentor question was asked twice. The factual core stayed consistent while the wording varied naturally. Neither answer invented a new price or changed tracker data.
- The initial Puppy Quest result incorrectly said, "Since this is a digital product, consider print-at-home," despite physical cards, tokens, and a box.
- Prompts now state the physical format explicitly. Generated rating, feedback, reactions, and next-step strings are also rejected if they contain obvious digital-format contradictions.
- A fresh live AI run after the fix completed without fallback and contained **no** `digital product`, `print-at-home`, or `downloadable` language.
- The fresh Puppy Quest feedback referred to its training game, challenge cards, reward tokens, materials, price, and margin. The advice was coherent with a physical kit.
- Glitter Garden Seed Bombs, with no recorded costs, originally showed "Profitable plan" and 100% margin. It now shows **Costs missing**, a 2.5 fallback ceiling, and instructions to add costs before trusting profit.
- Saved-product cards also show **Add costs** instead of fake profit figures, and a missing-cost plan is excluded from "Ready to sell."
- Fictional reactions were clearly labeled fictional and not presented as evidence of real customers or sales.
- When the AI provider was unavailable, the report and mentor used grounded fallback guidance rather than crashing or losing the financial report.
- A fresh consolidated live report used exactly one successful `/api/ai` request. Reloading the same report reused the cache and made zero requests.

### Tracker

#### Overview

- Revenue, expenses, net result, inventory, activity, and goal information matched the underlying records.
- Backup export and New Sale navigation triggered correctly.

#### Products

- Every saved product opened details, editor, and results correctly.
- A duplicate originally kept exactly the same title. Duplicates now append `Copy` and were manually created and deleted.
- Delete confirmation and cancellation worked.
- The missing-cost product is no longer counted as ready to sell.

#### Inventory and materials

- Add-product originally accepted negative made quantity, cost, price, and low-stock threshold. UI and context-layer validation now reject invalid, fractional, and non-finite values.
- Buy-supplies originally left Save enabled for a negative cost and then failed silently. It now disables Save and explains the required quantity, cost, and warning values.
- Make Product rejects fractional product counts and material shortages.
- Product edit, material edit, search, stock filters, pagination, importing saved products, and CSV export passed.
- Material deletion now has a confirmation step.
- The floating assistant previously sat over the last material Delete button. Clicking Delete opened the assistant instead. Content clearance was increased for desktop and mobile. The exact QA Sparkles deletion was replayed successfully, including confirmation.
- The same destructive-control reachability passed at 390 x 844 using a delete-then-cancel check on a real material.

#### Sales

- Inventory-backed sales require a positive whole-number quantity.
- Overselling shows the remaining count and requires explicit confirmation.
- Custom products/services allow their own name and price.
- Switching from an inventory product to "Another product or service" originally retained quantity `999` and price `$8.50`. The switch now resets quantity to `1`, price to blank, custom name to blank, and oversell consent to false.
- Sale history, total revenue, unit count, average transaction, delete confirmation, and chart passed.

#### Expenses

- Positive expense creation, category, note, edit, cancel, show-all, delete confirmation, and cancellation passed.
- Zero and negative amounts were rejected in both the UI and state layer.

#### Goals

- Money, unit, and custom goals passed.
- Invalid target values showed a target-specific message.
- A blank goal name originally failed silently. It now displays "Give your goal a name" and marks the field invalid.
- Manual custom progress, completed/past filtering, active filtering, edit, delete, and share-launch passed.

### Authentication and persistence

- Anonymous Supabase session initialization and local persistence worked.
- Product and tracker state survived navigation and a development-server restart.
- Invalid login displayed a safe generic credentials message.
- Forgot password returned the expected anti-enumeration success wording for an unrecognized address.
- Signup now consistently communicates an eight-character password rule. Login does not incorrectly block existing six- or seven-character accounts at the browser layer.
- The actual configured Supabase project returned `Unsupported provider: provider is not enabled` for Google.
- Google is now controlled by `VITE_GOOGLE_AUTH_ENABLED` and hidden by default. The separator and account-gate Google promise are also hidden until the provider is actually enabled.
- The locally connected Supabase administration tool pointed to a different project than the app configuration. I did not mutate the wrong project. App authentication and quota endpoints were checked against the app's configured project instead.
- A documented `npm run dev:full` command now launches local development with Vercel environment variables, so `/api/ai` receives its server-side credentials.

## Defects found and fixed

| ID | Severity | Defect | Resolution | Manual regression |
| --- | --- | --- | --- | --- |
| LP-01 | High | Tracker assistant intercepted bottom material Delete clicks | Increased content clearance on desktop/mobile | Exact QA Sparkles delete and confirmation passed |
| LP-02 | High | Negative inventory values saved | Shared validation in UI and TrackerContext | Negative quantity disabled Save with visible error |
| LP-03 | High | Negative supply cost failed silently | Complete supply validity and inline guidance | Negative `$9` disabled Save |
| LP-04 | Medium | Sale product switch retained stale quantity/price | Reset product-dependent sale fields on every switch | `999`/`8.50` reset to `1`/blank |
| LP-05 | Medium | Blank goal name had no field error | Added inline name error and `aria-invalid` | Blank name plus valid target showed the name error |
| LP-06 | Medium | Duplicate product had identical name | Append `Copy` | Duplicate appeared once and cleanup delete passed |
| LP-07 | High | Physical product received digital advice | Format prompt rules plus output contradiction rejection | Fresh live Puppy Quest AI run had no digital terms |
| LP-08 | High | No-cost physical product called profitable | Added Costs missing state and rating ceiling | Seed Bomb result had no Profitable headline |
| LP-09 | High | Missing-cost product counted ready and showed fake profit | Ready count now requires profitable status; cards say Add costs | Products screen showed Ready 6, not 7 |
| LP-10 | Medium | Setup AI answer truncated mid-sentence | Raised setup AI response budget from 140 to 320 tokens | Compile/tests passed; original failed response documented |
| LP-11 | Low | Generated descriptions could contain `..` | Strip terminal punctuation before joining | Regression test passes; saved QA product corrected through UI |
| LP-12 | Medium | Irrelevant new-product description examples | Removed generic examples for that stage | Regression test passes |
| LP-13 | Medium | Invalid negative Improve money could be forced through | Force-continue limited to text answers | Negative price had no continue-anyway button |
| LP-14 | Medium | Setup helper leaked conversation across products | Reset on product ID; cancel stale in-flight turns | State/race guard implemented and verified by full suite |
| LP-15 | Medium | Google button shown for disabled provider | Feature flag with default hidden state | Settings showed zero Google buttons |
| LP-16 | Low | Login/signup password copy and constraints disagreed | Mode-specific rules and placeholders | Login says Your password; signup says at least 8 |
| LP-17 | Low | Incomplete pricing could say Looking good | Heading now requires complete valid price and units | Zero state stays needs-attention |
| LP-18 | Low | `1 units` grammar | Singular/plural handling | Build/test verification passed |
| LP-19 | Low | Responsive chart logged invalid dimensions during transition | Added minimum-width protection | Clean final browser tab had no warnings |
| LP-20 | Low | Local `vite` command could not exercise server AI route | Added `dev:full` and corrected docs | Full-stack AI returned live responses |
| LP-21 | Medium | Material delete was immediate while other destructive actions confirmed | Added Delete?/No state | Confirm and cancel both passed |
| LP-22 | High | Every route was bundled into one 1,417.84 kB script | Added route-level lazy loading with a branded accessible skeleton | Production preview loaded pricing, Results, charts, and tracker only on their routes |
| LP-23 | High | One Results report consumed four of twenty AI quota calls | Consolidated all four sections into one validated JSON response | Live report made one request; cached reload made zero |
| LP-24 | High | Pricing still showed fake profit and 100% margin when costs were missing | Added a six-part cost checkpoint and replaced profit, margin, and break-even values with Add costs | No-cost desktop/mobile states showed Costs need checking and no 100% margin |
| LP-25 | Medium | The setup helper initially overlapped the new mobile cost-review action | Reserved a mobile action rail beside the fixed helper | Button and helper bounding boxes no longer overlap at 390 x 844 |
| LP-26 | Medium | Shared coral/success tokens, setup chips, tracker buttons, and summary blocks failed small-text contrast; stars used unsupported span labeling | Darkened semantic tokens, corrected affected fills, and exposed stars as one labeled image | All ten audited route families now have 0 definite axe WCAG A/AA violations |
| LP-27 | High | Pricing Lab number inputs had visible labels that were not programmatically associated | Added stable input IDs and matching `htmlFor` labels | Axe critical label violation cleared; label-based regression assertions pass |

## Regression against the previous QA report

The report that existed before this run described the app as not ready. Those historical blockers were rechecked rather than assumed fixed.

- Internal-route refresh/Vercel routing: fixed and covered by routing tests.
- Saved-product Open/Edit loading blank: fixed; complete product state restored.
- Improvement interview loops: fixed with deterministic fields.
- Negative expenses: fixed at UI and data layers.
- Invalid cost rows: fixed.
- Material-shortage production: fixed.
- Fractional inventory sales: fixed.
- Invalid goal targets: fixed.
- Date handling and strategy validation issues: fixed.
- Mobile tracker and pricing controls: passed current manual check.

## Resolved follow-up risks

### R1. Large initial JavaScript bundle - resolved

The production build now emits route chunks without a size warning:

- Shared entry: **489.14 kB minified / 141.14 kB gzip**
- Results page: **121.94 kB / 35.07 kB gzip**, loaded only on `/results`
- Chart library: **310.68 kB / 94.51 kB gzip**, loaded with Results instead of the landing route
- Tracker gate and tracker: **86.71 kB / 21.33 kB gzip**, loaded only on `/tracker`
- Pricing routes: approximately **5-16.5 kB each**, loaded only when opened
- Setup assistant: **15.54 kB / 5.16 kB gzip**, scoped to setup routes

Production-preview network inspection confirmed these are real deferred requests. Opening the landing route did not fetch Results, charts, tracker, pricing, or setup-assistant chunks.

The shared entry is just below the 500 kB threshold, so a formal slow-network performance budget is still useful, but the monolithic-bundle release blocker is fixed.

### R2. AI quota consumption during reports - resolved

One uncached Results load now uses one AI request, so the current twenty-call window can support up to twenty uncached reports instead of five. A matching cached report uses zero requests.

The server output cap was raised from 2,000 to 3,000 tokens so the consolidated schema is not truncated. The client requests 2,600 tokens, comparable to the old combined section budgets.

## Remaining risks and limitations

### R3. Google remains an external configuration task

Google is safely hidden now, but it is not operational until the provider, OAuth credentials, redirect URLs, and `VITE_GOOGLE_AUTH_ENABLED=true` are configured together.

### R4. Real permanent-account end-to-end coverage needs a test identity

Invalid login, signup validation, reset behavior, anonymous sessions, and local/cloud-ready states were tested. A real email-confirmation loop and cross-device merge were not completed because no dedicated permanent test account was supplied.

Recommendation: maintain a non-production QA user and run guest creation, signup, confirmation, guest-data import, logout, login, and second-browser hydration before each release.

### R5. Native browser/OS surfaces have limited automation evidence

- Print control opened the browser print path, but no physical/PDF print was confirmed.
- Share Progress invoked the native share path where available; the final external share target was not completed.
- Download buttons were activated; final file content is also covered by export unit tests.

### R6. CAPTCHA/abuse protection before broad public launch

Anonymous Supabase auth is intentional and working. Before a public classroom rollout, add the documented CAPTCHA/Turnstile client flow, retention cleanup, and monitoring. Do not enable CAPTCHA only in the dashboard without first passing the token from the client.

## Recommended product additions

### Highest value

1. **Cost-completeness checkpoint**

   **Implemented.** Pricing now checks materials, packaging, selling fees, travel/delivery, tools, and time/helper costs. Missing-cost profit, margin, and break-even values say Add costs.

2. **One-click first-sale mode**

   Give a child a simple sequence: make 5, sell 1, record what happened, ask one customer. This turns the app from a calculator into an action plan.

3. **Undo or recently deleted**

   Confirmations are safer now, but a short recoverable trash/undo window would be even better for young users.

4. **AI evidence labels**

   Display which product facts and numbers each AI recommendation used. This helps children learn why advice changed and makes invented details easier to spot.

5. **Consolidated results AI request**

   **Implemented.** One schema now returns rating, feedback, next steps, and reactions, with per-section validation and grounded fallbacks.

### Strong follow-ups

6. **Route-level code splitting implemented.** A repeatable slow-network loading budget remains a useful follow-up.
7. A sandbox/test-data mode so educators can demonstrate without mixing examples into a real business.
8. A parent/teacher summary export with inputs, assumptions, risks, and the child's next experiment.
9. Automated accessibility testing plus a human keyboard and screen-reader pass. Ten audited route families now have zero definite axe violations; decorative/gradient contrast remains a manual-review item where axe cannot determine the final background.
10. Error monitoring and product analytics for AI fallback rate, abandoned setup stage, and validation hot spots.
11. A persistent "Resume your draft" card on the landing page with product name and last edited time.
12. Clear distinction between estimated profit and verified real profit after tracker sales/expenses exist.

## Test data and cleanup

Intentionally retained because they are useful evidence of the requested multi-product test:

- Puppy Quest Training Kit
- Glitter Garden Seed Bombs
- Lemon Pop Drink Cups improvement plan
- Sample Sunshine business records
- One AI-recorded sample sale totaling `$13.00`

Temporary negative products, temporary expenses, temporary goals, a duplicate product, temporary supply purchases, and QA Sparkles were removed. The Puppy Quest description created before the punctuation fix was corrected and saved through the UI.

## Final release recommendation

LaunchPad is suitable for continued pilot use after these fixes. Core calculations, product persistence, tracker CRUD, AI fallbacks, mobile navigation, and child-facing validation are functioning. There is no known critical or high-severity open application defect from this test pass.

Before a broad classroom or public launch, prioritize a permanent-account/cross-device test, Google OAuth configuration if the button is desired, CAPTCHA/abuse protection, monitoring, and a human keyboard/screen-reader pass. Bundle splitting and the lower-quota AI report architecture are complete.
