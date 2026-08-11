"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { MenuHeroPreview } from "@/components/menu/menu-hero-preview";
import { Button } from "@/components/ui/button";
import { Field, TextareaField } from "@/components/ui/field";
import { upsertRestaurant } from "@/lib/firebase/firestore";
import {
  deleteRestaurantAssetByUrl,
  uploadRestaurantAsset,
} from "@/lib/firebase/storage";
import { canUploadVideos, canUploadWithinStorage } from "@/lib/plans";
import {
  getRestaurantSocialLinks,
  isHttpUrl,
  normalizeRestaurantLinks,
  sanitizeRestaurantLinks,
  sanitizeRestaurantSocialLinks,
} from "@/lib/restaurant-links";
import { slugify } from "@/lib/utils";
import { Restaurant, UserProfile } from "@/types";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ExternalLink,
  HomeIcon,
  ImageUp,
  Link as LinkIcon,
  Plus,
  Save,
  Trash2,
  Video
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

const platformDisplayUrl = "https://FlavourOS.com/menu/";

const urlFieldSchema = z
  .string()
  .trim()
  .max(2048, "Keep links under 2,048 characters.")
  .refine((value) => value === "" || isHttpUrl(value), {
    message: "Use a valid website link.",
  });

const namedLinkSchema = z
  .object({
    id: z.string().optional(),
    label: z.string().trim().max(48, "Keep link names under 48 characters."),
    url: urlFieldSchema,
  })
  .superRefine((value, context) => {
    if (value.label && !value.url) {
      context.addIssue({
        code: "custom",
        message: "Add a URL for this link.",
        path: ["url"],
      });
    }

    if (value.url && !value.label) {
      context.addIssue({
        code: "custom",
        message: "Add a name for this link.",
        path: ["label"],
      });
    }
  });

const restaurantSchema = z.object({
  name: z.string().min(2, "Restaurant name is required."),
  slug: z.string().min(2, "Restaurant URL is required.").regex(/^[a-z0-9-]+$/, {
    message: "Use lowercase letters, numbers, and dashes.",
  }),
  description: z.string().min(12, "Add a short menu description."),
  logo: z.string().url("Use a valid URL.").or(z.literal("")),
  coverImage: z.string().url("Use a valid URL.").or(z.literal("")),
  coverVideo: z.string().url("Use a valid URL.").or(z.literal("")),
  socialLinks: z.object({
    instagram: urlFieldSchema,
    facebook: urlFieldSchema,
    linkedin: urlFieldSchema,
    custom: z.array(namedLinkSchema).max(8, "Use up to 8 custom social links."),
  }),
  actionLinks: z.array(namedLinkSchema).max(8, "Use up to 8 action links."),
});

type RestaurantValues = z.infer<typeof restaurantSchema>;

