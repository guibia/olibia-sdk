import { getApiOperation, listActions, searchApi } from './api';
import { getComponent, listComponents } from './components';
import { fetchDoc, searchDocs } from './docs';
import { getExtensionSchema } from './extensions';
import { getBuildWays, learnOlibiaApps } from './learn';
import type { AppsMcpTool } from './types';

/**
 * Las herramientas de aprender y de consultar, en el orden en que se usan.
 * Responden con los datos que viajan en el servidor: no tocan el disco ni la
 * red, así que sirven igual en el servidor local y en el remoto.
 */
export const KNOWLEDGE_TOOLS: readonly AppsMcpTool[] = [
  learnOlibiaApps,
  getBuildWays,
  searchDocs,
  fetchDoc,
  listComponents,
  getComponent,
  getExtensionSchema,
  searchApi,
  getApiOperation,
  listActions
];
