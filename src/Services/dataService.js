import NetInfo from '@react-native-community/netinfo';
import { supabase } from '../Supabase/supabaseClient';
import { getDB, queryLocal, insertLocal, updateLocal, upsertLocal, deleteLocal } from '../Database/database';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

/**
 * ---------------------------------------------------------
 * DATA ACCESS LAYER
 * ---------------------------------------------------------
 * Screens must ONLY use these functions to interact with data.
 * The logic follows an Offline-First approach:
 * 1. Read/Write from SQLite local DB immediately.
 * 2. Attempt push/pull to Supabase if network is available.
 * ---------------------------------------------------------
 */

// --- ORDERS ---
export const getOrders = async (tailorPhone, filters = {}, forceServer = false) => {
  const db = await getDB();

  if (!forceServer) {
    let localData = await queryLocal(db, 'orders', { tailor_phone: tailorPhone, deleted: 0 });
    
    // Apply local filters manually since we didn't add all filters to SQLite query
    if (filters.status) {
      const statuses = Array.isArray(filters.status) ? filters.status : [filters.status];
      localData = localData.filter(o => statuses.includes(o.status));
    }
    
    if (localData.length > 0) {
      return {
        data: localData.map(row => ({
          ...row,
          measurements: JSON.parse(row.measurements || '[]'),
          garment_features: JSON.parse(row.garment_features || '[]'),
          images: JSON.parse(row.images || '[]'),
          fabric_details: JSON.parse(row.fabric_details || '{}'),
        })),
        source: 'local'
      };
    }
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  let query = supabase.from('orders').select('*').eq('tailor_phone', tailorPhone);

  if (filters.status) {
    if (Array.isArray(filters.status)) {
      query = query.in('status', filters.status);
    } else {
      query = query.eq('status', filters.status);
    }
  }

  const { data, error } = await query.order('created_at', { ascending: false });

  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'orders', {
        ...record,
        measurements: JSON.stringify(record.measurements),
        garment_features: JSON.stringify(record.garment_features),
        images: JSON.stringify(record.images),
        fabric_details: JSON.stringify(record.fabric_details),
        synced: 1,
      });
    }
    return { data, source: 'server' };
  }

  return { data: [], source: 'error', error };
};

export const createOrder = async (orderData) => {
  const db = await getDB();
  const id = uuidv4();
  const now = new Date().toISOString();

  const record = {
    id,
    ...orderData,
    created_at: now,
    updated_at: now,
    synced: 0,
    deleted: 0
  };

  await insertLocal(db, 'orders', {
    ...record,
    measurements: JSON.stringify(record.measurements || []),
    garment_features: JSON.stringify(record.garment_features || []),
    images: JSON.stringify(record.images || []),
    fabric_details: JSON.stringify(record.fabric_details || {}),
  });

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    try {
      const cloudRecord = { ...record };
      delete cloudRecord.synced;
      delete cloudRecord.deleted;
      const { error } = await supabase.from('orders').insert(cloudRecord);
      if (!error) await updateLocal(db, 'orders', id, { synced: 1 });
    } catch (e) {
      console.log('Cloud push deferred');
    }
  }

  return { id, success: true };
};

export const updateOrder = async (orderId, updates) => {
  const db = await getDB();
  const now = new Date().toISOString();
  
  const localUpdates = { ...updates, updated_at: now, synced: 0 };
  
  // Stringify JSON fields if present in updates
  if (updates.measurements) localUpdates.measurements = JSON.stringify(updates.measurements);
  if (updates.garment_features) localUpdates.garment_features = JSON.stringify(updates.garment_features);
  if (updates.images) localUpdates.images = JSON.stringify(updates.images);
  if (updates.fabric_details) localUpdates.fabric_details = JSON.stringify(updates.fabric_details);

  await updateLocal(db, 'orders', orderId, localUpdates);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const cloudUpdates = { ...updates, updated_at: now };
    const { error } = await supabase.from('orders').update(cloudUpdates).eq('id', orderId);
    if (!error) await updateLocal(db, 'orders', orderId, { synced: 1 });
  }
};

