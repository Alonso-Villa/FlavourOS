"use client";

import {
  ChevronDown,
  ChevronUp,
  ImageUp,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, TextareaField } from "@/components/ui/field";
import { useAuth } from "@/components/auth/auth-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  canAccessAI,
  canUploadVideos,
  canUploadWithinStorage,
  canUse,
} from "@/lib/plans";
import { createDish, deleteDish, updateDish } from "@/lib/firebase/firestore";
import {
  deleteRestaurantAssetByUrl,
  uploadRestaurantAsset,
} from "@/lib/firebase/storage";
import { formatCurrency } from "@/lib/utils";
import { Category, Dish, Restaurant, UserProfile } from "@/types";

type DishDraft = {
  name: string;
  subtitle: string;
  description: string;
  price: string;
  categoryId: string;
  imageUrl: string;
  videoUrl: string;
  isAvailable: boolean;
  isFeatured: boolean;
  sortOrder: string;
};

function draftFromDish(dish?: Dish): DishDraft {
  return {
    name: dish?.name || "",
    subtitle: dish?.subtitle || "",
    description: dish?.description || "",
    price: dish ? String(dish.price) : "",
    categoryId: dish?.categoryId || "",
    imageUrl: dish?.imageUrl || "",
    videoUrl: dish?.videoUrl || "",
    isAvailable: dish?.isAvailable ?? true,
    isFeatured: dish?.isFeatured ?? false,
    sortOrder: dish ? String(dish.sortOrder) : "1",
  };
}

function isDirectVideoUrl(url?: string) {
  if (!url) {
    return false;
  }

  try {
    const parsed = new URL(url);
    return /\.(mp4|webm|ogg|mov)$/i.test(parsed.pathname);
  } catch {
    return /\.(mp4|webm|ogg|mov)(\?|$)/i.test(url);
  }
}

function useObjectUrl(file: File | null) {
  const url = useMemo(() => {
    if (!file) {
      return null;
    }

    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    if (!url) {
      return;
    }

    return () => URL.revokeObjectURL(url);
  }, [url]);

  return url;
}

