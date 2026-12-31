declare module 'node:path' {
  export function resolve(...paths: string[]): string;
  export function dirname(path: string): string;
  const pathDefault: { resolve: typeof resolve; dirname: typeof dirname };
  export default pathDefault;
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}

interface ImportMeta {
  readonly url: string;
}
