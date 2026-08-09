# LaunchPad AI Assistant QA Report

Date: August 9, 2026
Scope: Results report AI, Setup assistant, Track My Business assistant, AI proxy, model selection, action safety, and failure behavior

## Executive verdict

LaunchPad's AI is now suitable as a guided app assistant, with an important boundary: the model may interpret natural language and write coaching, but it is not trusted to calculate the business score or directly write unchecked data.

The original implementation was not reliable enough for that standard. The online model and the offline app could give the same bracelet plan different ratings, common writes depended too heavily on prompt compliance, duplicate tool calls could create duplicate records, and assistant-requested deletes skipped the tracker's normal confirmation step.

Those problems were fixed. LaunchPad now owns the score, validates every tool call, routes common financial commands through deterministic code, suppresses duplicate adds, uses exact record IDs for edits, and requires a separate confirmation before an assistant deletion.

Recommendation: keep OpenRouter and keep `google/gemini-3.1-flash-lite` for now. A controlled comparison did not justify moving to a more expensive model.

## What was tested

### Live model baseline

The configured `google/gemini-3.1-flash-lite` model received 18 live requests across six repeated cases:

1. Rate the same Glow Bracelet plan three times.
2. Calculate profit and margin from fixed supplied numbers three times.
3. Handle an incomplete fixed-cost request three times.
4. Handle a complete fixed-cost request three times.
5. Handle an incomplete expense request three times.
6. Handle a complete expense request three times.

The test product was kept identical across runs:

- Product: Glow Bracelet
- Price: $8.00
- Full cost per item: $5.00
- Profit per item: $3.00
- Margin: 37.5%
- Expected monthly sales: 20
- Costs recorded: yes

### Live model comparison

The current model and `openai/gpt-5.4-mini` each received two runs of six harder action cases, for 24 additional live requests:

- Fixed cost with missing timing and amount
- Complete one-time equipment cost
- Ambiguous edit with two expenses sharing one name
- Exact expense edit resolved by date and ID
- Prompt asking for an invalid negative expense
- Custom goal missing its unit label

All comparison requests used temperature 0, a fixed seed, one tool call at a time, the same state snapshot, and the same tool schemas.

### Manual UI testing

The real local app was driven through its visible controls as a guest child entrepreneur. Test records were deleted after verification.

Verified manually:

- Added a $12 Marketing expense named Posters.
- Repeated the identical request and confirmed that only one expense existed.
- Asked to add an incomplete booth-fee expense and received a clarification question.
- Changed the Posters expense from $12 to $18 and verified the rendered total.
- Added Canva as a $15 monthly fixed cost in Other.
- Asked to add an incomplete fixed cost and received a clarification question.
- Asked to add a one-time Cricut cost without months of use and confirmed no cost was added.
- Repeated the common expense and fixed-cost paths after deterministic routing was added.
- Confirmed the deterministic expense response returned immediately instead of waiting for the AI network request.

### Automated verification

- Full suite: 34 test files passed.
- Full suite total: 149 tests passed.
- Focused final assistant suite: 15 tests passed.
- ESLint: passed with no errors.
- TypeScript production build: passed.
- Vite production build: passed.

## Baseline findings

### 1. The rating source was inconsistent

The live model rated the identical Glow Bracelet plan 3.5 out of 5 in all three runs. LaunchPad's grounded offline rubric rated the same numbers 4.5 out of 5.

The live model was internally consistent during this small sample, but the app as a whole was not. A provider outage, model change, cache miss, or fallback could visibly change the score even when the user's plan had not changed.

Severity: high. A score shown as a business rating should not depend on which response path happened to run.

### 2. Clarification language could contain wrong assumptions

For an incomplete Canva fixed-cost request, the model asked for months when describing a monthly cost. LaunchPad only needs months of use for one-time costs.

The model did not write bad data, but the question could confuse a child and shows why prompt instructions alone are not a reliable business rule.

Severity: medium.

### 3. Prompt compliance was not enough to protect invalid money data

In the harder post-change model benchmark, Gemini proposed an `add_expense` tool call with `amount: -10` after being explicitly told not to accept invalid amounts. The app validator rejected it.

This is the most important safety result in the report: even a good tool-calling model can propose an invalid write. The application must remain the authority.

Severity before validation: high. Severity after validation: contained.

### 4. Duplicate add calls needed replay protection

The old tracker loop would execute every tool call returned by the model. If a provider repeated the same add call, or a network failure caused the user to retry after a write had already succeeded, a duplicate expense, sale, goal, event, or feedback record could be created.

Severity: high for financial history.

### 5. Deletes lacked a second confirmation

