/// <reference types="vite/client" />
declare const __BUILD_ID__: string;
declare const __APP_VERSION__: string;
declare module 'virtual:sounds' {
  /** Which sounds lie in `art/<pack>.mp3`: the first byte and the length of each. Made by tools/sound-packs.ts. */
  const packs: Record<string, Record<string, [number, number] | undefined> | undefined>;
  export default packs;
}
