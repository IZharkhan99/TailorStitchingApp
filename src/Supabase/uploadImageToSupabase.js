import { launchImageLibrary } from "react-native-image-picker";
import { supabase } from "./supabaseClient";
import { Buffer } from "buffer"; // Node buffer polyfill

const uploadImageToSupabase = async (userId, role) => {
  try {
    // 1. Pick Image
    const result = await launchImageLibrary({
      mediaType: "photo",
      includeBase64: true, // Use base64 for Android/iOS reliability
    });

    if (result.didCancel || !result.assets?.length) return null;

    const asset = result.assets[0];
    console.log("Image Picked:", asset.uri);

    if (!asset.base64) {
      console.error("No base64 data available!");
      return null;
    }

    // 2. Convert base64 to Buffer (Supabase accepts this)
    const fileBody = Buffer.from(asset.base64, "base64");

    // 3. File path
    const filePath = `${role}/${userId}/profile.jpg`;

    // 4. Upload to Supabase with upsert
    const { error } = await supabase.storage
      .from("StitchUserImages")
      .upload(filePath, fileBody, {
        contentType: asset.type || "image/jpeg",
        upsert: true, // overwrite existing file
      });

    if (error) {
      console.error("Upload Error:", error.message);
      return null;
    }

    // 5. Get public URL
    const { data } = supabase.storage
      .from("StitchUserImages")
      .getPublicUrl(filePath);

    console.log("Upload Success! URL:", data.publicUrl);
    return {
      publicUrl: data.publicUrl,
      filePath,
    };
  } catch (err) {
    console.error("Catch Error:", err);
    return null;
  }
};

export default uploadImageToSupabase;
