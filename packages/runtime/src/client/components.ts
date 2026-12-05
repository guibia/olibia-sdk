import { Children, createElement, type ReactElement, type ReactNode } from 'react';
import { SLOT_NODE_TYPE, type Destination } from '@olibia-internal/protocol';
import { NODE_SPECS, type NodeSpec, type NodeType } from './catalog.generated';
import type { BadgeProps, NodePropsByType, TextChildren, TextProps } from './components.generated';

// ── Los componentes de `olibia/client` ──────────────────────────────────────
//
// Cada componente describe un nodo del árbol: no pinta nada. Olibia lo dibuja
// con el design system. Salen de la tabla generada del catálogo, así que acá
// solo se escribe lo que el catálogo no dice: los atajos con nombre propio.

export interface NodeComponent<P> {
  (props: P): ReactElement;
  displayName?: string;
}

/** El texto de unos hijos, o `null` si traen algo que no es texto. */
export const textOf = (children: ReactNode): string | null => {
  let text = '';
  let found = false;
  let onlyText = true;
  Children.forEach(children, child => {
    if (typeof child === 'string' || typeof child === 'number') {
      text += String(child);
      found = true;
    } else if (child !== null && child !== undefined && typeof child !== 'boolean') {
      onlyText = false;
    }
  });
  return found && onlyText ? text : null;
};

/** El componente de un tipo de nodo: reparte las ranuras y pasa el texto hijo a su propiedad. */
export const nodeComponent = <T extends NodeType>(type: T): NodeComponent<NodePropsByType[T]> => {
  const spec: NodeSpec = NODE_SPECS[type];
  const hasChildren = spec.slots.includes('children');

  const Component = (props: NodePropsByType[T]): ReactElement => {
    const hostProps: Record<string, unknown> = {};
    const slots: ReactElement[] = [];
    let children: ReactNode;
    for (const [name, value] of Object.entries(props)) {
      if (name === 'children') {
        children = value as ReactNode;
      } else if (spec.slots.includes(name)) {
        // Una ranura con nombre viaja como un hijo más, de un tipo reservado.
        if (value !== undefined && value !== null && value !== false) {
          slots.push(createElement(SLOT_NODE_TYPE, { key: `slot:${name}`, name }, value as ReactNode));
        }
      } else {
        hostProps[name] = value;
      }
    }

    let content: ReactNode;
    if (spec.textProp) {
      const text = textOf(children);
      if (text !== null && hostProps[spec.textProp] === undefined) hostProps[spec.textProp] = text;
      else if (hasChildren) content = children;
    } else if (hasChildren) {
      content = children;
    }
    return createElement(type, hostProps, content, ...slots);
  };
  Component.displayName = spec.component;
  return Component;
};

// Diseño
export const Section = nodeComponent('section');
export const Columns = nodeComponent('columns');
export const Column = nodeComponent('column');
export const Tabs = nodeComponent('tabs');
export const Tab = nodeComponent('tab');
export const Stack = nodeComponent('stack');
export const Grid = nodeComponent('grid');
export const Divider = nodeComponent('divider');

// Texto y estado
export const TextBlock = nodeComponent('text');
export const Badge = nodeComponent('badge');
export const Banner = nodeComponent('alert');
export const Stats = nodeComponent('stats');
export const Progress = nodeComponent('progress');
export const EmptyState = nodeComponent('emptyState');
export const LoadingState = nodeComponent('loading');
export const Avatar = nodeComponent('avatar');
export const Image = nodeComponent('image');

// Datos
export const List = nodeComponent('list');
export const Table = nodeComponent('table');
export const Chart = nodeComponent('chart');

// Bloques del CRM
export const RecordFields = nodeComponent('recordFields');
export const RelatedRecords = nodeComponent('relatedRecords');
export const ActivityFeed = nodeComponent('activityFeed');
export const StageTracker = nodeComponent('stageTracker');
export const OliBrief = nodeComponent('oliBrief');

// Acciones
export const Button = nodeComponent('button');

// Los nodos de un formulario: los arma `useForm`.
export const FormNode = nodeComponent('form');
export const FieldNode = nodeComponent('field');

const LinkNode = nodeComponent('link');
const DescriptionListNode = nodeComponent('descriptionList');
const DescriptionItemNode = nodeComponent('descriptionItem');

/** Las propiedades de un texto de `Typography`: el estilo lo pone cada variante. */
export type TypographyProps = Omit<TextProps, 'variant'>;

const typographyOf = (variant: NonNullable<TextProps['variant']>, name: string): NodeComponent<TypographyProps> => {
  const Component = (props: TypographyProps): ReactElement => createElement(TextBlock, { ...props, variant });
  Component.displayName = name;
  return Component;
};

/** Texto con jerarquía. La tipografía la decide Olibia por variante. */
export const Typography = {
  /** El título de una pantalla o de un bloque. */
  Title: typographyOf('title', 'Typography.Title'),
  /** Un subtítulo. */
  Subtitle: typographyOf('subtitle', 'Typography.Subtitle'),
  /** Texto corriente. */
  Body: typographyOf('body', 'Typography.Body'),
  /** Una nota chica. */
  Caption: typographyOf('note', 'Typography.Caption')
};

/** Las propiedades de `StatusBadge`: un estado siempre lleva su tono. */
export type StatusBadgeProps = BadgeProps & { tone: NonNullable<BadgeProps['tone']> };

/** Un estado (al día, en riesgo, vencido). El color sale del tono y siempre va con texto. */
export const StatusBadge: NodeComponent<StatusBadgeProps> = props => createElement(Badge, props);
StatusBadge.displayName = 'StatusBadge';

export interface LinkProps {
  /** Una URL https de un host declarado en `permittedHosts.links`. */
  href: string;
  label?: string;
  children?: TextChildren;
}

/** Un enlace hacia afuera. Solo a los hosts que la app declara. */
export const Link: NodeComponent<LinkProps> = props => createElement(LinkNode, props);
Link.displayName = 'Link';

export interface OlibiaLinkProps {
  /** Un destino dentro de Olibia, armado con `Destinations`. */
  to: Destination;
  label?: string;
  children?: TextChildren;
}

/** Un enlace a un lugar de Olibia: un registro, una página de la app o sus ajustes. */
export const OlibiaLink: NodeComponent<OlibiaLinkProps> = props => createElement(LinkNode, props);
OlibiaLink.displayName = 'OlibiaLink';

/** Una lista de pares: rótulo y valor. */
export const DescriptionList = Object.assign(DescriptionListNode, {
  /** Un par de la lista. El valor es su texto hijo, o un componente (una insignia, un enlace). */
  Item: DescriptionItemNode
});
