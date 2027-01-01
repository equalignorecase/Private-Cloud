'use strict';

exports.up = async function up(knex) {
  await knex.schema.createTable('notes', (table) => {
    table.increments('id').primary();
    table.string('title', 255).notNullable();
    table.text('content').notNullable();
    table.integer('size').notNullable().defaultTo(0);
    table.boolean('is_pinned').notNullable().defaultTo(false);
    table.string('expires_at', 40).nullable();
    table.string('created_at', 40).notNullable();
    table.string('updated_at', 40).notNullable();

    table.index(['is_pinned', 'updated_at'], 'idx_notes_pinned_updated');
    table.index(['expires_at'], 'idx_notes_expires_at');
  });

  await knex.schema.createTable('note_shares', (table) => {
    table.increments('id').primary();
    table
      .integer('note_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('notes')
      .onDelete('CASCADE');
    table.string('token', 128).notNullable().unique();
    table.string('password_hash', 255).nullable();
    table.string('expires_at', 40).nullable();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.string('created_at', 40).notNullable();
    table.string('updated_at', 40).notNullable();

    table.index(['note_id'], 'idx_note_shares_note_id');
    table.index(['is_active', 'expires_at'], 'idx_note_shares_active_expires');
  });
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists('note_shares');
  await knex.schema.dropTableIfExists('notes');
};
