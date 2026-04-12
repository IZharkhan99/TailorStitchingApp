import NetInfo from '@react-native-community/netinfo';
import { supabase } from '../Supabase/supabaseClient';
import { getDB, queryLocal, upsertLocal, updateLocal } from '../Database/database';

// Helper to push a specific table's unsynced rows to Supabase
const pushTableToCloud = async (db, table, tailorPhone) => {
  try {
    const unsynced = await queryLocal(db, table, { synced: 0 });
    
    // Some tables might not have tailor_phone (like reports, chats, notifications)
    // Adjust filtering if necessary based on the schema mapping in the plan
    let filtered = unsynced;
    if (unsynced.length > 0 && unsynced[0].hasOwnProperty('tailor_phone')) {
      filtered = unsynced.filter(row => row.tailor_phone === tailorPhone);
    } else if (unsynced.length > 0 && unsynced[0].hasOwnProperty('user_phone')) {
      filtered = unsynced.filter(row => row.user_phone === tailorPhone);
    }

    if (filtered.length === 0) return 0;

    for (const record of filtered) {
      if (record.deleted === 1) {
        // Soft-delete: either remove from cloud or update cloud to deleted=true
        const { error } = await supabase.from(table).delete().eq('id', record.id);
        if (!error) {
          // Hard delete locally after cloud confirm, or keep as synced
          await updateLocal(db, table, record.id, { synced: 1 });
        }
        continue;
      }

      // Prepare payload (removing local-only sync columns)
      const payload = { ...record };
      delete payload.synced;
      delete payload.deleted;

      const { error } = await supabase.from(table).upsert(payload, { onConflict: 'id' });
      if (!error) {
        await updateLocal(db, table, record.id, { synced: 1 });
      } else {
        console.warn(`Sync Push Error for ${table}:`, error.message);
      }
    }
    return filtered.length;
  } catch (err) {
    console.error(`Sync error on ${table}:`, err);
    return 0;
  }
};

// Helper to pull latest from Supabase to SQLite
const pullTableFromCloud = async (db, table, tailorPhone) => {
  try {
    let query = supabase.from(table).select('*');
    
    // Adjust filtering column
    const columnNames = {
      'reports': 'user_phone',
      'notifications': 'user_phone',
      'chats': null // chats use 'users' array, handled differently
    };
    
    const filterCol = Object.keys(columnNames).includes(table) ? columnNames[table] : 'tailor_phone';

    if (filterCol) {
      query = query.eq(filterCol, tailorPhone);
    }

    const { data, error } = await query;

    if (error) {
      console.warn(`Sync Pull Error for ${table}:`, error.message);
      return 0;
    }

    if (data && data.length > 0) {
      for (const record of data) {
        await upsertLocal(db, table, { ...record, synced: 1 });
      }
    }
    return data?.length || 0;
  } catch (err) {
    console.error(`Pull error on ${table}:`, err);
    return 0;
  }
};

export const syncToCloud = async (userPhone) => {
  const net = await NetInfo.fetch();
  if (!net.isConnected) return { success: false, reason: 'offline' };

  try {
    const db = await getDB();
    const tables = [
      'orders', 'customers', 'customer_designs', 'cost_list', 
      'fabrics', 'shop_expenses', 'templates', 'reports'
    ];

    let totalPushed = 0;
    for (const table of tables) {
      const count = await pushTableToCloud(db, table, userPhone);
      totalPushed += count;
    }
    return { success: true, count: totalPushed };
  } catch (err) {
    return { success: false, error: err };
  }
};

export const syncFromCloud = async (userPhone) => {
  const net = await NetInfo.fetch();
  if (!net.isConnected) return { success: false, reason: 'offline' };

  try {
    const db = await getDB();
    const tables = [
      'orders', 'customers', 'customer_designs', 'cost_list', 
      'fabrics', 'shop_expenses', 'templates', 'notifications'
    ];

    let totalPulled = 0;
    for (const table of tables) {
      const count = await pullTableFromCloud(db, table, userPhone);
      totalPulled += count;
    }
    return { success: true, count: totalPulled };
  } catch (err) {
    return { success: false, error: err };
  }
};

export const fullSync = async (userPhone) => {
  console.log('Initiating Full Data Sync...');
  await syncToCloud(userPhone);  // Push local changes to cloud first
  await syncFromCloud(userPhone); // Then pull latest state from cloud
  console.log('Full Sync Completed');
};

export const startSyncListener = (userPhone) => {
  const unsubscribe = NetInfo.addEventListener(state => {
    if (state.isConnected && state.isInternetReachable) {
      console.log('🔗 Network restored! Initiating background sync...');
      fullSync(userPhone);
    }
  });
  return unsubscribe;
};
