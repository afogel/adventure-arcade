interface ImportMetaEnv {
  /** When this version of the site was built; set in astro.config.mjs. */
  readonly ARCADE_BUILD: string;
}

declare module 'virtual:arcade-games' {
  /** Each game's served HTML by slug, built by tools/build-games.mjs. */
  const games: Readonly<Record<string, string>>;
  export default games;
  /** Each built game's ETag by slug: it changes exactly when the game's HTML does. */
  export const etags: Readonly<Record<string, string>>;
}

declare namespace App {
  interface Locals {
    /** The visitor's language: their pick on the library page, else their browser's. */
    lang: 'en' | 'ja' | 'ko' | 'he';
  }
}
