# FlavourOS

FlavourOS is a Next.js App Router application for restaurant menus, table
ordering, operations, and subscription billing. It runs on Firebase App
Hosting and uses Firebase Authentication, Firestore, Cloud Storage, and Stripe.

## Local development

Requirements:

- Node.js 20 or newer
- npm
- a Firebase project
- Stripe test-mode platform keys
- Stripe CLI for local webhook testing

Copy `.env.example` to `.env.local`, then fill in test-mode values. Never commit
`.env.local`, secret keys, webhook signing secrets, or service-account JSON.

```bash
npm install
npm run dev
```

The default local URL is <http://localhost:3000>.

## Validation

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Firestore rules should also be validated against the emulator before they are
deployed. See [Security deployment](docs/security.md).

## Stripe Connect table payments

Premium and higher restaurant plans can create an Express connected account.
Customer table payments use PaymentIntents created as direct charges on that
connected account. FlavourOS supplies an application fee calculated only from
the merchandise subtotal after discounts; tax, tips, and restaurant service
fees are excluded.

Detailed setup, webhook, onboarding, checkout, test-mode, cleanup, and
production rollout instructions are in
[Stripe Connect operations](docs/stripe-connect.md).

## Firebase App Hosting

The production backend is configured by `firebase.json` and
`apphosting.yaml`. Firebase App Hosting requires the Blaze plan. Sensitive
runtime values reference Secret Manager rather than appearing in YAML.

Use the latest Firebase CLI:

```bash
npx -y firebase-tools@latest --version
npx -y firebase-tools@latest use menuflow-e3fd2
npx -y firebase-tools@latest deploy
```

Review the rules and payment deployment checklist before running a production
deployment.
# FlavourOS
