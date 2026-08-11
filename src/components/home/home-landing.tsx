"use client";

import { HomeHeader } from "@/components/home/home-header";
import {
  type PlatformLocale,
  useLocale,
} from "@/components/i18n/locale-provider";
import { ButtonLink } from "@/components/ui/button";
import { PLAN_DETAILS, PLAN_ORDER, SELF_SERVE_PLAN_ORDER } from "@/lib/plans";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  BarChart3,
  Brush,
  Check,
  QrCode,
  Soup,
  Sparkles,
  TabletSmartphone,
  Users,
  Video,
} from "lucide-react";
import Image from "next/image";
import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";

type PlanName = (typeof PLAN_ORDER)[number];

const capabilityIcons = [Soup, Brush, BarChart3] as const;
const capabilityVideo = "/videos/solution1.mp4";

const pricingStoryAssets = {
  Starter: {
    icon: QrCode,
    image:
      "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80",
  },
  Growth: {
    icon: Video,
    image:
      "https://images.unsplash.com/photo-1600891964599-f61ba0e24092?auto=format&fit=crop&w=900&q=80",
  },
  Premium: {
    icon: Users,
    image:
      "https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=900&q=80",
  },
  Partner: {
    icon: Users,
    image:
      "https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=900&q=80",
  },
  Enterprise: {
    icon: TabletSmartphone,
    image:
      "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=80",
  },
} satisfies Record<PlanName, { icon: LucideIcon; image: string }>;

const pricingCardThemes = [
  {
    article: "border-brand-charcoal/10 bg-white text-brand-charcoal",
    eyebrow: "text-brand-charcoal/50",
    heading: "text-brand-navy",
    body: "text-brand-charcoal/70",
    price: "text-brand-charcoal",
    muted: "text-brand-charcoal/60",
    summary: "border-brand-charcoal/10 bg-brand-cream/70",
    summaryText: "text-brand-charcoal",
    featureText: "text-brand-charcoal/80",
    futureText: "text-brand-charcoal/60",
    futureIcon: "bg-white text-brand-charcoal/60",
  },
  {
    article: "border-brand-charcoal/10 bg-brand-cream text-brand-charcoal",
    eyebrow: "text-brand-charcoal/50",
    heading: "text-brand-navy",
    body: "text-brand-charcoal/70",
    price: "text-brand-charcoal",
    muted: "text-brand-charcoal/60",
    summary: "border-brand-charcoal/10 bg-white/80",
    summaryText: "text-brand-charcoal",
    featureText: "text-brand-charcoal/80",
    futureText: "text-brand-charcoal/60",
    futureIcon: "bg-white text-brand-charcoal/60",
  },
  {
    article: "border-white/15 bg-brand-navy text-white",
    eyebrow: "text-white/55",
    heading: "text-white",
    body: "text-white/72",
    price: "text-white",
    muted: "text-white/62",
    summary: "border-white/15 bg-white/10",
    summaryText: "text-white",
    featureText: "text-white/82",
    futureText: "text-white/62",
    futureIcon: "bg-white/10 text-white/62",
  },
] as const;

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function getStackedCardStyle({
  index,
  totalCards,
  progress,
  isDesktopLayout,
}: {
  index: number;
  totalCards: number;
  progress: number;
  isDesktopLayout: boolean;
}): CSSProperties {
  const entryWindow = 0.72 / Math.max(totalCards - 1, 1);
  const entryStart = index === 0 ? 0 : 0.14 + (index - 1) * entryWindow;
  const entryProgress =
    index === 0
      ? 1
      : clamp(progress - entryStart, 0, entryWindow * 0.85) /
        (entryWindow * 0.85);
  const nextEntryStart = 0.14 + index * entryWindow;
  const stackProgress =
    index === totalCards - 1
      ? 0
      : clamp(progress - nextEntryStart, 0, entryWindow * 0.85) /
        (entryWindow * 0.85);

  return isDesktopLayout
    ? {
        opacity: index === 0 ? 1 : clamp(entryProgress * 1.4),
        transform: `translateX(${(1 - entryProgress) * 112}%) scale(${
          1 - stackProgress * 0.035
        })`,
        transformOrigin: "center right",
        transition: "box-shadow 180ms ease",
        zIndex: index + 1,
        willChange: "transform, opacity",
      }
    : {
        opacity: clamp(entryProgress * 1.25),
        top: `${84 + index * 18}px`,
        transform: `translateY(${(1 - entryProgress) * 56}px) scale(${
          1 - index * 0.012
        })`,
        zIndex: index + 1,
        willChange: "transform, opacity",
      };
}

