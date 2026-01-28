import ONE_SIGNAL_CONFIG from '../../OneSignalBackend/oneSignalConfig';

const SendPushNotification = async (phone, title, message, extraData = null) => {
  console.log("send notificatonssssss", phone, title, message, extraData);

  if (!ONE_SIGNAL_CONFIG || !ONE_SIGNAL_CONFIG.restApiKey) {
    console.error("❌ OneSignal Config Missing:", ONE_SIGNAL_CONFIG);
    return { success: false, error: 'Configuration missing' };
  }

  const appId = ONE_SIGNAL_CONFIG.appId.trim();
  const restApiKey = ONE_SIGNAL_CONFIG.restApiKey.trim();

  if (!phone) {
    console.warn('❌ No phone number provided for push notification.');
    return { success: false, error: 'Phone number missing' };
  }

  try {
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

    if (extraData) {
      payload.data = extraData;
    }

    const headers = new Headers();
    headers.append('Content-Type', 'application/json');
    headers.append('Authorization', `Key ${restApiKey}`);

    console.log(`DEBUG: Sending to App ID: ${appId}`);
    console.log(`DEBUG: Auth Header Prefix: Key`);

    const response = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: headers,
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
