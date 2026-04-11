/**
 * Feature Gate Service
 * Handles logic for subscription tiers and feature availability.
 */

export const PLANS = {
  FREE: 'Free',
  PRO: 'Pro',
};

export const LIMITS = {
  FREE_CUSTOMERS: 10,
};

/**
 * Check if the user is on the Pro plan
 * @param {Object} profile User profile object 
 */
export const isPro = (profile) => {
  if (!profile) return false;
  return profile.plan === PLANS.PRO;
};

/**
 * Check if the user can add another customer
 * @param {Object} profile User profile 
 * @param {Number} currentCount Current number of customers 
 */
export const canAddCustomer = (profile, currentCount) => {
  if (isPro(profile)) return true;
  return currentCount < LIMITS.FREE_CUSTOMERS;
};

/**
 * Check if chat feature is enabled for the user
 * @param {Object} profile 
 */
export const canUseChat = (profile) => {
  return isPro(profile);
};

/**
 * Checks if the subscription is still valid or expired
 * @param {Object} profile 
 */
export const isSubscriptionValid = (profile) => {
  if (!profile) return true; // Default to valid to avoid blocking on load
  if (profile.subscription_status === 'expired') return false;
  return true;
};
