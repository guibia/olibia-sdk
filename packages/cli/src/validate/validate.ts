import { compileProject, packageCompilation, type BuildResult, type Compilation } from '../build/build';
import { reportOf, type Issue, type IssueReport } from '../issues';
import { isReady } from '../project/load';
import { designIssues } from './design';
import { sourceIssues } from './source-checks';
import { typecheckProject } from './typecheck';

// ── `olibia validate` ───────────────────────────────────────────────────────
//
// Todo lo que revisa `olibia build`, sin generar el paquete, más los tipos del
// proyecto, lo que el código del cliente no puede usar y las reglas de diseño
// de los textos. Es lo que corre el MCP Olibia: Creador de Apps y lo que
// corre CI en cada PR.

export interface ValidateOptions {
  /** Revisar los tipos con TypeScript. Por defecto, sí. */
  typecheck?: boolean;
}

export interface ValidationResult extends IssueReport {
  compilation: Compilation;
}

export const validateProject = async (root: string, options: ValidateOptions = {}): Promise<ValidationResult> => {
  const compilation = await compileProject(root, { mode: 'production' });
  const { project } = compilation;
  const issues: Issue[] = [...compilation.issues];

  // Sin `package.json` no hay proyecto que revisar: los tipos no agregan nada.
  if (options.typecheck !== false && project.pkg !== null) {
    const { issues: typeIssues, program } = typecheckProject(project.typescript, project.root);
    issues.push(...typeIssues);
    if (program) issues.push(...sourceIssues(project.typescript, project.root, program));
  }
  if (isReady(project)) issues.push(...designIssues(project));

  return { ...reportOf(issues), compilation };
};

export interface BuildAppOptions extends ValidateOptions {
  /** Escribir el paquete en `dist/`. Por defecto, sí. */
  write?: boolean;
}

/**
 * `olibia build`: valida y, si no hay errores, genera el `.olibia`. Los
 * problemas que devuelve son los de la validación completa.
 */
export const buildApp = async (root: string, options: BuildAppOptions = {}): Promise<BuildResult> => {
  const validation = await validateProject(root, options);
  return packageCompilation(validation.compilation, {
    issues: validation.issues,
    ...(options.write === undefined ? {} : { write: options.write })
  });
};
