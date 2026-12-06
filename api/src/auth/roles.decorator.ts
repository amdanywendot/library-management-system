import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/** Restrict route access to users whose role matches one of the allowed roles. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
