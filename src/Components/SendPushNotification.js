import { supabase } from '../Supabase/supabaseClient';
import { v4 as uuidv4 } from 'uuid';

/**
 * Sends an in-app notification to a user by inserting a record into the Supabase 'notifications' table.
 * 
 * @param {string} receiverPhone - The unique phone number of the receiver.
 * @param {string} title - The notification title.
 * @param {string} body - The notification body.
 * @param {object} additionalData - Extra data payload.
 */
const SendPushNotification = async (receiverPhone, title, body, additionalData = {}) => {
  try {
    const { error } = await supabase.from('notifications').insert({
      id: uuidv4(),
      user_phone: receiverPhone,
      title: title,
      body: body,
      type: additionalData.type || 'general',
      data: JSON.stringify(additionalData),
      read: 0,
      created_at: new Date().toISOString()
    });

    if (error) throw error;
    console.log('In-app notification sent via Supabase');
  } catch (error) {
    console.error('Error sending in-app notification:', error);
  }
};

export default SendPushNotification;
