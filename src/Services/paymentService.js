import Config from 'react-native-config';
import { supabase } from '../Supabase/supabaseClient';

export const SAFEPAY_CONFIG = {
  clientKey: Config.SAFEPAY_CLIENT_KEY,
  environment: Config.SAFEPAY_ENVIRONMENT || 'sandbox',
  currency: 'PKR',
};

export const SUBSCRIPTION_PLANS = {
  free: {
    id: 'free',
    price: 0,
    features: ['10_customers', 'no_chat', 'orders_inventory_templates']
  },
  pro: {
    id: 'pro',
    price: 500,
    features: ['unlimited_customers', 'chat', 'all_features']
  }
};

export const createOrderPayment = (orderId, amount) => {
  return {
    amount: amount,
    currency: SAFEPAY_CONFIG.currency,
    reference: orderId,
  };
};

export const createSubscriptionPayment = (planId) => {
  const plan = SUBSCRIPTION_PLANS[planId];
  return {
    amount: plan.price,
    currency: SAFEPAY_CONFIG.currency,
    reference: `sub_${planId}_${Date.now()}`,
  };
};

export const logTransaction = async (data) => {
  try {
    const { error } = await supabase.from('transactions').insert(data);
    if (error) throw error;
    return { success: true };
  } catch (err) {
    if (__DEV__) console.error('Error logging transaction:', err);
    return { success: false, error: err };
  }
};
