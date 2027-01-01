'use strict';

exports.up = async function up(knex) {
  await knex.schema.createTable('users', (table) => {
    table.increments('id').primary();
    table.string('username', 100).notNullable().unique();
    table.string('password_hash', 255).notNullable();
    table.string('created_at', 40).notNullable();
    table.string('updated_at', 40).notNullable();
  });

  await knex.schema.createTable('folders', (table) => {
    table.increments('id').primary();
    table
      .integer('parent_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('folders')
      .onDelete('CASCADE');
    table.string('name', 255).notNullable();
    table.string('created_at', 40).notNullable();
    table.string('updated_at', 40).notNullable();

    table.index(['parent_id'], 'idx_folders_parent_id');
    table.index(['name'], 'idx_folders_name');
  });

  await knex.schema.createTable('files', (table) => {
    table.increments('id').primary();
    table
      .integer('folder_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('folders')
      .onDelete('SET NULL');
    table.string('original_name', 255).notNullable();
    table.string('display_name', 255).notNullable();
    table.string('stored_name', 255).notNullable().unique();
    table.string('mime_type', 150).notNullable();
    table.string('extension', 50).notNullable().defaultTo('');
    table.bigInteger('size').notNullable().defaultTo(0);
    table.string('status', 30).notNullable().defaultTo('active');
    table.string('expires_at', 40).nullable();
    table.string('created_at', 40).notNullable();
    table.string('updated_at', 40).notNullable();

    table.index(['folder_id'], 'idx_files_folder_id');
    table.index(['display_name'], 'idx_files_display_name');
    table.index(['extension'], 'idx_files_extension');
    table.index(['status', 'expires_at'], 'idx_files_status_expires_at');
    table.index(['created_at'], 'idx_files_created_at');
  });

  await knex.schema.createTable('shares', (table) => {
    table.increments('id').primary();
    table
      .integer('file_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('files')
      .onDelete('CASCADE');
    table.string('token', 128).notNullable().unique();
    table.string('password_hash', 255).nullable();
    table.string('expires_at', 40).nullable();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.string('created_at', 40).notNullable();
    table.string('updated_at', 40).notNullable();

    table.index(['file_id'], 'idx_shares_file_id');
    table.index(['is_active', 'expires_at'], 'idx_shares_active_expires');
  });

  await knex.schema.createTable('sessions', (table) => {
    table.string('sid', 255).primary();
    table.text('sess').notNullable();
    table.bigInteger('expired').notNullable();

    table.index(['expired'], 'idx_sessions_expired');
  });
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists('sessions');
  await knex.schema.dropTableIfExists('shares');
  await knex.schema.dropTableIfExists('files');
  await knex.schema.dropTableIfExists('folders');
  await knex.schema.dropTableIfExists('users');
};
