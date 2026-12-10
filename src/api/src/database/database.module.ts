import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { readEnvironment } from '#src/environment.js';
import { createDataSourceOptions } from './data-source.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => createDataSourceOptions(readEnvironment().DATABASE_URL),
    }),
  ],
})
export class DatabaseModule {}
