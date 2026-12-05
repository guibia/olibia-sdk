export namespace JSX {
  interface Element {
    readonly __element: true;
  }
  interface ElementChildrenAttribute {
    children: unknown;
  }
  interface IntrinsicElements {
    [name: string]: Record<string, unknown>;
  }
}
export declare const jsx: unknown;
export declare const jsxs: unknown;
export declare const Fragment: unknown;
