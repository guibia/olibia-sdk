import type * as esbuild from 'esbuild';
import { issueOf, type Issue, type IssueCode } from '../issues';

/** Los nombres con los que el CLI le pasa a esbuild las entradas que genera. No son archivos del proyecto. */
const GENERATED_SOURCES = new Set(['olibia-entry.ts', 'olibia-server-entry.ts', '<stdin>']);

const posix = (path: string): string => path.split('\\').join('/');

/** Los mensajes de esbuild como problemas, con su archivo y su línea. */
export const issuesOfMessages = (messages: readonly esbuild.Message[], code: IssueCode): Issue[] =>
  messages.map(message => {
    const file = message.location ? posix(message.location.file) : null;
    const generated = file !== null && GENERATED_SOURCES.has(file);
    return issueOf(code, message.text, generated ? null : file, generated ? null : (message.location?.line ?? null));
  });

/** Los problemas de una compilación de esbuild que falló. */
export const failureIssues = (error: unknown, code: IssueCode): Issue[] => {
  const failure = error as Partial<esbuild.BuildFailure>;
  if (Array.isArray(failure.errors) && failure.errors.length > 0) return issuesOfMessages(failure.errors, code);
  return [issueOf(code, error instanceof Error ? error.message : String(error))];
};
