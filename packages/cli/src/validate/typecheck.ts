import { join } from 'node:path';
import type ts from 'typescript';
import { issueOf, type Issue } from '../issues';
import { isFile, relativeFile } from '../project/paths';
import type { TypeScript } from '../project/typescript';

// ── Revisar los tipos del proyecto ──────────────────────────────────────────
//
// Con el TypeScript y el `tsconfig.json` del proyecto: lo mismo que ve el
// editor. Como los componentes de `olibia/client` salen del catálogo, una
// propiedad que no existe es un error de tipos.

const TSCONFIG_FILE = 'tsconfig.json';

export interface TypecheckResult {
  issues: Issue[];
  /** El programa ya armado, para los chequeos que leen el código. */
  program: ts.Program | null;
}

const issueOfDiagnostic = (tsApi: TypeScript, root: string, diagnostic: ts.Diagnostic): Issue | null => {
  if (diagnostic.category !== tsApi.DiagnosticCategory.Error && diagnostic.category !== tsApi.DiagnosticCategory.Warning) {
    return null;
  }
  const text = tsApi.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
  const message = `TS${diagnostic.code}: ${text}`;
  let file: string | null = null;
  let line: number | null = null;
  if (diagnostic.file) {
    file = relativeFile(root, diagnostic.file.fileName);
    if (diagnostic.start !== undefined) {
      line = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line + 1;
    }
  }
  return diagnostic.category === tsApi.DiagnosticCategory.Error
    ? issueOf('type_error', message, file, line)
    : issueOf('type_warning', message, file, line);
};

export const typecheckProject = (tsApi: TypeScript, root: string): TypecheckResult => {
  const configPath = join(root, TSCONFIG_FILE);
  if (!isFile(configPath)) {
    return {
      program: null,
      issues: [
        issueOf(
          'tsconfig_missing',
          'No se encontró `tsconfig.json`. Sin él no se pueden revisar los tipos del proyecto.'
        )
      ]
    };
  }
  const configDiagnostics: ts.Diagnostic[] = [];
  const host: ts.ParseConfigFileHost = {
    ...tsApi.sys,
    onUnRecoverableConfigFileDiagnostic: diagnostic => configDiagnostics.push(diagnostic)
  };
  const parsed = tsApi.getParsedCommandLineOfConfigFile(configPath, { noEmit: true }, host);
  const toIssues = (diagnostics: readonly ts.Diagnostic[]): Issue[] =>
    diagnostics.map(diagnostic => issueOfDiagnostic(tsApi, root, diagnostic)).filter((issue): issue is Issue => issue !== null);
  if (!parsed) return { program: null, issues: toIssues(configDiagnostics) };

  const program = tsApi.createProgram({
    rootNames: parsed.fileNames,
    // Solo se revisa: nada se escribe, tampoco la información incremental.
    options: { ...parsed.options, noEmit: true, incremental: false, composite: false, tsBuildInfoFile: undefined },
    ...(parsed.projectReferences ? { projectReferences: parsed.projectReferences } : {})
  });
  const diagnostics = [...configDiagnostics, ...parsed.errors, ...tsApi.getPreEmitDiagnostics(program)];
  return { program, issues: toIssues(diagnostics) };
};
