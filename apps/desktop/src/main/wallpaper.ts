import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function run(command: string, args: string[], timeout = 15000): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const result = await execFileAsync(command, args, { timeout, windowsHide: true, maxBuffer: 1024 * 1024 });
    return { ok: true, stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    const value = error as { stdout?: string; stderr?: string; message?: string };
    return { ok: false, stdout: value.stdout ?? "", stderr: value.stderr ?? value.message ?? "Command failed" };
  }
}

function quotePowerShell(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function setWindowsWallpaper(filePath: string, span: boolean): Promise<string> {
  const style = span ? "22" : "10";
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class GwgWallpaper {
  [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@
Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name WallpaperStyle -Value '${style}'
Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name TileWallpaper -Value '0'
$result = [GwgWallpaper]::SystemParametersInfo(20, 0, ${quotePowerShell(filePath)}, 3)
if ($result -eq 0) { throw 'SystemParametersInfo returned 0' }
`;
  const result = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], 30000);
  if (!result.ok) throw new Error(`Windows wallpaper update failed: ${result.stderr.trim()}`);
  return span ? "Windows · spanning all displays" : "Windows · fill";
}

async function setGnomeWallpaper(filePath: string): Promise<string> {
  const uri = pathToFileURL(filePath).toString();
  const attempts: Array<[command: string, args: string[]]> = [
    ["gsettings", ["set", "org.gnome.desktop.background", "picture-uri", uri]],
    ["gsettings", ["set", "org.gnome.desktop.background", "picture-uri-dark", uri]],
    ["gsettings", ["set", "org.gnome.desktop.background", "picture-options", "zoom"]],
  ];
  for (const [command, args] of attempts) {
    const result = await run(command, args);
    if (!result.ok) throw new Error(result.stderr.trim());
  }
  return "GNOME · fill";
}

async function setCinnamonWallpaper(filePath: string): Promise<string> {
  const uri = pathToFileURL(filePath).toString();
  const result = await run("gsettings", ["set", "org.cinnamon.desktop.background", "picture-uri", uri]);
  if (!result.ok) throw new Error(result.stderr.trim());
  await run("gsettings", ["set", "org.cinnamon.desktop.background", "picture-options", "zoom"]);
  return "Cinnamon · fill";
}

async function setMateWallpaper(filePath: string): Promise<string> {
  const result = await run("gsettings", ["set", "org.mate.background", "picture-filename", filePath]);
  if (!result.ok) throw new Error(result.stderr.trim());
  await run("gsettings", ["set", "org.mate.background", "picture-options", "zoom"]);
  return "MATE · fill";
}

async function setXfceWallpaper(filePath: string): Promise<string> {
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
}

async function setKdeWallpaper(filePath: string): Promise<string> {
  const uri = pathToFileURL(filePath).toString();
  const script = `var allDesktops = desktops(); for (var i = 0; i < allDesktops.length; i++) { d = allDesktops[i]; d.wallpaperPlugin = "org.kde.image"; d.currentConfigGroup = Array("Wallpaper", "org.kde.image", "General"); d.writeConfig("Image", "${uri.replace(/"/g, '\\"')}"); }`;
  for (const command of ["qdbus", "qdbus6"]) {
    const result = await run(command, ["org.kde.plasmashell", "/PlasmaShell", "org.kde.PlasmaShell.evaluateScript", script], 30000);
    if (result.ok) return "KDE Plasma · fill";
  }
  throw new Error("qdbus is not available.");
}

async function setSwayWallpaper(filePath: string): Promise<string> {
  const which = await run("which", ["swaybg"]);
  if (!which.ok) throw new Error("swaybg is not installed.");
  await run("pkill", ["-x", "swaybg"]);
  await new Promise<void>((resolve, reject) => {
    const child = spawn("swaybg", ["-i", filePath, "-m", "fill"], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.once("error", reject);
    child.unref();
    setTimeout(resolve, 500);
  });
  return "Sway · swaybg";
}

async function setLinuxWallpaper(filePath: string): Promise<string> {
  const desktop = (process.env.XDG_CURRENT_DESKTOP ?? process.env.DESKTOP_SESSION ?? "").toLowerCase();
  const attempts: Array<{ name: string; run: () => Promise<string> }> = [];
  if (desktop.includes("gnome") || desktop.includes("unity") || desktop.includes("budgie") || desktop.includes("pop")) {
    attempts.push({ name: "GNOME", run: () => setGnomeWallpaper(filePath) });
  }
  if (desktop.includes("cinnamon")) attempts.push({ name: "Cinnamon", run: () => setCinnamonWallpaper(filePath) });
  if (desktop.includes("mate")) attempts.push({ name: "MATE", run: () => setMateWallpaper(filePath) });
  if (desktop.includes("xfce")) attempts.push({ name: "XFCE", run: () => setXfceWallpaper(filePath) });
  if (desktop.includes("kde") || desktop.includes("plasma")) attempts.push({ name: "KDE", run: () => setKdeWallpaper(filePath) });
  if (desktop.includes("sway")) attempts.push({ name: "Sway", run: () => setSwayWallpaper(filePath) });
  // Fallbacks for other environments.
  attempts.push({ name: "GNOME", run: () => setGnomeWallpaper(filePath) });
  attempts.push({ name: "Cinnamon", run: () => setCinnamonWallpaper(filePath) });
  attempts.push({ name: "KDE", run: () => setKdeWallpaper(filePath) });
  attempts.push({ name: "XFCE", run: () => setXfceWallpaper(filePath) });
  attempts.push({
    name: "feh",
    run: async () => {
      const result = await run("feh", ["--bg-fill", filePath]);
      if (!result.ok) throw new Error(result.stderr.trim());
      return "feh · fill";
    },
  });

  const errors: string[] = [];
  const seen = new Set<string>();
  for (const attempt of attempts) {
    if (seen.has(attempt.name)) continue;
    seen.add(attempt.name);
    try {
      return await attempt.run();
    } catch (error) {
      errors.push(`${attempt.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(
    `Could not set the desktop wallpaper on this Linux session. Detected desktop: ${desktop || "unknown"}.\n${errors.slice(-3).join("\n")}\n\nTry setting the image manually, or install feh for a generic fallback.`,
  );
}

async function setMacWallpaper(filePath: string): Promise<string> {
  const script = `tell application "System Events" to tell every desktop to set picture to POSIX file "${filePath.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  const result = await run("osascript", ["-e", script], 30000);
  if (!result.ok) throw new Error(result.stderr.trim());
  return "macOS · all desktops";
}

export async function setDesktopWallpaper(filePath: string, options: { span?: boolean } = {}): Promise<{ ok: boolean; message: string }> {
  if (!existsSync(filePath)) {
    return { ok: false, message: `The wallpaper file no longer exists:\n${filePath}` };
  }
  try {
    let method: string;
    if (process.platform === "win32") method = await setWindowsWallpaper(filePath, Boolean(options.span));
    else if (process.platform === "darwin") method = await setMacWallpaper(filePath);
    else method = await setLinuxWallpaper(filePath);
    return { ok: true, message: method };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}
