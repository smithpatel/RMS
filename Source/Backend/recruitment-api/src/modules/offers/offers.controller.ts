import { Body, Controller, Param, ParseUUIDPipe, Patch, Post, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@rms/shared';
import { Audited, RequirePermissions } from '../../common/decorators/authorization.decorators';
import { OffersService } from './offers.service';
import { ChangeOfferStatusDto, CreateOfferDto, UpsertOfferLetterTemplateDto } from './dto/offer.dto';

@ApiTags('Offers') @ApiBearerAuth() @Controller('offers')
export class OffersController {
  constructor(private readonly offers: OffersService) {}
  @Get('templates') @RequirePermissions(PERMISSIONS.OFFER_VIEW) listTemplates() { return this.offers.listTemplates(); }
  @Post('templates') @RequirePermissions(PERMISSIONS.OFFER_CREATE) createTemplate(@Body() dto: UpsertOfferLetterTemplateDto) { return this.offers.createTemplate(dto); }
  @Patch('templates/:templateId') @RequirePermissions(PERMISSIONS.OFFER_CREATE) updateTemplate(@Param('templateId', ParseUUIDPipe) id: string, @Body() dto: UpsertOfferLetterTemplateDto) { return this.offers.updateTemplate(id, dto); }
  @Get() @RequirePermissions(PERMISSIONS.OFFER_VIEW) @ApiOperation({ summary: 'List tenant offers' }) list() { return this.offers.list(); }
  @Post() @RequirePermissions(PERMISSIONS.OFFER_CREATE) @Audited('offer.created', 'offer_letter') @ApiOperation({ summary: 'Create a draft offer' }) create(@Body() dto: CreateOfferDto) { return this.offers.create(dto); }
  @Get(':offerId') @RequirePermissions(PERMISSIONS.OFFER_VIEW) @ApiOperation({ summary: 'Get an offer' }) get(@Param('offerId', ParseUUIDPipe) id: string) { return this.offers.getById(id); }
  @Patch(':offerId/status') @RequirePermissions(PERMISSIONS.OFFER_UPDATE_STATUS) @Audited('offer.status_changed', 'offer_letter') @ApiOperation({ summary: 'Change offer status' }) changeStatus(@Param('offerId', ParseUUIDPipe) id: string, @Body() dto: ChangeOfferStatusDto) { return this.offers.changeStatus(id, dto); }
}