export const getHistory = async (tailorPhone, forceServer = false) => {
  const db = await getDB();
  
  if (!forceServer) {
    const query = `
      SELECT o.*, c.name, c.phone as customer_phone, c.address, c.image
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      WHERE o.tailor_phone = ? AND o.status = 'Finished' AND o.deleted = 0
      ORDER BY o.updated_at DESC
    `;
    const [results] = await db.executeSql(query, [tailorPhone]);
    const localData = [];
    for (let i = 0; i < results.rows.length; i++) {
      const row = results.rows.item(i);
      localData.push({
        ...row,
        phone: row.customer_phone, // Mapping to match frontend expectation
        measurements: JSON.parse(row.measurements || '[]'),
        garment_features: JSON.parse(row.garment_features || '[]'),
      });
    }
    if (localData.length > 0) return { data: localData, source: 'local' };
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data, error } = await supabase
    .from('orders')
    .select('*, customers(*)')
    .eq('tailor_phone', tailorPhone)
    .eq('status', 'Finished');

  if (data && !error) {
    // We don't necessarily need to upsert here as they should be in local DB already,
    // but for consistency with getOrders:
    const flattened = data.map(o => ({
      ...o,
      name: o.customers?.name,
      phone: o.customers?.phone,
      address: o.customers?.address,
      image: o.customers?.image,
    }));
    return { data: flattened, source: 'server' };
  }
  return { data: [], source: 'error', error };
};

// --- CUSTOMERS ---
export const getCustomers = async (tailorPhone, forceServer = false) => {
  const db = await getDB();

  if (!forceServer) {
    const localData = await queryLocal(db, 'customers', { tailor_phone: tailorPhone, deleted: 0 });
    if (localData.length > 0) return { data: localData, source: 'local' };
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data, error } = await supabase.from('customers').select('*').eq('tailor_phone', tailorPhone);

  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'customers', { ...record, synced: 1 });
    }
    return { data, source: 'server' };
  }
  return { data: [], source: 'error', error };
};

export const getCustomerCount = async (tailorPhone) => {
  const { data } = await getCustomers(tailorPhone);
  return data?.length || 0;
};

export const createCustomer = async (data) => {
  const db = await getDB();
  const id = uuidv4();
  const now = new Date().toISOString();

  const record = { id, ...data, created_at: now, updated_at: now, synced: 0, deleted: 0 };
  await insertLocal(db, 'customers', record);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const cloudRecord = { ...record };
    delete cloudRecord.synced;
    delete cloudRecord.deleted;
    const { error } = await supabase.from('customers').insert(cloudRecord);
    if (!error) await updateLocal(db, 'customers', id, { synced: 1 });
  }

  return { id, success: true };
};

export const updateCustomer = async (id, data) => {
  const db = await getDB();
  const now = new Date().toISOString();
  
  if (net.isConnected) {
    const cloudUpdates = { ...data, updated_at: now };
    const { error } = await supabase.from('customers').update(cloudUpdates).eq('id', id);
    if (!error) await updateLocal(db, 'customers', id, { synced: 1 });
  }

  return { success: true };
};

// --- NOTIFICATIONS ---
export const getNotifications = async (userPhone, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const local = await queryLocal(db, 'notifications', { user_phone: userPhone });
    if (local.length > 0) return { data: local.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)) };
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [] };

  const { data, error } = await supabase.from('notifications').select('*').eq('user_phone', userPhone).order('created_at', { ascending: false });
  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'notifications', { ...record, synced: 1 });
    }
    return { data };
  }
  return { data: [] };
};

export const markNotificationRead = async (id) => {
  const db = await getDB();
  await updateLocal(db, 'notifications', id, { read: 1, synced: 0 });

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id);
    if (!error) await updateLocal(db, 'notifications', id, { synced: 1 });
  }
};

export const deleteNotification = async (id) => {
  const db = await getDB();
  // We can just mark as deleted or actually delete
  await db.executeSql('DELETE FROM notifications WHERE id = ?', [id]);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    await supabase.from('notifications').delete().eq('id', id);
  }
};

