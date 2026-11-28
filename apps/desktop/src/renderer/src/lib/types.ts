export interface FontRecord {
  family: string;
  path: string;
  url: string;
}

export interface Toast {
  id: string;
  kind: "info" | "success" | "error";
  message: string;
}

export type Page = "home" | "editor" | "templates" | "characters" | "library" | "settings";

export interface NewProjectOptions {
  name?: string;
  width: number;
  height: number;
  background?: string;
  templateId?: string;
  characterId?: string;
}

export interface ExportOptions {
  format: "png" | "jpeg" | "webp";
  quality: number;
  target: "export" | "wallpaper-primary" | "wallpaper-all";
  setWallpaper?: boolean;
  destination?: string;
}
