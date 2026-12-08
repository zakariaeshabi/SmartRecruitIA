import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.platform === "win32" && process.env.SMARTRECRUIT_SKIP_PREPARE !== "1") {
  const script = fileURLToPath(new URL("../../scripts/Prepare-LocalDevelopment.ps1", import.meta.url));
  try {
    execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], {
      stdio: "inherit",
      windowsHide: true,
    });
  } catch {
    console.error("Préparation locale impossible. Vérifiez Docker Desktop et la configuration SmartRecruit.");
    process.exit(1);
  }
}
