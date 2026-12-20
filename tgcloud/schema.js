import { table,text,integer,json,index,uniqueIndex } from 'sdk/db';
export const products=table('gnil_products',{id:text('id').primaryKey(),data:json('data').notNull(),created:text('created_at').notNull()});
export const settings=table('gnil_settings',{id:text('id').primaryKey(),data:json('data').notNull()});
export const orders=table('gnil_orders',{id:text('id').primaryKey(),userId:integer('user_id').notNull(),requestId:text('request_id').notNull(),data:json('data').notNull(),created:text('created_at').notNull()},t=>({requestUnique:uniqueIndex('gnil_order_request_unique').on(t.userId,t.requestId),createdIdx:index('gnil_order_created').on(t.created)}));
export const files=table('gnil_files',{id:text('id').primaryKey(),ownerId:integer('owner_id').notNull(),private:integer('private').notNull().default(0),type:text('type').notNull(),name:text('name').notNull(),data:text('data').notNull(),size:integer('size').notNull(),created:text('created_at').notNull()});
export const rateLimits=table('gnil_rate_limits',{id:text('id').primaryKey(),hits:integer('hits').notNull(),window:integer('window').notNull()});
export const uploads=table('gnil_uploads',{id:text('id').primaryKey(),owner:integer('owner_id').notNull(),private:integer('private').notNull(),name:text('name').notNull(),type:text('type').notNull(),size:integer('size').notNull(),created:text('created_at').notNull()});
export const uploadChunks=table('gnil_upload_chunks',{uploadId:text('upload_id').notNull(),idx:integer('idx').notNull(),data:text('data').notNull()},t=>({chunkUnique:uniqueIndex('gnil_upload_chunk_unique').on(t.uploadId,t.idx)}));

