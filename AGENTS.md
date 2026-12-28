# VIRLA ENGINEERING GUARDRAILS

## MANDATORY SKILL: GRAVITAS (ALWAYS-ON)
For EVERY engineering, debugging, refactoring, review, migration, or repository-changing task in every chat/session, you MUST read and follow `.agents/skills/gravitas/SKILL.md` (the 6 invariants: ground before mutating, stay in declared scope, completion needs evidence, never exact-retry a failure, satisfy the contract, say what you can't verify).

## Expo
Read the exact versioned Expo docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# PROFILE + WALLET + BOOKING PRE-ACCEPTANCE ARE FROZEN

The following areas are fully tested/stable and are now LOCKED/FROZEN.

## 1. PROFILE — LOCKED
- Profile loading/hydration
- Profile editing/saving
- Profile persistence
- Profile navigation
- users profile fields
- user_profiles profile fields
- Gender and all other profile attributes

## 2. WALLET / CREDITS / RECHARGE — LOCKED
- Wallet balance
- Wallet recharge
- credits_balance
- Credit persistence
- Credit transactions
- Wallet loading/hydration
- Wallet navigation
- Wallet UI

Do not change these areas unless explicitly authorized via: “You are authorized to modify Profile/Wallet.”
If another feature appears to require a change to Profile or Wallet, STOP and report the dependency. Do not make the change automatically.
Profile + Wallet are now considered LOCKED/FROZEN.

# VIRLA — AUTHENTICATION MODULE LOCKED

The OTP/Login system and its associated flows are now permanently frozen. DO NOT modify, refactor, optimize, clean up, rename, or touch any code, environment configuration, database functions, or dependencies related to authentication.
This includes:
- OTP login
- Mobile number authentication
- MSG91 integration
- OTP request
- OTP verification
- OTP provider
- Authentication/session creation
- Auth state persistence
- Login navigation
- Mobile submit authentication
- OTP error handling
- Authentication-related Supabase functions
- Authentication environment/configuration

If a future task appears to require changing anything inside the locked OTP/Login module, STOP and ask for explicit authorization. Do not proceed until explicit approval is provided.

## 3. TRAINER AVAILABILITY / SLOTS — LOCKED
- Trainer availability
- Slot generation
- Enable/Disable slot
- Enable/Disable workout availability
- Availability persistence
- Client visibility of enabled slots
- Slot reservation/conflict behavior

## 4. BOOKING CREATION — LOCKED
- Client sees only trainer slots that are enabled and bookable
- Booking creation from an enabled slot
- Slot reservation and conflict protection
- Credit validation/deduction behavior
- Client preparation note / additional note capture
- Booking persistence
- Booking notification to trainer

## 5. EVERYTHING FROM BOOKING CREATION UNTIL TRAINER ACCEPTS — HARD LOCK
This is the newly expanded hard-freeze boundary.

Until the trainer has manually accepted the booking OR the existing approved backend auto-acceptance mechanism has transitioned it to accepted, DO NOT MODIFY any part of the following lifecycle:

- Trainer's incoming/new booking request
- Booking request card
- Booking request countdowns
- Three 10-minute acceptance countdown phases
- Acceptance notification/beep behavior
- Trainer booking detail screen
- Session Overview
- Client Reference
- Client gender display/data source
- Workout type/date/time/duration display
- Session type / solo-couple display
- Approximate location display/privacy behavior
- Credit display for the booking
- Client preparation note
- Client assessment display
- Trainer Accept Request / Accept Booking action
- Trainer accept confirmation flow
- Manual trainer acceptance RPC/state transition
- Existing 30-minute backend auto-acceptance fallback
- Auto-accepted state
- Trainer acknowledgement requirement after auto-acceptance
- Client acceptance notification/state update
- Admin operational follow-up for auto-accepted but unacknowledged bookings
- Booking matching/assignment behavior
- Trainer notification behavior
- Client visibility of booking state before acceptance
- Communication/profile privacy lock before acceptance
- Any database functions/RPCs that directly support the above pre-acceptance lifecycle

### CRITICAL RULE
**DO NOT TOUCH ANY CODE IN THE PRE-ACCEPTANCE LIFECYCLE ABOVE.**

Do not refactor it.
Do not rename it.
Do not optimize it.
Do not “clean it up.”
Do not change database schema related to it.
Do not change UI behavior related to it.
Do not change timing.
Do not change state names.
Do not change notification behavior.
Do not change acceptance logic.
Do not change matching logic.

Even if a future feature appears to have a dependency on this area, STOP before making any change and report the dependency.

## 6. SESSION / TRAVEL TIMING — LOCKED
The already-tested session lifecycle and travel-window behavior are frozen, including the configured 25-minute travel unlock behavior and existing timers. Do not alter them as part of unrelated work.

# AUTHORIZATION GATE

PROTECTED = the frozen modules listed above (Profile, Wallet/Credits,
Auth/OTP, trainer availability/slots, booking creation, the pre-acceptance
lifecycle, session/travel timing). Everything else in the repository is normal
working code. Any coding agent follows these two rules.

## Default — no gate
A request from the owner that is outside PROTECTED is already authorised.
Implement it. Do not ask for permission, do not restate the plan as a question,
do not wait for a second confirmation. Read the code, make the smallest correct
change, test it, commit it, push it.

## Gated — only inside PROTECTED
If the work would touch a protected module:
- If the owner's current request already names that area ("login", "wallet",
  "slot", "accept flow", "session timing", ...), that request IS the
  authorisation. Proceed, but keep the change minimal and stay inside what was
  asked.
