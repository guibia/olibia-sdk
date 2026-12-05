import type { ToolGroup } from '../tools/types';

// ── Las herramientas, en el orden en que se usan ────────────────────────────
//
// De acá salen la lista del paquete de instrucciones (`learn_olibia_apps`) y
// las instrucciones del servidor. Una prueba revisa que cada herramienta
// registrada esté en esta lista, y al revés.

export interface ToolGuideEntry {
  name: string;
  group: ToolGroup;
  /** Cuándo usarla, en una frase. */
  when: string;
}

export const TOOL_GUIDE: readonly ToolGuideEntry[] = [
  { name: 'learn_olibia_apps', group: 'learn', when: 'Primero, una vez por sesión: las reglas del SDK, las carpetas y el ciclo de trabajo.' },
  { name: 'get_build_ways', group: 'learn', when: 'Antes de proponer una app: las cinco formas de construir y cuándo alcanza con una sin código.' },
  { name: 'search_docs', group: 'lookup', when: 'Para encontrar la página de la documentación que explica un tema.' },
  { name: 'fetch_doc', group: 'lookup', when: 'Para leer una página entera de la documentación, en Markdown.' },
  { name: 'list_components', group: 'lookup', when: 'Para ver qué componentes existen antes de armar una interfaz.' },
  { name: 'get_component', group: 'lookup', when: 'Antes de usar un componente: su propósito, sus propiedades con tipos, sus eventos y una muestra.' },
  { name: 'get_extension_schema', group: 'lookup', when: 'Antes de escribir un lugar (acción, pestaña, widget, comando, página o ajustes): sus campos y un archivo completo.' },
  { name: 'search_api', group: 'lookup', when: 'Para encontrar una operación de la API de Olibia.' },
  { name: 'get_api_operation', group: 'lookup', when: 'Para el detalle de una operación: método, ruta, parámetros, cuerpo, respuestas, alcances y un ejemplo.' },
  { name: 'list_actions', group: 'lookup', when: 'Para ver las acciones de negocio que la app puede correr con `runAction`.' },
  { name: 'create_app', group: 'scaffold', when: 'Para crear una app nueva a partir de la plantilla.' },
  { name: 'add_extension', group: 'scaffold', when: 'Para agregar un lugar a una app que ya existe.' },
  { name: 'validate_app', group: 'validate', when: 'Después de cada tanda de cambios, hasta que no queden problemas.' },
  { name: 'build_app', group: 'package', when: 'Cuando la app ya pasa la validación: genera el archivo `.olibia`.' },
  { name: 'submit_feedback', group: 'feedback', when: 'Cuando algo de estas herramientas o del SDK falló, confundió o falta.' }
];

export const GROUP_TITLES: Readonly<Record<ToolGroup, string>> = {
  learn: 'Aprender',
  lookup: 'Consultar',
  scaffold: 'Crear',
  validate: 'Validar',
  package: 'Empaquetar',
  feedback: 'Avisar'
};

/** Cuántas veces seguidas se intenta dejar limpia una validación antes de contarle a la persona. */
export const MAX_VALIDATION_ATTEMPTS = 3;

/** Dónde sube la persona el paquete. */
export const UPLOAD_PLACE = 'Configuración › Developers › SDK';
