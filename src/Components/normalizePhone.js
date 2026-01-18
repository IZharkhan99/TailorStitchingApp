export default function normalizePhone(phone) {
  const digitsOnly = phone.replace(/\D/g, '');

  if (digitsOnly.startsWith('0')) {
    return '+92' + digitsOnly.slice(1);
  }

  if (digitsOnly.startsWith('92')) {
    return '+' + digitsOnly;
  }

  if (phone.startsWith('+92')) {
    return phone;
  }

  return phone; // fallback
}
