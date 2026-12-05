import { OlibiaError } from './errors';
import type { ExtensionDefinition, PageDefinition } from './extensions';
import type { SettingsPageDefinition, SettingsSchema } from './settings';

// ── Lo que la app registra al cargar ────────────────────────────────────────
//
// El CLI genera la entrada del paquete: importa cada extensión, cada página y
// los ajustes, y llama una vez a `registerApp`. Con eso el runtime sabe qué
// lugares tiene la app y se los cuenta a Olibia en `ready`.

export interface AppRegistration {
  extensions?: readonly ExtensionDefinition[];
  /** Las páginas por su slug (el nombre de su carpeta). */
  pages?: Readonly<Record<string, PageDefinition>>;
  settings?: {
    schema?: SettingsSchema;
    page?: SettingsPageDefinition;
  } | null;
  /** La huella del catálogo con el que se compiló la app. */
  catalog?: string;
}

const PAGE_SLUG = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** Las extensiones, las páginas y los ajustes de la app que corre en este runtime. */
export class AppRegistry {
  private extensions = new Map<string, ExtensionDefinition>();
  private pages = new Map<string, PageDefinition>();
  private settingsPageDefinition: SettingsPageDefinition | null = null;
  private settingsSchemaDefinition: SettingsSchema | null = null;
  private catalogHash: string | null = null;
  private done = false;

  register(app: AppRegistration): void {
    if (this.done) throw new OlibiaError('invalid', 'La app ya se registró: `registerApp` se llama una sola vez.');
    const extensions = new Map<string, ExtensionDefinition>();
    for (const extension of app.extensions ?? []) {
      if (extensions.has(extension.id)) {
        throw new OlibiaError('invalid', `Hay dos extensiones con el id \`${extension.id}\`.`);
      }
      extensions.set(extension.id, extension);
    }
    const pages = new Map<string, PageDefinition>();
    for (const [slug, page] of Object.entries(app.pages ?? {})) {
      if (!PAGE_SLUG.test(slug)) {
        throw new OlibiaError('invalid', `El slug de la página \`${slug}\` va en kebab-case.`);
      }
      pages.set(slug, page);
    }
    this.extensions = extensions;
    this.pages = pages;
    this.settingsPageDefinition = app.settings?.page ?? null;
    this.settingsSchemaDefinition = app.settings?.schema ?? app.settings?.page?.schema ?? null;
    this.catalogHash = app.catalog ?? null;
    this.done = true;
  }

  get registered(): boolean {
    return this.done;
  }

  get catalog(): string | null {
    return this.catalogHash;
  }

  extension(id: string): ExtensionDefinition | undefined {
    return this.extensions.get(id);
  }

  page(slug: string): PageDefinition | undefined {
    return this.pages.get(slug);
  }

  get settingsPage(): SettingsPageDefinition | null {
    return this.settingsPageDefinition;
  }

  get settingsSchema(): SettingsSchema | null {
    return this.settingsSchemaDefinition;
  }

  /**
   * Los lugares de la app, con la misma forma que usa el manifiesto:
   * `page:<slug>` y `<tipo>:<id>`.
   */
  surfaces(): string[] {
    return [
      ...[...this.pages.keys()].map(slug => `page:${slug}`),
      ...[...this.extensions.values()].map(extension => `${extension.type}:${extension.id}`)
    ];
  }
}
