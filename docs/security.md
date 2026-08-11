# Firestore and payment-data security

## Urgent production finding

As of July 24, 2026, the deployed `menuflow-e3fd2` Firestore release was using
this global rule:

```text
match /{document=**} {
  allow read, write: if true;
}
```

That policy exposes every Firestore document to unauthenticated clients,
including user profiles, subscriptions, customer contact details, restaurant
orders, and any Stripe Connect fields added to restaurant documents.

The project also has the Firebase **Trigger Email** extension listening to
`mail/{documentId}`. Under the open policy, an unauthenticated party could
attempt to create queued email documents, and queued messages could be read
from Firestore. Treat locking the `mail` collection and rotating/reviewing the
email service credentials as an urgent incident-response task. Review the
extension logs and existing `mail` documents for unexpected activity.

The rules in [`firestore.rules`](../firestore.rules) are a default-deny
prototype that explicitly blocks queued mail, Stripe webhook records,
idempotency records, connected-account mappings, rate-limit records, and audit
logs from all browser clients. Public menus and checkout use server routes with
the Admin SDK, so anonymous Firestore access is unnecessary.

The index configuration also enables Firestore TTL on
`checkoutRateLimits.expiresAt`. This removes stale rate-limit buckets without
making order expiration depend on a browser timer. Draft orders are intentionally
not TTL-deleted: the payment lifecycle should mark them expired through a
server-side cleanup job so audit history is retained.

## Important compatibility notes

- Only a server may change a user's plan, role, permissions, restaurant list,
  partner ID, or Stripe customer ID. The rules preserve the initial
  `restaurant_<uid>` bootstrap batch, but additional restaurant provisioning
  must move to an authenticated server route.
- Only a server may change restaurant ownership, subscription fields, Stripe
  Connect state, payment availability, tax, ordering payment mode, or platform
  fee settings.
- Existing authenticated restaurant operators can continue scoped menu,
  category, dish, table, promotion, service-request, customer, and kitchen
  operations. Server-created membership documents at
  `restaurants/{restaurantId}/members/{uid}` authorize delegates using stable
  Firebase UIDs. Delegate invitation, claim, permission-update, and revocation
  routes maintain these membership mirrors; run the claim route once for
  existing accepted delegates before rollout.
- Public menu data must be projected into an allowlisted DTO. Security Rules do
  not prevent a server component from serializing private restaurant fields
  into a client component.
- Legacy dish/order values remain major currency units. New payment `amounts`
  use integer minor units and cannot be changed by browser clients.

## Local validation

Install dependencies, then run:

```bash
npm run test
npm run test:rules
npm run lint
npm run typecheck
```

`npm run test:rules` launches only the local Firestore emulator and executes
the rules tests without production credentials. JDK 21 or newer must be active
for the current Firebase CLI. On Homebrew macOS, for example:

```bash
PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH" \
JAVA_HOME="/opt/homebrew/opt/openjdk@21" \
npm run test:rules
```

To inspect the emulator manually:

```bash
npx -y firebase-tools@latest emulators:start --only firestore \
  --project flavouros-rules-test
```

Do not point emulator tests at `menuflow-e3fd2`.

## Production deployment procedure

The rules and indexes are intentionally **not deployed automatically** while
payment integration is under review.

1. Export or back up production Firestore data.
2. Review Firebase Authentication users, the Trigger Email extension logs, and
   `mail` for evidence of unauthorized access.
3. Rotate email/OAuth credentials if any suspicious activity is found.
4. Run the unit and emulator rules test suites above.
5. Test owner and delegated dashboard access against an emulator populated
   with representative documents. Confirm membership documents exist for every
   active delegate before production rollout.
6. Perform a syntax-only rules validation without releasing:

   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules \
     --project menuflow-e3fd2 --dry-run
   ```

7. Review the index plan:

   ```bash
   npx -y firebase-tools@latest firestore:indexes \
     --project menuflow-e3fd2
   ```

8. During a low-traffic window, deploy rules first and immediately run owner,
   delegate, menu, table-order, subscription, and email smoke tests:

   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules \
     --project menuflow-e3fd2
   ```

9. Deploy indexes separately after verifying every index corresponds to a
   production query:

   ```bash
   npx -y firebase-tools@latest deploy --only firestore:indexes \
     --project menuflow-e3fd2
   ```

10. Monitor App Hosting, Firestore denied-request metrics, Stripe webhooks, and
    the email extension. Roll forward with corrected rules rather than
    reverting to an open policy.

Never deploy a temporary `allow read, write: if true` workaround.