- Otherwise STOP and reply in four short lines: what is protected, why the
  change touches it, the smallest alternative, and the risk. Wait for "haan".

The 15-point assessment below is for rewriting a protected module, not for a
one-line fix or a read-only investigation.

For a protected-module rewrite, produce a prior-change assessment before editing anything:
1. Exact files to change.
2. Exact functions/components to change.
3. Why the change is necessary.
4. Current behavior.
5. Proposed behavior.
6. Database/schema/RPC impact.
7. Profile impact.
8. Wallet/credit impact.
9. Trainer availability/slot impact.
10. Booking creation impact.
11. Pre-acceptance lifecycle impact.
12. Timer/travel impact.
13. Regression risks.
14. Tests to run.
15. Rollback plan.

No change inside a protected module ships without the owner's request naming it or an explicit "haan".

### PASSWORD / SECRET HANDLING
Do NOT store or commit the owner's authorization password in GitHub, source code, AGENTS.md, prompts, logs, or documentation. A plaintext password in repository files is not a secure access-control mechanism.

If an external coding agent supports an interactive authorization/password gate, require the owner to enter the secret interactively at the time authorization is granted. Otherwise, treat the explicit owner authorization message as the approval boundary.

# STABILIZATION CHECKPOINT — 2026-08-23

The system is currently considered STABLE through the point where the trainer can receive and accept a client booking request.

Tomorrow's work must resume from this exact checkpoint. Do not reopen or revisit frozen modules unless the owner explicitly authorizes a protected-module change after receiving the prior-change assessment.

This checkpoint is a reference point, not a ban. New work outside the PROTECTED
list starts immediately without any approval step.

The next authorized development area is AFTER trainer acceptance, not before it.

# CREDIT VALIDITY POLICY

Session-pack credits are valid for **6 months** from purchase, plus a 7-day grace
window. This is enforced in `fulfill_payment_order`, `sync_credit_lots_on_transaction`,
`backfill_credit_lots_from_transactions` and `reconcile_credit_lots`
(migration `20261107080000_credit_validity_6_months.sql`) and mirrored in the pricing
page copy, `src/store/membershipStore.ts` and `src/app/legal-center.tsx`.
Lots created before that migration keep the expiry they were granted with.

# SQL HARD RULES

- Never call `chr(0)` (or any NUL literal) in Postgres. `SELECT chr(0)` raises
  `null character not permitted`, so a trigger that uses it fails every write on
  its table. Text columns cannot hold U+0000 — there is nothing to strip.
- A data-cleaning trigger must never block a business write: wrap the body in
  `EXCEPTION WHEN others THEN RETURN NEW;`.
- `20261107120000_fix_text_limits_null_char.sql` is the hotfix for the chr(0)
  bug that broke sign-up, login, profile saves, chat, addresses and support
  tickets until it is applied to the live database.
- `20261107130000_text_limits_followup.sql` is the canonical, self-contained
  version of the text guard and supersedes both of the above. It also clamps
  only the columns a client actually changed on UPDATE, so an existing value
  that is longer than the new cap is never truncated behind the user's back.

# IDENTITY HARD RULES — a user id is never proof of who is calling

Identity is issued by the server at login and travels as a signed session token.

- DB: authorise only through `public.current_user_id()` (reads `x-session-token`,
  hashes it with `app_secrets.session_secret`, checks `app_sessions`). Never
  `x-user-id` and never a user id passed as a function argument. Null identity
  means deny, or return non-personalised data.
- Edge functions: resolve the caller with `public.resolve_session_user(p_token)`.
  `x-user-id` / body `userId` is legacy compatibility only — never for money,
  never for authorisation.
- Client: `x-user-id` leaves the wrapper in `src/database/supabaseClient.ts` for
  older builds only. Do not build new logic on it, do not call
  `setLegacyUserIdHeader(true)` again, do not pass a userId "so the server knows
  who it is".
- Strict mode is `app_secrets.session_enforcement = 'strict'`; header-less
  writes raise `P0401 DEVICE_UPDATE_REQUIRED`. Do not relax it to make a test
  pass.

# PRICING HARD RULES — the shown price and the charged price are one number

- Price is displayed by `get_pricing_plans_for_user()` and charged by
  `supabase/functions/create-payment-order/index.ts` (`AUTHORIZED_PLANS`).
  Changing one without the other overcharges a real customer. Both in one commit.
- The 1st-order offer exists only on `plan-ind-1`: ₹749 + ₹37 GST = ₹786, and
  only when `claim_first_session_discount(user_id)` returns true. The server
  decides the amount; the client never sends a price.
- The offer is one-time per user (`user_profiles.first_session_discount_used`)
  and is released only when the payment fails or is cancelled.
- Never `CREATE OR REPLACE` the same function in two migrations — the later
  timestamp silently wins and reverts the earlier fix. Merge into one migration.
