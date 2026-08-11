# Stripe Connect production operations

## Architecture

FlavourOS uses Stripe Connect Express accounts and direct charges:

1. An authorized restaurant billing administrator starts hosted Connect
   onboarding from `/dashboard/operations`.
2. FlavourOS stores the connected account ID and Stripe-controlled status only
   from authenticated server routes and signed webhooks.
3. A table guest reviews a cart. The public checkout API reloads the restaurant,
   table, dishes, promotion, tax, and payment configuration from Firestore.
4. The API creates a draft `restaurantOrders` document using integer minor
   currency units, then creates a PaymentIntent in the connected account
   context with `application_fee_amount`.
5. Stripe Elements confirms the payment in the connected-account context.
6. Only `payment_intent.succeeded` from the signed webhook changes the order to
   `payment.status = paid` and `fulfillmentStatus = submitted`. That transition
   makes the order actionable in the existing kitchen queue.

The fee basis is subtotal after discount. Tax, tip, and restaurant service fee
are excluded. Restaurant users cannot choose or reduce the platform fee.

## Required environment variables

Public:

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`

Server:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_CONNECT_WEBHOOK_SECRET` when connected-account events use a
  separate Stripe event destination
- `STRIPE_CONNECT_REFRESH_URL`
- `STRIPE_CONNECT_RETURN_URL`
- `FLAVOUROS_PLATFORM_FEE_BPS` (default `50`, meaning 0.50%)
- `FLAVOUROS_MINIMUM_PLATFORM_FEE_CENTS` (default `0`)
- `ORDER_CLEANUP_SECRET`

The publishable key and all Stripe Price IDs must be from the same mode as the
secret key. Connected accounts created with test keys cannot be reused in live
mode.

For production, `apphosting.yaml` maps the sensitive values to these Secret
Manager names:

- `stripeSecretKey`
- `stripeWebhookSecret`
- `stripeConnectWebhookSecret` when a separate connected-account event
  destination is configured
- `orderCleanupSecret`

Set secrets interactively so values do not appear in source control:

```bash
npx -y firebase-tools@latest apphosting:secrets:set stripeSecretKey
npx -y firebase-tools@latest apphosting:secrets:set stripeWebhookSecret
npx -y firebase-tools@latest apphosting:secrets:set stripeConnectWebhookSecret
npx -y firebase-tools@latest apphosting:secrets:set orderCleanupSecret
```

Grant the App Hosting backend access when the CLI does not grant it during the
set flow:

```bash
npx -y firebase-tools@latest apphosting:secrets:grantaccess stripeSecretKey --backend menuflow
npx -y firebase-tools@latest apphosting:secrets:grantaccess stripeWebhookSecret --backend menuflow
npx -y firebase-tools@latest apphosting:secrets:grantaccess stripeConnectWebhookSecret --backend menuflow
npx -y firebase-tools@latest apphosting:secrets:grantaccess orderCleanupSecret --backend menuflow
```

Rotating a secret creates a new Secret Manager version. Run an App Hosting
deployment after rotation so a new Cloud Run revision starts with the version
referenced by `apphosting.yaml`.

## Stripe Dashboard configuration

Manual Stripe configuration is still required:

1. Activate Connect for the platform and review the platform profile.
2. Confirm the platform is allowed to create Express accounts in every country
   you intend to support.
3. Review requested `card_payments` and `transfers` capabilities.
4. Configure the platform branding and support contact shown during onboarding.
5. Add `flavouros.com` as a payment-method domain for Apple Pay and other
   applicable wallet methods. Add local/testing domains where Stripe permits.
6. Enable only the payment methods supported for the restaurant countries and
   currencies.
7. Decide whether Stripe receipt emails are enabled. The current implementation
   supplies `receipt_email`; Stripe owns customer payment receipts. FlavourOS
   does not send a duplicate receipt email.
8. Register a platform-account event destination at
   `https://flavouros.com/api/webhooks/stripe` and select the existing
   Checkout/subscription events.
9. Register an **Events on connected accounts** destination at the same URL
   and select:
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `payment_intent.canceled`
   - `charge.refunded`
   - refund status updates
   - `account.updated`
   - `capability.updated`