// --- ORDER PROCESSING (Tailor Side) ---
export const acceptOrder = async (notifItem, fabricQty = 0, fabricCost = 0) => {
  const db = await getDB();
  const now = new Date().toISOString();
  const tailorPhone = notifItem.user_phone;
  const orderData = JSON.parse(notifItem.data || '{}');
  const orderId = orderData.orderId;

  // 1. Update Order Status
  await updateLocal(db, 'orders', orderId, { 
    status: 'pending', 
    amount_status: 'Unpaid',
    paid_advance: 0,
    amount: fabricCost, // Initialize with fabric cost if any
    order_date: now,
    synced: 0 
  });

  // 2. Deduct Fabric if applicable
  const fullOrder = (await queryLocal(db, 'orders', { id: orderId }))[0];
  if (fullOrder?.fabric_id && fabricQty > 0) {
    const fabric = (await queryLocal(db, 'fabrics', { id: fullOrder.fabric_id }))[0];
    if (fabric) {
      const newQty = (fabric.quantity || 0) - fabricQty;
      await updateLocal(db, 'fabrics', fullOrder.fabric_id, { quantity: newQty, synced: 0 });
    }
  }

  // 3. Delete Notification
  await deleteNotification(notifItem.id);

  // 4. Create Notification for Customer
  const customerNotifId = uuidv4();
  const customerNotif = {
    id: customerNotifId,
    user_phone: fullOrder.customer_phone,
    title: 'Order Accepted! ✅',
    body: `Your order for ${fullOrder.cloth_type} has been accepted.`,
    type: 'order_update',
    data: JSON.stringify({ orderId }),
    read: 0,
    created_at: now,
    synced: 0
  };
  await insertLocal(db, 'notifications', customerNotif);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    await supabase.from('orders').update({ status: 'pending', amount: fabricCost }).eq('id', orderId);
    await supabase.from('notifications').insert({ ...customerNotif, synced: undefined });
    // Handle fabric sync if needed
  }

  return { success: true };
};

// --- CHAT ---
export const getChats = async (userPhone, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const local = await queryLocal(db, 'chats'); 
    if (local.length > 0) return { data: local };
  }

  const { data, error } = await supabase
    .from('chats')
    .select('*')
    .contains('users', [userPhone]);

  if (data && !error) {
    for (const chat of data) {
      await upsertLocal(db, 'chats', { 
        ...chat, 
        users: JSON.stringify(chat.users), 
        user_details: JSON.stringify(chat.user_details),
        synced: 1 
      });
    }
    return { data };
  }
  return { data: [] };
};

export const getMessages = async (chatId, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const local = await queryLocal(db, 'messages', { chat_id: chatId });
    if (local.length > 0) return { data: local.sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp)) };
  }

  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('chat_id', chatId)
    .order('timestamp', { ascending: true });

  if (data && !error) {
    for (const msg of data) {
      await upsertLocal(db, 'messages', { ...msg, synced: 1 });
    }
    return { data };
  }
  return { data: [] };
};

export const sendMessage = async (chatId, msgData) => {
  const db = await getDB();
  const msgId = uuidv4();
  const now = new Date().toISOString();

  const localMsg = {
    id: msgId,
    chat_id: chatId,
    sender: msgData.sender,
    receiver: msgData.receiver,
    text: msgData.text,
    timestamp: now,
    seen: 0,
    delivered: 0,
    deleted: 0,
    edited: 0,
    synced: 0
  };

  await insertLocal(db, 'messages', localMsg);

  // Update last message in chat
  await updateLocal(db, 'chats', chatId, { 
    last_message: msgData.text, 
    last_sender_name: msgData.senderName, 
    last_timestamp: now,
    updated_at: now,
    synced: 0 
  });

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('messages').insert({ ...localMsg, synced: undefined });
    if (!error) {
      await updateLocal(db, 'messages', msgId, { synced: 1 });
      await supabase.from('chats').update({ 
        last_message: msgData.text, 
        last_sender_name: msgData.senderName, 
        last_timestamp: now,
        updated_at: now
      }).eq('id', chatId);
      await updateLocal(db, 'chats', chatId, { synced: 1 });
    }
  }

  return { success: true, id: msgId };
};

export const subscribeToNotifications = (userPhone, onUpdate) => {
  return supabase
    .channel(`notifications_${userPhone}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_phone=eq.${userPhone}` }, payload => {
      onUpdate(payload.new);
    })
    .subscribe();
};

