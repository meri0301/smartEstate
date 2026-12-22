import { Controller, Delete, Get, Headers, HttpCode, Param, Put, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { LOCALES, type FavoriteList } from '@smartestate/contracts';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { resolveLocale } from '../../common/locale/locale.js';
import { FavoriteListDto, FavoriteParamsDto } from './favorites.dto.js';
import { FavoritesService } from './favorites.service.js';

@ApiTags('favorites')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  @ApiOperation({ summary: 'The caller’s saved listings, most recently saved first' })
  @ApiQuery({ name: 'locale', required: false, enum: LOCALES })
  @ApiOkResponse({ type: FavoriteListDto })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('locale') locale: string | undefined,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<FavoriteList> {
    return this.favorites.list(
      user,
      resolveLocale({ query: locale, userLocale: user.locale, acceptLanguage }),
    );
  }

  @Put(':listingId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Save a listing; saving it again changes nothing' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown, or not visible to the caller' })
  add(@CurrentUser() user: AuthenticatedUser, @Param() params: FavoriteParamsDto): Promise<void> {
    return this.favorites.add(user, params.listingId);
  }

  @Delete(':listingId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a saved listing; removing it again changes nothing' })
  @ApiNoContentResponse()
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: FavoriteParamsDto,
  ): Promise<void> {
    return this.favorites.remove(user, params.listingId);
  }
}
