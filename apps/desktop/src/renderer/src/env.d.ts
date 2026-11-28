import type { GwgApi } from "@shared/types";

declare global {
  interface Window {
    gwg: GwgApi;
  }
}

export {};
