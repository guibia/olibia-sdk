import { join } from 'node:path';
import type ts from 'typescript';
import { issueOf, type Issue, type IssueCode } from '../issues';
import { SOURCE_DIR, isServerFile, relativeFile, toPosix } from '../project/paths';
import type { TypeScript } from '../project/typescript';

// ── Lo que el código del cliente no puede usar ──────────────────────────────
//
// La app corre en un Worker aislado: sin DOM, sin red y sin almacenamiento.
// Su interfaz se describe con los componentes de `olibia/client` y Olibia la
// pinta. Estos chequeos avisan al validar, en vez de fallar al abrir la app.

interface GlobalRule {
  code: IssueCode;
  message: string;
}

const DOM_RULE = (name: string): GlobalRule => ({
  code: 'dom_access',
  message: `\`${name}\` no existe dentro de Olibia: la app no tiene DOM. La interfaz se describe con los componentes de \`olibia/client\`.`
});

const STORAGE_RULE = (name: string): GlobalRule => ({
  code: 'browser_storage',
  message: `\`${name}\` no existe dentro de Olibia. Para guardar algo por espacio están los ajustes de la app (\`Settings\`).`
});

const NETWORK_RULE = (name: string): GlobalRule => ({
  code: 'client_network',
  message: `\`${name}\` no funciona en el código del cliente: la app no tiene red. Usa \`fetch\` de \`olibia/client\` hacia un host de \`permittedHosts.fetch\`, o una función en un archivo \`*.server.ts\`.`
});

const DIALOG_RULE = (name: string): GlobalRule => ({
  code: 'browser_dialog',
  message: `El \`${name}\` del navegador no existe dentro de Olibia. Importa \`${name === 'prompt' ? 'showDialog' : name}\` de \`olibia/client\`.`
});

const EVAL_RULE: GlobalRule = {
  code: 'eval_used',
  message: 'Olibia bloquea `eval` y `new Function(...)`: el código no se puede generar en ejecución.'
};

const GLOBAL_RULES: Readonly<Record<string, GlobalRule>> = {
  document: DOM_RULE('document'),
  window: DOM_RULE('window'),
  localStorage: STORAGE_RULE('localStorage'),
  sessionStorage: STORAGE_RULE('sessionStorage'),
  indexedDB: STORAGE_RULE('indexedDB'),
  fetch: NETWORK_RULE('fetch'),
  XMLHttpRequest: NETWORK_RULE('XMLHttpRequest'),
  WebSocket: NETWORK_RULE('WebSocket'),
  EventSource: NETWORK_RULE('EventSource'),
  importScripts: NETWORK_RULE('importScripts'),
  alert: DIALOG_RULE('alert'),
  confirm: DIALOG_RULE('confirm'),
  prompt: DIALOG_RULE('prompt'),
  eval: EVAL_RULE
};

const isClientSource = (root: string, fileName: string): boolean => {
  const rel = relativeFile(join(root, SOURCE_DIR), fileName);
  if (rel.startsWith('..') || toPosix(fileName).includes('/node_modules/')) return false;
  if (fileName.endsWith('.d.ts') || isServerFile(fileName)) return false;
  return !/\.(test|spec)\.tsx?$/.test(fileName);
};

/** Los chequeos sobre el código del cliente, a partir del programa de TypeScript ya armado. */
export const sourceIssues = (tsApi: TypeScript, root: string, program: ts.Program): Issue[] => {
  const checker = program.getTypeChecker();
  const issues: Issue[] = [];

  /** Si un nombre es el global del entorno y no algo que el proyecto declaró o importó. */
  const isAmbientGlobal = (node: ts.Identifier): boolean => {
    const symbol = checker.getSymbolAtLocation(node);
    if (!symbol) return true;
    const declarations = symbol.declarations ?? [];
    if (declarations.length === 0) return true;
    return declarations.every(declaration => {
      const source = declaration.getSourceFile();
      return program.isSourceFileDefaultLibrary(source) || toPosix(source.fileName).includes('/node_modules/@types/');
    });
  };

  /** Si el identificador se usa como valor: no es el nombre de una propiedad ni de una declaración. */
  const isValueReference = (node: ts.Identifier): boolean => {
    const { parent } = node;
    if (tsApi.isPropertyAccessExpression(parent) && parent.name === node) return false;
    if (tsApi.isQualifiedName(parent)) return false;
    if (tsApi.isPropertyAssignment(parent) && parent.name === node) return false;
    if (tsApi.isJsxAttribute(parent)) return false;
    if (tsApi.isTypeReferenceNode(parent) || tsApi.isTypeQueryNode(parent)) return false;
    if (tsApi.isImportSpecifier(parent) || tsApi.isExportSpecifier(parent) || tsApi.isImportClause(parent)) return false;
    if (
      (tsApi.isVariableDeclaration(parent) ||
        tsApi.isParameter(parent) ||
        tsApi.isFunctionDeclaration(parent) ||
        tsApi.isBindingElement(parent) ||
        tsApi.isPropertySignature(parent) ||
        tsApi.isPropertyDeclaration(parent) ||
        tsApi.isMethodDeclaration(parent) ||
        tsApi.isMethodSignature(parent)) &&
      parent.name === node
    ) {
      return false;
    }
    return true;
  };

  for (const source of program.getSourceFiles()) {
    if (!isClientSource(root, source.fileName)) continue;
    const file = relativeFile(root, source.fileName);
    const lineOf = (node: ts.Node): number => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

    const visit = (node: ts.Node): void => {
      if (tsApi.isJsxOpeningElement(node) || tsApi.isJsxSelfClosingElement(node)) {
        const tag = node.tagName;
        if (tsApi.isIdentifier(tag) && /^[a-z]/.test(tag.text)) {
          issues.push(
            issueOf(
              'html_element',
              `\`<${tag.text}>\` es HTML y la app no tiene DOM. Usa los componentes de \`olibia/client\`, como \`Section\`, \`Stack\` o \`Typography\`.`,
              file,
              lineOf(node)
            )
          );
        }
      } else if (tsApi.isIdentifier(node)) {
        const rule = Object.hasOwn(GLOBAL_RULES, node.text) ? GLOBAL_RULES[node.text] : undefined;
        if (rule && isValueReference(node) && isAmbientGlobal(node)) {
          issues.push(issueOf(rule.code, rule.message, file, lineOf(node)));
        }
      } else if (
        tsApi.isNewExpression(node) &&
        tsApi.isIdentifier(node.expression) &&
        node.expression.text === 'Function' &&
        isAmbientGlobal(node.expression)
      ) {
        issues.push(issueOf(EVAL_RULE.code, EVAL_RULE.message, file, lineOf(node)));
      }
      tsApi.forEachChild(node, visit);
    };
    visit(source);
  }
  return issues;
};
