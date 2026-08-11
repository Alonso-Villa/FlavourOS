import type { Metadata } from "next";
import { AuthExperiencePanel } from "@/components/auth/auth-experience-panel";
import { LanguageToggle } from "@/components/i18n/language-toggle";

export const metadata: Metadata = {
  title: "Account access",
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative grid min-h-screen overflow-hidden bg-brand-cream lg:grid-cols-[1fr_0.9fr]">
      <section className="relative flex min-h-screen items-center justify-center px-6 py-12">
        <LanguageToggle className="absolute left-5 top-5 z-20 sm:left-8 sm:top-7" />
        <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(31,45,96,0.12),rgba(161,255,189,0.28)_45%,rgba(255,255,255,0.6))]" />
        <div className="relative z-10 w-full">{children}</div>
      </section>
      <section className="relative hidden min-h-screen overflow-hidden lg:block">
        <img
          alt="Restaurant table with premium dishes"
          className="absolute inset-0 h-full w-full object-cover"
          src="https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1600&q=85"
        />
        <div className="absolute inset-0 bg-brand-navy/48" />
        <AuthExperiencePanel />
      </section>
    </main>
  );
}