export const subscribeToMessages = (chatId, onUpdate) => {
  return supabase
    .channel(`chat_${chatId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, payload => {
      onUpdate(payload.new);
    })
    .subscribe();
};

export const updateTypingStatus = async (chatId, userPhone, typing) => {
  // Use Presence or a separate small table
  await supabase.from('typing_status').upsert({ chat_id: chatId, user_phone: userPhone, typing, updated_at: new Date().toISOString() });
};

export const subscribeToTyping = (chatId, onUpdate) => {
  return supabase
    .channel(`typing_${chatId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'typing_status', filter: `chat_id=eq.${chatId}` }, payload => {
      onUpdate(payload.new);
    })
    .subscribe();
};

export const denyOrder = async (notifItem) => {
  const db = await getDB();
  const now = new Date().toISOString();
  const orderData = JSON.parse(notifItem.data || '{}');
  const orderId = orderData.orderId;

  // 1. Update Order Status to Cancelled
  await updateLocal(db, 'orders', orderId, { status: 'denied', synced: 0 });

  // 2. Delete Notification
  await deleteNotification(notifItem.id);

  // 3. Create Notification for Customer
  const fullOrder = (await queryLocal(db, 'orders', { id: orderId }))[0];
  const customerNotifId = uuidv4();
  const customerNotif = {
    id: customerNotifId,
    user_phone: fullOrder.customer_phone,
    title: 'Order Denied ❌',
    body: `Unfortunately, your order for ${fullOrder.cloth_type} was denied.`,
    type: 'order_update',
    data: JSON.stringify({ orderId }),
    read: 0,
    created_at: now,
    synced: 0
  };
  await insertLocal(db, 'notifications', customerNotif);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    await supabase.from('orders').update({ status: 'denied' }).eq('id', orderId);
    await supabase.from('notifications').insert({ ...customerNotif, synced: undefined });
  }

  return { success: true };
};

export const deleteCustomer = async (id) => {
  const db = await getDB();
  await updateLocal(db, 'customers', id, { deleted: 1, synced: 0 });

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('customers').delete().eq('id', id);
    if (!error) {
      // Cascade delete might be handled by DB, but ensure local cleanup
      // Local schema has ON DELETE CASCADE if we delete directly, but since we soft delete,
      // it is a bit different. Let's just hard delete locally if synced.
      await db.executeSql('DELETE FROM customers WHERE id = ?', [id]);
    }
  }
  return { success: true };
};

export const getDesigns = async (customerId, forceServer = false) => {
  const db = await getDB();

  if (!forceServer) {
    const localData = await queryLocal(db, 'customer_designs', { customer_id: customerId });
    if (localData.length > 0) {
      return { 
        data: localData.map(d => ({
          ...d, 
          measurements: JSON.parse(d.measurements || '[]'),
          garment_features: JSON.parse(d.garment_features || '[]')
        })), 
        source: 'local' 
      };
    }
  }
  
  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data } = await supabase.from('customer_designs').select('*').eq('customer_id', customerId);
  if (data) {
    for (const record of data) {
      await upsertLocal(db, 'customer_designs', { ...record, measurements: JSON.stringify(record.measurements), garment_features: JSON.stringify(record.garment_features), synced: 1 });
    }
    return { data, source: 'server' };
  }
  return { data: [], source: 'server' };
};

export const saveDesign = async (data) => {
  const db = await getDB();
  const id = data.id || uuidv4();
  const now = new Date().toISOString();

  const isUpdate = !!data.id;
  const record = { id, ...data, updated_at: now, synced: 0 };
  if (!isUpdate) record.created_at = now;

  const localRecord = { 
    ...record, 
    measurements: JSON.stringify(data.measurements || []), 
    garment_features: JSON.stringify(data.garment_features || [])
  };

  if (isUpdate) await updateLocal(db, 'customer_designs', id, localRecord);
  else await insertLocal(db, 'customer_designs', localRecord);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const cloudRec = { ...record };
    delete cloudRec.synced;
    const { error } = await supabase.from('customer_designs').upsert(cloudRec);
    if (!error) await updateLocal(db, 'customer_designs', id, { synced: 1 });
  }
};

// --- EXPENSES ---
export const getExpenses = async (tailorPhone, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const localData = await queryLocal(db, 'shop_expenses', { tailor_phone: tailorPhone });
    if (localData.length > 0) {
      return { 
        data: localData.map(e => ({ ...e, date: e.expense_date })), // Mapping back to legacy key
        source: 'local' 
      };
    }
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data, error } = await supabase.from('shop_expenses').select('*').eq('tailor_phone', tailorPhone);
  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'shop_expenses', { ...record, synced: 1 });
    }
    return { data: data.map(e => ({ ...e, date: e.expense_date })), source: 'server' };
  }
  return { data: [], source: 'error', error };
};

