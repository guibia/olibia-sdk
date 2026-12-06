import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIMITS, PACKAGE_FILES } from '@olibia-internal/protocol';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { issueOf, type Issue } from '../issues';
import { OUTPUT_DIR, PACKAGE_EXTENSION } from '../project/paths';
import { formatBytes } from './bundle';

// ── El paquete `.olibia` ────────────────────────────────────────────────────
//
// Un zip con `manifest.json` y `client.js`. La huella SHA-256 y el tamaño del
// código van dentro del manifiesto: Olibia los verifica al subir y al cargar.
// Una app sin interfaz no trae `client.js`: su paquete es solo el manifiesto.

/** Una fecha fija para las entradas del zip: el mismo código da el mismo archivo. */
const FIXED_TIME = new Date(2000, 0, 1, 0, 0, 0);

export const packageFileName = (slug: string, version: string): string => `${slug}-${version}${PACKAGE_EXTENSION}`;

export const createPackage = (
  manifestJson: string,
  client: Uint8Array | null
): { bytes: Uint8Array | null; issues: Issue[] } => {
  const bytes = zipSync(
    {
      [PACKAGE_FILES.manifest]: [strToU8(manifestJson), { mtime: FIXED_TIME }],
      ...(client ? { [PACKAGE_FILES.client]: [client, { mtime: FIXED_TIME }] as [Uint8Array, { mtime: Date }] } : {})
    },
    { level: 9 }
  );
  if (bytes.byteLength > LIMITS.packageBytes) {
    return {
      bytes: null,
      issues: [
        issueOf(
          'package_too_large',
          `El paquete pesa ${formatBytes(bytes.byteLength)} y el tope es ${formatBytes(LIMITS.packageBytes)}.`
        )
      ]
    };
  }
  return { bytes, issues: [] };
};

/** Escribe el paquete en `dist/<slug>-<versión>.olibia` y devuelve su ruta. */
export const writePackage = (root: string, slug: string, version: string, bytes: Uint8Array): string => {
  const dir = join(root, OUTPUT_DIR);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, packageFileName(slug, version));
  writeFileSync(path, bytes);
  return path;
};

/** Los archivos de un paquete `.olibia`, por nombre. Para revisar lo que se generó. */
export const readPackage = (bytes: Uint8Array): Record<string, Uint8Array> => unzipSync(bytes);
