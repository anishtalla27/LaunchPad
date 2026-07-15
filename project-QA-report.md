LaunchPad QA Report

Tested the live LaunchPad app through both product workflows using original manual inputs. I did not use Sample, Demo, Skip, example-answer, or shortcut controls.

Overall verdict

Not ready for broad classroom use. Core calculations are accurate, but routing, saved-product editing, tracker validation, accessibility, and the existing-product AI interview require significant fixes.

Critical

C1. Refreshing any internal page produces a Vercel 404 and can lose an unfinished plan

Flow: Setup and business tracker.

Steps: Manually create NovaKnots, enter fixed costs, then refresh /setup/costs. Separately refresh /tracker?tab=overview.

Expected: The current screen reloads with saved progress.

Actual: Both routes display 404: NOT_FOUND. Returning to the homepage did not expose or recover the unfinished NovaKnots draft, despite previously showing “Progress saved on this device.”

Impact: A child can lose a long AI interview and all entered costs by refreshing, reopening a bookmark, or returning through browser history.

Fix: Configure Vercel SPA fallback routing so every application path serves index.html. Persist drafts under stable IDs and show a “Resume your unfinished product” option on the homepage.

C2. “Open / Edit” does not load the saved product

Flow: My Products.

Steps: Save NovaKnots, open My Products, select NovaKnots, then click Open / Edit.

Expected: NovaKnots opens with its product information, costs, price, and sales estimate populated.

Actual: LaunchPad opens a completely blank new-product AI interview at /setup.

Impact: Saved plans are effectively not editable. A child may assume their product was erased or accidentally create a second plan.

Fix: Load the selected saved-product ID into editing state before navigating. Add an automated save, reopen, edit, save, and reopen regression test.

High priority

H1. Improvement interview repeatedly loops on customer questions

Flow: Improve a current product.

Steps: Enter PocketPlan Cards, a full product description, audience, buyers, and current users.

Expected: The interview recognizes each complete answer and moves to the product problem and desired outcome.

Actual: It asked five variations of “Who are your customers?” It only advanced after I manually typed the exact chip wording Students and teachers. It also repeated the product-quality challenge. The interview required 11 answers before reaching costs.

Impact: Children may think they answered incorrectly, become frustrated, or never complete the improvement flow.

Fix: Use deterministic required fields and have AI extract structured values once. Display an editable summary and a clear fallback such as “That answers this question, continue.”

H2. Negative expenses are accepted and reduce “Total Spent”

Flow: Tracker → Expenses.

Steps: Add an expense named “Negative test expense” for -$5.

Expected: Save is disabled with an explanation that expenses must be greater than zero.

Actual: Save remained enabled. The expense was recorded as $-5.00, reducing Total Spent from $34.25 to $29.25.

Impact: Revenue, expenses, net profit, goals, and insights become financially incorrect.

Fix: Reject nonfinite and <= 0 expense amounts in both UI validation and the state update function.

H3. Invalid cost rows can be finalized

Flow: Fixed Costs and Variable Costs.

Steps: Enter a named fixed cost with cost 0 and months 0, or a variable input with pack price, pack units, and usage all 0. Click Done.

Expected: Done remains disabled until every required numeric value is valid.

Actual: Done was enabled. The app created finalized rows showing zero values and an undefined monthly or per-product cost. Next remained disabled, leaving the child in a confusing dead end.

Impact: Invalid data appears saved even though the workflow cannot progress.

Fix: Make row-level validity the single source of truth for Done and Next. Keep invalid rows in edit mode and focus the first invalid field.

H4. Number fields and linked sliders disagree

Flow: Pricing and Pricing Lab.

Reproductions:

Enter 47 monthly sales, slider displays 46.

Pricing Lab opens with 47 in the field and 51 in its slider.

Enter 52, slider remains 51.

Improvement pricing shows 20 while its slider shows 21.

Cost-plus accepts 125.5% while its slider shows 125.

Expected: Both controls always represent the same value.

Actual: Slider step sequences start at 1 and cannot represent many values accepted by the number field.

Impact: Children cannot tell which value calculations use. This directly undermines trust in the pricing lesson.

Fix: Store one numeric value and derive both controls from it. Align minimums and steps, or round the typed value visibly before committing it.

