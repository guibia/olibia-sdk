import { submitFeedback } from './feedback';
import { addExtension, buildAppTool, createApp, validateApp } from './project';
import type { AppsMcpTool } from './types';

/**
 * Las herramientas que trabajan sobre una app en el disco: crear, validar,
 * empaquetar y dejar una nota. Solo existen en el servidor local.
 */
export const PROJECT_TOOLS: readonly AppsMcpTool[] = [createApp, addExtension, validateApp, buildAppTool, submitFeedback];
