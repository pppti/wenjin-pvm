// 从 TypeORM 实体自动生成 docs/schema.sql（MySQL 8.0 DDL）。
// 用法：cd backend && npm install && npm run build && node generate-schema.js
// 生产环境 MySQL 不自动同步表结构，靠本脚本产出的 schema.sql 初始化建表。
require('reflect-metadata');
const { DataSource } = require('typeorm');
const { join } = require('path');
const glob = require('glob');

const TYPE_MAP = { varchar:'VARCHAR', char:'CHAR', int:'INT', bigint:'BIGINT', tinyint:'TINYINT', smallint:'SMALLINT', mediumint:'MEDIUMINT', text:'TEXT', longtext:'LONGTEXT', mediumtext:'MEDIUMTEXT', datetime:'DATETIME', timestamp:'DATETIME', date:'DATE', decimal:'DECIMAL', double:'DOUBLE', float:'FLOAT', json:'JSON', boolean:'TINYINT', 'simple-json':'LONGTEXT', 'simple-array':'TEXT', numeric:'DECIMAL' };
function colType(c){
  let t = c.type;
  if (t === Number) return 'BIGINT'; // @PrimaryGeneratedColumn() 的 id
  if (typeof t === 'function'){ try{ t = t(); }catch(e){ t='varchar'; } }
  t = String(t || 'varchar').toLowerCase();
  return TYPE_MAP[t] || t.toUpperCase();
}
function mysqlType(c){
  const t = colType(c);
  if (t === 'VARCHAR' || t === 'CHAR') return `${t}(${c.length || 255})`;
  if (t === 'DECIMAL') return `DECIMAL(${c.precision || 10},${c.scale || 2})`;
  let unsigned = '';
  if ((t === 'BIGINT' || t === 'INT' || t === 'TINYINT' || t === 'SMALLINT') && (c.unsigned || (c.type === Number))) unsigned = ' UNSIGNED';
  return t + unsigned;
}
function defaultVal(c){ let d=c.default; if(d===undefined||d===null) return ''; if(typeof d==='function'){ try{d=d();}catch(e){return '';} } if(typeof d==='string' && /^CURRENT_TIMESTAMP(\(\d+\))?$/i.test(d)) return ` DEFAULT ${d}`; if(typeof d==='number') return ` DEFAULT ${d}`; if(typeof d==='boolean') return ` DEFAULT ${d?1:0}`; return ` DEFAULT '${String(d).replace(/'/g,"''")}'`; }

async function main(){
  const files = glob.sync('dist/database/entities/*.entity.js', { cwd: __dirname });
  const entities = [];
  for(const f of files){ const m = require(join(__dirname, f)); for(const k of Object.keys(m)){ const v=m[k]; if(typeof v==='function' && v.prototype) entities.push(v); } }
  const dataSource = new DataSource({ type:'mysql', host:'localhost', port:3306, username:'root', password:'x', database:'wenjin_pvm', entities, synchronize:false, charset:'utf8mb4' });
  await dataSource.buildMetadatas();
  const metas = dataSource.entityMetadatas;
  console.log('表数:', metas.length);

  const lines=[];
  lines.push('-- ============================================================');
  lines.push('--  问金pvm 数据库初始化脚本（自动生成，来自 TypeORM 实体）');
  lines.push('--  目标: MySQL 8.0+   字符集: utf8mb4   引擎: InnoDB');
  lines.push('-- ============================================================');
  lines.push('');
  lines.push('CREATE DATABASE IF NOT EXISTS `wenjin_pvm` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;');
  lines.push('USE `wenjin_pvm`;');
  lines.push('SET NAMES utf8mb4;');
  lines.push('SET FOREIGN_KEY_CHECKS = 0;');
  lines.push('');
  for(const m of metas){
    const tname=m.tableName;
    lines.push(`-- ${tname}`);
    lines.push(`CREATE TABLE \`${tname}\` (`);
    const cols=[];
    for(const c of m.columns){ let col=`  \`${c.databaseName}\` ${mysqlType(c)}`; col+=c.isNullable?' NULL':' NOT NULL'; if(c.isGenerated) col+=' AUTO_INCREMENT'; col+=defaultVal(c); cols.push(col); }
    const pks=m.columns.filter(c=>c.isPrimary).map(c=>`\`${c.databaseName}\``); if(pks.length) cols.push(`  PRIMARY KEY (${pks.join(', ')})`);
    for(const u of m.uniques){ cols.push(`  UNIQUE KEY \`${u.name}\` (${u.columns.map(uc=>`\`${uc.databaseName}\``).join(', ')})`); }
    lines.push(cols.join(',\n'));
    lines.push(`) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`);
    for(const idx of m.indices){ if(idx.isUnique) continue; lines.push(`CREATE INDEX \`${idx.name}\` ON \`${tname}\` (${idx.columns.map(ic=>`\`${ic.databaseName}\``).join(', ')});`); }
    lines.push('');
  }
  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  const fs=require('fs');
  fs.writeFileSync(join(__dirname,'..','docs','schema.sql'), lines.join('\n'),'utf8');
  console.log('已写入 docs/schema.sql');
}
main();
