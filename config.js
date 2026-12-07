// ============================================================================
// CONFIGURACIÓN DE CREDENCIALES Y SEGURIDAD - RENTA PRO CONTABLE
// ============================================================================
// 1. Ingresa a tu proyecto en Supabase -> Project Settings -> API
// 2. Copia la "Project URL" y la clave "anon public" y pégalas aquí abajo.

const APP_CONFIG = {
    SUPABASE_URL: "https://duglzyztuixebzoyfpkn.supabase.co",
    SUPABASE_ANON_KEY: "sb_publishable_LABhsLA10Bb0_gUZThD9ww_X00Fl30k",

    // PIN de acceso rápido para proteger la pantalla del despacho (4 a 6 dígitos).
    // Si lo dejas vacío (""), la aplicación abrirá directamente sin pantalla de PIN.
    ACCESS_PIN: "2026",

    // Datos del despacho / contador independiente (aparecen en encabezado y reportes)
    DESPACHO_NOMBRE: "Gestión Tributaria & Contable",
    CONTADOR_NOMBRE: "Contador Público Independiente",

    // Código de país por defecto para enlaces directos de WhatsApp (57 = Colombia)
    WHATSAPP_COUNTRY_CODE: "57",

    // Moneda y formato local
    LOCALE: "es-CO",
    CURRENCY: "COP"
};
