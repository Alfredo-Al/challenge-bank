import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { originVerifyMiddleware, parseAllowedOrigins } from './common/origin-verify.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Requests arrive through the CDN; trust its X-Forwarded-* headers for client IP and protocol.
  app.set('trust proxy', true);
  app.use(originVerifyMiddleware(process.env.ORIGIN_SECRET));
  app.enableCors({ origin: parseAllowedOrigins(process.env.FRONTEND_ORIGIN) });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  const swaggerConfig = new DocumentBuilder().setTitle('Demo Store API').setDescription('API for the simulated checkout flow').setVersion('1.0').addTag('commerce').build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
