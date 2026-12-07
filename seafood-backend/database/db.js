/**
 * MatsyaMart Database Module
 * Uses Node 22 native SQLite engine to execute standard SQL schemas and queries
 */

const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'matsyamart.db');
const schemaPath = path.join(__dirname, 'schema.sql');

// Initialize database file
const db = new DatabaseSync(dbPath);

// Execute schema and seed data on initial startup
try {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schemaSql);
    console.log('✅ MatsyaMart SQL Database initialized successfully.');
} catch (err) {
    console.error('Database initialization error:', err.message);
}

module.exports = db;
