import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { SeedService } from './seeds/seed.service';
import { Platform } from './entities/platform.entity';
import { Role } from './entities/role.entity';
import { Permission } from './entities/permission.entity';
import { RolePermission } from './entities/role-permission.entity';
import { User } from './entities/user.entity';
import { ProfitConfig } from './entities/profit-config.entity';
import { FinanceCategory } from './entities/finance-category.entity';
import { SimulationRule } from './entities/simulation-rule.entity';
import { Product } from './entities/product.entity';
import { ProductSku } from './entities/product-sku.entity';
import { StandardCategory } from './entities/standard-category.entity';
import { CategoryMappingRule } from './entities/category-mapping-rule.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const entities = [join(__dirname, 'entities', '*.entity.{ts,js}')];
        // 生产环境由 schema.sql 建表；开发/本地环境自动同步表结构
        const synchronize = config.get<string>('nodeEnv') !== 'production';

        if (config.get<string>('db.type') === 'sqlite') {
          return {
            // sql.js = 纯 WASM 的 SQLite，无需编译原生模块
            type: 'sqljs' as const,
            location: config.get<string>('db.sqlitePath') || 'wenjin.sqlite',
            autoSave: true,
            entities,
            synchronize,
            logging: false,
          };
        }

        return {
          type: 'mysql' as const,
          host: config.get<string>('db.host'),
          port: config.get<number>('db.port'),
          username: config.get<string>('db.username'),
          password: config.get<string>('db.password'),
          database: config.get<string>('db.database'),
          entities,
          synchronize,
          charset: 'utf8mb4',
          timezone: '+08:00',
          logging: config.get<string>('nodeEnv') === 'development' ? ['error'] : false,
          // mysql2: 让 bigint 以 number 返回（ID 在安全整数范围内）；连接池大小可配
          extra: {
            supportBigNumbers: true,
            bigNumberStrings: false,
            connectionLimit: config.get<number>('db.poolSize'),
          },
        };
      },
    }),
    TypeOrmModule.forFeature([Platform, Role, Permission, RolePermission, User, ProfitConfig, FinanceCategory, SimulationRule, Product, ProductSku, StandardCategory, CategoryMappingRule]),
  ],
  providers: [SeedService],
})
export class DatabaseModule {}
