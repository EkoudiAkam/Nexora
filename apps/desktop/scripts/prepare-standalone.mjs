import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '../..');
const webDir = path.join(repoRoot, 'apps', 'web');
const bundleDir = path.join(desktopDir, 'bundle');
const standaloneTargetDir = path.join(bundleDir, 'standalone');
const templateDbPath = path.join(bundleDir, 'nexora-template.db');

function run(cmd, cwd, extraEnv = {}) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
}

function copyDirSafe(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, {
    recursive: true,
    dereference: true,
    filter: (sourcePath) => {
      const normalized = sourcePath.replace(/\\/g, '/');
      // Avoid recursive desktop bundle copying, cache folders, or stale Prisma temp DLLs
      if (normalized.includes('/apps/desktop/')) return false;
      if (normalized.endsWith('/.next/cache')) return false;
      if (normalized.includes('.dll.node.tmp')) return false;
      return true;
    },
  });
}

async function main() {
  console.log('=== PRÉPARATION DU PACKAGE DESKTOP NEXORA (SQLite + Next.js Standalone) ===');

  // 1. Générer Prisma Client (SQLite) & construire @nexora/web standalone
  run('npx prisma generate --schema=apps/web/prisma/schema.prisma', repoRoot);
  run('npm --workspace=@nexora/web run build', repoRoot);

  // 2. Nettoyer le dossier bundle précédent
  fs.rmSync(bundleDir, { recursive: true, force: true });
  fs.mkdirSync(bundleDir, { recursive: true });

  // 3. Copier apps/web/.next/standalone -> bundle/standalone
  const webStandaloneDir = path.join(webDir, '.next', 'standalone');
  if (!fs.existsSync(webStandaloneDir)) {
    throw new Error(`Dossier standalone introuvable : ${webStandaloneDir}`);
  }
  console.log('\nCopie de Next.js standalone...');
  copyDirSafe(webStandaloneDir, standaloneTargetDir);

  // Déterminer où se trouve server.js (monorepo: standalone/apps/web/server.js ou standalone/server.js)
  const monoServerDir = path.join(standaloneTargetDir, 'apps', 'web');
  const serverAppDir = fs.existsSync(path.join(monoServerDir, 'server.js'))
    ? monoServerDir
    : standaloneTargetDir;

  // 4. Copier .next/static et public (Next.js standalone ne les copie pas automatiquement)
  const webStaticDir = path.join(webDir, '.next', 'static');
  const targetStaticDir = path.join(serverAppDir, '.next', 'static');
  console.log('Copie des assets statiques (.next/static)...');
  copyDirSafe(webStaticDir, targetStaticDir);

  const webPublicDir = path.join(webDir, 'public');
  if (fs.existsSync(webPublicDir)) {
    console.log('Copie du dossier public...');
    copyDirSafe(webPublicDir, path.join(serverAppDir, 'public'));
  }

  // 5. Garantir la présence complète de .prisma/client (moteur binaire SQLite Windows) et argon2 prebuilds
  const rootPrismaClient = path.join(repoRoot, 'node_modules', '.prisma', 'client');
  const targetPrismaClient = path.join(standaloneTargetDir, 'node_modules', '.prisma', 'client');
  if (fs.existsSync(rootPrismaClient)) {
    console.log('Vérification des binaires Prisma Client SQLite...');
    copyDirSafe(rootPrismaClient, targetPrismaClient);
  }

  const webArgon2 = path.join(webDir, 'node_modules', 'argon2');
  const rootArgon2 = path.join(repoRoot, 'node_modules', 'argon2');
  const sourceArgon2 = fs.existsSync(webArgon2) ? webArgon2 : rootArgon2;
  if (fs.existsSync(sourceArgon2)) {
    console.log('Vérification des binaires natifs Argon2id (win32-x64)...');
    const targetArgon2 = path.join(serverAppDir, 'node_modules', 'argon2');
    fs.mkdirSync(targetArgon2, { recursive: true });
    for (const file of ['argon2.cjs', 'package.json']) {
      const srcFile = path.join(sourceArgon2, file);
      if (fs.existsSync(srcFile)) {
        fs.copyFileSync(srcFile, path.join(targetArgon2, file));
      }
    }
    const winPrebuilds = path.join(sourceArgon2, 'prebuilds', 'win32-x64');
    if (fs.existsSync(winPrebuilds)) {
      copyDirSafe(winPrebuilds, path.join(targetArgon2, 'prebuilds', 'win32-x64'));
    }
  }

  // Copier le dossier prisma (schema.prisma uniquement, sans copier la BD dev locale)
  const targetPrismaDir = path.join(serverAppDir, 'prisma');
  fs.mkdirSync(targetPrismaDir, { recursive: true });
  for (const staleFile of ['nexora.db', 'nexora.db-shm', 'nexora.db-wal']) {
    fs.rmSync(path.join(targetPrismaDir, staleFile), { force: true });
  }
  fs.copyFileSync(
    path.join(webDir, 'prisma', 'schema.prisma'),
    path.join(targetPrismaDir, 'schema.prisma')
  );

  // 6. Créer une base SQLite modèle propre pour distribution (sans données personnelles dev)
  console.log('\nCréation et amorçage de la base SQLite modèle propre...');
  const templateUrl = `file:${templateDbPath}`;
  run('npx prisma db push --schema=apps/web/prisma/schema.prisma --skip-generate', repoRoot, {
    DATABASE_URL: templateUrl,
  });
  run('npx ts-node --compiler-options "{\\"module\\":\\"CommonJS\\"}" apps/web/prisma/seed.ts', repoRoot, {
    DATABASE_URL: templateUrl,
    NEXORA_SEED_MODE: 'bd0',
  });

  if (!fs.existsSync(templateDbPath)) {
    throw new Error('Échec de génération de nexora-template.db');
  }

  console.log(`\n✅ Bundle Desktop prêt dans : ${bundleDir}`);
  console.log(`   - Serveur standalone : ${path.join(serverAppDir, 'server.js')}`);
  console.log(`   - Base SQLite modèle : ${templateDbPath} (${fs.statSync(templateDbPath).size} octets)`);
}

main().catch((err) => {
  console.error('❌ Erreur prepare-standalone :', err);
  process.exit(1);
});
