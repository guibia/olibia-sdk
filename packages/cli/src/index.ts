// El CLI de Olibia, como comando y como biblioteca. El comando es `run`; lo
// demás son los mismos módulos que usa, para el MCP Olibia: Creador de Apps y
// para las pruebas.

export { run, COMMAND_NAMES } from './run';
export type { RunOptions } from './run';

export { APPS_MCP_BUNDLED_FILE, APPS_MCP_PACKAGE, findAppsMcp, loadAppsMcp } from './mcp';
export type { AppsMcpLocation, AppsMcpModule } from './mcp';

export { CliError, EXIT, hasErrors, reportOf, sortIssues } from './issues';
export type { Issue, IssueReport, Severity } from './issues';

export { loadProject, isReady, isValidSlug } from './project/load';
export type { Project, ReadyProject } from './project/load';
export { discoverProject, RESERVED_RECORD_TAB_IDS } from './project/discovery';
export type {
  DiscoveredExtension,
  DiscoveredPage,
  DiscoveredServerFunction,
  DiscoveredSettings,
  Discovery
} from './project/discovery';
export { loadConfig } from './project/config';
export type { AppConfig, ConfigConnection } from './project/config';
export { findProjectRoot } from './project/paths';
export { cliVersion, resolveSdkInfo } from './project/sdk-info';
export { loadTypeScript } from './project/typescript';

export { generateClientEntry, generateRegisterTypes, generateServerEntry, generateServerStub } from './build/entry';
export { bundleClient, bundleServer, SDK_EXTERNALS, SDK_GLOBAL } from './build/bundle';
export type { BuildMode, ClientBundle } from './build/bundle';
export { assembleManifest, createManifest, serializeManifest } from './build/manifest';
export { createPackage, packageFileName, readPackage } from './build/package';
export { buildProject, compileProject, packageCompilation } from './build/build';
export type { BuildResult, Compilation } from './build/build';

export { buildApp, validateProject } from './validate/validate';
export type { BuildAppOptions, ValidateOptions, ValidationResult } from './validate/validate';
export { designIssues } from './validate/design';

export { startDev } from './dev/session';
export type { DevEvent, DevOptions, DevSession } from './dev/session';
export { DEFAULT_DEV_PORT, DEFAULT_ORIGINS } from './dev/server';

export { ADD_KINDS, addToProject, describeAddKind, scaffoldFiles } from './scaffold/add';
export type { AddKind, AddOptions, AddResult } from './scaffold/add';
export { initProject } from './scaffold/init';
export type { InitOptions, InitResult } from './scaffold/init';

export { runDoctor } from './doctor';
export type { DoctorCheck, DoctorReport } from './doctor';