H5. Products can be manufactured using more material than exists

Flow: Tracker → Inventory → Make Product.

Steps: Buy 25 pieces of Glow cord, then make five products while specifying 30 pieces used.

Expected: Block production or require an explicit override explaining the five-piece shortage.

Actual: Add Made Products stayed enabled. Five products were added and material inventory was silently clamped to zero.

Impact: Inventory no longer reflects what could physically have been made.

Fix: Validate usage against available inventory and block the transaction unless stock is increased.

H6. Fractional quantities can be sold for countable products

Flow: Tracker → Sales.

Steps: Select NovaKnots, enter quantity 1.5, and save.

Expected: Countable product quantity must be a positive integer.

Actual: The sale saved successfully. Units Sold became 1.5 and inventory became 15.5.

Impact: Inventory, best-seller insights, and unit goals show nonsensical fractional bracelets.

Fix: Enforce integer quantities for inventory-backed products. Permit decimals only for explicitly configured weight, time, or service units.

H7. A valid event could not be saved

Flow: Tracker → Events → New Event.

Steps: Enter “Moonlight Makers Market,” July 20, 2026, a location, $12.50 booth fee, and a goal.

Expected: Add Event becomes enabled.

Actual: The date visibly contained 2026-07-20, but Add Event remained disabled. The event could not be completed.

Impact: The Events feature is blocked for this valid input path.

Fix: Verify the date field updates React state correctly across keyboard entry and the date picker. Show the specific field preventing submission.

H8. Improvement results do not provide a before-and-after comparison

Flow: Improve a current product → Improvement Plan.

Steps: Complete the PocketPlan Cards improvement workflow.

Expected: Compare current price, costs, profit, materials, and problem against the proposed version.

Actual: The interview never requested the old price or old costs separately. Results were essentially another new-product report.

Impact: The app cannot demonstrate whether the proposed improvement actually improves the existing business.

Fix: Capture “current” and “proposed” states separately and show a delta table for cost, price, profit, margin, and expected benefit.

H9. Major accessibility gaps in forms and destructive controls

Flow: Costs, pricing, tracker forms, charts, sales, expenses, and feedback.

Actual:

Many spinbuttons and comboboxes have no semantic label.

Tracker delete buttons are completely unnamed.

Charts expose generic application roles with limited context.

Decorative “Background Paths” images are announced twice.

Multiple visible and helper-chat buttons share “Send message.”

Impact: Screen-reader users cannot reliably identify inputs or destructive actions.

Fix: Use <label for>, distinct accessible names, named delete controls such as “Delete Neighborhood fair table,” aria-hidden on decorative art, and accessible chart summaries.

Medium priority

M1. AI interactions are consistently slow without meaningful progress

Every AI response took about six seconds. The improvement result took more than ten seconds. The helper also opened with a disabled input for roughly six seconds.

Fix: Stream responses, show progress stages, or provide an immediate deterministic next question while AI enrichment runs separately.

M2. AI advice contradicts data already entered

PocketPlan Cards included a “Metal locking ring” variable cost and explicitly described a locking ring in the redesign. Results still recommended adding a ring or clip. The helper recognized it only after being directly challenged.

Fix: Ground result generation in a compact structured summary of product inputs and require the model to check proposed advice against existing materials.

M3. Hypothetical reviews describe unverified outcomes as completed facts

Several reviews stated that the redesign had already lasted a month without peeling, even though this was only the testing goal.

Fix: Phrase these as expectations, such as “I would hope it lasts,” or clearly label them as scenario simulations rather than implied evidence.

M4. Market pricing accepts contradictory competitor ordering

Entering Low $15, Average $10, and High $5 produced “Budget $15” and “Premium $5” without warning.

Fix: Enforce low <= average <= high, or automatically reorder values after confirmation.

M5. “Use This Price” is ambiguous in value-based pricing

A range of $4.42–$8.02 was shown, but the singular button silently applied $4.42.

Fix: Let users select low, middle, or high, or rename the button to “Use $4.42.”

M6. Custom goals cannot receive a target

Selecting Custom removes the target field. After saving, the goal says “Set your target and start tracking,” but no control exists to do so.

