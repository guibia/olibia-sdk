import type ts from 'typescript';
import type { TypeScript } from './typescript';

// ── Leer valores fijos del código, sin ejecutarlo ───────────────────────────
//
// El manifiesto se arma con lo que está escrito en cada archivo: `type`, `id`,
// `label`... Por eso tienen que ser valores literales. Acá no se ejecuta nada:
// se recorre el árbol de sintaxis.

export interface StaticReader {
  readonly source: ts.SourceFile;
  /** La línea (desde 1) donde empieza un nodo. */
  lineOf(node: ts.Node): number;
  /** Quita paréntesis, `as`, `satisfies` y `!`. */
  unwrap(node: ts.Expression): ts.Expression;
  /** La expresión de `export default`, siguiendo una constante del mismo archivo. */
  defaultExport(): ts.Expression | null;
  /** Si el archivo exporta algo por defecto, sea como sea. */
  hasDefaultExport(): boolean;
  /** Si una expresión es la llamada `algo.metodo(...)` o `metodo(...)`. */
  callOf(node: ts.Expression, method: string): ts.CallExpression | null;
  /** El texto de un literal de texto, o `null` si no lo es. */
  stringOf(node: ts.Expression): string | null;
  /** Las propiedades escritas de un objeto literal, por nombre. */
  propertiesOf(node: ts.ObjectLiteralExpression): Map<string, ts.Expression>;
  /** Si el objeto literal tiene un `...algo`. */
  hasSpread(node: ts.ObjectLiteralExpression): boolean;
  /** El objeto literal de una expresión, o `null` si no lo es. */
  objectOf(node: ts.Expression): ts.ObjectLiteralExpression | null;
  /** La lista literal de una expresión, o `null` si no lo es. */
  arrayOf(node: ts.Expression): ts.ArrayLiteralExpression | null;
}

export const createStaticReader = (tsApi: TypeScript, fileName: string, text: string): StaticReader => {
  const scriptKind = fileName.endsWith('.tsx') ? tsApi.ScriptKind.TSX : tsApi.ScriptKind.TS;
  const source = tsApi.createSourceFile(fileName, text, tsApi.ScriptTarget.ES2022, true, scriptKind);

  const lineOf = (node: ts.Node): number =>
    source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

  const unwrap = (node: ts.Expression): ts.Expression => {
    let current = node;
    for (;;) {
      if (
        tsApi.isParenthesizedExpression(current) ||
        tsApi.isAsExpression(current) ||
        tsApi.isSatisfiesExpression(current) ||
        tsApi.isNonNullExpression(current) ||
        tsApi.isTypeAssertionExpression(current)
      ) {
        current = current.expression;
        continue;
      }
      return current;
    }
  };

  const topLevelConst = (name: string): ts.Expression | null => {
    for (const statement of source.statements) {
      if (!tsApi.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (tsApi.isIdentifier(declaration.name) && declaration.name.text === name && declaration.initializer) {
          return declaration.initializer;
        }
      }
    }
    return null;
  };

  const hasModifier = (node: ts.Node, kind: ts.SyntaxKind): boolean =>
    tsApi.canHaveModifiers(node) && (tsApi.getModifiers(node) ?? []).some(modifier => modifier.kind === kind);

  const defaultExport = (): ts.Expression | null => {
    for (const statement of source.statements) {
      if (tsApi.isExportAssignment(statement) && !statement.isExportEquals) {
        const expression = unwrap(statement.expression);
        if (tsApi.isIdentifier(expression)) {
          const initializer = topLevelConst(expression.text);
          return initializer ? unwrap(initializer) : expression;
        }
        return expression;
      }
    }
    return null;
  };

  const hasDefaultExport = (): boolean =>
    source.statements.some(statement => {
      if (tsApi.isExportAssignment(statement)) return !statement.isExportEquals;
      if (tsApi.isFunctionDeclaration(statement) || tsApi.isClassDeclaration(statement)) {
        return (
          hasModifier(statement, tsApi.SyntaxKind.ExportKeyword) &&
          hasModifier(statement, tsApi.SyntaxKind.DefaultKeyword)
        );
      }
      if (tsApi.isExportDeclaration(statement) && statement.exportClause && tsApi.isNamedExports(statement.exportClause)) {
        return statement.exportClause.elements.some(element => element.name.text === 'default');
      }
      return false;
    });

  const callOf = (node: ts.Expression, method: string): ts.CallExpression | null => {
    const expression = unwrap(node);
    if (!tsApi.isCallExpression(expression)) return null;
    const callee = expression.expression;
    if (tsApi.isPropertyAccessExpression(callee) && callee.name.text === method) return expression;
    if (tsApi.isIdentifier(callee) && callee.text === method) return expression;
    return null;
  };

  const stringOf = (node: ts.Expression): string | null => {
    const expression = unwrap(node);
    if (tsApi.isStringLiteral(expression) || tsApi.isNoSubstitutionTemplateLiteral(expression)) return expression.text;
    return null;
  };

  const propertiesOf = (node: ts.ObjectLiteralExpression): Map<string, ts.Expression> => {
    const properties = new Map<string, ts.Expression>();
    for (const property of node.properties) {
      if (tsApi.isPropertyAssignment(property)) {
        const { name } = property;
        if (tsApi.isIdentifier(name) || tsApi.isStringLiteral(name) || tsApi.isNoSubstitutionTemplateLiteral(name)) {
          properties.set(name.text, property.initializer);
        }
      } else if (tsApi.isShorthandPropertyAssignment(property)) {
        // `{ id }`: el valor viene de una variable. Se guarda el nombre para avisar que no es literal.
        properties.set(property.name.text, property.name);
      } else if (tsApi.isMethodDeclaration(property) && tsApi.isIdentifier(property.name)) {
        properties.set(property.name.text, property.name);
      }
    }
    return properties;
  };

  const hasSpread = (node: ts.ObjectLiteralExpression): boolean => node.properties.some(tsApi.isSpreadAssignment);

  return {
    source,
    lineOf,
    unwrap,
    defaultExport,
    hasDefaultExport,
    callOf,
    stringOf,
    propertiesOf,
    hasSpread,
    objectOf: node => {
      const expression = unwrap(node);
      return tsApi.isObjectLiteralExpression(expression) ? expression : null;
    },
    arrayOf: node => {
      const expression = unwrap(node);
      return tsApi.isArrayLiteralExpression(expression) ? expression : null;
    }
  };
};
