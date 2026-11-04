import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { SummaryModule } from '../summary/summary.module';

@Module({
  imports: [SummaryModule],
  controllers: [ReportController],
  providers: [ReportService],
})
export class ReportModule {}
