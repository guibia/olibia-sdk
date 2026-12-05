import type { MDXComponents } from 'mdx/types';
import { ApiOperation } from '@/components/api/operation';
import { ApiScopes } from '@/components/api/scopes';
import {
  ActionFormFigure,
  InboxFigure,
  OliBuilderFigure,
  PlacesFigure,
  RelationTableFigure,
  ReportGoalFigure,
  WebviewFigure,
} from '@/components/figures/figures';
import { Card, Cards, ContentLink, Faq, Heading, Hero, Kbd, Note, PreviewNote, Question, Steps, Table } from '@/components/mdx/blocks';
import { CodeBlock } from '@/components/mdx/code-block';

/**
 * Las piezas con las que se escribe una página. Las de Markdown (títulos,
 * enlaces, tablas, bloques de código) se cambian por las del sitio; las demás
 * se usan como etiquetas dentro del MDX, sin importarlas.
 */
export function getMDXComponents(components?: MDXComponents): MDXComponents {
  return {
    h2: (props) => <Heading as="h2" {...props} />,
    h3: (props) => <Heading as="h3" {...props} />,
    h4: (props) => <Heading as="h4" {...props} />,
    a: ContentLink,
    pre: CodeBlock,
    table: Table,
    Kbd,
    Note,
    PreviewNote,
    Steps,
    Faq,
    Question,
    Cards,
    Card,
    Hero,
    ApiOperation,
    ApiScopes,
    ActionFormFigure,
    InboxFigure,
    OliBuilderFigure,
    PlacesFigure,
    RelationTableFigure,
    ReportGoalFigure,
    WebviewFigure,
    ...components,
  };
}

export const useMDXComponents = getMDXComponents;
