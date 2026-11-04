import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

/**
 * 文件存储：local（本地磁盘，默认）| oss（阿里云 OSS）。
 * 生产环境建议 STORAGE_DRIVER=oss。
 */
@Injectable()
export class StorageService {
  private readonly driver: 'local' | 'oss';

  constructor(private readonly config: ConfigService) {
    this.driver = this.config.get<string>('storage.driver') === 'oss' ? 'oss' : 'local';
  }

  /** 保存文件，返回可访问 URL */
  async save(buffer: Buffer, key: string, mime: string): Promise<string> {
    // 始终写一份到本地，供后续解析/确认使用
    this.saveToLocal(buffer, key);
    if (this.driver === 'oss') return this.saveToOss(buffer, key, mime);
    return `/uploads/${key}`;
  }

  private saveToLocal(buffer: Buffer, key: string) {
    const dir = join(process.cwd(), 'uploads');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, key), buffer);
  }

  private async saveToOss(buffer: Buffer, key: string, mime: string): Promise<string> {
    // 延迟加载，避免未使用 OSS 时引入依赖副作用
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const OSS = require('ali-oss');
    const oss = this.config.get<Record<string, string>>('storage.oss') ?? {};
    const client = new OSS({
      region: oss.region,
      accessKeyId: oss.accessKeyId,
      accessKeySecret: oss.accessKeySecret,
      bucket: oss.bucket,
    });
    await client.put(key, buffer, { mime });
    if (oss.publicUrl) return `${oss.publicUrl}/${key}`;
    return `https://${oss.bucket}.${oss.region}.aliyuncs.com/${key}`;
  }
}