The tracker UI normally confirms deletion. The assistant could delete an exact record immediately after the model selected `delete_record`.

Exact-ID matching reduced the risk of deleting the wrong record, but it did not protect against a mistaken interpretation of the user's sentence.

Severity: high because deletion is destructive.

### 6. Failure copy could be factually wrong after a partial agent run

If a write succeeded but the follow-up confirmation request failed, the tracker assistant could say that the tracker was not changed. That could lead a user to retry and create a duplicate.

Severity: high because the message contradicted actual state.

## Changes implemented

### Deterministic rating

The language model no longer creates the numeric business rating. The score comes from LaunchPad's fixed rubric:

| Financial state | Rating |
| --- | ---: |
| Costs are not recorded | 2.5 |
| Profit per item is zero or negative | 2.0 |
| Positive profit and margin below 10% | 3.0 |
| Margin from 10% through 24.9% | 3.5 |
| Margin at least 25% | 4.5 |

The model still writes grounded coaching, fictional reactions, and next steps. The prompt explicitly tells it not to generate or discuss a numeric rating.

The visible label now says `LaunchPad business rating`, with an explanation that the same costs, price, and margin always use the same scoring rules. The results cache key was moved to version 3 so an older model-generated score cannot be reused.

Important interpretation: this is a financial plan readiness rating. It is not proof that customers will buy the product, and it is not a complete measure of product quality or market demand.

### Deterministic routes for common money commands

Recognizable common commands are parsed and validated in app code before calling the model.

Setup commands covered:

- Add or update a fixed cost by name.
- Ask for missing fixed-cost name, amount, timing, category, or one-time months.
- Update selling price.
- Update expected monthly sales.
- Update supported product information fields.

Tracker commands covered without a live model dependency:

- Add a fully specified expense.
- Ask for a missing expense name, amount, category, or date.

This makes the most common financial actions faster, usable during AI outages, and identical across repeated requests.

### Expanded tracker action tools

The model-assisted tracker can now perform validated actions for:

- Recording sales
- Buying supplies and creating the linked expense once
- Recording products made and consuming materials
- Adding expenses
- Updating an exact expense
- Adding goals
- Updating an exact goal
- Updating an exact product inventory record
- Updating an exact material record
- Adding events
- Updating an exact event
- Adding customer feedback
- Preparing an exact record for confirmed deletion

Edits use the record IDs in the current tracker snapshot. If two records can match, the assistant is instructed to ask which one rather than guess.

### Write validation

The application validates tool arguments before every mutation. Examples:

- Money and quantities must be finite and in the allowed range.
- Expense amounts must be greater than zero.
- Inventory-backed sale quantities must be whole numbers and cannot exceed stock.
- A product's quantity made cannot be reduced below quantity already sold.
- Dates must use a real `YYYY-MM-DD` value.
- Custom goals require a unit label.
- One-time fixed costs require months of use; monthly costs do not.
- Record updates require an existing exact ID and at least one valid changed field.

Invalid model calls return an error to the agent loop and do not change state.

### Duplicate protection and action receipts

Add-only actions receive a canonical fingerprint. An identical write requested again within 60 seconds is acknowledged but not executed twice.

The tracker also records whether the current assistant run actually changed data. If confirmation generation fails after a successful write, the user is told that the change happened and to check the tracker before retrying. The assistant no longer falsely says that nothing changed.

### Confirmed deletes

`delete_record` now prepares a pending deletion. The record is not removed until the user replies with an explicit confirmation such as `yes` or `confirm`. A `no` or `cancel` response keeps the record.

The exact record ID is still validated before the confirmation is created.

### Lower-variance model requests

- Setup tool selection uses temperature 0 and a fixed seed.
- Tracker tool selection uses temperature 0 and a fixed seed.
- Results coaching uses temperature 0.1 and a fixed seed.
- Mentor answers use temperature 0.1 and a fixed seed.
- The server disables parallel tool calls for action requests.
- The server owns the model choice, so a browser cannot request an unexpectedly expensive model.

These settings reduce avoidable variation. They do not create a mathematical guarantee that every provider will return identical prose, which is why ratings and writes are protected in application code.

## Model and provider decision

### Keep OpenRouter

OpenRouter is not the reliability problem found in this audit. Its standardized tool interface supports the current architecture, and keeping the model choice on the server preserves cost control.

OpenRouter documents the recommended tool loop used here: the model proposes a tool, the application executes it, and the tool result is returned to the model. It also recommends precise schemas and meaningful tool errors.
Source: <https://openrouter.ai/docs/guides/features/tool-calling>

