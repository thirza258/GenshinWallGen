/**
 * Minimal desktop-wallpaper integration for the CLI.
 *
 * Kept small and dependency-free so the CLI can run on Linux, Windows and
 * macOS without Electron. The desktop app has its own richer implementation.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function run(command, args, timeout = 20000) {
  try {
    const result = await execFileAsync(command, args, {
      timeout,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });
    return { ok: true, stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    return {
      ok: false,
      stdout: error?.stdout ?? "",
      stderr: error?.stderr || error?.message || "Command failed",
    };
  }
}

async function setWindows(filePath) {
  const escaped = filePath.replace(/'/g, "''");
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class GwgCliWallpaper {
  [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@
Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name WallpaperStyle -Value '10'
Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name TileWallpaper -Value '0'
$result = [GwgCliWallpaper]::SystemParametersInfo(20, 0, '${escaped}', 3)
if ($result -eq 0) { throw 'SystemParametersInfo returned 0' }
`;
  const result = await run(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
    30000,
  );
  if (!result.ok) throw new Error(result.stderr.trim());
  return "Windows · fill";
}

async function setMac(filePath) {
  const escaped = filePath.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const script = `tell application "System Events" to tell every desktop to set picture to POSIX file "${escaped}"`;
  const result = await run("osascript", ["-e", script], 30000);
  if (!result.ok) throw new Error(result.stderr.trim());
  return "macOS · all desktops";
}

async function tryFor(result, label) {
  if (!result.ok) throw new Error(result.stderr.trim());
  return label;
}

async function setLinux(filePath) {
  const uri = pathToFileURL(filePath).toString();
  const desktop = (process.env.XDG_CURRENT_DESKTOP ?? process.env.DESKTOP_SESSION ?? "").toLowerCase();
  const attempts = [];

  if (desktop.includes("gnome") || desktop.includes("unity") || desktop.includes("budgie") || desktop.includes("pop")) {
    attempts.push(async () =>
      tryFor(await run("gsettings", ["set", "org.gnome.desktop.background", "picture-uri", uri]), "GNOME · fill"),
    );
  }
  if (desktop.includes("cinnamon")) {
    attempts.push(async () =>
      tryFor(await run("gsettings", ["set", "org.cinnamon.desktop.background", "picture-uri", uri]), "Cinnamon · fill"),
    );
  }
  if (desktop.includes("mate")) {
    attempts.push(async () =>
      tryFor(await run("gsettings", ["set", "org.mate.background", "picture-filename", filePath]), "MATE · fill"),
    );
  }
  if (desktop.includes("xfce")) {
    attempts.push(async () => {
      const list = await run("xfconf-query", ["-c", "xfce4-desktop", "-l"]);
      if (!list.ok) throw new Error(list.stderr.trim());
      const properties = list.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.endsWith("/last-image"));
      if (properties.length === 0) throw new Error("No XFCE wallpaper properties found.");
      for (const property of properties) {
        const result = await run("xfconf-query", ["-c", "xfce4-desktop", "-p", property, "-s", filePath]);
        if (!result.ok) throw new Error(result.stderr.trim());
      }
      return "XFCE · fill";
    });
  }
  if (desktop.includes("kde") || desktop.includes("plasma")) {
    attempts.push(async () => {
      const script = `var allDesktops = desktops(); for (var i = 0; i < allDesktops.length; i++) { d = allDesktops[i]; d.wallpaperPlugin = "org.kde.image"; d.currentConfigGroup = Array("Wallpaper", "org.kde.image", "General"); d.writeConfig("Image", "${uri.replace(/"/g, '\\"')}"); }`;
      for (const command of ["qdbus", "qdbus6"]) {
        const result = await run(command, [
          "org.kde.plasmashell",
          "/PlasmaShell",
          "org.kde.PlasmaShell.evaluateScript",
          script,
        ]);
        if (result.ok) return "KDE Plasma · fill";
      }
      throw new Error("qdbus is not available.");
    });
  }

  // Generic fallbacks in rough order of prevalence.
  attempts.push(async () => tryFor(await run("gsettings", ["set", "org.gnome.desktop.background", "picture-uri", uri]), "GNOME · fill"));
  attempts.push(async () => tryFor(await run("gsettings", ["set", "org.cinnamon.desktop.background", "picture-uri", uri]), "Cinnamon · fill"));
  attempts.push(async () => tryFor(await run("feh", ["--bg-fill", filePath]), "feh · fill"));

  const errors = [];
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(
    `Could not set the wallpaper on this Linux session (${desktop || "unknown desktop"}).\n${errors.slice(-3).join("\n")}`,
  );
}

export async function setDesktopWallpaper(filePath) {
  if (!existsSync(filePath)) return { ok: false, message: `The image does not exist: ${filePath}` };
  try {
    const method =
      process.platform === "win32"
        ? await setWindows(filePath)
        : process.platform === "darwin"
          ? await setMac(filePath)
          : await setLinux(filePath);
    return { ok: true, message: method };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}