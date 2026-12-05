interface ImportMetaEnv {
  /** When this version of the site was built; set in astro.config.mjs. */
  readonly ARCADE_BUILD: string;
}

declare module 'virtual:arcade-games' {
  /** Each game's served HTML by slug, built by tools/build-games.mjs. */
  const games: Readonly<Record<string, string>>;
  export default games;
}