export const createExpense = async (data) => {
  const db = await getDB();
  const id = uuidv4();
  const now = new Date().toISOString();

  const record = { 
    id, 
    tailor_phone: data.tailor_phone,
    amount: parseFloat(data.amount) || 0,
    type: data.type || '',
    description: data.description || '',
    expense_date: data.date || formatDateTime(),
    created_at: now, 
    synced: 0 
  };
  await insertLocal(db, 'shop_expenses', record);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('shop_expenses').insert({
      id,
      tailor_phone: record.tailor_phone,
      amount: record.amount,
      type: record.type,
      description: record.description,
      expense_date: record.expense_date
    });
    if (!error) await updateLocal(db, 'shop_expenses', id, { synced: 1 });
  }
  return { id, success: true };
};

export const updateExpense = async (id, data) => {
  const db = await getDB();
  const updateData = {
    amount: parseFloat(data.amount) || 0,
    type: data.type || '',
    description: data.description || '',
    expense_date: data.date || formatDateTime(),
    synced: 0
  };

  await updateLocal(db, 'shop_expenses', id, updateData);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('shop_expenses').update(updateData).eq('id', id);
    if (!error) await updateLocal(db, 'shop_expenses', id, { synced: 1 });
  }
  return { success: true };
};

export const deleteExpense = async (id) => {
  const db = await getDB();
  await db.executeSql('DELETE FROM shop_expenses WHERE id = ?', [id]);
  
  const net = await NetInfo.fetch();
  if (net.isConnected) {
    await supabase.from('shop_expenses').delete().eq('id', id);
  }
  return { success: true };
};

// --- PROFILE ---
// --- PROFILE ---
export const getProfile = async (phone, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const local = await queryLocal(db, 'profiles', { phone });
    if (local.length > 0) return local[0];
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return null;

  const { data, error } = await supabase.from('profiles').select('*').eq('phone', phone).single();
  if (data && !error) {
    await upsertLocal(db, 'profiles', { ...data, synced: 1 });
    return data;
  }
  return null;
};

export const updateProfile = async (phone, updates) => {
  const db = await getDB();
  const now = new Date().toISOString();
  await updateLocal(db, 'profiles', phone, { ...updates, updated_at: now, synced: 0 });

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('profiles').update(updates).eq('phone', phone);
    if (!error) await updateLocal(db, 'profiles', phone, { synced: 1 });
  }
};

export const getTailors = async (forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const local = await queryLocal(db, 'profiles', { role: 'Tailor' });
    if (local.length > 0) return { data: local, source: 'local' };
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data, error } = await supabase.from('profiles').select('*').eq('role', 'Tailor');
  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'profiles', { ...record, synced: 1 });
    }
    return { data, source: 'server' };
  }
  return { data: [], source: 'error', error };
};

export const getDashboardData = async (customerPhone) => {
  const db = await getDB();
  
  // Local logic for dashboard (orders across all tailors)
  const query = `
    SELECT o.*, p.name as tailor_name, p.image_url as tailor_image, p.address as tailor_address
    FROM orders o
    LEFT JOIN profiles p ON o.tailor_phone = p.phone
    WHERE o.customer_phone = ? AND o.deleted = 0
    ORDER BY o.created_at DESC
  `;
  const [results] = await db.executeSql(query, [customerPhone]);
  const orders = [];
  for (let i = 0; i < results.rows.length; i++) {
    const row = results.rows.item(i);
    orders.push({
      ...row,
      measurements: JSON.parse(row.measurements || '[]'),
      garment_features: JSON.parse(row.garment_features || '[]'),
      images: JSON.parse(row.images || '[]'),
      fabric_details: JSON.parse(row.fabric_details || '{}'),
      // Map to legacy keys used in CustomerDashboard.js
      Status: row.status.charAt(0).toUpperCase() + row.status.slice(1),
      AmountStatus: { 
        Unpaid: row.amount - row.paid_advance - row.discount_applied, 
        Paid: row.paid_advance 
      },
      orderAt: row.order_date,
      completeAt: row.complete_date,
      orderType: row.order_type_top
    });
  }

  return { data: orders };
};

