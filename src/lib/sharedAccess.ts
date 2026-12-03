import { NivelAcceso, UsuarioPredio } from '../types/campo';
import { getNivelAcceso } from '../utils/permissions';

export const SHARED_ORCHARD_ID = 'fundo-la-cabana';
export const SHARED_ORCHARD_SQL_UID = 'shared-orchard-fundo-la-cabana';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'diegopereiraramirez@gmail.com';

export type SharedMemberRole =
  | 'administrador'
  | 'editor_campo'
  | 'editor_selectivo'
  | 'solo_lectura';

export function normalizeEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isValidEmailAddress(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  return norm.length >= 3 && norm.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm);
}

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  return normalizeEmail(email) === BOOTSTRAPPED_ADMIN_EMAIL;
}

export async function emailToMemberId(email: string): Promise<string> {
  const norm = normalizeEmail(email);
  const encoded = new TextEncoder().encode(norm);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function mapNivelAccesoToSharedRole(nivel: NivelAcceso): SharedMemberRole {
  switch (nivel) {
    case 'admin':
      return 'administrador';
    case 'editor_campo':
      return 'editor_campo';
    case 'editor_selectivo':
      return 'editor_selectivo';
    case 'solo_lectura':
    default:
      return 'solo_lectura';
  }
}

export function mapSharedRoleToNivelAcceso(role?: string | null): NivelAcceso {
  switch (role) {
    case 'administrador':
      return 'admin';
    case 'editor_campo':
      return 'editor_campo';
    case 'editor_selectivo':
      return 'editor_selectivo';
    case 'solo_lectura':
    default:
      return 'solo_lectura';
  }
}

export function findAuthorizedUsuarioByEmail(
  usuarios: UsuarioPredio[],
  email?: string | null
): UsuarioPredio | undefined {
  const norm = normalizeEmail(email);
  if (!norm) return undefined;
  return usuarios.find((u) => normalizeEmail(u.email) === norm);
}

export function resolveGoogleUserPredio(params: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  usuarios: UsuarioPredio[];
  firestoreMemberRole?: SharedMemberRole | null;
}): { authorized: true; user: UsuarioPredio } | { authorized: false; email: string } {
  const emailNorm = normalizeEmail(params.email);
  const matched = findAuthorizedUsuarioByEmail(params.usuarios, emailNorm);

  if (isBootstrappedAdminEmail(emailNorm)) {
    const adminTemplate =
      matched || params.usuarios.find((u) => getNivelAcceso(u) === 'admin');
    return {
      authorized: true,
      user: {
        ...(adminTemplate || {
          id: `fb-${params.uid.slice(0, 12)}`,
          rut: 'Google Admin',
          password: '',
          rol: 'administrador',
          nivelAcceso: 'admin',
          carnetSAGVigente: true,
          telefono: '',
          cargo: 'Administrador General de Campo',
        }),
        nombre: params.displayName?.trim() || adminTemplate?.nombre || 'Diego Pereira (Admin)',
        email: emailNorm,
        rol: 'administrador',
        nivelAcceso: 'admin',
      },
    };
  }

  if (matched) {
    return {
      authorized: true,
      user: {
        ...matched,
        nombre: params.displayName?.trim() || matched.nombre,
        email: emailNorm,
      },
    };
  }

  if (params.firestoreMemberRole) {
    const nivel = mapSharedRoleToNivelAcceso(params.firestoreMemberRole);
    return {
      authorized: true,
      user: {
        id: `fb-${params.uid.slice(0, 12)}`,
        nombre: params.displayName?.trim() || emailNorm.split('@')[0] || 'Usuario Google',
        rut: 'Google Auth',
        email: emailNorm,
        password: '',
        rol:
          nivel === 'admin'
            ? 'administrador'
            : nivel === 'editor_campo'
            ? 'encargado_campo'
            : 'solo_lectura',
        nivelAcceso: nivel,
        carnetSAGVigente: false,
        telefono: '',
        cargo: 'Miembro Autorizado Google',
      },
    };
  }

  return {
    authorized: false,
    email: emailNorm,
  };
}
