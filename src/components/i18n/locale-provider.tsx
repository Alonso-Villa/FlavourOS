"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type PlatformLocale = "en" | "es";

const spanish = {
  "language.label": "Idioma",
  "language.english": "Inglés",
  "language.spanish": "Español",

  "auth.signIn": "Iniciar sesión",
  "auth.signInDescription":
    "Ingresa para administrar el panel personalizado de tu restaurante.",
  "auth.getStarted": "¡Comencemos!",
  "auth.registerDescription":
    "Personaliza tu marca, categorías y platos. Muéstrales a tus clientes lo que ofreces.",
  "auth.resetPassword": "Restablece tu contraseña",
  "auth.resetDescription":
    "Ingresa tu correo para recibir un enlace de restablecimiento.",
  "auth.fullName": "Nombre completo",
  "auth.email": "Correo electrónico",
  "auth.password": "Contraseña",
  "auth.createAccount": "Crear cuenta",
  "auth.sendReset": "Enviar enlace",
  "auth.working": "Procesando...",
  "auth.continueGoogle": "Continuar con Google",
  "auth.forgot": "¿Olvidaste tu contraseña?",
  "auth.notRegistered": "¿Aún no tienes cuenta? Haz clic aquí para comenzar",
  "auth.alreadyMember": "Ya soy miembro. Iniciar sesión.",
  "auth.backToLogin": "Volver al inicio de sesión",
  "auth.or": "o",
  "auth.hero":
    "Crea menús que se sientan como el restaurante, no como un PDF.",
  "auth.previewSample": "Ver menú de ejemplo",

  "dashboard.overview": "Resumen",
  "dashboard.partner": "Socio",
  "dashboard.agency": "Agencia",
  "dashboard.myRestaurant": "Mi restaurante",
  "dashboard.restaurantProfile": "Perfil del restaurante y QR",
  "dashboard.branding": "Marca",
  "dashboard.analytics": "Analíticas",
  "dashboard.operations": "Operaciones",
  "dashboard.payments": "Pagos y depósitos",
  "dashboard.delegates": "Delegados",
  "dashboard.myMenu": "Mi menú",
  "dashboard.categories": "Categorías",
  "dashboard.dishes": "Platos",
  "dashboard.billing": "Facturación",
  "dashboard.home": "Inicio",
  "dashboard.signOut": "Cerrar sesión",
  "dashboard.previewMenu": "Ver mi menú",
  "dashboard.restaurant": "Restaurante",
  "dashboard.loading": "Cargando espacio de trabajo...",
  "dashboard.redirecting": "Redirigiendo a la configuración de suscripción...",
  "dashboard.collapseNavigation": "Contraer navegación",
  "dashboard.expandNavigation": "Expandir navegación",
  "dashboard.openNavigation": "Abrir navegación",
  "dashboard.closeNavigation": "Cerrar navegación",
  "dashboard.overviewAria": "Resumen del panel",
  "dashboard.closeOverlay": "Cerrar capa de navegación",
  "dashboard.ordersKitchen": "Pedidos y cocina",
  "dashboard.waiterRequests": "Solicitudes al mesero",
  "dashboard.tableQr": "Códigos QR de mesa",
  "dashboard.customersLoyalty": "Clientes y fidelidad",
  "dashboard.promotions": "Promociones",

  "header.myDashboard": "Mi panel",
  "header.dashboardDescription":
    "Todo lo necesario para mantener actualizada la presencia digital de tu restaurante.",
  "header.agencyTitle": "Panel de agencia",
  "header.agencyDescription":
    "Administra todos los restaurantes de tus clientes desde un solo espacio.",
  "header.restaurantTitle": "Perfil del restaurante y QR",
  "header.restaurantDescription":
    "Administra el perfil, la marca del menú público, enlaces y códigos QR.",
  "header.brandingTitle": "Identidad del menú",
  "header.brandingDescription":
    "Ajusta colores, tipografía y presentación antes de publicar.",
  "header.analyticsTitle": "Inteligencia de tu menú digital",
  "header.analyticsDescription":
    "Descubre cómo exploran tu menú los clientes y qué platos llaman la atención.",
  "header.operationsDescription":
    "Administra pedidos, cocina y servicio al cliente desde una pantalla.",
  "header.paymentsTitle": "Pagos y depósitos",
  "header.paymentsDescription":
    "Conecta Stripe, activa pagos en línea y recibe depósitos automáticos.",
  "header.delegateTitle": "Acceso delegado",
  "header.delegateDescription":
    "Da acceso limitado a agencias u operadores para este restaurante.",
  "header.categoriesDescription":
    "Crea, edita, oculta, elimina y ordena las secciones del menú.",
  "header.dishesDescription":
    "Administra detalles, precios, disponibilidad, contenido y orden.",
  "header.subscriptionTitle": "Mi suscripción",
  "header.subscriptionDescription":
    "Administra tu plan y desbloquea más herramientas para tu restaurante.",

  "activity.title": "Actividad reciente",
  "activity.description":
    "Las interacciones más recientes con el menú de tu restaurante.",
  "activity.events": "eventos",
  "activity.empty":
    "Todavía no hay eventos. La actividad aparecerá cuando los clientes interactúen con tu menú.",
  "activity.menuViewed": "Menú visto",
  "activity.menuViewedDetail": "Un cliente abrió la página pública del menú.",
  "activity.location": "Ubicación aproximada compartida",
  "activity.locationDetail":
    "Un visitante permitió el seguimiento aproximado de ubicación.",
  "activity.qr": "Código QR descargado",
  "activity.qrDetail": "Un usuario del panel descargó el código QR del menú.",
  "activity.subscriptionStarted": "Suscripción iniciada",
  "activity.subscriptionStartedDetail":
    "La suscripción del restaurante quedó activa.",
  "activity.subscriptionChanged": "Suscripción actualizada",
  "activity.subscriptionChangedDetail":
    "El plan del restaurante fue actualizado.",
  "activity.dishClick": "Plato abierto",
  "activity.dishClickDetail": "se abrió desde el menú público.",
  "activity.categoryOpened": "Categoría abierta",
  "activity.categoryOpenedDetail": "Un cliente abrió la sección",
  "activity.justNow": "Ahora mismo",

  "common.demo": "Demostración",
  "common.close": "Cerrar",
  "common.optional": "Opcional",
  "common.name": "Nombre",
  "common.phone": "Teléfono",
  "common.email": "Correo electrónico",
  "common.search": "Buscar",
  "common.available": "Disponible",
  "common.unavailable": "No disponible",
  "common.description": "Descripción",
  "common.create": "Crear",
  "common.save": "Guardar",
  "common.cancel": "Cancelar",
  "common.edit": "Editar",
  "common.delete": "Eliminar",
  "common.hide": "Ocultar",
  "common.show": "Mostrar",
  "common.visible": "Visible",
  "common.hidden": "Oculto",
  "common.generateAi": "Generar con IA",
  "common.aiGrowth": "La generación con IA se desbloquea en Crecimiento.",
  "common.choose": "Elegir",
  "common.replace": "Reemplazar",
  "common.remove": "Eliminar",
  "common.readyUpload": "Listo para subir:",
  "common.noneSelected": "Ningún archivo seleccionado",
  "common.image": "imagen",
  "common.video": "video",
  "categories.create": "Crear categoría",
  "categories.edit": "Editar categoría",
  "categories.expand": "Expande para agregar una nueva categoría.",
  "categories.menuOrder": "Orden del menú",
  "categories.orderDescription":
    "Arrastra las categorías para ordenar la navegación pública.",
  "dishes.create": "Crear plato",
  "dishes.edit": "Editar plato",
  "dishes.expand": "Expande para agregar un nuevo plato al menú.",
  "dishes.subtitle": "Subtítulo",
  "dishes.price": "Precio",
  "dishes.category": "Categoría",
  "dishes.selectCategory": "Seleccionar categoría",
  "dishes.photo": "Foto del plato",
  "dishes.photoDescription":
    "Sube, reemplaza o elimina la imagen del menú público.",
  "dishes.video": "Video del plato",
  "dishes.videoDescription":
    "Sube un video corto para enriquecer la presentación.",
  "dishes.videoGrowth": "Los videos se desbloquean en Crecimiento.",
  "dishes.sortOrder": "Orden",
  "dishes.featured": "Destacado",
  "dishes.library": "Biblioteca de platos",
  "dishes.libraryDescription":
    "Fotos, disponibilidad, destacados y categorías.",
  "overview.plan": "Plan",
  "overview.menuViews": "Vistas del menú",
  "overview.dishCategories": "Categorías",
  "overview.dishesTracked": "Todos los platos de tu menú se registran aquí.",
  "overview.categoriesTracked":
    "La cantidad de categorías utilizadas para organizar tus platos.",
  "overview.dishClicks": "clics en platos registrados.",
  "overview.previewUrl": "URL de vista previa del restaurante",
  "overview.previewUrlDescription":
    "Comparte esta URL para que tus clientes accedan al menú y los platos.",
  "overview.previewDetail":
    "Los clientes pueden explorar platos y descubrir tu oferta en una experiencia interactiva.",
  "analytics.menuViews": "Vistas del menú",
  "analytics.menuViewsDetail": "Aperturas del menú público registradas.",
  "analytics.dishClicks": "Clics en platos",
  "analytics.dishClicksDetail":
    "Interacciones con los platos registradas por identificador.",
  "analytics.topDish": "Plato principal",
  "analytics.noClicks": "Sin clics todavía",
  "analytics.topDishDetail": "El plato más visto en los datos de analíticas.",
  "analytics.categoryClicks": "Clics en categorías",
  "analytics.categoryClicksDetail":
    "Interacciones con la navegación por categoría.",
  "analytics.mostViewed": "Platos más vistos",
  "analytics.popularCategories": "Categorías populares",
  "analytics.noDishClicks":
    "Los clics aparecerán aquí cuando los clientes abran platos del menú.",
  "analytics.noCategoryClicks":
    "Los clics aparecerán aquí cuando los clientes usen la navegación del menú.",
  "analytics.locations": "Ubicaciones de carga del menú",
  "analytics.locationsDetail":
    "Ubicaciones aproximadas compartidas por visitantes que vieron tu menú.",
  "analytics.locatedViews": "vistas con ubicación",
  "analytics.loadingMap": "Cargando mapa...",
  "analytics.permissionDenied":
    "No tienes permiso para consultar las analíticas.",
  "delegates.email": "Correo del delegado",
  "delegates.displayName": "Nombre visible",
  "delegates.contactPlaceholder": "Contacto de la agencia",
  "delegates.menuGroup": "Menús y contenido",
  "delegates.menuGroupDetail":
    "Categorías, platos, disponibilidad, especiales, textos con IA y archivos multimedia.",
  "delegates.brandingGroup": "Marca",
  "delegates.brandingGroupDetail":
    "Perfil, enlaces públicos, logotipo, portada, tema y colores.",
  "delegates.analyticsGroup": "Analíticas",
  "delegates.analyticsGroupDetail":
    "Vistas del menú, clics en platos, actividad de categorías y ubicaciones.",
  "delegates.noScopes": "No hay permisos seleccionados",
  "delegates.save": "Guardar delegado",
  "delegates.current": "Delegados actuales",
  "delegates.ownerOnly":
    "La facturación, la suscripción y la gestión de delegados permanecen con la cuenta propietaria.",
  "delegates.active": "activos",
  "delegates.loading": "Cargando delegados...",
  "delegates.revoked": "Revocado",
  "delegates.accepted": "Aceptado",
  "delegates.waiting": "Esperando inicio de sesión",
  "delegates.revoke": "Revocar",
  "delegates.empty":
    "Todavía no se han agregado delegados para este restaurante.",
  "delegates.canAccess": "puede acceder a",
  "delegates.noLongerAccess": "ya no tiene acceso.",
  "profile.title": "Perfil del restaurante",
  "profile.restaurantName": "Nombre del restaurante",
  "profile.restaurantUrl": "URL de mi restaurante",
  "profile.logoUpload": "Subir logotipo",
  "profile.coverPhoto": "Foto de portada",
  "profile.coverPhotoDetail":
    "Se muestra detrás de la cabecera cuando no hay video de portada.",
  "profile.coverVideo": "Video de portada",
  "profile.coverVideoDetail":
    "Contenido Crecimiento: aparece primero en la cabecera del menú público.",
  "profile.coverVideoLocked":
    "Los videos de portada se desbloquean en Crecimiento. El plan Inicial puede usar una foto de portada.",
  "profile.socialLinks": "Enlaces de redes sociales",
  "profile.customSocial": "Enlaces sociales personalizados",
  "profile.addCustom": "Agregar enlace personalizado",
  "profile.linkName": "Nombre del enlace",
  "profile.url": "URL",
  "profile.actionLinks": "Enlaces de acción",
  "profile.addAction": "Agregar enlace de acción",
  "profile.removeLink": "Eliminar enlace",
  "profile.saving": "Guardando...",
  "profile.saveUpdate": "Guardar y actualizar",
  "profile.saved": "Perfil del restaurante guardado.",
  "profile.demoSaved":
    "Modo demostración: los cambios se muestran localmente.",
  "profile.noMedia": "No hay contenido seleccionado",
  "profile.savedVideo":
    "Enlace de video guardado. Reemplázalo con un video subido cuando quieras.",
  "profile.permissionDenied":
    "No tienes permiso para editar este restaurante.",
  "qr.title":
    "Ayuda a tus clientes a encontrarte compartiendo el siguiente enlace y código QR",
  "qr.generatedAlt": "Código QR del menú generado",
  "qr.copyUrl": "Copiar URL del menú",
  "qr.shareUrl": "Compartir URL del menú",
  "qr.copied": "Enlace del menú copiado.",
  "qr.generatePng": "Generar PNG",
  "qr.generateSvg": "Generar SVG",
  "qr.customized": "QR personalizado",
  "qr.poweredBy": "Con tecnología de Free-QRCode",
  "qr.shareTitle": "Mira nuestro menú",
  "qr.shareText": "Explora nuestro menú más reciente en FlavourOS.",
  "branding.controls": "Controles de marca",
  "branding.controlsDetail":
    "Estos controles cambian la apariencia del menú público: el color define los acentos, la tipografía su voz y el estilo el equilibrio entre fotografías y lectura rápida.",
  "branding.font": "Tipografía",
  "branding.menuStyle": "Estilo del menú",
  "branding.save": "Guardar marca",
  "branding.saved": "Marca guardada.",
  "branding.demoSaved":
    "Modo demostración: la vista previa se actualizó localmente.",
  "branding.preview": "Vista previa del menú público",
  "branding.previewDetail":
    "Esta vista muestra la cabecera, las categorías y algunos platos. Guarda la marca para publicar los colores, la tipografía y el diseño seleccionados.",
  "branding.heroPreview": "Vista previa de cabecera",
  "branding.categoryNavigation": "Navegación por categorías",
  "branding.dishLayout": "Vista previa de platos",
  "branding.signatures": "Especialidades de la casa",
  "branding.sampleCard":
    "La tarjeta de ejemplo muestra cómo cambian las fotos, el espacio y el color de marca.",
  "branding.accentColor": "Color de acento",
  "branding.accentColorDetail": "Etiquetas de sección y pequeños detalles.",
  "branding.heroColor": "Color de cabecera y pie",
  "branding.heroColorDetail":
    "Color alternativo de la cabecera y superficie del pie.",
  "branding.backgroundColor": "Color de fondo",
  "branding.backgroundColorDetail":
    "Página principal y navegación fija.",
  "branding.titleColor": "Color de títulos",
  "branding.titleColorDetail": "Títulos, nombres de platos y precios.",
  "branding.subtitleColor": "Color de subtítulos",
  "branding.subtitleColorDetail": "Descripciones, subtítulos y textos de ayuda.",
  "branding.buttonColor": "Color de botones destacados",
  "branding.buttonColorDetail":
    "Estados de categorías, insignias y acciones principales.",
  "branding.containerColor": "Color de contenedores",
  "branding.containerColorDetail":
    "Tarjetas de platos, campos de búsqueda y opciones del menú.",
  "branding.editorial": "Editorial",
  "branding.editorialDetail":
    "Fotografía y texto equilibrados con secciones narrativas.",
  "branding.editorialBest":
    "Ideal para restaurantes que desean un menú narrativo con imágenes equilibradas.",
  "branding.editorialChanges":
    "Conserva una cabecera cinematográfica y secciones fáciles de explorar.",
  "branding.minimal": "Minimalista",
  "branding.minimalDetail":
    "Cabecera compacta y listas limpias para una lectura rápida.",
  "branding.minimalBest":
    "Ideal para servicios de alto volumen donde los clientes necesitan avanzar rápidamente.",
  "branding.minimalChanges":
    "Reduce el peso visual y presenta los platos en una lista compacta.",
  "branding.immersive": "Inmersivo",
  "branding.immersiveDetail":
    "Imágenes grandes y tarjetas visuales para una experiencia premium.",
  "branding.immersiveBest":
    "Ideal para conceptos premium que dependen de la fotografía y platos insignia.",
  "branding.immersiveChanges":
    "Da más protagonismo a la portada, los destacados y las fotografías.",
  "state.loadingRestaurant": "Cargando el espacio de trabajo...",
  "state.workspaceError": "Error del espacio de trabajo",
  "state.settingUp": "Configurando tu restaurante",
  "state.settingUpDetail":
    "FlavourOS está creando tu restaurante, categorías y platos iniciales. Actualiza si tarda más de unos segundos.",
  "state.refresh": "Actualizar",

  "menu.callWaiter": "Llamar al mesero",
  "menu.water": "Agua",
  "menu.assistance": "Ayuda",
  "menu.check": "La cuenta",
  "menu.tableOrder": "Pedido de mesa",
  "menu.yourOrder": "Tu pedido",
  "menu.addDishes": "Agrega platos del menú",
  "menu.subtotal": "Subtotal",
  "menu.sending": "Enviando...",
  "menu.placeOrder": "Enviar pedido",
  "menu.each": "cada uno",
  "menu.noDishes":
    "Agrega platos del menú para comenzar un pedido de mesa.",
  "menu.help": "Ayuda",
  "menu.tableHelp": "Ayuda en la mesa",
  "menu.needAssistance": "¿Necesitas ayuda?",
  "menu.search": "Buscar en el menú",
  "menu.tableQr": "Menú QR de mesa",
  "menu.tableOrdering":
    "Agrega platos para hacer un pedido desde esta mesa.",
  "menu.tableOrderingUnavailable":
    "Este código QR abrió el menú. Los pedidos no están disponibles en este plan.",
  "menu.viewOrder": "Ver pedido",
  "menu.featured": "Destacados",
  "menu.signatures": "Especialidades de la casa",
  "menu.quickLinks": "Enlaces rápidos:",
  "menu.rights": "Todos los derechos reservados.",
  "menu.addToOrder": "Agregar al pedido",
  "menu.addMore": "Agregar más",
  "menu.noImage": "Imagen no disponible",
  "menu.closeDetails": "Cerrar detalles del plato",
  "menu.noMedia": "Sin contenido multimedia",
  "menu.temporarilyUnavailable": "Temporalmente no disponible",
  "menu.dishDetails": "Detalles del plato",
  "menu.previousDish": "Plato anterior",
  "menu.nextDish": "Plato siguiente",
  "menu.shareLocation": "¿Compartir tu ubicación aproximada?",
  "menu.shareLocationDetail":
    "Esto ayuda al restaurante a saber de dónde vienen las visitas. No guardamos tu nombre ni dirección.",
  "menu.requesting": "Solicitando...",
  "menu.allowLocation": "Permitir ubicación",
  "menu.notNow": "Ahora no",
  "menu.dismissLocation": "Cerrar solicitud de ubicación",

  "onboarding.preparing": "Preparando la configuración de suscripción...",
  "onboarding.finalizing": "Finalizando tu suscripción",
  "onboarding.choose": "Elige un plan para continuar",
  "onboarding.title": "Un plan para tu etapa actual.",
  "onboarding.titleAccent": "Espacio para crecer después.",
  "onboarding.description":
    "Elige las herramientas que tu equipo necesita hoy. Actualiza cuando los pedidos, operaciones o múltiples ubicaciones formen parte del plan.",
  "onboarding.plans": "Planes de suscripción",
  "onboarding.independent": "Para restaurantes independientes",
  "onboarding.growing": "Para equipos en crecimiento",
  "onboarding.fullService": "Para operaciones de servicio completo",
  "onboarding.agencies": "Para agencias y grupos",
  "onboarding.popular": "Más popular",
  "onboarding.perMonth": "/mes",
  "onboarding.seeAll": "Ver las",
  "onboarding.features": "funciones",
  "onboarding.choosePlan": "Elegir",
  "onboarding.viewPlan": "Ver",
  "onboarding.previous": "Plan anterior",
  "onboarding.next": "Plan siguiente",
  "onboarding.plan": "Plan",
  "onboarding.of": "de",
  "onboarding.show": "Mostrar",
  "onboarding.closeFeatures": "Cerrar funciones del plan",
  "onboarding.everything": "Todo lo incluido",
  "billing.permissionDenied":
    "No tienes permiso para administrar la facturación.",
  "billing.currentPlan": "Plan actual",
  "billing.checkoutStatus": "Estado del pago:",
  "billing.webhookDelay":
    "Las actualizaciones del webhook de Stripe pueden tardar unos segundos.",
  "billing.checking": "Comprobando tu suscripción de Stripe...",
  "billing.activeWorkspace": "Espacio activo",
  "billing.setupPending": "Configuración pendiente",
  "billing.price": "Precio",
  "billing.workspaceLimit": "Límite del espacio",
  "billing.includedStorage": "Almacenamiento incluido",
  "billing.perMonth": "al mes",
  "billing.unlimited": "Ilimitado",
  "billing.unlimitedStorage": "Almacenamiento ilimitado",
  "billing.restaurant": "restaurante",
  "billing.staffUser": "usuario del equipo",
  "billing.dish": "plato",
  "billing.category": "categoría",
  "billing.storage": "Almacenamiento",
  "billing.upgrade": "Mejorar",
  "billing.downgrade": "Reducir",
  "billing.bestFor": "Ideal para",
  "billing.includedFeatures": "Funciones incluidas",
  "billing.limits": "Límites",
  "billing.restaurants": "Restaurantes",
  "billing.staffUsers": "Usuarios del equipo",
  "billing.dishes": "Platos",
  "billing.categories": "Categorías",
  "billing.notIncluded": "No incluido",
  "billing.roadmap": "Próximamente",
  "billing.manageTitle": "Administrar mi suscripción",
  "billing.subscription": "Suscripción de Stripe:",
  "billing.looking": "Buscando tu suscripción más reciente de Stripe...",
  "billing.none":
    "Todavía no se encontró una suscripción pagada de Stripe para esta cuenta.",
  "billing.portalDetail":
    "Accede al portal de Stripe para administrar métodos de pago, facturas y cancelaciones.",
  "billing.manage": "Administrar mi suscripción",
  "billing.nowOn": "Tu suscripción ahora está en el plan",
} as const;

export type TranslationKey = keyof typeof spanish;

type LocaleContextValue = {
  locale: PlatformLocale;
  setLocale: (locale: PlatformLocale) => void;
  t: (key: TranslationKey, fallback: string) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);
const storageKey = "flavouros.language";

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<PlatformLocale>("en");

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey);

    if (saved === "en" || saved === "es") {
      window.setTimeout(() => setLocaleState(saved), 0);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    window.localStorage.setItem(storageKey, locale);
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale: setLocaleState,
      t: (key, fallback) => (locale === "es" ? spanish[key] : fallback),
    }),
    [locale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  const context = useContext(LocaleContext);

  if (!context) {
    throw new Error("useLocale must be used inside LocaleProvider.");
  }

  return context;
}
