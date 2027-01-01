/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHECKOUT_URL?: string;
  readonly VITE_ALLOW_LOCAL_PRO_PREVIEW?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