function createFormLink(label = "") {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `link_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    label,
    url: "",
  };
}

function defaultFormLinks(
  links: ReturnType<typeof normalizeRestaurantLinks>,
  fallbackPrefix: string,
) {
  if (links.length) {
    return links;
  }

  return [
    {
      id: `${fallbackPrefix}_new_0`,
      label: "",
      url: "",
    },
  ];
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
  onRemove?: () => void;
}) {
  const { t } = useLocale();
  const Icon = mediaType === "video" ? Video : ImageUp;
  const mediaLabel =
    mediaType === "video"
      ? t("common.video", "video")
      : t("common.image", "image");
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
              className="h-36 w-full object-cover"
              controls
              playsInline
              src={activePreviewUrl}
            />
          ) : mediaType === "video" ? (
            <div className="grid h-36 place-items-center p-4 text-center text-sm font-semibold text-brand-charcoal/60">
              {t(
                "profile.savedVideo",
                "Saved video link. Replace it with an uploaded video when ready.",
              )}
            </div>
          ) : (
            <img alt="" className="h-36 w-full object-cover" src={activePreviewUrl} />
          )}
        </div>
      ) : (
        <div className="grid h-36 place-items-center rounded-lg border border-dashed border-brand-charcoal/15 bg-white text-sm font-semibold text-brand-charcoal/45">
          {t("profile.noMedia", "No media selected")}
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
          {mediaLabel}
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

export function RestaurantProfileForm({
  restaurant,
  userProfile,
}: {
  restaurant: Restaurant;
  userProfile: UserProfile | null;
}) {
  const { user, firebaseReady } = useAuth();
  const { t } = useLocale();
  const socialLinks = getRestaurantSocialLinks(restaurant.socialLinks);
  const actionLinks = normalizeRestaurantLinks(restaurant.actionLinks, "action");
  const [preview, setPreview] = useState(restaurant);
  const [status, setStatus] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverVideoFile, setCoverVideoFile] = useState<File | null>(null);
  const videosUnlocked = canUploadVideos(restaurant.plan, userProfile);
  const logoPreviewUrl = useObjectUrl(logoFile);
  const coverImagePreviewUrl = useObjectUrl(coverFile);
  const coverVideoPreviewUrl = useObjectUrl(coverVideoFile);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RestaurantValues>({
    resolver: zodResolver(restaurantSchema),
    defaultValues: {
      name: restaurant.name,
      slug: restaurant.slug,
      description: restaurant.description,
      logo: restaurant.logo,
      coverImage: restaurant.coverVideo && videosUnlocked ? "" : restaurant.coverImage,
      coverVideo: videosUnlocked ? restaurant.coverVideo || "" : "",
      socialLinks: {
        instagram: socialLinks.instagram,
        facebook: socialLinks.facebook,
        linkedin: socialLinks.linkedin,
        custom: defaultFormLinks(socialLinks.custom, "social_custom"),
      },
      actionLinks: defaultFormLinks(actionLinks, "action"),
    },
  });

  const {
    fields: customSocialFields,
    append: appendCustomSocialLink,
    remove: removeCustomSocialLink,
  } = useFieldArray({
    control,
    name: "socialLinks.custom",
  });
  const {
    fields: actionLinkFields,
    append: appendActionLink,
    remove: removeActionLink,
  } = useFieldArray({
    control,
    name: "actionLinks",
  });

  const watched = useWatch({ control });
  const watchedLogo =
    logoPreviewUrl || (typeof watched.logo === "string" ? watched.logo : preview.logo);
  const watchedCoverImage =
    coverImagePreviewUrl ||
    (typeof watched.coverImage === "string" ? watched.coverImage : preview.coverImage);
  const watchedCoverVideo =
    coverVideoPreviewUrl ||
    (typeof watched.coverVideo === "string"
      ? watched.coverVideo
      : preview.coverVideo || "");
  const previewSocialLinks = sanitizeRestaurantSocialLinks(watched.socialLinks);
  const previewActionLinks = sanitizeRestaurantLinks(
    watched.actionLinks,
    "action_preview",
  );
  const customSocialError = errors.socialLinks?.custom;
  const actionLinksError = errors.actionLinks;
  const livePreviewRestaurant: Restaurant = {
    ...preview,
    name: typeof watched.name === "string" ? watched.name : preview.name,
    slug: typeof watched.slug === "string" ? watched.slug : preview.slug,
    description:
      typeof watched.description === "string"
        ? watched.description
        : preview.description,
    logo: watchedLogo || "",
    coverImage: watchedCoverImage || "",
    coverVideo: watchedCoverVideo || "",
    socialLinks: previewSocialLinks,
    actionLinks: previewActionLinks,
  };
  const slugRegistration = register("slug", {
    onChange: (event) => {
      const nextSlug = slugify(event.target.value);
      setValue("slug", nextSlug, { shouldValidate: true });
      setPreview((current) => ({
        ...current,
        slug: nextSlug,
      }));
    },
  });

  async function onSubmit(values: RestaurantValues) {
    setStatus(null);
    const ownerId = user?.uid || restaurant.ownerId;
    let logo = values.logo || restaurant.logo;
    let coverImage = values.coverImage || "";
    let coverVideo = videosUnlocked ? values.coverVideo || "" : "";
    const uploadBytes =
      (logoFile?.size || 0) +
      (coverFile?.size || 0) +
      (coverVideoFile?.size || 0);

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

    if (logoFile && firebaseReady) {
      logo = await uploadRestaurantAsset({
        file: logoFile,
        ownerId,
        restaurantId: restaurant.id,
        kind: "logo",
      });
      setValue("logo", logo);
    }

    if (coverFile && firebaseReady) {
      coverImage = await uploadRestaurantAsset({
        file: coverFile,
        ownerId,
        restaurantId: restaurant.id,
        kind: "cover",
      });
      setValue("coverImage", coverImage);
      setValue("coverVideo", "");
      coverVideo = "";

      if (restaurant.coverImage && restaurant.coverImage !== coverImage) {
        await deleteRestaurantAssetByUrl(restaurant.coverImage).catch(() => undefined);
      }

      if (restaurant.coverVideo) {
        await deleteRestaurantAssetByUrl(restaurant.coverVideo).catch(() => undefined);
      }
    }

    if (coverVideoFile && firebaseReady && videosUnlocked) {
      coverVideo = await uploadRestaurantAsset({
        file: coverVideoFile,
        ownerId,
        restaurantId: restaurant.id,
        kind: "cover-video",
      });
      setValue("coverVideo", coverVideo);
      setValue("coverImage", "");
      coverImage = "";

      if (restaurant.coverVideo && restaurant.coverVideo !== coverVideo) {
        await deleteRestaurantAssetByUrl(restaurant.coverVideo).catch(() => undefined);
      }

      if (restaurant.coverImage) {
        await deleteRestaurantAssetByUrl(restaurant.coverImage).catch(() => undefined);
      }
    }

    if (firebaseReady && !coverImage && restaurant.coverImage) {
      await deleteRestaurantAssetByUrl(restaurant.coverImage).catch(() => undefined);
    }

    if (firebaseReady && !coverVideo && restaurant.coverVideo) {
      await deleteRestaurantAssetByUrl(restaurant.coverVideo).catch(() => undefined);
    }

    const nextRestaurant = {
      ...restaurant,
      name: values.name,
      slug: values.slug,
      description: values.description,
      logo,
      coverImage,
      coverVideo,
      socialLinks: sanitizeRestaurantSocialLinks(values.socialLinks),
      actionLinks: sanitizeRestaurantLinks(values.actionLinks, "action"),
      ownerId,
      updatedAt: new Date().toISOString(),
    };

    setPreview(nextRestaurant);
    setLogoFile(null);
    setCoverFile(null);
    setCoverVideoFile(null);

    if (firebaseReady) {
      await upsertRestaurant(nextRestaurant);
      setStatus(t("profile.saved", "Restaurant profile saved."));
      return;
    }

    setStatus(
      t(
        "profile.demoSaved",
        "Demo mode: profile changes are previewed locally.",
      ),
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
      <form
        className="rounded-lg border border-brand-charcoal/10 bg-white p-5 shadow-sm"
        onSubmit={handleSubmit(onSubmit)}
      >
        <div className="mb-4 flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy">
            <HomeIcon className="size-4" />
          </span>
          <h3 className="text-lg font-semibold text-brand-navy">
            {t("profile.title", "Restaurant profile")}
          </h3>
        </div>
        <div className="grid gap-4">
          <Field
            label={t("profile.restaurantName", "Restaurant's Name")}
            error={errors.name?.message}
            {...register("name", {
              onChange: (event) => {
                setPreview((current) => ({
                  ...current,
                  name: event.target.value,
                }));
                setValue("slug", slugify(event.target.value), {
                  shouldValidate: true,
                });
                setPreview((current) => ({
                  ...current,
                  slug: slugify(event.target.value),
                }));
              },
            })}
          />
          <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
            <span>{t("profile.restaurantUrl", "My restaurant's URL")}</span>
            <span className="flex min-h-11 overflow-hidden rounded-lg border border-brand-charcoal/10 bg-white text-sm text-brand-charcoal transition focus-within:border-brand-navy focus-within:ring-4 focus-within:ring-brand-mint/35">
              <span className="flex max-w-[58%] shrink-0 items-center border-r border-brand-charcoal/10 bg-brand-cream px-3 font-semibold text-brand-charcoal/60 sm:max-w-none">
                {platformDisplayUrl}
              </span>
              <input
                className="min-w-0 flex-1 px-3 font-semibold outline-none"
                {...slugRegistration}
              />
            </span>
            {errors.slug?.message ? (
              <span className="text-xs font-semibold text-red-600">
                {errors.slug.message}
              </span>
            ) : null}
          </label>
          <TextareaField
            label={t("common.description", "Description")}
            error={errors.description?.message}
            {...register("description", {
              onChange: (event) =>
                setPreview((current) => ({
                  ...current,
                  description: event.target.value,
                })),
            })}
          />
          <input type="hidden" {...register("logo")} />
          <input type="hidden" {...register("coverImage")} />
          <input type="hidden" {...register("coverVideo")} />
          <div className="grid gap-3">
            <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
              {t("profile.logoUpload", "Logo upload")}
              <input
                className="text-sm file:mr-3 file:h-10 file:rounded-lg file:border-0 file:bg-brand-navy file:px-3 file:text-sm file:font-semibold file:text-white"
                type="file"
                accept="image/*"
                onChange={(event) => setLogoFile(event.target.files?.[0] || null)}
              />
            </label>
            <div className="grid gap-3 border-t border-brand-charcoal/10 pt-5 sm:grid-cols-2">
              <MediaPicker
                label={t("profile.coverPhoto", "Cover photo")}
                description={t(
                  "profile.coverPhotoDetail",
                  "Shown behind the hero when there is no cover video.",
                )}
                accept="image/*"
                mediaType="image"
                previewUrl={watchedCoverImage}
                selectedFile={coverFile}
                onSelect={(file) => {
                  setCoverFile(file);
                  if (file) {
                    setCoverVideoFile(null);
                    setValue("coverVideo", "");
                    setPreview((current) => ({ ...current, coverVideo: "" }));
                  }
                }}
                onRemove={() => {
                  setCoverFile(null);
                  setValue("coverImage", "", { shouldValidate: true });
                  setPreview((current) => ({ ...current, coverImage: "" }));
                }}
              />
              {videosUnlocked ? (
                <MediaPicker
                  label={t("profile.coverVideo", "Cover video")}
                  description={t(
                    "profile.coverVideoDetail",
                    "Growth media: shown first in the public menu hero.",
                  )}
                  accept="video/*"
                  mediaType="video"
                  previewUrl={watchedCoverVideo}
                  selectedFile={coverVideoFile}
                  onSelect={(file) => {
                    setCoverVideoFile(file);
                    if (file) {
                      setCoverFile(null);
                      setValue("coverImage", "");
                      setPreview((current) => ({ ...current, coverImage: "" }));
                    }
                  }}
                  onRemove={() => {
                    setCoverVideoFile(null);
                    setValue("coverVideo", "", { shouldValidate: true });
                    setPreview((current) => ({ ...current, coverVideo: "" }));
                  }}
                />
              ) : (
                <div className="rounded-lg border border-brand-charcoal/10 bg-brand-cream p-4 text-sm leading-6 text-brand-charcoal/70">
                  {t(
                    "profile.coverVideoLocked",
                    "Cover video uploads unlock on Growth. Starter menus can still use a polished cover photo.",
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-brand-charcoal/10 pt-5">
            <div className="mb-4 flex items-center gap-2">
              <span className="grid size-9 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy">
                <LinkIcon className="size-4" />
              </span>
              <h3 className="text-lg font-semibold text-brand-navy">
                {t("profile.socialLinks", "Social media links")}
              </h3>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field
                label="Instagram"
                placeholder="https://instagram.com/restaurant"
                inputMode="url"
                error={errors.socialLinks?.instagram?.message}
                {...register("socialLinks.instagram")}
              />
              <Field
                label="Facebook"
                placeholder="https://facebook.com/restaurant"
                inputMode="url"
                error={errors.socialLinks?.facebook?.message}
                {...register("socialLinks.facebook")}
              />
              <Field
                label="LinkedIn"
                placeholder="https://linkedin.com/company/restaurant"
                inputMode="url"
                error={errors.socialLinks?.linkedin?.message}
                {...register("socialLinks.linkedin")}
              />
            </div>

            <div className="mt-5 grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="text-sm font-semibold text-brand-charcoal">
                  {t("profile.customSocial", "Custom social links")}
                </h4>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => appendCustomSocialLink(createFormLink())}
                >
                  <Plus className="size-4" />
                  {t("profile.addCustom", "Add custom link")}
                </Button>
              </div>
              {customSocialFields.map((field, index) => {
                const fieldError = errors.socialLinks?.custom?.[index];

                return (
                  <div
                    key={field.id}
                    className="grid gap-3 border-b border-brand-charcoal/10 pb-3 last:border-b-0 last:pb-0 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_auto]"
                  >
                    <input
                      type="hidden"
                      {...register(`socialLinks.custom.${index}.id` as const)}
                    />
                    <Field
                      label={t("profile.linkName", "Link name")}
                      placeholder="TikTok"
                      error={fieldError?.label?.message}
                      {...register(`socialLinks.custom.${index}.label` as const)}
                    />
                    <Field
                      label={t("profile.url", "URL")}
                      placeholder="https://tiktok.com/@restaurant"
                      inputMode="url"
                      error={fieldError?.url?.message}
                      {...register(`socialLinks.custom.${index}.url` as const)}
                    />
                    <button
                      aria-label={t(
                        "profile.removeLink",
                        "Remove custom social link",
                      )}
                      className="grid size-11 place-items-center rounded-lg border border-brand-charcoal/10 text-brand-charcoal/60 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:mt-7"
                      title={t("common.remove", "Remove")}
                      type="button"
                      onClick={() => removeCustomSocialLink(index)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                );
              })}
              {typeof customSocialError?.message === "string" ? (
                <span className="text-xs font-semibold text-red-600">
                  {customSocialError.message}
                </span>
              ) : null}
            </div>
          </div>

          <div className="border-t border-brand-charcoal/10 pt-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy">
                  <ExternalLink className="size-4" />
                </span>
                <h3 className="text-lg font-semibold text-brand-navy">
                  {t("profile.actionLinks", "Action links")}
                </h3>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => appendActionLink(createFormLink())}
              >
                <Plus className="size-4" />
                {t("profile.addAction", "Add action link")}
              </Button>
            </div>
            <div className="grid gap-3">
              {actionLinkFields.map((field, index) => {
                const fieldError = errors.actionLinks?.[index];

                return (
                  <div
                    key={field.id}
                    className="grid gap-3 border-b border-brand-charcoal/10 pb-3 last:border-b-0 last:pb-0 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_auto]"
                  >
                    <input
                      type="hidden"
                      {...register(`actionLinks.${index}.id` as const)}
                    />
                    <Field
                      label={t("profile.linkName", "Link name")}
                      placeholder="Reservations"
                      error={fieldError?.label?.message}
                      {...register(`actionLinks.${index}.label` as const)}
                    />
                    <Field
                      label={t("profile.url", "URL")}
                      placeholder="https://opentable.com/restaurant"
                      inputMode="url"
                      error={fieldError?.url?.message}
                      {...register(`actionLinks.${index}.url` as const)}
                    />
                    <button
                      aria-label={t(
                        "profile.removeLink",
                        "Remove action link",
                      )}
                      className="grid size-11 place-items-center rounded-lg border border-brand-charcoal/10 text-brand-charcoal/60 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:mt-7"
                      title={t("common.remove", "Remove")}
                      type="button"
                      onClick={() => removeActionLink(index)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                );
              })}
              {typeof actionLinksError?.message === "string" ? (
                <span className="text-xs font-semibold text-red-600">
                  {actionLinksError.message}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {status ? (
          <p className="mt-4 rounded-lg border border-brand-mint bg-brand-mint/25 px-3 py-2 text-sm font-semibold text-brand-navy">
            {status}
          </p>
        ) : null}

        <Button className="mt-5" type="submit" disabled={isSubmitting}>
          <Save className="size-4" />
          {isSubmitting
            ? t("profile.saving", "Saving...")
            : t("profile.saveUpdate", "Save & update")}
        </Button>
      </form>

      <MenuHeroPreview restaurant={livePreviewRestaurant} compact />
    </div>
  );
}
