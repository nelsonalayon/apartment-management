/**
 * Respaldo manual de la base de datos (spec 003 — RF-21, CA-21.5).
 *
 * Vuelca la BD indicada en `.env.local` a `backups/` (gitignored) con
 * `mysqldump` (cliente de MySQL ya instalado; sin dependencias npm nuevas).
 * Es a petición del usuario, sin automatizar (no hay cron).
 *
 * Ojo: respalda la BD a la que apunte `.env.local`. La de producción está
 * en la nube (TiDB Cloud): para respaldarla, apunta `.env.local` a TiDB
 * primero (patrón CA-21.4: respaldo previo del archivo + revertir después)
 * y verifica el host que imprime este script antes de confiar en el volcado.
 *
 * Uso:
 *   node scripts/backup.mts
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

/** Lee .env.local (mismo patrón que scripts/set-pins.mts). */
const env: Record<string, string> = {};
for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  if (line.trim().startsWith("#") || !line.includes("=")) continue;
  const i = line.indexOf("=");
  env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
}

const host = env.DATABASE_HOST || "localhost";
const port = env.DATABASE_PORT ?? "3306";
const user = env.DATABASE_USER;
const password = env.DATABASE_PASSWORD ?? "";
const database = env.DATABASE_NAME;

if (!user || !database) {
  console.error("Falta DATABASE_USER o DATABASE_NAME en .env.local");
  process.exit(1);
}

/** Misma regla que `createPool` en data/db.ts: local sin TLS, la nube con TLS. */
const isLocal = ["localhost", "127.0.0.1", "::1"].includes(host);

/** Encuentra mysqldump: PATH primero, luego la instalación estándar de MySQL. */
function findMysqldump(): string {
  const exe = process.platform === "win32" ? "mysqldump.exe" : "mysqldump";
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, exe);
    if (fs.existsSync(candidate)) return candidate;
  }
  if (process.platform === "win32") {
    for (const base of ["C:\\Program Files\\MySQL", "C:\\Program Files (x86)\\MySQL"]) {
      if (!fs.existsSync(base)) continue;
      for (const dir of fs.readdirSync(base)) {
        const candidate = path.join(base, dir, "bin", exe);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return "";
}

const mysqldump = findMysqldump();
if (!mysqldump) {
  console.error(
    "No se encontró mysqldump (instala el cliente de MySQL o agrégalo al PATH)."
  );
  process.exit(1);
}

/** Timestamp local: 2026-12-09_15-30-00 */
const d = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;

fs.mkdirSync("backups", { recursive: true });
const outPath = path.join("backups", `${database}_${stamp}.sql`);
const tmpPath = `${outPath}.tmp`; // se renombra solo si el volcado termina OK

console.log(`Volcando \`${database}\` de ${host}:${port} → ${outPath}`);
if (isLocal) {
  console.log(
    "⚠ BD LOCAL: la producción está en la nube (TiDB). Para respaldar la nube, " +
      "apunta .env.local a TiDB primero (patrón CA-21.4) y revisa este host."
  );
} else {
  console.log("(nube: TLS obligatorio → --ssl-mode=REQUIRED)");
}

const args = [
  `--host=${host}`,
  `--port=${port}`,
  `--user=${user}`,
  "--add-drop-table",
  "--set-gtid-purged=OFF",
];
if (isLocal) {
  // Local (MySQL): volcado consistente con transacción (método de T4/T5).
  args.push("--single-transaction");
} else {
  // Nube (TiDB): --single-transaction hace fallar a mysqldump con
  // "SAVEPOINT sp does not exist" (1305) — verificado en vivo el 09-dic-2026.
  // Sin LOCK TABLES: cada SELECT es su snapshot (la BD es pequeña).
  args.push("--skip-lock-tables", "--skip-add-locks", "--ssl-mode=REQUIRED");
}
args.push(database);

const fd = fs.openSync(tmpPath, "w");
// La contraseña viaja por MYSQL_PWD (entorno del hijo), nunca en la línea de
// comandos (no aparece en el listado de procesos ni en los logs).
const child = spawn(mysqldump, args, {
  env: { ...process.env, MYSQL_PWD: password },
  stdio: ["ignore", fd, "inherit"],
});

child.on("error", (err) => {
  fs.closeSync(fd);
  fs.unlinkSync(tmpPath);
  console.error(`No se pudo ejecutar mysqldump: ${err.message}`);
  process.exit(1);
});

child.on("close", (code) => {
  fs.closeSync(fd);
  if (code !== 0) {
    fs.unlinkSync(tmpPath);
    console.error(
      `mysqldump terminó con código ${code}: volcado parcial ELIMINADO (nunca se queda un .sql incompleto).`
    );
    process.exit(code ?? 1);
  }
  fs.renameSync(tmpPath, outPath);
  const size = fs.statSync(outPath).size;
  console.log(`✔ Respaldo listo: ${outPath} (${size.toLocaleString("es-CO")} bytes).`);
  console.log("`backups/` está en .gitignore: el volcado NUNCA se sube a git.");
});
