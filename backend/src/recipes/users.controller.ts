import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { User } from './entities';
import { RecipesService } from './recipes.service';

@Controller('users')
export class UsersController {
  constructor(private readonly recipesService: RecipesService) {}

  // Generates a new unguessable user id. Strictly limited as each call creates a row.
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  create(
    @Body() body: { username?: string; displayName?: string; email?: string },
  ): Promise<User> {
    return this.recipesService.createUser(body ?? {});
  }
}
