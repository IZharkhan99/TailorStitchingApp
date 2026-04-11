import { supabase } from '../Supabase/supabaseClient';

export const checkUserExists = async (phone) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('phone, role, password')
    .eq('phone', phone)
    .single();

  // 'PGRST116' is Supabase standard for standard 0 rows returned
  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data;
};

export const registerUser = async (userData) => {
  const now = new Date();
  const endDate = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000); // 60 days trial

  const { error } = await supabase.from('profiles').insert({
    phone: userData.Phone,
    name: userData.Name,
    address: userData.Address || '',
    role: userData.Role,
    password: userData.Password, 
    location: userData.Location || { latitude: 0, longitude: 0 },
    subscription_plan: 'free',
    subscription_status: 'trial',
    trial_start_date: now.toISOString(),
    trial_end_date: endDate.toISOString(),
  });

  if (error) {
    if (error.code === '23505') { throw new Error('Phone number already registered.'); }
    throw new Error(error.message);
  }
  return true;
};

export const loginUser = async (phone, password) => {
  const user = await checkUserExists(phone);
  
  if (!user) {
    throw new Error('User not found. Please register first.');
  }
  
  if (user.password !== password) {
    throw new Error('Incorrect password. Try again.');
  }

  return user;
};

export const updatePassword = async (phone, newPassword) => {
  const { error } = await supabase
    .from('profiles')
    .update({ password: newPassword })
    .eq('phone', phone);
    
  if (error) throw new Error(error.message);
  return true;
};
