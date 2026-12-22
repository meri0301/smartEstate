import { favoriteListSchema, uuidSchema } from '@smartestate/contracts';
import { z } from 'zod';
import { createZodDto } from '../../common/zod/zod-dto.js';

export class FavoriteListDto extends createZodDto(favoriteListSchema, {
  name: 'FavoriteListDto',
  io: 'output',
}) {}

export class FavoriteParamsDto extends createZodDto(z.object({ listingId: uuidSchema }), {
  name: 'FavoriteParamsDto',
}) {}
