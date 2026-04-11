import SQLite from 'react-native-sqlite-storage';

SQLite.enablePromise(true);

const database_name = "PrimeTailor.db";
const database_version = "1.0";
const database_displayname = "PrimeTailor SQLite Database";
const database_size = 200000;

export const getDB = async () => {
  return await SQLite.openDatabase(
    database_name,
    database_version,
    database_displayname,
    database_size
  );
};

export const initDB = async () => {
  const db = await getDB();

  await db.transaction(tx => {
    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        tailor_phone TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        customer_image TEXT DEFAULT '',
        customer_address TEXT DEFAULT '',
        cloth_type TEXT DEFAULT '',
        cloth_color TEXT DEFAULT '',
        design_type TEXT DEFAULT '',
        measurements TEXT DEFAULT '[]',
        garment_features TEXT DEFAULT '[]',
        status TEXT DEFAULT 'pending',
        order_type_top TEXT DEFAULT 'Normal',
        order_type_bottom TEXT DEFAULT '',
        amount REAL DEFAULT 0,
        paid_advance REAL DEFAULT 0,
        amount_status TEXT DEFAULT 'Unpaid',
        order_date TEXT DEFAULT '',
        delivery_date TEXT DEFAULT '',
        complete_date TEXT DEFAULT '',
        is_urgent INTEGER DEFAULT 0,
        received_by TEXT DEFAULT '',
        discount_applied REAL DEFAULT 0,
        additional_instructions TEXT DEFAULT '',
        is_rated INTEGER DEFAULT 0,
        rating REAL DEFAULT 0,
        rating_feedback TEXT DEFAULT '',
        fabric_id TEXT,
        fabric_details TEXT DEFAULT '{}',
        fabric_calculation TEXT DEFAULT '',
        fabric_cost REAL DEFAULT 0,
        images TEXT DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0,
        deleted INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        tailor_phone TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        customer_image TEXT DEFAULT '',
        address TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0,
        deleted INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS customer_designs (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL,
        tailor_phone TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        design_name TEXT NOT NULL,
        measurements TEXT DEFAULT '[]',
        garment_features TEXT DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS cost_list (
        id TEXT PRIMARY KEY,
        tailor_phone TEXT NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        created_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS fabrics (
        id TEXT PRIMARY KEY,
        tailor_phone TEXT NOT NULL,
        brand TEXT DEFAULT '',
        type TEXT DEFAULT '',
        color TEXT DEFAULT '',
        price_per_meter REAL DEFAULT 0,
        quantity REAL DEFAULT 0,
        images TEXT DEFAULT '[]',
        imported INTEGER DEFAULT 0,
        sold_meters REAL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS shop_expenses (
        id TEXT PRIMARY KEY,
        tailor_phone TEXT NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        description TEXT DEFAULT '',
        expense_date TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        tailor_phone TEXT NOT NULL,
        design_type TEXT NOT NULL,
        measurements TEXT NOT NULL,
        garment_features TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_phone TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT DEFAULT '',
        type TEXT DEFAULT 'general',
        data TEXT DEFAULT '{}',
        read INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY,
        user_phone TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        device TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);
    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS profiles (
        phone TEXT PRIMARY KEY,
        name TEXT,
        role TEXT,
        image_url TEXT,
        address TEXT,
        avg_rate REAL DEFAULT 0,
        rating_count INTEGER DEFAULT 0,
        total_stars INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS chats (
        id TEXT PRIMARY KEY,
        users TEXT NOT NULL,
        last_message TEXT DEFAULT '',
        last_sender_name TEXT DEFAULT '',
        last_timestamp TEXT DEFAULT '',
        user_details TEXT DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
    `);

    tx.executeSql(`
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        chat_id TEXT NOT NULL,
        sender TEXT NOT NULL,
        receiver TEXT NOT NULL,
        text TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        seen INTEGER DEFAULT 0,
        delivered INTEGER DEFAULT 0,
        deleted INTEGER DEFAULT 0,
        edited INTEGER DEFAULT 0,
        synced INTEGER DEFAULT 0
      );
    `);
  });
};

export const insertLocal = async (db, table, record) => {
  const keys = Object.keys(record);
  const values = Object.values(record);
  const placeholders = keys.map(() => '?').join(',');

  const query = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${placeholders})`;
  await db.executeSql(query, values);
};

export const updateLocal = async (db, table, id, updates) => {
  const keys = Object.keys(updates);
  const values = Object.values(updates);
  const setString = keys.map(k => `${k} = ?`).join(', ');

  const query = `UPDATE ${table} SET ${setString} WHERE id = ?`;
  await db.executeSql(query, [...values, id]);
};

export const upsertLocal = async (db, table, record) => {
  const keys = Object.keys(record);
  const values = Object.values(record);
  const placeholders = keys.map(() => '?').join(',');

  const query = `INSERT OR REPLACE INTO ${table} (${keys.join(',')}) VALUES (${placeholders})`;
  await db.executeSql(query, values);
};

export const deleteLocal = async (db, table, id) => {
  // Mark as deleted for soft delete synchronization
  const query = `UPDATE ${table} SET deleted = 1, synced = 0 WHERE id = ?`;
  await db.executeSql(query, [id]);
};

export const queryLocal = async (db, table, filters = {}) => {
  let query = `SELECT * FROM ${table}`;
  const keys = Object.keys(filters);
  const values = Object.values(filters);

  if (keys.length > 0) {
    const conditions = keys.map(k => `${k} = ?`).join(' AND ');
    query += ` WHERE ${conditions}`;
  }

  const [results] = await db.executeSql(query, values);
  const rows = [];
  for (let i = 0; i < results.rows.length; i++) {
    rows.push(results.rows.item(i));
  }
  return rows;
};