const footerLinks = [
  {
    hrefs: [
      "#pricing",
      "#features",
      "mailto:hello@flavouros.com?subject=Enterprise%20plan",
      "mailto:hello@flavouros.com?subject=Hardware%20bundle",
    ],
  },
  {
    hrefs: [
      "mailto:hello@flavouros.com?subject=Documentation",
      "mailto:hello@flavouros.com?subject=Help%20Center",
      "mailto:hello@flavouros.com?subject=Roadmap",
      "mailto:hello@flavouros.com?subject=Changelog",
      "mailto:hello@flavouros.com?subject=Blog",
    ],
  },
  {
    hrefs: [
      "#problem",
      "mailto:hello@flavouros.com?subject=Privacy",
      "mailto:hello@flavouros.com?subject=Terms",
      "mailto:hello@flavouros.com?subject=Careers",
    ],
  },
  {
    hrefs: [
      "mailto:hello@flavouros.com",
      "mailto:hello@flavouros.com?subject=Miami%20demo",
      "https://www.instagram.com/",
      "https://www.linkedin.com/",
      "https://softwarelabx.com",
    ],
  },
] as const;

const featureLabels: Record<PlatformLocale, Record<string, string>> = {
  en: {
    "1 restaurant": "1 restaurant",
    "Unlimited categories": "Unlimited categories",
    "Unlimited dishes": "Unlimited dishes",
    Photos: "Photos",
    "QR code": "QR code",
    Branding: "Branding",
    "Basic analytics": "Basic analytics",
    "Everything in Starter": "Everything in Starter",
    Videos: "Videos",
    "Featured dishes": "Featured dishes",
    "Multiple staff users": "Multiple staff users",
    "Daily specials": "Daily specials",
    "Everything in Growth": "Everything in Growth",
    "Online ordering architecture": "Online ordering architecture",
    "Waiter notification architecture": "Waiter notification architecture",
    "Advanced analytics": "Advanced analytics",
    "AI translations": "AI translations",
    Kitchen: "Kitchen",
    Loyalty: "Loyalty",
    "Enterprise tablet app": "Enterprise tablet app",
  },
  es: {
    "1 restaurant": "1 restaurante",
    "Unlimited categories": "Categorías ilimitadas",
    "Unlimited dishes": "Platos ilimitados",
    Photos: "Fotos",
    "QR code": "Código QR",
    Branding: "Marca personalizada",
    "Basic analytics": "Analíticas básicas",
    "Everything in Starter": "Todo lo de Inicial",
    Videos: "Videos",
    "Featured dishes": "Platos destacados",
    "Multiple staff users": "Usuarios de equipo",
    "Daily specials": "Especiales diarios",
    "Everything in Growth": "Todo lo de Crecimiento",
    "Online ordering architecture": "Arquitectura para pedidos en línea",
    "Waiter notification architecture": "Arquitectura para avisos al mesero",
    "Advanced analytics": "Analíticas avanzadas",
    "AI translations": "Traducciones con IA",
    Kitchen: "Cocina",
    Loyalty: "Lealtad",
    "Enterprise tablet app": "App empresarial para tablet",
  },
};

