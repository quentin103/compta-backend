import type { Prisma } from '../generated/prisma/client.js';

/** Colonnes renvoyées partout hors du dépôt : jamais le hash du mot de passe. */
export const userProfileSelect = {
  id: true,
  email: true,
  firstName: true,
  alertThreshold: true,
  defaultWalletId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

/** L'utilisateur tel que le reste de l'application le voit. */
export type UserProfile = Prisma.UserGetPayload<{
  select: typeof userProfileSelect;
}>;

export interface UserCredentials {
  user: UserProfile;
  passwordHash: string;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: UserProfile;
  }
}
