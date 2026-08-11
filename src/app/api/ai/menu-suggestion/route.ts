import { NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/server";
import { getDishImageOptions } from "@/lib/dish-image-library";
import { getAdminDb } from "@/lib/firebase/admin";
import { canAccessAI } from "@/lib/plans";
import { SubscriptionTier, UserProfile } from "@/types";

type SuggestionType = "category" | "dish";

type MenuCategoryOption = {
  id: string;
  name: string;
  description?: string;
};

type SuggestionRequest = {
  type?: SuggestionType;
  name?: string;
  currentCategoryId?: string;
  categories?: MenuCategoryOption[];
};

type OpenAITextContent = {
  type?: string;
  text?: string;
};

type OpenAIOutputItem = {
  type?: string;
  content?: OpenAITextContent[];
};

type OpenAIResponseBody = {
  output_text?: string;
  output?: OpenAIOutputItem[];
  error?: {
    message?: string;
  };
};

const model =
  process.env.OPENAI_RESPONSES_MODEL ||
  process.env.OPENAI_CONCIERGE_MODEL ||
  "gpt-4.1-mini";

function trimString(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function extractResponseText(body: OpenAIResponseBody) {
  if (typeof body.output_text === "string") {
    return body.output_text;
  }

  for (const item of body.output || []) {
    for (const content of item.content || []) {
      if (
        (content.type === "output_text" || content.type === "text") &&
        typeof content.text === "string"
      ) {
        return content.text;
      }
    }
  }

  return "";
}

function categorySchema() {
  return {
    type: "object",
    additionalProperties: false,
    required: ["name", "description"],
    properties: {
      name: {
        type: "string",
      },
      description: {
        type: "string",
      },
    },
  };
}

function dishSchema(categoryIds: string[], imageUrls: string[]) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["name", "subtitle", "description", "price", "categoryId", "imageUrl"],
    properties: {
      name: {
        type: "string",
      },
      subtitle: {
        type: "string",
      },
      description: {
        type: "string",
      },
      price: {
        type: "number",
      },
      categoryId: {
        type: "string",
        enum: categoryIds,
      },
      imageUrl: {
        type: "string",
        enum: imageUrls,
      },
    },
  };
}

function sanitizeCategorySuggestion(value: unknown, fallbackName: string) {
  const data = value && typeof value === "object" ? value as Record<string, unknown> : {};

  return {
    name: trimString(data.name, fallbackName).slice(0, 60),
    description: trimString(data.description).slice(0, 180),
  };
}

function sanitizeDishSuggestion({
  value,
  fallbackName,
  categories,
  currentCategoryId,
  imageUrls,
}: {
  value: unknown;
  fallbackName: string;
  categories: MenuCategoryOption[];
  currentCategoryId?: string;
  imageUrls: string[];
}) {
  const data = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const categoryIds = new Set(categories.map((category) => category.id));
  const fallbackCategoryId =
    currentCategoryId && categoryIds.has(currentCategoryId)
      ? currentCategoryId
      : categories[0]?.id || "";
  const categoryId = trimString(data.categoryId, fallbackCategoryId);
  const imageUrl = trimString(data.imageUrl);
  const price = typeof data.price === "number" && Number.isFinite(data.price)
    ? Math.round(data.price * 100) / 100
    : 0;

  return {
    name: trimString(data.name, fallbackName).slice(0, 80),
    subtitle: trimString(data.subtitle).slice(0, 72),
    description: trimString(data.description).slice(0, 220),
    price: Math.min(Math.max(price, 0), 300),
    categoryId: categoryIds.has(categoryId) ? categoryId : fallbackCategoryId,
    imageUrl: imageUrls.includes(imageUrl) ? imageUrl : imageUrls[0],
  };
}