const homeCopy = {
  en: {
    header: {
      login: "Login",
      start: "Get Started",
      languageLabel: "Language",
    },
    hero: {
      body: "Digital tools for restaurant owners to create inteactive menus, manage dishes, customize branding & grow their restaurant operations.",
      dashboard: "Open dashboard",
      sample: "View Restaurant Sample",
    },
    problem: {
      title: "Restaurant owners should not be printing new menus every month.",
      body: "Printed menus become outdated, prices change, dishes sell out, branding becomes inconsistent and customers rarely get the full experience. FlavourOS centralizes your menu, branding, QR codes, promotions and customer experience into a single operating system.",
      cards: [
        {
          title: "Outdated printed menus",
          video: "/videos/problem1.mp4",
          body: "Update dishes, prices and availability instantly.",
        },
        {
          title: "Disconnected systems",
          video: "/videos/problem2.mp4",
          body: "Prevent your teams from making mistakes or working disorganized",
        },
        {
          title: "Complicated Digital Marketing",
          video: "/videos/problem3.mp4",
          body: "Avoid designing a website to market your restaurant",
        },
      ],
    },
    solution: {
      eyebrow: "Story",
      title: "Built from a problem every restaurant owner already has.",
      body: "Restaurants invest heavily in food, service and atmosphere, but the menu experience is often stuck in the past. FlavourOS was created to transform the menu into a living digital experience that can evolve every day while reinforcing the restaurant brand.",
    },
    features: {
      eyebrow: "Features",
      title: "Everything needed to run a modern menu experience.",
      capabilities: [
        "Interactive Menu builder",
        "Branding editor. Your brand how it should look.",
        "Analytics",
      ],
    },
    pricing: {
      eyebrow: "Pricing",
      title: "Simple pricing that grows with your restaurant.",
      body: "Whether you are running a neighborhood cafe or managing multiple locations, FlavourOS has a plan designed to help you deliver better on-site and digital experiences.",
      perMonth: "per month",
      planFocus: "Plan focus",
      cta: "Get started",
      futureSuffix: "flag",
    },
    planNames: {
      Starter: "Starter",
      Growth: "Growth",
      Premium: "Premium",
      Partner: "Partner",
      Enterprise: "Enterprise",
    },
    pricingStories: {
      Starter: {
        audience: "Perfect for independent restaurants launching a branded QR menu.",
        summary:
          "Go from printed menus to a polished digital experience with fast edits, photos, QR codes, and branded presentation.",
        visualTitle: "Digital menu live",
        visualMetric: "QR ready",
        visualItems: ["Brand colors", "Dish photos", "Basic analytics"],
      },
      Growth: {
        audience: "Built for busy teams that merchandise specials and richer media.",
        summary:
          "Add videos, featured dishes, staff workflows, and daily specials so the menu can sell the items you want to move.",
        visualTitle: "Featured dish board",
        visualMetric: "Rich media",
        visualItems: ["Video slots", "Featured dishes", "Daily specials"],
      },
      Premium: {
        audience: "Designed for operators preparing connected ordering and analytics.",
        summary:
          "Give your restaurant a stronger operating layer with advanced analytics, ordering architecture, and room to scale.",
        visualTitle: "Operations cockpit",
        visualMetric: "Scale ready",
        visualItems: ["Online ordering", "Advanced analytics", "Waiter notifications"],
      },
      Partner: {
        audience: "Built for agencies managing multiple restaurant clients.",
        summary:
          "Switch between restaurants, invite client teams, share media, and manage cross-restaurant operations from one place.",
        visualTitle: "Agency workspace",
        visualMetric: "5 restaurants",
        visualItems: ["Restaurant switcher", "Client management", "Shared media"],
      },
      Enterprise: {
        audience: "Prepared for restaurant groups that need hardware rollout support.",
        summary:
          "Add enterprise planning for tablets, kiosk mode, device management, migration, installation, and training.",
        visualTitle: "Hardware rollout",
        visualMetric: "Contact sales",
        visualItems: ["Android tablets", "Remote devices", "White glove setup"],
      },
    },
    footer: {
      ctaTitle: "Ready to modernize your restaurant?",
      ctaBody:
        "Modern menus. Better customer experiences. Built for restaurants of every size.",
      trial: "Start Free Trial",
      demo: "Book a Demo",
      productIntroTitle: "Restaurant Operating System",
      productIntroBody:
        "Premium digital menus, branding, QR experiences, analytics and hardware for modern hospitality teams.",
      columns: [
        {
          title: "Product",
          links: ["Pricing", "Features", "Enterprise", "Hardware Bundle"],
        },
        {
          title: "Resources",
          links: ["Documentation", "Help Center", "Roadmap", "Changelog", "Blog"],
        },
        {
          title: "Company",
          links: ["About", "Privacy", "Terms", "Careers"],
        },
        {
          title: "Connect",
          links: ["hello@flavouros.com", "Miami, FL", "Instagram", "LinkedIn", "SoftwareLab X"],
        },
      ],
      rights: "All rights reserved.",
      tagline: "Premium digital menu infrastructure built for modern restaurants.",
      builtBy: "Built by SoftwareLab X.",
    },
  },
  es: {
    header: {
      login: "Ingresar",
      start: "Comenzar",
      languageLabel: "Idioma del sitio",
    },
    hero: {
      body: "Infraestructura premium para que restaurantes creen menus digitales, administren platos, personalicen su marca y hagan crecer su sistema operativo.",
      dashboard: "Abrir panel",
      sample: "Ver restaurante de ejemplo",
    },
    problem: {
      title: "Los restaurantes no deberian imprimir menus nuevos cada mes.",
      body: "Los menus impresos se quedan desactualizados, los precios cambian, los platos se agotan, la marca pierde consistencia y los clientes rara vez ven la experiencia completa. FlavourOS centraliza menu, marca, codigos QR, promociones y experiencia del cliente en un solo sistema operativo.",
      cards: [
        {
          title: "Menus impresos desactualizados",
          video: "/videos/problem1.mp4",
          body: "Actualiza platos, precios y disponibilidad al instante.",
        },
        {
          title: "Sistemas desconectados",
          video: "/videos/problem2.mp4",
          body: "Evita que tu equipo cometa errores o trabaje desorganizado.",
        },
        {
          title: "Marketing digital complicado",
          video: "/videos/problem3.mp4",
          body: "Evita disenar un sitio web solo para promocionar tu restaurante.",
        },
      ],
    },
    solution: {
      eyebrow: "Historia",
      title: "Nace de un problema que todo restaurante ya conoce.",
      body: "Los restaurantes invierten mucho en comida, servicio y ambiente, pero la experiencia del menu suele quedarse atras. FlavourOS transforma el menu en una experiencia digital viva que puede evolucionar todos los dias mientras refuerza la marca del restaurante.",
    },
    features: {
      eyebrow: "Funciones",
      title: "Todo lo necesario para operar una experiencia de menu moderna.",
      capabilities: [
        "Constructor de menu interactivo",
        "Editor de marca. Tu identidad como debe verse.",
        "Analiticas",
      ],
    },
    pricing: {
      eyebrow: "Precios",
      title: "Precios simples que crecen con tu restaurante.",
      body: "Ya sea que tengas un cafe de barrio o varias ubicaciones, FlavourOS tiene un plan disenado para ayudarte a entregar mejores experiencias en mesa y digitales.",
      perMonth: "al mes",
      planFocus: "Enfoque del plan",
      cta: "Comenzar",
      futureSuffix: "proximamente",
    },
    planNames: {
      Starter: "Inicial",
      Growth: "Crecimiento",
      Premium: "Premium",
      Partner: "Partner",
      Enterprise: "Enterprise",
    },
    pricingStories: {
      Starter: {
        audience: "Perfecto para restaurantes independientes que lanzan un menu QR con marca.",
        summary:
          "Pasa de menus impresos a una experiencia digital pulida con ediciones rapidas, fotos, codigos QR y presentacion personalizada.",
        visualTitle: "Menu digital en vivo",
        visualMetric: "QR listo",
        visualItems: ["Colores de marca", "Fotos de platos", "Analiticas basicas"],
      },
      Growth: {
        audience: "Creado para equipos activos que impulsan especiales y contenido visual.",
        summary:
          "Agrega videos, platos destacados, flujos de equipo y especiales diarios para que el menu ayude a vender lo que quieres mover.",
        visualTitle: "Tablero de destacados",
        visualMetric: "Media enriquecida",
        visualItems: ["Espacios de video", "Platos destacados", "Especiales diarios"],
      },
      Premium: {
        audience: "Disenado para operadores que preparan pedidos conectados y analiticas.",
        summary:
          "Dale a tu restaurante una capa operativa mas solida con analiticas avanzadas, arquitectura de pedidos y espacio para escalar.",
        visualTitle: "Panel operativo",
        visualMetric: "Listo para escalar",
        visualItems: ["Pedidos en linea", "Analiticas avanzadas", "Avisos al mesero"],
      },
      Partner: {
        audience: "Creado para agencias que administran varios restaurantes.",
        summary:
          "Cambia entre restaurantes, invita equipos de clientes, comparte media y administra operaciones desde un solo lugar.",
        visualTitle: "Workspace de agencia",
        visualMetric: "5 restaurantes",
        visualItems: ["Selector de restaurantes", "Clientes", "Media compartida"],
      },
      Enterprise: {
        audience: "Preparado para grupos que necesitan soporte de hardware.",
        summary:
          "Agrega planificacion empresarial para tablets, modo kiosko, gestion remota, migracion, instalacion y entrenamiento.",
        visualTitle: "Implementacion hardware",
        visualMetric: "Contactar ventas",
        visualItems: ["Tablets Android", "Dispositivos remotos", "Setup guiado"],
      },
    },
    footer: {
      ctaTitle: "Listo para modernizar tu restaurante?",
      ctaBody:
        "Menus modernos. Mejores experiencias para clientes. Creado para restaurantes de todos los tamanos.",
      trial: "Comenzar prueba gratis",
      demo: "Agendar demo",
      productIntroTitle: "Sistema Operativo para Restaurantes",
      productIntroBody:
        "Menus digitales premium, marca, experiencias QR, analiticas y hardware para equipos de hospitalidad modernos.",
      columns: [
        {
          title: "Producto",
          links: ["Precios", "Funciones", "Enterprise", "Paquete de hardware"],
        },
        {
          title: "Recursos",
          links: ["Documentacion", "Centro de ayuda", "Roadmap", "Cambios", "Blog"],
        },
        {
          title: "Empresa",
          links: ["Acerca de", "Privacidad", "Terminos", "Carreras"],
        },
        {
          title: "Contacto",
          links: ["hello@flavouros.com", "Miami, FL", "Instagram", "LinkedIn", "SoftwareLab X"],
        },
      ],
      rights: "Todos los derechos reservados.",
      tagline: "Infraestructura premium de menus digitales para restaurantes modernos.",
      builtBy: "Creado por SoftwareLab X.",
    },
  },
} satisfies Record<
  PlatformLocale,
  {
    header: { login: string; start: string; languageLabel: string };
    hero: { body: string; dashboard: string; sample: string };
    problem: {
      title: string;
      body: string;
      cards: { title: string; video: string; body: string }[];
    };
    solution: { eyebrow: string; title: string; body: string };
    features: { eyebrow: string; title: string; capabilities: string[] };
    pricing: {
      eyebrow: string;
      title: string;
      body: string;
      perMonth: string;
      planFocus: string;
      cta: string;
      futureSuffix: string;
    };
    planNames: Record<PlanName, string>;
    pricingStories: Record<
      PlanName,
      {
        audience: string;
        summary: string;
        visualTitle: string;
        visualMetric: string;
        visualItems: string[];
      }
    >;
    footer: {
      ctaTitle: string;
      ctaBody: string;
      trial: string;
      demo: string;
      productIntroTitle: string;
      productIntroBody: string;
      columns: { title: string; links: string[] }[];
      rights: string;
      tagline: string;
      builtBy: string;
    };
  }