export const rateOrder = async (orderId, rating, tailorPhone) => {
  const db = await getDB();
  const now = new Date().toISOString();

  // 1. Update order
  await updateLocal(db, 'orders', orderId, { is_rated: 1, rating: rating, synced: 0 });

  // 2. Fetch tailor profile to update stats
  const tailor = await getProfile(tailorPhone);
  if (tailor) {
    const newTotalStars = (tailor.total_stars || 0) + rating;
    const newRatingCount = (tailor.rating_count || 0) + 1;
    const newAvgRate = newTotalStars / newRatingCount;

    const tailorUpdates = {
      total_stars: newTotalStars,
      rating_count: newRatingCount,
      avg_rate: Math.min(5, Math.round(newAvgRate * 10) / 10),
      updated_at: now,
      synced: 0
    };

    await updateLocal(db, 'profiles', tailorPhone, tailorUpdates);

    // Push to server
    const net = await NetInfo.fetch();
    if (net.isConnected) {
      await supabase.from('orders').update({ is_rated: true, rating: rating }).eq('id', orderId);
      await supabase.from('profiles').update(tailorUpdates).eq('phone', tailorPhone);
      await updateLocal(db, 'orders', orderId, { synced: 1 });
      await updateLocal(db, 'profiles', tailorPhone, { synced: 1 });
    }
  }
  return { success: true };
};

// --- COST LIST ---
export const getCosts = async (tailorPhone, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const localData = await queryLocal(db, 'cost_list', { tailor_phone: tailorPhone });
    if (localData.length > 0) return { data: localData, source: 'local' };
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data, error } = await supabase.from('cost_list').select('*').eq('tailor_phone', tailorPhone);
  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'cost_list', { ...record, synced: 1 });
    }
    return { data, source: 'server' };
  }
  return { data: [], source: 'error', error };
};

export const addCost = async (data) => {
  const db = await getDB();
  const id = uuidv4();
  const record = { id, ...data, created_at: new Date().toISOString(), synced: 0 };
  await insertLocal(db, 'cost_list', record);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('cost_list').insert({ ...data, id });
    if (!error) await updateLocal(db, 'cost_list', id, { synced: 1 });
  }
  return { id, success: true };
};

export const updateCost = async (id, data) => {
  const db = await getDB();
  await updateLocal(db, 'cost_list', id, { ...data, synced: 0 });

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('cost_list').update(data).eq('id', id);
    if (!error) await updateLocal(db, 'cost_list', id, { synced: 1 });
  }
  return { success: true };
};

export const deleteCost = async (id) => {
  const db = await getDB();
  // For cost list, let's just hard delete locally if we delete on server,
  // or mark for deletion. For simplicity, let's hard delete if online.
  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('cost_list').delete().eq('id', id);
    if (!error) {
      await db.executeSql('DELETE FROM cost_list WHERE id = ?', [id]);
    }
  } else {
    // Soft delete if offline? We don't have a deleted flag in cost_list schema yet.
    // Let's assume we want to keep it simple for now.
    await db.executeSql('DELETE FROM cost_list WHERE id = ?', [id]);
  }
  return { success: true };
};

// --- TEMPLATES ---
export const getTemplates = async (tailorPhone, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const localData = await queryLocal(db, 'templates', { tailor_phone: tailorPhone });
    if (localData.length > 0) {
      return {
        data: localData.map(d => ({
          ...d,
          measurements: JSON.parse(d.measurements || '[]'),
          garment_features: JSON.parse(d.garment_features || '[]')
        })),
        source: 'local'
      };
    }
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data, error } = await supabase.from('templates').select('*').eq('tailor_phone', tailorPhone);
  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'templates', {
        ...record,
        measurements: JSON.stringify(record.measurements),
        garment_features: JSON.stringify(record.garment_features),
        synced: 1
      });
    }
    return { data, source: 'server' };
  }
  return { data: [], source: 'error', error };
};