Fix: Add target, unit name, current progress, and update controls for custom goals.

M7. Negative goal targets are treated as valid

With a goal name and target -100, Save Goal remained enabled.

Fix: Require targets greater than zero and reject invalid values in the data layer.

M8. Tracker dates use UTC instead of the user’s local date

At approximately 11 PM Eastern on July 14, new sales, expenses, and feedback defaulted to July 15.

Impact: Late-evening activity is recorded on the wrong day.

Fix: Generate defaults from the browser’s local calendar date, not toISOString().

M9. Duplicating a product creates an indistinguishable copy

The duplicate PocketPlan Cards entry had the exact same name, values, and date. There was no “Copy” suffix or confirmation.

Fix: Name it “PocketPlan Cards Copy,” open it for editing, and show a confirmation.

M10. “Add Saved Products” silently imports every saved product

The tracker immediately added all saved products, including duplicate Sunshine products, rather than letting the user choose.

Fix: Present a checklist and prevent duplicate tracker entries.

M11. Pricing screens still display “PriceIt logo”

The rest of the app uses LaunchPad branding.

Fix: Replace remaining PriceIt assets and accessible names.

M12. Cost-plus messaging is mathematically inaccurate at zero markup

At 0%, the calculated price equaled cost, but the page said the price was “below” cost.

Fix: Use “This price covers costs but earns no profit.”

M13. Settings are not reachable

No Settings entry was present on the homepage, setup, results, My Products, or tracker pages. Settings therefore could not be tested.

Fix: Add a consistently placed Settings entry or remove it from the intended feature set.

Low priority

Break-even text says “1 units” instead of “1 unit.”

Results navigation often takes roughly one second after the clicked button receives focus, making clicks briefly appear ineffective.

Chart code logged warnings that width and height were -1; charts initially exposed empty application regions before later rendering.

Help buttons become part of heading accessible names, producing names such as “Set your price What is Pricing?”

The Sample button is the first keyboard focus target on the homepage, ahead of the real workflows.

Calculation accuracy

All independently checked core calculations were correct.

Calculation

Expected

LaunchPad

NovaKnots variable cost

$0.7899, shown as $0.79

$0.79

NovaKnots monthly fixed costs

$9.00

$9.00

Revenue, 52 × $8.25

$429.00

$429.00

Monthly cost

$50.0748

$50.07, summarized as $50

Monthly profit

$378.9252

$378.93

Profit margin

88.33%

88.33%

Break-even

2 units

2 units

PocketPlan variable cost

$3.568

$3.57

PocketPlan monthly profit

$156.64

$156.64

Tracker sale, 1.5 × $8.25

$12.375

$12.38

Tracker net profit

$12.375 − $34.25 = −$21.875

−$21.88

Persistence

Saved products survived returning to the homepage and reopening My Products.

Tracker activity also remained after navigating away.

View Results correctly reopened NovaKnots.

Direct refreshes of internal routes failed with 404.

Unfinished drafts were not recoverable from the interface.

Open / Edit did not restore saved product data.

Child-friendly UX

Positive aspects include friendly language, good explanations of pack math, clear overselling warnings, and useful descriptions of revenue, margin, and break-even.

The biggest child-facing problems are the repetitive AI interview, long silent waits, confusing slider disagreements, invalid rows that appear saved, and overly confident AI statements about untested products.

Mobile usability

The controlled browser exposed a 1363-pixel desktop viewport and did not provide reliable mobile viewport emulation. Desktop pages did not horizontally overflow. True phone-width layout, touch targets, mobile navigation, and on-screen keyboard behavior could not be conclusively verified and should receive a separate physical-device pass.

Features that worked correctly

Manual new-product AI interview completed.

Long product-name correction and whitespace-only input handling worked.

Fixed and variable decimal calculations worked.

Pricing Lab quick test and all three pricing-method pages were reachable.

Overselling displayed the correct stock warning and required an explicit override.

Supply purchases automatically created matching expenses.

Sales updated revenue and inventory.

Money and unit goals updated from recorded sales.

Expense, inventory, overview, and insight calculations updated consistently.

AI helper eventually loaded and answered with relevant product context.

Homepage keyboard Tab navigation reached all primary workflow controls.

Product duplication and deletion both functioned.