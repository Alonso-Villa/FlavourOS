import Stripe from "stripe";
import { SELF_SERVE_PLAN_ORDER } from "@/lib/plans";
import { getStripePriceId } from "@/lib/stripe/server";

const managedConfigurationMetadata = {
  flavourosManaged: "true",
  purpose: "subscription-plan-changes",
};

async function getPortalProducts(stripe: Stripe) {
  const priceIds = SELF_SERVE_PLAN_ORDER.map((plan) => getStripePriceId(plan));

  if (priceIds.some((priceId) => !priceId)) {
    throw new Error(
      "Every self-serve Stripe price must be configured before plan changes can open.",
    );
  }

  const prices = await Promise.all(
    priceIds.map((priceId) => stripe.prices.retrieve(priceId as string)),
  );
  const pricesByProduct = new Map<string, string[]>();

  for (const price of prices) {
    const productId =
      typeof price.product === "string" ? price.product : price.product.id;
    const productPrices = pricesByProduct.get(productId) || [];

    productPrices.push(price.id);
    pricesByProduct.set(productId, productPrices);
  }

  return Array.from(pricesByProduct.entries()).map(([product, groupedPriceIds]) => ({
    product,
    prices: groupedPriceIds,
  }));
}

async function findManagedConfiguration(stripe: Stripe) {
  const configuredId = process.env.STRIPE_BILLING_PORTAL_CONFIGURATION_ID;

  if (configuredId) {
    return stripe.billingPortal.configurations.retrieve(configuredId);
  }

  const configurations = await stripe.billingPortal.configurations.list({
    active: true,
    limit: 100,
  });

  return (
    configurations.data.find(
      (configuration) =>
        configuration.metadata?.flavourosManaged ===
          managedConfigurationMetadata.flavourosManaged &&
        configuration.metadata?.purpose === managedConfigurationMetadata.purpose,
    ) || null
  );
}

export async function getPlanChangePortalConfiguration(stripe: Stripe) {
  const products = await getPortalProducts(stripe);
  const existing = await findManagedConfiguration(stripe);
  const features = {
    customer_update: {
      enabled: true,
      allowed_updates: [
        "address" as const,
        "email" as const,
        "name" as const,
        "phone" as const,
      ],
    },
    invoice_history: {
      enabled: true,
    },
    payment_method_update: {
      enabled: true,
    },
    subscription_cancel: {
      enabled: true,
      mode: "at_period_end" as const,
    },
    subscription_update: {
      enabled: true,
      default_allowed_updates: [
        "price" as const,
        "promotion_code" as const,
      ],
      products,
      proration_behavior: "always_invoice" as const,
    },
  };

  if (existing) {
    const updated = await stripe.billingPortal.configurations.update(existing.id, {
      active: true,
      features,
      metadata: managedConfigurationMetadata,
      name: existing.name || "FlavourOS subscription changes",
    });

    return updated.id;
  }

  const created = await stripe.billingPortal.configurations.create({
    features,
    metadata: managedConfigurationMetadata,
    name: "FlavourOS subscription changes",
  });

  return created.id;
}

export async function createPlanChangePortalSession({
  stripe,
  customerId,
  subscription,
  item,
  priceId,
  locale,
  returnUrl,
}: {
  stripe: Stripe;
  customerId: string;
  subscription: Stripe.Subscription;
  item: Stripe.SubscriptionItem;
  priceId: string;
  locale?: "en" | "es";
  returnUrl: string;
}) {
  const configuration = await getPlanChangePortalConfiguration(stripe);
  const session = await stripe.billingPortal.sessions.create({
    configuration,
    customer: customerId,
    locale: locale || "auto",
    return_url: returnUrl,
    flow_data: {
      type: "subscription_update_confirm",
      subscription_update_confirm: {
        subscription: subscription.id,
        items: [
          {
            id: item.id,
            price: priceId,
            quantity: item.quantity || 1,
          },
        ],
      },
      after_completion: {
        type: "redirect",
        redirect: {
          return_url: `${returnUrl}?checkout=success`,
        },
      },
    },
  });

  return session;
}