export async function POST(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const apiKey = process.env.OPENAI_API_KEY;
  const adminDb = getAdminDb();

  if (!adminDb) {
    return NextResponse.json(
      { error: "Firebase Admin is not configured." },
      { status: 500 },
    );
  }

  const userSnapshot = await adminDb.collection("users").doc(user.uid).get();
  const userProfile = userSnapshot.exists
    ? ({ id: user.uid, ...userSnapshot.data() } as UserProfile)
    : null;
  const plan = userProfile?.plan || SubscriptionTier.Starter;

  if (!canAccessAI(plan, userProfile)) {
    return NextResponse.json(
      { error: "AI generation unlocks on the Growth plan." },
      { status: 403 },
    );
  }

  if (!apiKey) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY is not configured." },
      { status: 500 },
    );
  }

  const body = await request.json().catch(() => null) as SuggestionRequest | null;
  const type = body?.type;
  const name = trimString(body?.name);

  if ((type !== "category" && type !== "dish") || !name) {
    return NextResponse.json(
      { error: "Provide a suggestion type and a name." },
      { status: 400 },
    );
  }

  const categories = Array.isArray(body?.categories)
    ? body.categories
        .map((category) => ({
          id: trimString(category.id),
          name: trimString(category.name),
          description: trimString(category.description),
        }))
        .filter((category) => category.id && category.name)
        .slice(0, 20)
    : [];

  if (type === "dish" && !categories.length) {
    return NextResponse.json(
      { error: "Create a category before generating a dish." },
      { status: 400 },
    );
  }

  const currentCategory = categories.find(
    (category) => category.id === body?.currentCategoryId,
  );
  const imageOptions =
    type === "dish"
      ? getDishImageOptions({
          name,
          categoryName: currentCategory?.name,
          categoryDescription: currentCategory?.description,
          limit: 12,
        })
      : [];
  const imageUrls = imageOptions.map((image) => image.url);
  const schema =
    type === "category"
      ? categorySchema()
      : dishSchema(categories.map((category) => category.id), imageUrls);
  const userPrompt =
    type === "category"
      ? {
          type,
          requestedName: name,
        }
      : {
          type,
          requestedName: name,
          currentCategoryId: body?.currentCategoryId || "",
          categories,
          allowedImageOptions: imageOptions.map((image) => ({
            label: image.label,
            subtitle: image.subtitle,
            description: image.description,
            tags: image.tags,
            url: image.url,
          })),
        };

  const openAIResponse = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: [
        {
          role: "system",
          content:
            "You generate polished restaurant menu admin drafts. Keep copy concise, sensory, and usable without extra editing. Use the requested name as the anchor. For dish images, choose the allowed image option whose label, tags, and description best match the dish. Do not invent external image URLs.",
        },
        {
          role: "user",
          content: JSON.stringify(userPrompt),
        },
      ],
      max_output_tokens: 700,
      store: false,
      text: {
        format: {
          type: "json_schema",
          name: `${type}_menu_suggestion`,
          strict: true,
          schema,
        },
      },
    }),
  });

  const responseBody = await openAIResponse.json().catch(() => null) as OpenAIResponseBody | null;

  if (!openAIResponse.ok || !responseBody) {
    return NextResponse.json(
      {
        error:
          responseBody?.error?.message ||
          "OpenAI could not generate this suggestion.",
      },
      { status: 502 },
    );
  }

  const rawText = extractResponseText(responseBody);
  let parsed: unknown = null;

  try {
    parsed = rawText ? JSON.parse(rawText) as unknown : null;
  } catch {
    return NextResponse.json(
      { error: "OpenAI returned an unreadable suggestion." },
      { status: 502 },
    );
  }

  const suggestion =
    type === "category"
      ? sanitizeCategorySuggestion(parsed, name)
      : sanitizeDishSuggestion({
          value: parsed,
          fallbackName: name,
          categories,
          currentCategoryId: body?.currentCategoryId,
          imageUrls,
        });

  return NextResponse.json({ suggestion });
}