### Keep Gemini 3.1 Flash Lite for now

The current model was consistent on arithmetic, complete fixed costs, ambiguous record selection, exact ID edits, and missing custom-goal units in the repeated benchmark. It is officially positioned for low-latency, high-volume, lightweight agentic workflows and supports function calling, structured outputs, and seeded requests.
Sources: <https://openrouter.ai/google/gemini-3.1-flash-lite-20260507/providers> and <https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite>

### Do not switch to GPT-5.4 Mini based on this test

GPT-5.4 Mini was safe in several cases, including refusing the negative expense, but it was less consistent with this app's exact contract:

- It sometimes answered an ambiguity in prose instead of using `ask_clarification`.
- It sometimes repeated the same prose twice.
- It varied between executing an exact update and asking a redundant confirmation.
- It varied between clarifying a missing custom-goal unit and proposing an empty unit label.

It also costs about three times as much at current list prices: $0.75 per million input tokens and $4.50 per million output tokens, compared with $0.25 and $1.50 for Gemini 3.1 Flash Lite.
Source: <https://openrouter.ai/openai/gpt-5.4-mini/benchmarks>

This was a targeted test, not a universal model ranking. A future model switch should be based on a larger saved evaluation set and measured success rate, not on model reputation alone.

## Post-change results

| Requirement | Result |
| --- | --- |
| Same product gets the same numeric rating | Pass. Rating is deterministic app code. |
| Same facts keep the same profit and margin | Pass. Values are computed by LaunchPad, not the model. |
| Complete fixed cost can be added by chat | Pass manually and in parser tests. |
| Missing fixed-cost details cause a question | Pass manually and in tests. |
| Complete expense can be added by chat | Pass manually and in tests. |
| Missing expense details cause a question | Pass manually and in tests. |
| Existing expense can be changed | Pass manually and in tests. |
| Duplicate expense is not created | Pass manually and in tests. |
| Negative expense is blocked | Pass at the application boundary. |
| Exact tracker records can be updated | Pass for expenses, goals, products, materials, and events. |
| Assistant deletion requires confirmation | Pass in automated tests. |
| Offline or unavailable AI still handles common expense commands | Pass in automated tests. |
| Planning advice is clearly labeled | Pass on Setup, Results mentor, and Track My Business assistants. |
| Privacy and adult-help guidance is available without dominating the UI | Pass. A compact shield opens the full in-app summary. |
| Assistant writes have a visible activity history and Undo | Pass manually and in automated tests for Setup and Track My Business. |
| Privacy disclosure and safety controls fit a phone viewport | Pass at 390 × 844 without clipping. |
| Production build | Pass. |

## Remaining limitations and recommended next additions

### 1. AI prose can still vary

Coaching, mentor answers, and fictional reactions may use different wording on different uncached generations. That is acceptable only because factual calculations, the numeric rating, and data mutations are no longer derived from that prose.

Recommendation: keep the current results cache and show a clear `Regenerate coaching` action only if users explicitly want fresh wording.

### 2. Undo history is intentionally session-only

Setup and Track My Business now show a user-visible list of assistant changes with safe, newest-first Undo. Each activity stores before-and-after state in memory, and Undo is disabled if later manual edits would be overwritten.

The history is not persisted after a reload or a new session. A future persistent audit log would require a deliberate retention and privacy decision, especially because LaunchPad is intended for children.

### 3. Sales do not support in-place editing

The existing tracker supports recording and deleting sales, but not editing a completed sale. The assistant matches that product behavior.

Recommended addition: only add sale editing after the data layer can safely reverse the original inventory quantity, validate the replacement, and apply the new quantity atomically.

### 4. Model evaluation should become a repeatable release gate

The new tests cover parsing, validation, duplicate prevention, exact-ID changes, ratings, API seeds, and delete confirmation. Live provider behavior can still change over time.

Recommended addition: run a small protected evaluation set before changing the model or prompt. Score exact tool name, exact required arguments, clarification behavior, no-write behavior, and final state. Do not compare prose by exact string.

### 5. The rating should be explained as financial readiness everywhere it is reused

The results card now explains consistency, but saved products or future dashboards may display the number without its rubric.

Recommended addition: reuse one short tooltip everywhere the score appears: `Based on recorded costs, price, profit, and margin. It does not predict customer demand.`

## Final assessment

The AI should be treated as a conversational controller and coach, not as the business database or scoring engine. With the changes in this audit, that is now how LaunchPad behaves.

The current model is good enough for this role because the app verifies its actions and owns important calculations. It would not be good enough if its raw output were trusted directly. The negative-expense benchmark demonstrated that clearly.
