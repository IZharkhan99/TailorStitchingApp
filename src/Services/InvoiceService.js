import { captureRef } from 'react-native-view-shot';
import Share from 'react-native-share';
import { Platform } from 'react-native';

/**
 * InvoiceService
 * Generates and shares invoices as images/PDFs.
 */

export const generateInvoice = async (viewRef, customerName) => {
  try {
    const uri = await captureRef(viewRef, {
      format: 'png',
      quality: 0.8,
    });

    const shareOptions = {
      title: 'Order Invoice',
      message: `Invoice for ${customerName}`,
      url: uri,
      type: 'image/png',
    };

    await Share.open(shareOptions);
    return { success: true, uri };
  } catch (error) {
    console.error('Invoice Generation Error:', error);
    return { success: false, error };
  }
};

export const shareInvoiceText = async (orderData) => {
  try {
    const message = `
*PrimeTailor Invoice*
-------------------------
Customer: ${orderData.customerName}
Order Date: ${orderData.orderAt}
Cloth: ${orderData.clothType}
Amount: Rs. ${orderData.amount}
Paid: Rs. ${orderData.paid_advance}
Remaining: Rs. ${Number(orderData.amount) - Number(orderData.paid_advance)}
-------------------------
Thank you for your business!
    `;

    await Share.open({
      message: message,
    });
  } catch (error) {
    console.error('Share Text Error:', error);
  }
};
