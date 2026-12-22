/** Taille maximale d'une sauvegarde : 50 Mio. Au-delà, 413 et rien n'est stocké. */
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

/** Nombre de sauvegardes conservées par utilisateur : les plus anciennes sont supprimées. */
export const BACKUPS_KEPT = 10;

const KEY = /^backups\/[0-9a-f-]{36}\/([0-9a-f-]{36})$/;

/** Clé de stockage d'une sauvegarde. Jamais construite à partir du nom de fichier du client. */
export const backupKey = (userId: string, backupId: string) =>
  `backups/${userId}/${backupId}`;

export const backupIdFromKey = (key: string): string | undefined =>
  KEY.exec(key)?.[1];
