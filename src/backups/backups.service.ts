import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { StorageDisk, type StoredUpload } from '@nestjs/storage';
import { BACKUPS_KEPT, backupIdFromKey } from './backups.constants.js';
import { BackupsRepository, type BackupRecord } from './backups.repository.js';

@Injectable()
export class BackupsService {
  private readonly logger = new Logger(BackupsService.name);

  constructor(
    private readonly backups: BackupsRepository,
    private readonly files: StorageDisk,
  ) {}

  /**
   * Enregistre une sauvegarde dont le fichier est déjà sur le disque (le
   * téléversement y est écrit en flux). En cas de refus ou d'échec, le
   * fichier est supprimé : pas de fichier sans ligne en base.
   */
  async create(
    userId: string,
    file: StoredUpload,
    deviceName: unknown,
  ): Promise<BackupRecord> {
    try {
      const id = backupIdFromKey(file.key);
      if (!id) {
        throw new Error(`Clé de sauvegarde inattendue : ${file.key}`);
      }
      if (file.size === 0) {
        throw new BadRequestException('Le fichier de sauvegarde est vide');
      }
      const backup = await this.backups.create({
        id,
        userId,
        storageKey: file.key,
        size: file.size,
        deviceName: cleanDeviceName(deviceName),
      });
      await this.prune(userId);
      return backup;
    } catch (error) {
      await this.files.delete(file.key).catch(() => undefined);
      throw error;
    }
  }

  list(userId: string): Promise<BackupRecord[]> {
    return this.backups.list(userId);
  }

  async findOne(userId: string, id: string): Promise<BackupRecord> {
    const backup = await this.backups.findOne(userId, id);
    if (!backup) {
      throw new NotFoundException('Sauvegarde introuvable');
    }
    return backup;
  }

  async delete(userId: string, id: string): Promise<void> {
    const backup = await this.findOne(userId, id);
    await this.backups.delete(userId, [backup.id]);
    await this.files.delete(backup.storageKey);
  }

  /**
   * Ne garde que les `BACKUPS_KEPT` sauvegardes les plus récentes. Un échec
   * ici ne fait pas échouer l'envoi : le ménage sera refait au suivant.
   */
  private async prune(userId: string): Promise<void> {
    try {
      const old = await this.backups.list(userId, { skip: BACKUPS_KEPT });
      if (old.length === 0) {
        return;
      }
      await this.backups.delete(
        userId,
        old.map((backup) => backup.id),
      );
      await this.files.delete(old.map((backup) => backup.storageKey));
    } catch (error) {
      this.logger.warn(
        'Suppression des anciennes sauvegardes impossible',
        error,
      );
    }
  }
}

/** Champ libre et facultatif : on le nettoie au lieu de refuser l'envoi pour lui. */
function cleanDeviceName(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const name = value.trim().slice(0, 80);
  return name === '' ? null : name;
}
