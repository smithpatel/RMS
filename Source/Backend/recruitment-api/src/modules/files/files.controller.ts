import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { Request } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@rms/shared';
import { Audited, RequirePermissions } from '../../common/decorators/authorization.decorators';
import { LocalStorageAdapter } from '../../common/storage/local-storage.adapter';
import { FilesService } from './files.service';
import { RequestUploadDto } from './dto/file.dto';

@ApiTags('Files') @ApiBearerAuth() @Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService, private readonly localStorage: LocalStorageAdapter) {}
  @Post('uploads') @RequirePermissions(PERMISSIONS.FILE_UPLOAD) @Audited('file.upload_requested', 'file_asset') @ApiOperation({ summary: 'Request a presigned upload' }) request(@Body() dto: RequestUploadDto) { return this.files.requestUpload(dto); }
  @Post(':fileAssetId/complete') @RequirePermissions(PERMISSIONS.FILE_UPLOAD) @Audited('file.upload_completed', 'file_asset') @ApiOperation({ summary: 'Confirm an uploaded object' }) complete(@Param('fileAssetId', ParseUUIDPipe) id: string) { return this.files.completeUpload(id); }
  @Get(':fileAssetId/download') @RequirePermissions(PERMISSIONS.FILE_DOWNLOAD) @ApiOperation({ summary: 'Get a private file download URL' }) download(@Param('fileAssetId', ParseUUIDPipe) id: string) { return this.files.requestDownload(id); }

  @Get('local-download/:token')
  localDownload(@Param('token') token: string, @Res() response: Response) {
    const decoded = this.localStorage.decodeToken(token);
    if (!decoded || decoded.expiresAt.getTime() < Date.now()) return response.status(404).send('File URL expired or invalid.');
    return this.localStorage.readObject(decoded.bucket, decoded.objectKey).then((body) => {
      if (!body) return response.status(404).send('File not found.');
      const contentType = decoded.objectKey.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4';
      return response.set('Content-Type', contentType).set('Content-Length', String(body.length)).send(body);
    });
  }

  @Put('local-upload/:token')
  localUpload(@Param('token') token: string, @Req() request: Request, @Res() response: Response) {
    const decoded = this.localStorage.decodeToken(token);
    if (!decoded || decoded.expiresAt.getTime() < Date.now()) return response.status(404).send('File URL expired or invalid.');
    const parsedRequest = request as Request & { rawBody?: Buffer; body?: unknown };
    const body = parsedRequest.rawBody ?? (Buffer.isBuffer(parsedRequest.body) ? parsedRequest.body : undefined);
    if (!body?.length) return response.status(400).send('Upload body is empty.');
    return this.localStorage.putObject({ bucket: decoded.bucket, objectKey: decoded.objectKey, body, contentType: request.headers['content-type'] ?? 'application/octet-stream' })
      .then(() => response.status(200).json({ uploaded: true }));
  }
}
