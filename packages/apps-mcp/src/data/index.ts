import { ACTIONS } from './generated/actions';
import { API_INDEX, API_OPERATIONS, API_SCHEMAS } from './generated/api';
import { CATALOG_COMPONENTS, CATALOG_INDEX } from './generated/catalog';
import { DOC_PAGES } from './generated/docs';
import { EXTENSION_FACTS, EXTENSION_KINDS } from './generated/extensions';
import { DATA_META } from './generated/meta';
import type {
  ActionEntry,
  ApiIndex,
  ApiOperation,
  ApiSchema,
  CatalogComponent,
  CatalogIndex,
  DataMeta,
  DocPage,
  ExtensionFacts,
  ExtensionKindData
} from './types';

// ── Los datos del MCP Olibia: Creador de Apps ───────────────────────────────
//
// Viajan dentro del servidor, como texto. Cada grupo se lee la primera vez que
// una herramienta lo pide: arrancar no cuesta lo que pesa el índice de la API.

const once = <T>(load: () => T): (() => T) => {
  let value: { loaded: T } | undefined;
  return () => {
    value ??= { loaded: load() };
    return value.loaded;
  };
};

const parse = <T>(text: string): T => JSON.parse(text) as T;
const parseAll = <T>(texts: readonly string[]): T[] => texts.map(text => parse<T>(text));

export const getDocPages = once(() => parseAll<DocPage>(DOC_PAGES));

export const getCatalogIndex = once(() => parse<CatalogIndex>(CATALOG_INDEX));
export const getCatalogComponents = once(() => parseAll<CatalogComponent>(CATALOG_COMPONENTS));

export const getApiIndex = once(() => parse<ApiIndex>(API_INDEX));
export const getApiOperations = once(() => parseAll<ApiOperation>(API_OPERATIONS));
export const getApiSchemas = once(() => new Map(parseAll<[string, ApiSchema]>(API_SCHEMAS)));

export const getActions = once(() => parseAll<ActionEntry>(ACTIONS));

export const getExtensionFacts = once(() => parse<ExtensionFacts>(EXTENSION_FACTS));
export const getExtensionKinds = once(() => parseAll<ExtensionKindData>(EXTENSION_KINDS));

export const getDataMeta = once(() => parse<DataMeta>(DATA_META));
