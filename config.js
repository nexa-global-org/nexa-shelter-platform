/* ========================================
   NEXA CONFIG
======================================== */

const CONFIG = {

  /* ======================================
     NEXA
  ====================================== */

  nexa: {

    platformName:
      "Nexa",

    platformDescription:
      "Tecnología accesible para refugios y organizaciones sociales.",

    version:
      "1.0.0"

  },

  /* ======================================
     ENVIRONMENT
  ====================================== */

  environment:

    (
      location.hostname === "localhost" ||

      location.hostname === "127.0.0.1"
    )

      ? "development"

      : "production",

  /* ======================================
     DEBUG
  ====================================== */

  debug:

    (
      location.hostname === "localhost" ||

      location.hostname === "127.0.0.1"
    ),

  /* ======================================
     BASE URL
  ====================================== */

  baseUrl:
    window.location.origin,

  /* ======================================
     FEATURES
  ====================================== */

  features: {

    shop:
      true,

    donations:
      true,

    testimonials:
      false,

    stories:
      true

  },

  /* ======================================
     REQUEST SETTINGS
  ====================================== */

  requests: {

    /*
    Timeout global fetch
    */

    timeout:
      8000

  },

  /* ======================================
     CACHE
  ====================================== */

  cache: {

    enabled:
      true,

    /*
    Duración en milisegundos
    10 minutos por defecto
    */

    duration:
      10 * 60 * 1000

  },

  /* ======================================
     PETS — Paginación
  ====================================== */

  pets: {

    /*
    Máximo de mascotas por página.
    Limita las imágenes que se descargan
    en cada vista para mantener la velocidad.
    */

    pageSize:
      12

  },

  /* ======================================
     CLOUDINARY — Optimización de imágenes
     Los refugios pegan la URL original en
     Google Sheets; main.js inyecta estos
     parámetros automáticamente antes de
     renderizar cada imagen.
  ====================================== */

  cloudinary: {

    /*
    Activa la transformación automática.
    Desactivar solo para depuración.
    */

    enabled:
      true,

    /*
    Ancho en píxeles para las cards de mascotas.
    500px cubre el tamaño más grande visible
    en desktop (3 columnas) y es generoso para
    móvil sin desperdiciar megas.
    */

    petCardWidth:
      500,

    /*
    f_auto → convierte a WebP/AVIF según el
             navegador del usuario (hasta 80%
             menos peso sin pérdida visual).
    q_auto → compresión inteligente al límite
             justo antes de que el ojo lo note.
    c_fill → recorta centrado para rellenar
             el contenedor sin deformar.
    */

    transforms:
      "f_auto,q_auto"

  },

  /* ======================================
     GOOGLE SHEETS
  ====================================== */

  sheets: {

    spreadsheetId:
      "1YfiLej5YnPJkYE6TUVnxBgWxtBhOk9SJIdOzYRQFpYs",

    apiBase:
      "https://opensheet.elk.sh",

    names: {

      pets:
        "pets",

      shop:
        "shop"

    }

  }

};

/* ========================================
   ENDPOINTS
======================================== */

CONFIG.endpoints = {

  pets() {

    return `${CONFIG.sheets.apiBase}/${CONFIG.sheets.spreadsheetId}/${CONFIG.sheets.names.pets}`;

  },

  shop() {

    return `${CONFIG.sheets.apiBase}/${CONFIG.sheets.spreadsheetId}/${CONFIG.sheets.names.shop}`;

  }

};

/* ========================================
   HELPERS
======================================== */

CONFIG.helpers = {

  /* ======================================
     IMAGE PATH
  ====================================== */

  image(path) {

    return `${CONFIG.baseUrl}/assets/${path}`;

  },

  /* ======================================
     OPTIMIZE IMAGE
     Inyecta los parámetros de Cloudinary
     en la URL original del Sheets.
     Si la URL no es de Cloudinary o la
     optimización está desactivada, la
     devuelve intacta.
  ====================================== */

  optimizeImage(url, width) {

    if (!url) return url;

    if (!CONFIG.cloudinary.enabled) return url;

    if (!url.includes("res.cloudinary.com")) return url;

    /* Evita doble inyección */
    if (url.includes("f_auto")) return url;

    const w = width ?? CONFIG.cloudinary.petCardWidth;

    const transforms =
      `${CONFIG.cloudinary.transforms},w_${w},c_fill`;

    return url.replace("/upload/", `/upload/${transforms}/`);

  },

  /* ======================================
     DEV LOG
  ====================================== */

  devLog(...messages) {

    if (CONFIG.debug) {

      console.log(...messages);

    }

  },

  /* ======================================
     DEV ERROR
  ====================================== */

  devError(...messages) {

    if (CONFIG.debug) {

      console.error(...messages);

    }

  },

  /* ======================================
     FETCH JSON
  ====================================== */

  async fetchJSON(url) {

    try {

      const controller =
        new AbortController();

      const timeout =
        setTimeout(() => {

          controller.abort();

        }, CONFIG.requests.timeout);

      const response =
        await fetch(url, {

          signal:
            controller.signal,

          /*
          Evita cache agresiva
          del navegador
          */

          cache:
            "no-store"

        });

      clearTimeout(timeout);

      if (!response.ok) {

        throw new Error(
          `HTTP ${response.status}`
        );

      }

      return await response.json();

    } catch (error) {

      CONFIG.helpers.devError(
        "Fetch error:",
        error
      );

      return [];

    }

  }

};

/* ========================================
   INIT LOG
======================================== */

CONFIG.helpers.devLog(

  `🚀 ${CONFIG.nexa.platformName} iniciado`,

  `Modo: ${CONFIG.environment}`

);