export const saveTemplate = async (data) => {
  const db = await getDB();
  const id = uuidv4();
  const now = new Date().toISOString();

  const record = { 
    id, 
    ...data, 
    measurements: JSON.stringify(data.measurements),
    garment_features: JSON.stringify(data.garment_features),
    created_at: now, 
    updated_at: now, 
    synced: 0 
  };
  await insertLocal(db, 'templates', record);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('templates').insert({
      id,
      tailor_phone: data.tailor_phone,
      design_type: data.design_type,
      measurements: data.measurements,
      garment_features: data.garment_features
    });
    if (!error) await updateLocal(db, 'templates', id, { synced: 1 });
  }
  return { id, success: true };
};

export const deleteTemplate = async (id) => {
  const db = await getDB();
  await db.executeSql('DELETE FROM templates WHERE id = ?', [id]);
  
  const net = await NetInfo.fetch();
  if (net.isConnected) {
    await supabase.from('templates').delete().eq('id', id);
  }
  return { success: true };
};

// --- FABRICS ---
export const getFabrics = async (tailorPhone, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const localData = await queryLocal(db, 'fabrics', { tailor_phone: tailorPhone });
    if (localData.length > 0) {
      return {
        data: localData.map(f => ({
          ...f,
          images: JSON.parse(f.images || '[]'),
          pricePerMeter: f.price_per_meter, // Mapping to match legacy frontend keys
        })),
        source: 'local'
      };
    }
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data, error } = await supabase.from('fabrics').select('*').eq('tailor_phone', tailorPhone);
  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'fabrics', {
        ...record,
        images: JSON.stringify(record.images),
        synced: 1
      });
    }
    return { 
      data: data.map(f => ({ ...f, pricePerMeter: f.price_per_meter })),
      source: 'server' 
    };
  }
  return { data: [], source: 'error', error };
};

export const saveFabric = async (data) => {
  const db = await getDB();
  const id = uuidv4();
  const now = new Date().toISOString();

  // Map legacy frontend keys to DB schema
  const dbRecord = {
    id,
    tailor_phone: data.tailor_phone,
    brand: data.brand || '',
    type: data.type || '',
    color: data.color || '',
    price_per_meter: data.pricePerMeter || 0,
    quantity: data.quantity || 0,
    images: JSON.stringify(data.images || []),
    imported: data.imported ? 1 : 0,
    created_at: now,
    updated_at: now,
    synced: 0
  };

  await insertLocal(db, 'fabrics', dbRecord);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('fabrics').insert({
      id,
      tailor_phone: data.tailor_phone,
      brand: data.brand,
      type: data.type,
      color: data.color,
      price_per_meter: data.pricePerMeter,
      quantity: data.quantity,
      images: data.images,
      imported: data.imported,
    });
    if (!error) await updateLocal(db, 'fabrics', id, { synced: 1 });
  }
  return { id, success: true };
};

export const updateFabric = async (id, data) => {
  const db = await getDB();
  const now = new Date().toISOString();

  const updateData = {
    ...data,
    price_per_meter: data.pricePerMeter,
    images: JSON.stringify(data.images || []),
    imported: data.imported ? 1 : 0,
    updated_at: now,
    synced: 0
  };
  delete updateData.pricePerMeter;

  await updateLocal(db, 'fabrics', id, updateData);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('fabrics').update({
      brand: data.brand,
      type: data.type,
      color: data.color,
      price_per_meter: data.pricePerMeter,
      quantity: data.quantity,
      images: data.images,
      imported: data.imported,
    }).eq('id', id);
    if (!error) await updateLocal(db, 'fabrics', id, { synced: 1 });
  }
  return { success: true };
};

export const deleteFabric = async (id) => {
  const db = await getDB();
  await db.executeSql('DELETE FROM fabrics WHERE id = ?', [id]);
  
  const net = await NetInfo.fetch();
  if (net.isConnected) {
    await supabase.from('fabrics').delete().eq('id', id);
  }
  return { success: true };
};

