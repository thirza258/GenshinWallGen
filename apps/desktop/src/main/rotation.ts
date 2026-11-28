import { Notification } from "electron";
import type { LibraryStore } from "./library.js";
import { setDesktopWallpaper } from "./wallpaper.js";

export class RotationService {
  private timer: NodeJS.Timeout | null = null;
  private busy = false;

  constructor(private readonly library: LibraryStore) {}

  start(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      void this.tick();
    }, 30_000);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  status(): { enabled: boolean; paused: boolean; nextAt?: string } {
    const settings = this.library.getSettings().wallpaper.rotation;
    if (!settings.enabled || settings.paused) return { enabled: settings.enabled, paused: settings.paused };
    const last = this.library.state.lastRotationAt ?? Date.now();
    const next = last + settings.intervalMinutes * 60_000;
    return { enabled: settings.enabled, paused: settings.paused, nextAt: new Date(next).toISOString() };
  }

  private candidates(): ReturnType<LibraryStore["state"]["wallpapers"]["slice"]> {
    const settings = this.library.getSettings().wallpaper.rotation;
    const wallpapers = this.library.state.wallpapers.filter((record) => !settings.collection || settings.collection === "all" || record.favorite);
    return wallpapers;
  }

  async tick(): Promise<void> {
    if (this.busy) return;
    const settings = this.library.getSettings().wallpaper.rotation;
    if (!settings.enabled || settings.paused) return;
    const last = this.library.state.lastRotationAt ?? 0;
    if (Date.now() - last < settings.intervalMinutes * 60_000) return;
    await this.next(false);
  }

  async next(manual = true): Promise<{ ok: boolean; message: string }> {
    if (this.busy) return { ok: false, message: "Wallpaper rotation is already running." };
    this.busy = true;
    try {
      const candidates = this.candidates();
      if (candidates.length === 0) {
        return { ok: false, message: "No wallpapers are available for rotation yet." };
      }
      const settings = this.library.getSettings().wallpaper.rotation;
      let index = 0;
      if (settings.mode === "random") {
        index = Math.floor(Math.random() * candidates.length);
      } else {
        index = ((this.library.state.lastRotationIndex ?? -1) + 1) % candidates.length;
      }
      const record = candidates[index];
      if (!record) return { ok: false, message: "No wallpaper could be selected." };
      const result = await setDesktopWallpaper(record.path);
      if (result.ok) {
        this.library.state.lastRotationIndex = index;
        this.library.state.lastRotationAt = Date.now();
        await this.library.save();
        if (manual) {
          new Notification({ title: "Wallpaper changed", body: `${record.projectName} is now on your desktop.` }).show();
        }
      } else if (!manual) {
        new Notification({ title: "Wallpaper rotation failed", body: result.message.slice(0, 240) }).show();
      }
      return result;
    } finally {
      this.busy = false;
    }
  }

  async pause(paused: boolean): Promise<void> {
    const settings = this.library.getSettings();
    await this.library.updateSettings({
      wallpaper: { ...settings.wallpaper, rotation: { ...settings.wallpaper.rotation, paused } },
    });
  }

  async setEnabled(enabled: boolean): Promise<void> {
    const settings = this.library.getSettings();
    await this.library.updateSettings({
      wallpaper: { ...settings.wallpaper, rotation: { ...settings.wallpaper.rotation, enabled } },
    });
  }
}
