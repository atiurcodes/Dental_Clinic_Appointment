import { Module } from '@nestjs/common';
import { DentistsController } from './dentists.controller.js';
import { DentistsService } from './dentists.service.js';

@Module({
  controllers: [DentistsController],
  providers: [DentistsService],
})
export class DentistsModule {}