function MediaPicker({
  label,
  description,
  accept,
  previewUrl,
  selectedFile,
  mediaType,
  onSelect,
  onRemove,
}: {
  label: string;
  description: string;
  accept: string;
  previewUrl?: string;
  selectedFile: File | null;
  mediaType: "image" | "video";
  onSelect: (file: File | null) => void;
  onRemove: () => void;
}) {
  const { t } = useLocale();
  const Icon = mediaType === "video" ? Video : ImageUp;
  const selectedPreviewUrl = useObjectUrl(selectedFile);
  const activePreviewUrl = selectedPreviewUrl || previewUrl;
  const playableVideo =
    mediaType === "video" &&
    (Boolean(selectedPreviewUrl) || isDirectVideoUrl(activePreviewUrl));

  return (
    <div className="grid gap-3 rounded-lg border border-brand-charcoal/10 bg-brand-cream p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-brand-charcoal">{label}</p>
          <p className="mt-1 text-xs leading-5 text-brand-charcoal/60">
            {description}
          </p>
        </div>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy">
          <Icon className="size-4" />
        </span>
      </div>

      {activePreviewUrl ? (
        <div className="overflow-hidden rounded-lg border border-brand-charcoal/10 bg-white">
          {playableVideo ? (
            <video
              className="h-40 w-full object-cover"
              controls
              playsInline
              src={activePreviewUrl}
            />
          ) : mediaType === "video" ? (
            <div className="grid h-40 place-items-center p-4 text-center text-sm font-semibold text-brand-charcoal/60">
              Saved video link. Replace it with an uploaded video when ready.
            </div>
          ) : (
            <img alt="" className="h-40 w-full object-cover" src={activePreviewUrl} />
          )}
        </div>
      ) : (
        <div className="grid h-40 place-items-center rounded-lg border border-dashed border-brand-charcoal/15 bg-white text-sm font-semibold text-brand-charcoal/45">
          {t("common.noneSelected", `No ${mediaType} selected`)}
        </div>
      )}

      {selectedFile ? (
        <p className="truncate text-xs font-semibold text-brand-navy">
          {t("common.readyUpload", "Ready to upload:")} {selectedFile.name}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-navy px-3 text-sm font-semibold text-white transition hover:bg-brand-charcoal">
          <Icon className="size-4" />
          {activePreviewUrl || selectedFile
            ? t("common.replace", "Replace")
            : t("common.choose", "Choose")}{" "}
          {mediaType}
          <input
            className="sr-only"
            type="file"
            accept={accept}
            onChange={(event) => onSelect(event.target.files?.[0] || null)}
          />
        </label>
        {activePreviewUrl || selectedFile ? (
          <Button type="button" variant="secondary" onClick={onRemove}>
            <Trash2 className="size-4" />
            {t("common.remove", "Remove")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function DishesManager({
  restaurant,
  categories,
  initialDishes,
  userProfile,
  firebaseReady,
}: {
  restaurant: Restaurant;
  categories: Category[];
  initialDishes: Dish[];
  userProfile: UserProfile | null;
  firebaseReady: boolean;
}) {
  const { user } = useAuth();
  const { t } = useLocale();
  const [dishes, setDishes] = useState(
    [...initialDishes].sort((a, b) => a.sortOrder - b.sortOrder),
  );
  const [draft, setDraft] = useState<DishDraft>(() => ({
    ...draftFromDish(),
    categoryId: categories[0]?.id || "",
  }));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [isFormExpanded, setIsFormExpanded] = useState(false);
  const videosUnlocked = canUploadVideos(restaurant.plan, userProfile);
  const aiUnlocked = canAccessAI(restaurant.plan, userProfile);
  const featuredUnlocked = canUse(restaurant.plan, "featuredDishes");

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const editingDish = useMemo(
    () => dishes.find((dish) => dish.id === editingId),
    [dishes, editingId],
  );

  async function submitDish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);

    if (!draft.name.trim() || !draft.categoryId) {
      setStatus("Dish name and category are required.");
      return;
    }

    const ownerId = user?.uid || restaurant.ownerId;
    let imageUrl = draft.imageUrl;
    let videoUrl = videosUnlocked ? draft.videoUrl : "";
    const uploadBytes = (imageFile?.size || 0) + (videoFile?.size || 0);

    if (
      uploadBytes > 0 &&
      !canUploadWithinStorage({
        plan: restaurant.plan,
        storageUsedBytes: restaurant.storageUsedBytes || 0,
        uploadBytes,
      })
    ) {
      setStatus("This upload would exceed the storage limit for the current plan.");
      return;
    }

    if (imageFile && firebaseReady) {
      imageUrl = await uploadRestaurantAsset({
        file: imageFile,
        ownerId,
        restaurantId: restaurant.id,
        kind: "dish",
      });
    }

    if (videoFile && firebaseReady && videosUnlocked) {
      videoUrl = await uploadRestaurantAsset({
        file: videoFile,
        ownerId,
        restaurantId: restaurant.id,
        kind: "dish-video",
      });
    }

    if (firebaseReady && editingDish) {
      if (editingDish.imageUrl && editingDish.imageUrl !== imageUrl) {
        await deleteRestaurantAssetByUrl(editingDish.imageUrl).catch(() => undefined);
      }

      if (editingDish.videoUrl && editingDish.videoUrl !== videoUrl) {
        await deleteRestaurantAssetByUrl(editingDish.videoUrl).catch(() => undefined);
      }
    }

    const payload: Omit<Dish, "id" | "createdAt"> = {
      restaurantId: restaurant.id,
      categoryId: draft.categoryId,
      name: draft.name,
      subtitle: draft.subtitle,
      description: draft.description,
      imageUrl,
      videoUrl,
      price: Number(draft.price || 0),
      isAvailable: draft.isAvailable,
      isFeatured: featuredUnlocked ? draft.isFeatured : false,
      sortOrder: Number(draft.sortOrder || dishes.length + 1),
    };

    if (editingId) {
      const next = dishes.map((dish) =>
        dish.id === editingId ? { ...dish, ...payload } : dish,
      );
      setDishes(next);
      if (firebaseReady) {
        await updateDish(editingId, payload);
      }
      setStatus(firebaseReady ? "Dish updated." : "Demo mode: dish updated locally.");
      setEditingId(null);
      setDraft(draftFromDish(undefined));
      setImageFile(null);
      setVideoFile(null);
      return;
    }

    const nextDish: Dish = {
      id: `dish_${crypto.randomUUID()}`,
      ...payload,
      createdAt: new Date().toISOString(),
    };

    if (firebaseReady) {
      nextDish.id = await createDish(payload);
    }

    setDishes((current) => [...current, nextDish]);
    setDraft(draftFromDish(undefined));
    setImageFile(null);
    setVideoFile(null);
    setStatus(firebaseReady ? "Dish created." : "Demo mode: dish created locally.");
  }

  async function removeDish(dish: Dish) {
    setDishes((current) => current.filter((item) => item.id !== dish.id));
    if (firebaseReady) {
      await Promise.all([
        deleteRestaurantAssetByUrl(dish.imageUrl).catch(() => undefined),
        deleteRestaurantAssetByUrl(dish.videoUrl).catch(() => undefined),
      ]);
      await deleteDish(dish.id);
    }
  }

  function updateDraft<Key extends keyof DishDraft>(key: Key, value: DishDraft[Key]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function generateDishWithAi() {
    setStatus(null);

    if (!aiUnlocked) {
      setStatus("AI generation unlocks on Growth.");
      return;
    }

    if (!draft.name.trim()) {
      setStatus("Add a dish name first, then generate with AI.");
      return;
    }

    if (!categories.length) {
      setStatus("Create a category before generating a dish.");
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
          type: "dish",
          name: draft.name,
          currentCategoryId: draft.categoryId,
          categories: categories.map((category) => ({
            id: category.id,
            name: category.name,
            description: category.description,
          })),
        }),
      });
      const payload = await response.json() as {
        suggestion?: {
          name?: string;
          subtitle?: string;
          description?: string;
          price?: number;
          categoryId?: string;
          imageUrl?: string;
        };
        error?: string;
      };

      if (!response.ok || !payload.suggestion) {
        throw new Error(payload.error || "AI could not generate a dish.");
      }

      setDraft((current) => ({
        ...current,
        name: payload.suggestion?.name || current.name,
        subtitle: payload.suggestion?.subtitle || current.subtitle,
        description: payload.suggestion?.description || current.description,
        price:
          typeof payload.suggestion?.price === "number"
            ? String(payload.suggestion.price)
            : current.price,
        categoryId: payload.suggestion?.categoryId || current.categoryId,
        imageUrl: payload.suggestion?.imageUrl || current.imageUrl,
      }));
      setImageFile(null);
      setStatus("AI suggestion added. Review it before creating the dish.");
    } catch (caught) {
      setStatus(
        caught instanceof Error ? caught.message : "AI could not generate a dish.",
      );
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <form
        className={`overflow-hidden rounded-lg border shadow-sm transition-colors ${
          isFormExpanded
            ? "border-brand-charcoal/10 bg-white"
            : "border-brand-navy bg-brand-navy"
        }`}
        onSubmit={submitDish}
      >
        <button
          type="button"
          aria-controls="dish-form-fields"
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
              {editingId
                ? t("dishes.edit", "Edit dish")
                : t("dishes.create", "Create dish")}
            </span>
            {!isFormExpanded ? (
              <span className="mt-1 block text-sm text-white/70">
                {t(
                  "dishes.expand",
                  "Expand to add a new dish to the menu.",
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
          <div id="dish-form-fields" className="border-t border-brand-charcoal/10 p-5">
            <div className="grid gap-4">
          <Field
            label={t("common.name", "Name")}
            value={draft.name}
            onChange={(event) => updateDraft("name", event.target.value)}
          />
          {!editingId ? (
            <div className="-mt-2">
              {aiUnlocked ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={aiBusy}
                  onClick={generateDishWithAi}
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
          <Field
            label={t("dishes.subtitle", "Subtitle")}
            value={draft.subtitle}
            onChange={(event) => updateDraft("subtitle", event.target.value)}
          />
          <TextareaField
            label={t("common.description", "Description")}
            value={draft.description}
            onChange={(event) => updateDraft("description", event.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t("dishes.price", "Price")}
              type="number"
              min="0"
              step="0.01"
              value={draft.price}
              onChange={(event) => updateDraft("price", event.target.value)}
            />
            <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
              {t("dishes.category", "Category")}
              <select
                className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm text-brand-charcoal outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                value={draft.categoryId}
                onChange={(event) => updateDraft("categoryId", event.target.value)}
              >
                <option value="">
                  {t("dishes.selectCategory", "Select category")}
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <MediaPicker
            label={t("dishes.photo", "Dish photo")}
            description={t(
              "dishes.photoDescription",
              "Upload, replace, or remove the image shown on the public menu.",
            )}
            accept="image/*"
            mediaType="image"
            previewUrl={draft.imageUrl}
            selectedFile={imageFile}
            onSelect={setImageFile}
            onRemove={() => {
              setImageFile(null);
              updateDraft("imageUrl", "");
            }}
          />
          {videosUnlocked ? (
            <MediaPicker
              label={t("dishes.video", "Dish video")}
              description={t(
                "dishes.videoDescription",
                "Growth media: upload a short dish video for richer menu presentation.",
              )}
              accept="video/*"
              mediaType="video"
              previewUrl={draft.videoUrl}
              selectedFile={videoFile}
              onSelect={setVideoFile}
              onRemove={() => {
                setVideoFile(null);
                updateDraft("videoUrl", "");
              }}
            />
          ) : (
            <div className="rounded-lg border border-brand-charcoal/10 bg-brand-cream p-3 text-sm text-brand-charcoal/70">
              {t(
                "dishes.videoGrowth",
                "Video uploads unlock on Growth.",
              )}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field
              label={t("dishes.sortOrder", "Sort order")}
              type="number"
              min="1"
              value={draft.sortOrder}
              onChange={(event) => updateDraft("sortOrder", event.target.value)}
            />
            <label className="flex items-center gap-3 rounded-lg border border-brand-charcoal/10 bg-brand-cream px-3 py-3 text-sm font-semibold text-brand-charcoal">
              <input
                type="checkbox"
                checked={draft.isAvailable}
                onChange={(event) => updateDraft("isAvailable", event.target.checked)}
              />
              {t("common.available", "Available")}
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-brand-charcoal/10 bg-brand-cream px-3 py-3 text-sm font-semibold text-brand-charcoal">
              <input
                type="checkbox"
                disabled={!featuredUnlocked}
                checked={featuredUnlocked && draft.isFeatured}
                onChange={(event) => updateDraft("isFeatured", event.target.checked)}
              />
              {t("dishes.featured", "Featured")}
            </label>
          </div>
            </div>
            {status ? (
              <p className="mt-4 rounded-lg border border-brand-charcoal/10 bg-brand-cream px-3 py-2 text-sm font-semibold text-brand-charcoal/80">
                {status}
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button type="submit">
                <Plus className="size-4" />
                {editingId
                  ? t("common.save", "Save dish")
                  : t("dishes.create", "Create dish")}
              </Button>
              {editingId ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditingId(null);
                    setDraft(draftFromDish(undefined));
                    setImageFile(null);
                    setVideoFile(null);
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
            {t("dishes.library", "Dish library")}
          </h2>
          <p className="mt-1 text-sm text-brand-charcoal/60">
            {t(
              "dishes.libraryDescription",
              "Photos, availability, featured states, and category mapping.",
            )}
          </p>
        </div>
        <div className="grid gap-0 divide-y divide-brand-charcoal/10">
          {dishes.map((dish) => (
            <article key={dish.id} className="grid gap-4 p-4 md:grid-cols-[140px_1fr_auto]">
              <div className="aspect-[4/3] overflow-hidden rounded-lg bg-brand-mint/20">
                {dish.imageUrl ? (
                  <img
                    alt={dish.name}
                    className="h-full w-full object-cover"
                    src={dish.imageUrl}
                  />
                ) : (
                  <div className="grid h-full place-items-center text-brand-charcoal/45">
                    <ImageUp className="size-8" />
                  </div>
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-brand-charcoal">{dish.name}</h3>
                  {dish.isFeatured ? (
                    <span className="rounded-full bg-brand-mint/25 px-2 py-1 text-xs font-bold text-brand-navy">
                      {t("dishes.featured", "Featured")}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-brand-mint/20 px-2 py-1 text-xs font-bold text-brand-charcoal/70">
                    {dish.isAvailable
                      ? t("common.available", "Available")
                      : t("common.unavailable", "Unavailable")}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-brand-charcoal/60">
                  {dish.subtitle} · {categoryById.get(dish.categoryId)?.name}
                </p>
                <p className="mt-2 max-w-xl text-sm leading-6 text-brand-charcoal/70">
                  {dish.description}
                </p>
                <p className="mt-2 text-sm font-semibold text-brand-charcoal">
                  {formatCurrency(dish.price)}
                </p>
              </div>
              <div className="flex flex-row gap-2 md:flex-col">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditingId(dish.id);
                    setIsFormExpanded(true);
                    setDraft(draftFromDish(dish));
                    setImageFile(null);
                    setVideoFile(null);
                  }}
                >
                  <Pencil className="size-4" />
                  {t("common.edit", "Edit")}
                </Button>
                <Button variant="ghost" onClick={() => removeDish(dish)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
