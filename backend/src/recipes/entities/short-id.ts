import { randomInt, randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import {
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  PrimaryColumn,
} from 'typeorm';

const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const SHORT_ID_LENGTH = 8;
export const SHORT_ID_PATTERN = /^[A-Za-z0-9]{8}$/;

/** Random 8 character upper/lower-case letter and digit id (62^8 combinations). */
export function generateShortId(): string {
  let id = '';
  for (let i = 0; i < SHORT_ID_LENGTH; i++) {
    id += ALPHABET[randomInt(ALPHABET.length)];
  }
  return id;
}

/**
 * User ids are random UUIDs (v4, 122 random bits from a CSPRNG), the usual
 * opaque, unguessable format for the `sub` claim in authentication systems.
 */
export function generateUserId(): string {
  return randomUUID();
}

export const USER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const shortIdEntities = new Set<unknown>();

/** Rejects route params that can't be a short id before they reach the database. */
@Injectable()
export class ShortIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!SHORT_ID_PATTERN.test(value)) {
      throw new BadRequestException('Invalid id');
    }
    return value;
  }
}

/** Primary key filled with a generated short id when the row is first saved. */
export function ShortIdColumn(): PropertyDecorator {
  return (target, propertyKey) => {
    shortIdEntities.add(target.constructor);
    PrimaryColumn({ type: 'varchar', length: SHORT_ID_LENGTH })(
      target,
      propertyKey,
    );
  };
}

@EventSubscriber()
export class ShortIdSubscriber implements EntitySubscriberInterface {
  beforeInsert(event: InsertEvent<{ id?: string }>): void {
    if (event.entity && shortIdEntities.has(event.metadata.target)) {
      event.entity.id ??= generateShortId();
    }
  }
}