// --- REPORTS ---
export const getReports = async (userPhone, forceServer = false) => {
  const db = await getDB();
  if (!forceServer) {
    const localData = await queryLocal(db, 'reports', { user_phone: userPhone });
    if (localData.length > 0) return { data: localData, source: 'local' };
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { data: [], source: 'offline' };

  const { data, error } = await supabase.from('reports').select('*').eq('user_phone', userPhone);
  if (data && !error) {
    for (const record of data) {
      await upsertLocal(db, 'reports', { ...record, synced: 1 });
    }
    return { data, source: 'server' };
  }
  return { data: [], source: 'error', error };
};

export const createReport = async (data) => {
  const db = await getDB();
  const id = uuidv4();
  const now = new Date().toISOString();

  const record = { 
    id, 
    ...data, 
    created_at: now, 
    updated_at: now, 
    synced: 0 
  };
  await insertLocal(db, 'reports', record);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('reports').insert({
      id,
      user_phone: data.user_phone,
      description: data.description,
      status: data.status || 'pending',
      device: data.device || ''
    });
    if (!error) await updateLocal(db, 'reports', id, { synced: 1 });
  }
  return { id, success: true };
};

export const updateReport = async (id, data) => {
  const db = await getDB();
  const now = new Date().toISOString();
  const updateData = { ...data, updated_at: now, synced: 0 };

  await updateLocal(db, 'reports', id, updateData);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    const { error } = await supabase.from('reports').update(data).eq('id', id);
    if (!error) await updateLocal(db, 'reports', id, { synced: 1 });
  }
  return { success: true };
};

export const deleteReport = async (id) => {
  const db = await getDB();
  await db.executeSql('DELETE FROM reports WHERE id = ?', [id]);
  
  const net = await NetInfo.fetch();
  if (net.isConnected) {
    await supabase.from('reports').delete().eq('id', id);
  }
  return { success: true };
};
export const getTailorRelationship = async (customerPhone, tailorPhone) => {
  const db = await getDB();
  const local = await queryLocal(db, 'customers', { customer_phone: customerPhone, tailor_phone: tailorPhone });
  if (local.length > 0) return local[0];

  const { data } = await supabase.from('customers').select('*').eq('customer_phone', customerPhone).eq('tailor_phone', tailorPhone).single();
  if (data) {
    await upsertLocal(db, 'customers', { ...data, synced: 1 });
    return data;
  }
  return null;
};

export const placeOrder = async (orderData) => {
  const db = await getDB();
  const id = uuidv4();
  const now = new Date().toISOString();

  // 1. Prepare Order Record
  const record = {
    id,
    tailor_phone: orderData.tailor_phone,
    customer_phone: orderData.customer_phone,
    customer_name: orderData.customer_name,
    customer_image: orderData.customer_image || '',
    customer_address: orderData.customer_address || '',
    cloth_type: orderData.clothType || '',
    cloth_color: orderData.clothColor || '',
    design_type: orderData.designType || '',
    measurements: JSON.stringify(orderData.measurements || []),
    garment_features: JSON.stringify(orderData.garmentFeatures || []),
    status: 'pending',
    order_type_top: orderData.orderTypeTop || 'Normal',
    order_type_bottom: orderData.orderTypeBottom || '',
    amount: parseFloat(orderData.amount) || 0,
    paid_advance: parseFloat(orderData.paid_advance) || 0,
    amount_status: 'Unpaid',
    order_date: orderData.orderDate || now,
    additional_instructions: orderData.additionalInstructions || '',
    fabric_id: orderData.fabricId || null,
    images: JSON.stringify(orderData.fabricImage ? [orderData.fabricImage] : []),
    created_at: now,
    updated_at: now,
    synced: 0
  };

  await insertLocal(db, 'orders', record);

  // 2. Prepare Notification Record
  const notifId = uuidv4();
  const notification = {
    id: notifId,
    user_phone: orderData.tailor_phone,
    title: 'New Order 👔',
    body: `You have received a new order from ${orderData.customer_name}`,
    type: 'order',
    data: JSON.stringify({ orderId: id, customerPhone: orderData.customer_phone }),
    read: 0,
    created_at: now,
    synced: 0
  };
  await insertLocal(db, 'notifications', notification);

  const net = await NetInfo.fetch();
  if (net.isConnected) {
    // Sync Order
    const { error: orderError } = await supabase.from('orders').insert({ ...record, synced: undefined });
    if (!orderError) await updateLocal(db, 'orders', id, { synced: 1 });

    // Sync Notification
    const { error: notifError } = await supabase.from('notifications').insert({ ...notification, synced: undefined });
    if (!notifError) await updateLocal(db, 'notifications', notifId, { synced: 1 });
  }

  return { id, success: true };
};
