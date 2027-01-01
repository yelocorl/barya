/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHECKOUT_URL?: string;
  readonly VITE_ALLOW_LOCAL_PRO_PREVIEW?: string;
  readonly VITE_LICENSE_PUBLIC_KEY_B64?: string;
  readonly VITE_LICENSE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
