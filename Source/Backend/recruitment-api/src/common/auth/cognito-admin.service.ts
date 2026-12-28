import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminGetUserCommand,
  AdminResetUserPasswordCommand,
  AdminSetUserPasswordCommand,
  AdminUpdateUserAttributesCommand,
  AdminUserGlobalSignOutCommand,
  CognitoIdentityProviderClient,
  UserNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { Injectable, Logger } from '@nestjs/common';

import { AppConfigService } from '../../config';

export interface ProvisionUserInput {
  email: string;
  firstName: string;
  lastName: string;
  /** Cognito sends its own invitation containing a temporary password. We never see it. */
  suppressInvitationEmail?: boolean;
}

export interface ProvisionUserResult {
  cognitoSub: string;
  cognitoUsername: string;
}

/**
 * Administrative Cognito operations.
 *
 * Deliberate omissions:
 *   * There is no sign-in method. Credentials are collected by the Cognito
 *     Hosted UI, never by this API, so a password cannot transit or be logged
 *     here.
 *   * There is no "read password" or "set known password" path used by any
 *     workflow. AdminSetUserPassword exists only for the bootstrap command,
 *     where the value comes from Secrets Manager and is never returned.
 *   * Admin-initiated reset uses AdminResetUserPassword, which makes Cognito
 *     deliver the code directly to the user.
 */
@Injectable()
export class CognitoAdminService {
  private readonly logger = new Logger(CognitoAdminService.name);
  private readonly client: CognitoIdentityProviderClient;
  private readonly userPoolId: string;

  constructor(config: AppConfigService) {
    this.userPoolId = config.cognito.userPoolId;
    this.client = new CognitoIdentityProviderClient({
      region: config.awsRegion,
      ...(config.awsEndpointUrl ? { endpoint: config.awsEndpointUrl } : {}),
    });
  }

  async provisionUser(input: ProvisionUserInput): Promise<ProvisionUserResult> {
    const response = await this.client.send(
      new AdminCreateUserCommand({
        UserPoolId: this.userPoolId,
        Username: input.email,
        UserAttributes: [
          { Name: 'email', Value: input.email },
          { Name: 'email_verified', Value: 'false' },
          { Name: 'given_name', Value: input.firstName },
          { Name: 'family_name', Value: input.lastName },
        ],
        DesiredDeliveryMediums: ['EMAIL'],
        ...(input.suppressInvitationEmail ? { MessageAction: 'SUPPRESS' as const } : {}),
      })
    );

    const sub = response.User?.Attributes?.find((attribute) => attribute.Name === 'sub')?.Value;
    const username = response.User?.Username;

    if (!sub || !username) {
      throw new Error('Cognito did not return a subject for the created user.');
    }

    this.logger.log(`Provisioned Cognito user sub=${sub}`);
    return { cognitoSub: sub, cognitoUsername: username };
  }

  async disableUser(username: string): Promise<void> {
    await this.client.send(new AdminDisableUserCommand({ UserPoolId: this.userPoolId, Username: username }));
    // Revoke live sessions too, otherwise an existing access token keeps working
    // until it expires.
    await this.globalSignOut(username);
  }

  async enableUser(username: string): Promise<void> {
    await this.client.send(new AdminEnableUserCommand({ UserPoolId: this.userPoolId, Username: username }));
  }

  /** Cognito delivers the verification code; this API never sees or stores it. */
  async initiatePasswordReset(username: string): Promise<void> {
    await this.client.send(new AdminResetUserPasswordCommand({ UserPoolId: this.userPoolId, Username: username }));
  }

  async globalSignOut(username: string): Promise<void> {
    try {
      await this.client.send(new AdminUserGlobalSignOutCommand({ UserPoolId: this.userPoolId, Username: username }));
    } catch (error) {
      if (!(error instanceof UserNotFoundException)) throw error;
    }
  }

  async updateEmail(username: string, email: string): Promise<void> {
    await this.client.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId: this.userPoolId,
        Username: username,
        UserAttributes: [
          { Name: 'email', Value: email },
          { Name: 'email_verified', Value: 'false' },
        ],
      })
    );
  }

  async userExists(username: string): Promise<boolean> {
    try {
      await this.client.send(new AdminGetUserCommand({ UserPoolId: this.userPoolId, Username: username }));
      return true;
    } catch (error) {
      if (error instanceof UserNotFoundException) return false;
      throw error;
    }
  }

  async deleteUser(username: string): Promise<void> {
    try {
      await this.client.send(new AdminDeleteUserCommand({ UserPoolId: this.userPoolId, Username: username }));
    } catch (error) {
      if (!(error instanceof UserNotFoundException)) throw error;
    }
  }

  /**
   * Bootstrap only. The password is supplied by the deployment pipeline from
   * Secrets Manager, is marked temporary so it must be changed at first
   * sign-in, and is never logged, returned or persisted.
   */
  async setBootstrapPassword(username: string, password: string): Promise<void> {
    await this.client.send(
      new AdminSetUserPasswordCommand({
        UserPoolId: this.userPoolId,
        Username: username,
        Password: password,
        Permanent: false,
      })
    );
  }
}
