import { ConvertIdsToShortIds1765000000000 } from './1765000000000-convert-ids-to-short-ids';

/**
 * Re-runs the id conversion for databases where the first migration was
 * recorded as applied but skipped, because schema synchronisation had already
 * changed the id column types while the rows kept their old integer ids.
 * It does nothing when every id is already in the new format.
 */
export class ConvertRemainingIds1765000000001 extends ConvertIdsToShortIds1765000000000 {
  name = 'ConvertRemainingIds1765000000001';
}
