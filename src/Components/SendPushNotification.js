const SendPushNotification = async (phone, title, message, extraData = null) => {
  console.log("send notificatonssssss",phone, title, message, extraData);
  const appId = 'ca3441c2-9869-44af-a38f-85584e722199'; // ✅ OneSignal App ID
  const restApiKey =
    'os_v2_app_zi2edquynfck7i4pqvme44rbteu2deyg6kgexsftuwztlabjngk4f736b3g75wz4ho3qh25pddi3bprs66tgrpfvni6tcvd5j76gwuq'; // ✅ REST API Key

  if (!phone) {
    console.warn('❌ No phone number provided for push notification.');
    return { success: false, error: 'Phone number missing' };
  }

  try {
    // ✅ Build notification payload dynamically
    // const payload = {
    //   app_id: appId,
    //   include_aliases: { external_id: [phone] },
    //   target_channel: 'push',
    //   headings: { en: title },
    //   contents: { en: message },
    // };
    const payload = {
  app_id: appId,
  include_aliases: { external_id: [phone] },
  target_channel: 'push',
  headings: { en: title },
  contents: { en: message },
  android_sound: "default",
  ios_sound: "default",
  android_visibility: 1,
  priority: 10,
};


    // ✅ Add extraData only if provided
    if (extraData) {
      payload.data = extraData;
    }

    const response = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${restApiKey}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    console.log('📤 OneSignal Push Response:', data);

    if (data.errors) {
      console.warn('⚠️ Push notification failed:', data.errors);
      return { success: false, error: data.errors };
    }

    console.log('✅ Push notification sent successfully!');
    return { success: true, id: data.id };
  } catch (error) {
    console.error('❌ Push notification error:', error);
    return { success: false, error: error.message };
  }
};

export default SendPushNotification;
