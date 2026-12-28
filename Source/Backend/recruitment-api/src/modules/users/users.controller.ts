import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@rms/shared';

import { Idempotent, RequirePermissions } from '../../common/decorators';
import {
  AssignRolesDto,
  CreateUserDto,
  SetUserEnabledDto,
  UpdateUserDto,
  UserListQueryDto,
} from './dto/user.dto';
import { UsersService } from './users.service';

/**
 * Company Admin user management.
 *
 * Every route is tenant-scoped by RLS, so there is no companyId path parameter
 * to tamper with - the tenant comes from the verified token, never the URL.
 */
@ApiTags('users')
@Controller({ path: 'users', version: '1' })
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.USER_READ)
  @ApiOperation({ summary: 'List users in the current company' })
  list(@Query() query: UserListQueryDto) {
    return this.users.list(query);
  }

  @Get(':userId')
  @RequirePermissions(PERMISSIONS.USER_READ)
  @ApiOperation({ summary: 'Get a user' })
  getById(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.users.getById(userId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.USER_CREATE, PERMISSIONS.USER_ASSIGN_ROLE)
  @Idempotent('user.create')
  @ApiOperation({
    summary: 'Create a user and invite them',
    description:
      'Counts against the MAX_USERS entitlement. The Cognito identity is provisioned asynchronously; no password passes through this API.',
  })
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }

  @Put(':userId')
  @RequirePermissions(PERMISSIONS.USER_UPDATE)
  @ApiOperation({ summary: 'Update a user profile' })
  update(@Param('userId', ParseUUIDPipe) userId: string, @Body() dto: UpdateUserDto) {
    return this.users.update(userId, dto);
  }

  @Put(':userId/roles')
  @RequirePermissions(PERMISSIONS.USER_ASSIGN_ROLE)
  @ApiOperation({
    summary: 'Replace a user\'s roles',
    description: 'SUPER_ADMIN and CANDIDATE can never be granted here. You cannot change your own roles.',
  })
  assignRoles(@Param('userId', ParseUUIDPipe) userId: string, @Body() dto: AssignRolesDto) {
    return this.users.assignRoles(userId, dto);
  }

  @Patch(':userId/enabled')
  @RequirePermissions(PERMISSIONS.USER_DISABLE)
  @ApiOperation({
    summary: 'Enable or disable a user',
    description: 'API access stops immediately; Cognito sessions are revoked asynchronously.',
  })
  setEnabled(@Param('userId', ParseUUIDPipe) userId: string, @Body() dto: SetUserEnabledDto) {
    return this.users.setEnabled(userId, dto);
  }

  @Post(':userId/password-reset')
  @RequirePermissions(PERMISSIONS.USER_RESET_PASSWORD)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Start an administrative password reset',
    description:
      'Cognito delivers the verification code directly to the user. This API never reads, generates, stores or returns a password or code.',
  })
  resetPassword(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.users.initiatePasswordReset(userId);
  }

  @Delete(':userId')
  @RequirePermissions(PERMISSIONS.USER_DELETE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Soft delete a user',
    description: 'Refused if the user is the last enabled Company Admin or still has in-flight work.',
  })
  async softDelete(@Param('userId', ParseUUIDPipe) userId: string): Promise<void> {
    await this.users.softDelete(userId);
  }
}
