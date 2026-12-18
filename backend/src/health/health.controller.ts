import { Controller, Get } from '@nestjs/common';

@Controller(['health', 'api/v1/health'])
export class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: 'backend', timestamp: new Date().toISOString() };
  }
}