>;

type FooterCopy = (typeof homeCopy)["en"]["footer"];

export function HomeLanding() {
  const { locale: language, setLocale: setLanguage } = useLocale();
  const [problemProgress, setProblemProgress] = useState(0);
  const [featuresProgress, setFeaturesProgress] = useState(0);
  const [isDesktopLayout, setIsDesktopLayout] = useState(false);
  const problemSectionRef = useRef<HTMLElement | null>(null);
  const featuresSectionRef = useRef<HTMLElement | null>(null);
  const copy = homeCopy[language];

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const updateLayout = () => setIsDesktopLayout(mediaQuery.matches);

    updateLayout();
    mediaQuery.addEventListener("change", updateLayout);

    return () => mediaQuery.removeEventListener("change", updateLayout);
  }, []);

  useEffect(() => {
    let frame = 0;

    function getSectionProgress(section: HTMLElement | null) {
      if (!section) {
        return null;
      }

      const rect = section.getBoundingClientRect();
      const scrollDistance = Math.max(rect.height - window.innerHeight, 1);
      return clamp(-rect.top / scrollDistance);
    }

    function updateScrollProgress() {
      const nextProblemProgress = getSectionProgress(problemSectionRef.current);
      const nextFeaturesProgress = getSectionProgress(featuresSectionRef.current);

      if (nextProblemProgress !== null) {
        setProblemProgress((current) =>
          Math.abs(current - nextProblemProgress) < 0.002
            ? current
            : nextProblemProgress,
        );
      }

      if (nextFeaturesProgress !== null) {
        setFeaturesProgress((current) =>
          Math.abs(current - nextFeaturesProgress) < 0.002
            ? current
            : nextFeaturesProgress,
        );
      }
    }

    function requestProgressUpdate() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updateScrollProgress);
    }

    updateScrollProgress();
    window.addEventListener("scroll", requestProgressUpdate, { passive: true });
    window.addEventListener("resize", requestProgressUpdate);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", requestProgressUpdate);
      window.removeEventListener("resize", requestProgressUpdate);
    };
  }, []);

  return (
    <main className="min-h-screen bg-brand-cream text-brand-charcoal">
      <HomeHeader
        labels={copy.header}
        language={language}
        onLanguageChange={setLanguage}
      />

      <section
        id="home-hero"
        className="relative min-h-[100svh] overflow-hidden border-b border-brand-charcoal/10 sm:min-h-[92vh]"
      >
        <video
          aria-hidden="true"
          autoPlay
          className="absolute inset-0 h-full w-full object-cover object-[58%_center] sm:object-center"
          loop
          muted
          playsInline
          preload="auto"
        >
          <source src="/videos/FlavourOS_home.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,252,247,0.96)_0%,rgba(255,252,247,0.82)_48%,rgba(255,252,247,0.34)_100%)] sm:bg-[linear-gradient(90deg,rgba(255,252,247,0.95)_0%,rgba(255,252,247,0.60)_48%,rgba(54,54,54,0.18)_100%)]" />
        <div className="relative z-10 mx-auto flex min-h-[100svh] max-w-7xl flex-col px-4 pb-10 pt-24 sm:min-h-[92vh] sm:px-8 sm:py-6">
          <div className="flex flex-1 items-center">
            <div className="max-w-3xl text-white">
              <div className="mt-6">
                <Image
                  src="/Logo.png"
                  alt="FlavourOS"
                  width={400}
                  height={150}
                  priority
                  className="h-14 w-auto max-w-[250px] sm:h-20 sm:max-w-[320px]"
                />
              </div>
              <p className="mt-5 max-w-2xl text-base leading-7 text-brand-navy sm:mt-6 sm:text-xl sm:leading-8">
                {copy.hero.body}
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap">
                <ButtonLink href="/dashboard/overview" className="h-11 w-full sm:w-auto">
                  {copy.hero.dashboard}
                  <ArrowRight className="size-4" />
                </ButtonLink>
                <ButtonLink
                  href="/menu/qbiche"
                  variant="mint"
                  className="h-11 w-full sm:w-auto"
                >
                  {copy.hero.sample}
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="problem"
        ref={problemSectionRef}
        className="relative bg-brand-cream"
      >
        <div className="mx-auto max-w-7xl px-4 pt-16 sm:px-8 sm:pt-24">
          <div className="max-w-3xl">
            <h2 className="mt-4 text-3xl font-semibold leading-tight text-brand-navy sm:text-5xl">
              {copy.problem.title}
            </h2>
            <p className="mt-5 text-base leading-7 text-brand-charcoal/70 sm:mt-6 sm:text-lg sm:leading-8">
              {copy.problem.body}
            </p>
          </div>
        </div>

        <div className="mx-auto h-auto max-w-7xl px-4 pb-16 sm:px-8 md:h-[210vh] md:pb-24">
          <div className="relative mt-10 grid gap-5 overflow-visible md:sticky md:top-28 md:mt-12 md:block md:h-[calc(100vh-8rem)] md:min-h-[500px] md:max-h-[640px] md:px-4 md:py-5">
            {copy.problem.cards.map((card, index) => {
              const problemCardStyle = getStackedCardStyle({
                index,
                totalCards: copy.problem.cards.length,
                progress: problemProgress,
                isDesktopLayout,
              });

              return (
                <article
                  key={card.title}
                  className="sticky mb-8 grid origin-top overflow-hidden rounded-2xl border border-brand-charcoal/10 bg-white shadow-[0_18px_48px_rgba(35,50,104,0.10)] md:absolute md:inset-x-4 md:top-5 md:mx-auto md:mb-0 md:h-[calc(100%-2.5rem)] md:max-w-6xl md:rounded-3xl md:grid-cols-[1.02fr_0.98fr]"
                  style={problemCardStyle}
                >
                  <div className="relative h-56 min-h-0 bg-brand-navy sm:h-64 md:h-full">
                    <video
                      aria-label={card.title}
                      autoPlay
                      className="h-full w-full object-cover"
                      loop
                      muted
                      playsInline
                      preload="metadata"
                    >
                      <source src={card.video} type="video/mp4" />
                    </video>
                    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(35,50,104,0.08)_0%,rgba(35,50,104,0.22)_100%)]" />
                  </div>

                  <div className="flex flex-col justify-center p-5 sm:p-8 lg:p-10">
                    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-brand-charcoal/45">
                      Problem {index + 1}
                    </p>
                    <h3 className="mt-3 text-2xl font-semibold tracking-tight text-brand-navy sm:mt-4 sm:text-3xl">
                      {card.title}
                    </h3>
                    <p className="mt-3 text-sm leading-6 text-brand-charcoal/70 sm:mt-4 sm:text-base sm:leading-7">
                      {card.body}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="solution" className="bg-brand-navy py-16 text-brand-cream sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-white sm:text-sm">
            {copy.solution.eyebrow}
          </p>
          <h2 className="mt-4 max-w-3xl text-3xl font-semibold leading-tight text-brand-mint sm:text-5xl">
            {copy.solution.title}
          </h2>
          <p className="mt-6 max-w-4xl text-base leading-7 text-brand-cream sm:mt-8 sm:text-lg sm:leading-8">
            {copy.solution.body}
          </p>
        </div>
      </section>

      <section
        id="features"
        ref={featuresSectionRef}
        className="relative bg-brand-cream"
      >
        <div className="mx-auto max-w-7xl px-4 pt-16 sm:px-8 sm:pt-24">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-charcoal/50 sm:text-sm">
              {copy.features.eyebrow}
            </p>
            <h2 className="mt-4 text-3xl font-semibold leading-tight text-brand-navy sm:text-5xl">
              {copy.features.title}
            </h2>
          </div>
        </div>

        <div className="mx-auto h-auto max-w-[90rem] px-4 pb-16 sm:px-8 md:h-[210vh] md:pb-24">
          <div className="relative mt-10 grid gap-5 overflow-visible md:sticky md:top-28 md:mx-auto md:mt-12 md:block md:aspect-[200/63] md:w-full md:max-w-[86.4rem]">
            {copy.features.capabilities.map((label, index) => {
              const Icon = capabilityIcons[index] || Soup;
              const featureCardStyle = getStackedCardStyle({
                index,
                totalCards: copy.features.capabilities.length,
                progress: featuresProgress,
                isDesktopLayout,
              });

              return (
                <article
                  key={label}
                  className="sticky mb-8 grid origin-top overflow-hidden rounded-2xl border border-brand-charcoal/10 bg-white shadow-[0_18px_48px_rgba(35,50,104,0.10)] md:absolute md:inset-0 md:mx-auto md:mb-0 md:aspect-[200/63] md:w-full md:rounded-3xl md:grid-cols-[1.12fr_0.88fr]"
                  style={featureCardStyle}
                >
                  <div className="relative aspect-video min-h-0 bg-brand-navy md:aspect-auto md:h-full">
                    <video
                      aria-label={`${label} preview`}
                      autoPlay
                      className="h-full w-full object-cover"
                      loop
                      muted
                      playsInline
                      preload="metadata"
                    >
                      <source src={capabilityVideo} type="video/mp4" />
                    </video>
                    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(35,50,104,0.08)_0%,rgba(35,50,104,0.22)_100%)]" />
                  </div>

                  <div className="flex flex-col justify-center p-5 sm:p-6 lg:p-10">
                    <div className="flex items-center gap-3">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-mint text-brand-navy sm:size-12">
                        <Icon className="size-5 sm:size-6" />
                      </span>
                      <p className="text-xs font-semibold uppercase tracking-[0.28em] text-brand-charcoal/45">
                        Feature {index + 1}
                      </p>
                    </div>
                    <h3 className="mt-4 text-2xl font-semibold tracking-tight text-brand-navy sm:text-3xl">
                      {label}
                    </h3>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="pricing" className="relative bg-brand-cream pt-20 sm:pt-32">
        <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-8 sm:pb-32">
          <div className="mx-auto mb-12 max-w-3xl text-center sm:mb-24">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-charcoal/50 sm:text-sm">
              {copy.pricing.eyebrow}
            </p>
            <h2 className="text-3xl font-semibold tracking-tight text-brand-navy sm:text-5xl">
              {copy.pricing.title}
            </h2>

            <p className="mt-5 text-base leading-7 text-brand-charcoal sm:mt-6 sm:text-xl sm:leading-8">
              {copy.pricing.body}
            </p>
          </div>

          <div className="relative">
            {SELF_SERVE_PLAN_ORDER.map((plan, index) => {
              const details = PLAN_DETAILS[plan];
              const story = copy.pricingStories[plan];
              const storyAsset = pricingStoryAssets[plan];
              const StoryIcon = storyAsset.icon;
              const theme = pricingCardThemes[index % pricingCardThemes.length];
              const ctaVariant =
                index % pricingCardThemes.length === 2 ? "secondary" : "primary";
              const pricingCardStyle: CSSProperties = isDesktopLayout
                ? {
                  top: `${120 + index * 40}px`,
                  zIndex: index + 1,
                  transform: `scale(${1 - index * 0.018})`,
                }
                : {
                  top: `${84 + index * 18}px`,
                  zIndex: index + 1,
                  transform: `scale(${1 - index * 0.012})`,
                };

              return (
                <article
                  key={plan}
                  className={`sticky mb-10 origin-top overflow-hidden rounded-2xl border shadow-xl md:mb-20 md:rounded-[2rem] md:shadow-2xl ${theme.article}`}
                  style={pricingCardStyle}
                >
                  <div className="p-5 sm:p-8 lg:p-10">
                    {/* <div
                      className={`grid gap-4 rounded-[1.5rem] border p-4 sm:grid-cols-[180px_1fr] lg:grid-cols-[220px_1fr_auto] lg:items-center ${theme.summary}`}
                    >
                      <div className="relative h-32 overflow-hidden rounded-2xl sm:h-36 lg:h-32">
                        <img
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-cover"
                          src={storyAsset.image}
                        />
                        <div className="absolute inset-0 bg-black/20" />
                        <p className="absolute bottom-3 left-3 right-3 text-lg font-semibold leading-tight text-white">
                          {story.visualTitle}
                        </p>
                      </div>

                      <div className={theme.summaryText}>
                        <p className={`text-xs font-semibold uppercase tracking-[0.25em] ${theme.eyebrow}`}>
                          {copy.pricing.planFocus}
                        </p>
                        <p className="mt-2 text-2xl font-semibold tracking-tight">
                          {story.visualMetric}
                        </p>
                        <div className="mt-3 grid gap-2 text-sm font-semibold sm:grid-cols-2">
                          {story.visualItems.map((item) => (
                            <div
                              key={item}
                              className="flex items-center gap-2"
                            >
                              <BarChart3 className="size-4 shrink-0 opacity-60" />
                              <span>{item}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <ButtonLink
                        href="/register"
                        className="h-12 px-6 lg:justify-self-end"
                        variant={ctaVariant}
                      >
                        {copy.pricing.cta}
                        <ArrowRight className="size-4" />
                      </ButtonLink>
                    </div> */}

                    <div className="grid gap-7 sm:gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
                      <div>
                        <div className="flex items-center gap-3">
                          <span className="flex size-10 items-center justify-center rounded-full bg-brand-mint text-brand-navy sm:size-12">
                            <StoryIcon className="size-5 sm:size-6" />
                          </span>
                          <span className={`text-xs font-semibold uppercase tracking-[0.28em] sm:text-sm ${theme.eyebrow}`}>
                            {copy.planNames[plan]}
                          </span>
                        </div>

                        <div className="mt-6 max-w-2xl sm:mt-8">
                          <h3 className={`text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl ${theme.heading}`}>
                            {story.audience}
                          </h3>
                          <p className={`mt-4 text-base leading-7 ${theme.body}`}>
                            {story.summary}
                          </p>
                        </div>

                        <div className="mt-6 flex flex-wrap items-end gap-x-4 gap-y-2 pb-5 sm:mt-8">
                          <p className={`text-4xl font-semibold tracking-tight sm:text-5xl ${theme.price}`}>
                            {details.priceLabel || `$${details.price}`}
                          </p>
                          {details.priceLabel ? null : (
                            <p className={`pb-1 text-base font-medium ${theme.muted}`}>
                              {copy.pricing.perMonth}
                            </p>
                          )}
                        </div>
                        <ButtonLink
                          href="/register"
                          className="h-11 w-full gap-x-4 gap-y-2 px-5 sm:h-12 sm:w-auto sm:px-6 lg:justify-self-end"
                          variant={ctaVariant}
                        >
                          {copy.pricing.cta}
                          <ArrowRight className="size-4" />
                        </ButtonLink>
                      </div>

                      <div className="hidden gap-3 sm:grid sm:grid-cols-2">
                        {details.features.map((feature) => (
                          <div
                            key={feature}
                            className={`flex min-h-9 items-center gap-3 text-sm font-medium ${theme.featureText}`}
                          >
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-mint/70 text-brand-navy">
                              <Check className="size-4" />
                            </span>
                            <span>{featureLabels[language][feature] || feature}</span>
                          </div>
                        ))}
                        {details.futureFlags.map((feature) => (
                          <div
                            key={feature}
                            className={`flex min-h-9 items-center gap-3 text-sm font-medium ${theme.futureText}`}
                          >
                            <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${theme.futureIcon}`}>
                              <Sparkles className="size-4" />
                            </span>
                            <span>
                              {featureLabels[language][feature] || feature}{" "}
                              {copy.pricing.futureSuffix}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
        {/* Footer section */}
        <section className="relative bg-[#111111]">
          <div className="relative h-[220vh]">
            <LandingCtaCard copy={copy.footer} />

            <div className="absolute inset-x-0 top-[100vh] h-[120vh]">
              <LandingFooterCard copy={copy.footer} />
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}

function LandingCtaCard({
  copy,
}: {
  copy: FooterCopy;
}) {
  return (
    <article
      className="sticky top-0 flex h-screen overflow-hidden bg-brand-navy p-5 text-white sm:p-8"
      style={{ zIndex: 1 }}
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.03]">
        <Image
          src="/Logo_light.png"
          alt=""
          width={1800}
          height={500}
          className="h-auto w-[90vw] max-w-none"
          aria-hidden="true"
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.08),rgba(17,17,17,0)_42%)]" />

      <div className="relative z-10 flex h-full w-full items-center justify-center text-center">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-center px-6">
          <Image
            src="/Logo_light.png"
            alt="FlavourOS"
            width={260}
            height={74}
            className="mx-auto h-auto w-[210px]"
          />
          <h2 className="mx-auto mt-10 max-w-4xl text-4xl font-semibold tracking-tight sm:text-6xl">
            {copy.ctaTitle}
          </h2>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-white/70 sm:text-xl">
            {copy.ctaBody}
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-4">
            <ButtonLink href="/register" className="h-12 rounded-full px-6 bg-brand-mint text-brand-navy hover:bg-brand-mint/90">
              {copy.trial}
              <ArrowRight className="size-4" />
            </ButtonLink>

          </div>
        </div>
      </div>
    </article>
  );
}

function LandingFooterCard({
  copy,
}: {
  copy: FooterCopy;
}) {
  return (
    <footer
      id="footer"
      className="sticky top-0 flex h-screen overflow-hidden bg-[#111111] p-5 text-white sm:p-8"
      style={{ zIndex: 2, top: '0px' }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.08),rgba(17,17,17,0)_42%)]" />

      <div className="relative z-10 mx-auto flex h-full w-full max-w-7xl flex-col overflow-y-auto py-6 lg:overflow-visible lg:py-10">
        <div className="grid flex-1 content-center gap-10 lg:grid-cols-[1.6fr_repeat(4,1fr)] lg:gap-14">
          <div className="max-w-sm">
            <Image
              src="/Logo_light.png"
              alt="FlavourOS"
              width={220}
              height={60}
              className="h-auto w-[180px]"
            />
            <p className="mt-6 text-lg font-semibold text-white">
              {copy.productIntroTitle}
            </p>
            <p className="mt-4 text-sm leading-7 text-white/60">
              {copy.productIntroBody}
            </p>
          </div>

          {copy.columns.map((column, columnIndex) => (
            <div key={column.title}>
              <h3 className="text-sm font-semibold uppercase tracking-[0.24em] text-white">
                {column.title}
              </h3>
              <ul className="mt-5 grid gap-3">
                {column.links.map((label, linkIndex) => (
                  <li key={label}>
                    <a
                      className="text-sm text-white/60 transition-colors hover:text-white"
                      href={footerLinks[columnIndex]?.hrefs[linkIndex] || "#"}
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-white/10 pt-6 text-sm text-white/50 md:flex-row md:items-center md:justify-between lg:mt-auto">
          <p>© 2026 FlavourOS. {copy.rights}</p>
          <p>{copy.tagline}</p>
          <p>{copy.builtBy}</p>
        </div>
      </div>
    </footer>
  );
}
