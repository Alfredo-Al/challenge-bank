import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { originVerifyMiddleware, parseAllowedOrigins } from './common/origin-verify.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Requests arrive through exactly one proxy, the CDN: trust only the hop it adds to X-Forwarded-For, so the client
  // IP used for rate limiting cannot be spoofed by sending that header.
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(originVerifyMiddleware(process.env.ORIGIN_SECRET));
  app.enableCors({ origin: parseAllowedOrigins(process.env.FRONTEND_ORIGIN) });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  const swaggerConfig = new DocumentBuilder().setTitle('Demo Store API').setDescription('API for the simulated checkout flow').setVersion('1.0').addTag('commerce').build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
