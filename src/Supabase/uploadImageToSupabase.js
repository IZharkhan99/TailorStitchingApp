import { launchImageLibrary } from "react-native-image-picker";
import { supabase } from "./supabaseClient";

const uploadImageToSupabase = async (userId, role) => {
  try {
    // 1. Pick Image
    const result = await launchImageLibrary({
      mediaType: "photo",
      includeBase64: false,
    });

    if (result.didCancel || !result.assets?.length) return null;

    const asset = result.assets[0];

    // 2. Read image file
    const response = await fetch(asset.uri);
    const arrayBuffer = await response.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);

    // 3. Always use fixed file path
    const filePath = `${role}/${userId}/profile.jpg`;

    // 4. Upload with UPSERT (replace if exists)
    const { error } = await supabase.storage
      .from("StitchUserImages")
      .upload(filePath, uint8Array, {
        contentType: asset.type || "image/jpeg",
        upsert: true,   // <— REPLACE FILE
      });

    if (error) {
      console.log("Upload Error:", error);
      return null;
    }

    // 5. Get Public URL
    const { data } = supabase.storage
      .from("StitchUserImages")
      .getPublicUrl(filePath);

    return {
      publicUrl: data.publicUrl,
      filePath,
    };

  } catch (err) {
    console.log("Catch Error:", err);
    return null;
  }
};

export default uploadImageToSupabase;
