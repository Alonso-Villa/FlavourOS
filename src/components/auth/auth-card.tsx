"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { auth } from "@/lib/firebase/config";
import { createUserProfile } from "@/lib/firebase/firestore";
import { useLocale } from "@/components/i18n/locale-provider";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { ArrowRight, MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const authSchema = z.object({
  displayName: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(2, "Enter your name.").optional(),
  ),
  email: z.string().email("Enter a valid email."),
  password: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(8, "Use at least 8 characters.").optional(),
  ),
});

type AuthInput = z.input<typeof authSchema>;
type AuthValues = z.output<typeof authSchema>;

export function AuthCard({ mode }: { mode: "login" | "register" | "forgot" }) {
  const router = useRouter();
  const { t } = useLocale();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isRegister = mode === "register";
  const isForgot = mode === "forgot";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AuthInput, undefined, AuthValues>({
    resolver: zodResolver(authSchema),
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
    },
  });

  async function onSubmit(values: AuthValues) {
    setError(null);
    setStatus(null);

    if (!auth) {
      setStatus("Firebase env vars are not set. Opening the demo dashboard.");
      router.push(isRegister ? "/onboarding/plan" : "/dashboard/overview");
      return;
    }

    try {
      if (isForgot) {
        await sendPasswordResetEmail(auth, values.email);
        setStatus("Password reset email sent.");
        return;
      }

      if (!values.password) {
        setError("Enter your password.");
        return;
      }

      if (isRegister) {
        const credential = await createUserWithEmailAndPassword(
          auth,
          values.email,
          values.password,
        );
        await updateProfile(credential.user, {
          displayName: values.displayName || values.email,
        });
        await createUserProfile({
          id: credential.user.uid,
          email: values.email,
          displayName: values.displayName || values.email,
        });
      } else {
        const credential = await signInWithEmailAndPassword(
          auth,
          values.email,
          values.password,
        );
        await createUserProfile({
          id: credential.user.uid,
          email: credential.user.email || values.email,
          displayName:
            credential.user.displayName ||
            credential.user.email ||
            values.email,
        });
      }

      router.push(isRegister ? "/onboarding/plan" : "/dashboard/overview");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message.replace("Firebase: ", "")
          : "Authentication failed.",
      );
    }
  }

  async function signInWithGoogle() {
    setError(null);
    setStatus(null);

    if (!auth) {
      setStatus("Firebase env vars are not set. Opening the demo dashboard.");
      router.push(isRegister ? "/onboarding/plan" : "/dashboard/overview");
      return;
    }

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({
        prompt: "select_account",
      });
      const credential = await signInWithPopup(auth, provider);
      await createUserProfile({
        id: credential.user.uid,
        email: credential.user.email || "",
        displayName:
          credential.user.displayName || credential.user.email || "Restaurant owner",
      });
      router.push(isRegister ? "/onboarding/plan" : "/dashboard/overview");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message.replace("Firebase: ", "")
          : "Google sign-in failed.",
      );
    }
  }

  const title = isRegister
    ? t("auth.getStarted", "Let’s get started!")
    : isForgot
      ? t("auth.resetPassword", "Reset your password")
      : t("auth.signIn", "Sign in");

  const description = isRegister
    ? t(
        "auth.registerDescription",
        "Start customizing your brand, menu categories, and dishes. Show your guests what you offer.",
      )
    : isForgot
      ? t(
          "auth.resetDescription",
          "Enter your email to receive a password reset link.",
        )
      : t(
          "auth.signInDescription",
          "Enter to manage your restaurant's personalized dashboard.",
        );

  return (
    <div className="mx-auto w-full max-w-md rounded-lg border border-transparent bg-transparent p-6 text-center shadow-2xl shadow-transparent backdrop-blur-xl">
      <div>
        {/* <BrandLogo className="px-0 py-0" imageClassName="h-9" /> */}
        <h1 className="mt-5 text-6xl text-brand-navy">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-6 text-brand-charcoal/70">
          {description}
        </p>
      </div>

      <form className="mt-8 grid gap-4" onSubmit={handleSubmit(onSubmit)}>
        {isRegister ? (
          <Field
            label={t("auth.fullName", "Full name")}
            autoComplete="name"
            error={errors.displayName?.message}
            {...register("displayName")}
          />
        ) : null}
        <Field
          label={t("auth.email", "Email")}
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register("email")}
        />
        {!isForgot ? (
          <Field
            label={t("auth.password", "Password")}
            type="password"
            autoComplete={isRegister ? "new-password" : "current-password"}
            error={errors.password?.message}
            {...register("password")}
          />
        ) : null}

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </div>
        ) : null}
        {status ? (
          <div className="flex items-center gap-2 rounded-lg border border-brand-mint bg-brand-mint/25 px-3 py-2 text-sm font-medium text-brand-navy">
            <MailCheck className="size-4" />
            {status}
          </div>
        ) : null}

        <Button className="mt-2 w-full" type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? t("auth.working", "Working...")
            : isRegister
              ? t("auth.createAccount", "Create account")
              : isForgot
                ? t("auth.sendReset", "Send reset link")
                : t("auth.signIn", "Sign in")}
          <ArrowRight className="size-4" />
        </Button>
      </form>

      {!isForgot ? (
        <div className="mt-4">
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-brand-charcoal/10" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-white/80 px-3 text-xs font-semibold uppercase text-brand-charcoal/60">
                {t("auth.or", "or")}
              </span>
            </div>
          </div>
          <Button
            className="mt-4 w-full"
            variant="secondary"
            onClick={signInWithGoogle}
          >
            {t("auth.continueGoogle", "Continue with Google")}
          </Button>
        </div>
      ) : null}

      {isForgot ? (
        <Link
          className="mt-6 inline-flex text-sm font-semibold text-brand-navy"
          href="/login"
        >
          {t("auth.backToLogin", "Back to login")}
        </Link>
      ) : isRegister ? (
        <Link
          className="mt-6 flex min-h-12 w-full items-center justify-center rounded-lg border border-brand-mint bg-brand-mint px-4 text-sm font-semibold text-brand-navy shadow-sm transition hover:bg-brand-mint/80 focus:outline-none focus:ring-2 focus:ring-brand-navy/25"
          href="/login"
        >
          {t("auth.alreadyMember", "I’m already a member. Sign in.")}
        </Link>
      ) : (
        <div className="mt-6 grid gap-3">
          <Link
            className="text-sm font-semibold text-brand-navy hover:underline"
            href="/forgot-password"
          >
            {t("auth.forgot", "Forgot password?")}
          </Link>
          <Link
            className="flex min-h-12 w-full items-center justify-center rounded-lg border border-brand-mint bg-brand-mint px-4 text-sm font-semibold text-brand-navy shadow-sm transition hover:bg-brand-mint/80 focus:outline-none focus:ring-2 focus:ring-brand-navy/25"
            href="/register"
          >
            {t(
              "auth.notRegistered",
              "Not registered yet? Click here to get started",
            )}
          </Link>
        </div>
      )}
    </div>
  );
}
