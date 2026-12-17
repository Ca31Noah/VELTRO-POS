import { Module } from '@nestjs/common';
import { SriController } from './sri.controller';
import { SriService } from './sri.service';
import { SriCertificateService } from './certificate.service';
import { SriClient } from './sri-client';

@Module({
  controllers: [SriController],
  providers: [SriService, SriCertificateService, SriClient],
  exports: [SriService],
})
export class SriModule {}
