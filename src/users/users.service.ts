import { Injectable } from '@nestjs/common';
import type { UserProfile } from './user.types.js';
import { UsersRepository, type UserSettings } from './users.repository.js';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  updateSettings(userId: string, settings: UserSettings): Promise<UserProfile> {
    return this.users.updateSettings(userId, settings);
  }
}
