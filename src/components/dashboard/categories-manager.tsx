"use client";

import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, TextareaField } from "@/components/ui/field";
import { useAuth } from "@/components/auth/auth-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  createCategory,
  deleteCategory,
  updateCategory,
} from "@/lib/firebase/firestore";
import { canAccessAI } from "@/lib/plans";
import { Category, SubscriptionTier, UserProfile } from "@/types";

const emptyDraft = {
  name: "",
  description: "",
};

export function CategoriesManager({
  initialCategories,
  restaurantId,
  plan,
  userProfile,
  firebaseReady,
}: {
  initialCategories: Category[];
  restaurantId: string;
  plan: SubscriptionTier;
  userProfile: UserProfile | null;
  firebaseReady: boolean;
}) {
  const { user } = useAuth();
  const { t } = useLocale();
  const [categories, setCategories] = useState(
    [...initialCategories].sort((a, b) => a.sortOrder - b.sortOrder),
  );
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [isFormExpanded, setIsFormExpanded] = useState(false);
  const aiUnlocked = canAccessAI(plan, userProfile);

  const editingCategory = useMemo(
    () => categories.find((category) => category.id === editingId),
    [categories, editingId],
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);

    if (!aiUnlocked) {
      setStatus("AI generation unlocks on Growth.");
      return;
    }

    if (!draft.name.trim()) {
      setStatus("Category name is required.");
      return;
    }

    if (editingCategory) {
      const next = categories.map((category) =>
        category.id === editingCategory.id ? { ...category, ...draft } : category,
      );
      setCategories(next);
      if (firebaseReady) {
        await updateCategory(editingCategory.id, draft);
      }
      setStatus(firebaseReady ? "Category updated." : "Demo mode: category updated locally.");
      setEditingId(null);
      setDraft(emptyDraft);
      return;
    }

    const nextCategory: Category = {
      id: `cat_${crypto.randomUUID()}`,
      restaurantId,
      name: draft.name,
      description: draft.description,
      sortOrder: categories.length + 1,
      isVisible: true,
      createdAt: new Date().toISOString(),
    };

    if (firebaseReady) {
      const id = await createCategory({
        restaurantId,
        name: nextCategory.name,
        description: nextCategory.description,
        sortOrder: nextCategory.sortOrder,
        isVisible: true,
      });
      nextCategory.id = id;
    }

    setCategories([...categories, nextCategory]);
    setDraft(emptyDraft);
    setStatus(firebaseReady ? "Category created." : "Demo mode: category created locally.");
  }

  async function toggleVisible(category: Category) {
    const nextCategory = { ...category, isVisible: !category.isVisible };
    setCategories((current) =>
      current.map((item) => (item.id === category.id ? nextCategory : item)),
    );
    if (firebaseReady) {
      await updateCategory(category.id, { isVisible: nextCategory.isVisible });
    }
  }

  async function removeCategory(category: Category) {
    setCategories((current) => current.filter((item) => item.id !== category.id));
    if (firebaseReady) {
      await deleteCategory(category.id);
    }
    setStatus(firebaseReady ? "Category deleted." : "Demo mode: category deleted locally.");
  }

  async function persistSort(nextCategories: Category[]) {
    setCategories(nextCategories);
    if (firebaseReady) {
      await Promise.all(
        nextCategories.map((category, index) =>
          updateCategory(category.id, { sortOrder: index + 1 }),
        ),
      );
    }
  }

  async function generateCategoryWithAi() {
    setStatus(null);

    if (!draft.name.trim()) {
      setStatus("Add a category name first, then generate with AI.");
      return;
    }

    if (!user || !firebaseReady) {
      setStatus("Sign in before generating with AI.");
      return;
    }

    setAiBusy(true);

    try {
      const response = await fetch("/api/ai/menu-suggestion", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify({
          type: "category",
          name: draft.name,
        }),
      });
      const payload = await response.json() as {
        suggestion?: {
          name?: string;
          description?: string;
        };
        error?: string;
      };

      if (!response.ok || !payload.suggestion) {
        throw new Error(payload.error || "AI could not generate a category.");
      }

      setDraft((current) => ({
        ...current,
        name: payload.suggestion?.name || current.name,
        description: payload.suggestion?.description || current.description,
      }));
      setStatus("AI suggestion added. Review it before creating the category.");
    } catch (caught) {
      setStatus(
        caught instanceof Error
          ? caught.message
          : "AI could not generate a category.",
      );
    } finally {
      setAiBusy(false);
    }
  }

  function dropOn(targetId: string) {
    if (!draggingId || draggingId === targetId) {
      return;
    }

    const fromIndex = categories.findIndex((category) => category.id === draggingId);
    const toIndex = categories.findIndex((category) => category.id === targetId);
    const next = [...categories];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    void persistSort(
      next.map((category, index) => ({
        ...category,
        sortOrder: index + 1,
      })),
    );
    setDraggingId(null);
  }

  return (
    <div className="grid gap-6">
      <form
        className={`overflow-hidden rounded-lg border shadow-sm transition-colors ${
          isFormExpanded
            ? "border-brand-charcoal/10 bg-white"
            : "border-brand-navy bg-brand-navy"
        }`}
        onSubmit={onSubmit}
      >
        <button
          type="button"
          aria-controls="category-form-fields"
          aria-expanded={isFormExpanded}
          className={`flex w-full items-center justify-between gap-4 p-5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand-mint ${
            isFormExpanded
              ? "text-brand-charcoal hover:bg-brand-cream"
              : "text-white hover:bg-brand-charcoal"
          }`}
          onClick={() => setIsFormExpanded((current) => !current)}
        >
          <span>
            <span className="block text-lg font-semibold">
              {editingCategory
                ? t("categories.edit", "Edit category")
                : t("categories.create", "Create category")}
            </span>
            {!isFormExpanded ? (
              <span className="mt-1 block text-sm text-white/70">
                {t(
                  "categories.expand",
                  "Expand to add a new menu category.",
                )}
              </span>
            ) : null}
          </span>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10">
            {isFormExpanded ? (
              <ChevronUp className="size-5" />
            ) : (
              <ChevronDown className="size-5" />
            )}
          </span>
        </button>
        {isFormExpanded ? (
          <div id="category-form-fields" className="border-t border-brand-charcoal/10 p-5">
            <div className="grid gap-4">
          <Field
            label={t("common.name", "Name")}
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.target.value }))
            }
          />
          {!editingCategory ? (
            <div className="-mt-2">
              {aiUnlocked ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={aiBusy}
                  onClick={generateCategoryWithAi}
                >
                  {aiBusy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  {t("common.generateAi", "Generate with AI")}
                </Button>
              ) : (
                <p className="rounded-lg border border-brand-charcoal/10 bg-brand-cream px-3 py-2 text-sm font-semibold text-brand-charcoal/70">
                  {t(
                    "common.aiGrowth",
                    "AI generation unlocks on Growth.",
                  )}
                </p>
              )}
            </div>
          ) : null}
          <TextareaField
            label={t("common.description", "Description")}
            value={draft.description}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />
            </div>
            {status ? (
              <p className="mt-4 rounded-lg border border-brand-charcoal/10 bg-brand-cream px-3 py-2 text-sm font-semibold text-brand-charcoal/80">
                {status}
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button type="submit">
                <Plus className="size-4" />
                {editingCategory
                  ? t("common.save", "Save")
                  : t("common.create", "Create")}
              </Button>
              {editingCategory ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditingId(null);
                    setDraft(emptyDraft);
                  }}
                >
                  {t("common.cancel", "Cancel")}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </form>

      <div className="rounded-lg border border-brand-charcoal/10 bg-white shadow-sm">
        <div className="border-b border-brand-charcoal/10 p-5">
          <h2 className="text-lg font-semibold text-brand-charcoal">
            {t("categories.menuOrder", "Menu order")}
          </h2>
          <p className="mt-1 text-sm text-brand-charcoal/60">
            {t(
              "categories.orderDescription",
              "Drag categories to reorder the public sticky navigation.",
            )}
          </p>
        </div>
        <div className="divide-y divide-brand-charcoal/10">
          {categories.map((category) => (
            <div
              key={category.id}
              draggable
              onDragStart={() => setDraggingId(category.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => dropOn(category.id)}
              className="grid gap-4 p-4 sm:grid-cols-[1fr_auto]"
            >
              <div className="flex items-start gap-3">
                <span className="mt-1 cursor-grab text-brand-charcoal/45">
                  <GripVertical className="size-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-brand-charcoal">{category.name}</h3>
                    <span className="rounded-full bg-brand-mint/20 px-2 py-1 text-xs font-semibold text-brand-charcoal/70">
                      #{category.sortOrder}
                    </span>
                    <span className="rounded-full bg-brand-mint/25 px-2 py-1 text-xs font-semibold text-brand-navy">
                      {category.isVisible
                        ? t("common.visible", "Visible")
                        : t("common.hidden", "Hidden")}
                    </span>
                  </div>
                  <p className="mt-1 text-sm leading-6 text-brand-charcoal/70">
                    {category.description}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => toggleVisible(category)}
                >
                  {category.isVisible
                    ? t("common.hide", "Hide")
                    : t("common.show", "Show")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditingId(category.id);
                    setIsFormExpanded(true);
                    setDraft({
                      name: category.name,
                      description: category.description,
                    });
                  }}
                >
                  <Pencil className="size-4" />
                  {t("common.edit", "Edit")}
                </Button>
                <Button variant="ghost" onClick={() => removeCategory(category)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
