import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { readEnvironment } from './environment.js';

const environment = readEnvironment();
const app = await NestFactory.create<NestExpressApplication>(AppModule);

app.enableShutdownHooks();
// TLS ends at the load balancer; trust its forwarded headers so generated URLs are https.
app.set('trust proxy', true);
if (environment.FRONTEND_URL) {
  app.enableCors({ origin: environment.FRONTEND_URL });
}

const openApiConfig = new DocumentBuilder().setTitle('Orders API').setVersion('1.0').build();
SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, openApiConfig));

await app.listen(environment.PORT, '0.0.0.0');