10. Put the platform destination signing secret in `stripeWebhookSecret` and
    the connected-account destination signing secret in
    `stripeConnectWebhookSecret`. The handler verifies either secret without
    weakening signature validation.

The compatibility route `/api/stripe/webhook` uses the same handler, but only
one Stripe event destination should be configured for each event stream.
Firestore event-ID deduplication protects against replay; configuring both URLs
needlessly creates extra deliveries.

Stripe issues a distinct signing secret for each event destination. Do not
reuse one destination's signing secret for the other.

## Local webhook testing

Use Stripe test keys in `.env.local`, then forward events to the canonical
route:

```bash
stripe login
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Copy the temporary `whsec_...` value printed by the CLI into
`STRIPE_WEBHOOK_SECRET` in `.env.local`, restart the dev server, and do not
commit it.

For connected-account events, use a Stripe CLI session/configuration that
forwards Connect events for the platform account and place that listener's
temporary signing secret in `STRIPE_CONNECT_WEBHOOK_SECRET`. Verify that
received payment events include an `account` context; FlavourOS rejects events
whose connected account does not match the order.

## Connect onboarding test

1. Sign in as the owner or a billing administrator of a Premium test
   restaurant with an active or trialing subscription.
2. Open `/dashboard/operations`.
3. Select **Connect with Stripe**.
4. Complete Express onboarding with Stripe test data.
5. Return to Operations and select **Refresh status**.
6. Resolve any displayed requirements until charges and payouts are enabled.
7. Enable online payments and tips as desired.
8. Select required online payment, optional online payment, or pay at
   restaurant.
9. Confirm the UI shows a visible **Test mode** badge.
10. Repeat the Connect action and verify it reuses the existing account rather
    than creating another.

## Customer checkout test

1. Open a table QR menu at
   `/menu/{restaurantSlug}?table={tableCode}`.
2. Add one or more available dishes.
3. Review quantities, guest details, tax/service fee, tip, and total.
4. Continue to payment.
5. Verify wallet buttons when the browser/device is eligible and verify the
   Payment Element is usable by keyboard.
6. Pay with Stripe's standard successful test card `4242 4242 4242 4242`, any
   future expiry, and any CVC.
7. Confirm the modal waits for the webhook and only then says the order was sent
   to the kitchen.
8. Confirm the queue shows **Paid online**, total, tip, payment time, and a
   separate fulfillment state.
9. Test a declined card from Stripe's official test-card list.
10. Double-click/retry checkout and verify the same request does not create a
    duplicate order or PaymentIntent.
11. Replay a webhook and confirm neither customer loyalty nor the kitchen order
    duplicates.
12. Test required, optional, and pay-at-restaurant modes.
13. Test a disabled table, unavailable dish, expired subscription, disabled
    payments, and a changed cart.

## Expired draft cleanup

Online draft orders expire after 45 minutes. The server cleanup endpoint is:

`POST /api/internal/orders/expire-drafts`

It requires `Authorization: Bearer $ORDER_CLEANUP_SECRET`, cancels incomplete
connected-account PaymentIntents idempotently, marks drafts expired, and writes
audit/analytics records.

Create a Cloud Scheduler job (or equivalent trusted scheduler) to call it every
5–10 minutes. Store the bearer value in Secret Manager and never place it in a
public scheduler description, client bundle, or repository. The current Firebase
project must have Cloud Scheduler enabled before this job can be created.

## Production rollout checklist

1. Pass lint, typecheck, tests, build, and Firestore emulator tests.
2. Deploy `firestore.rules` and `firestore.indexes.json` before enabling live
   payments.
3. Confirm unauthenticated reads/writes to payment, subscription, customer,
   audit, webhook, idempotency, and `mail` documents are denied.
4. Rotate/set Stripe live secrets and the cleanup secret.
5. Deploy Firebase App Hosting.
6. Configure the live webhook destination and wallet domain.
7. Complete a real low-value charge and refund on a controlled restaurant.
8. Verify the direct charge appears on the connected restaurant account and the
   FlavourOS fee excludes tax, tip, and service fee.
9. Monitor `stripeWebhookEvents` for failed/stale processing records and
   Operations for Connect requirements.

Do not enable live payments until Firestore rules are no longer globally open.
