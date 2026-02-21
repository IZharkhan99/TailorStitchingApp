import { launchImageLibrary } from "react-native-image-picker";
import ImageResizer from "react-native-image-resizer";
import { supabase } from "./supabaseClient";
import { Buffer } from "buffer";
import RNFS from "react-native-fs";

/**
 * Picks and uploads image(s) to Supabase Storage.
 *
 * @param {string} userId     - The user's phone number / unique ID.
 * @param {string} role       - Storage folder name (e.g. 'Fabrices', 'Profile').
 * @param {number} maxImages  - Max images to allow picking (default 1).
 *                              Pass the number of remaining free slots for Fabrices.
 * @returns {Array<{ publicUrl: string, filePath: string }> | null}
 */
const uploadImageToSupabase = async (userId, role, maxImages = 1) => {
  try {
    const isFabrices = role === "Fabrices";

    const result = await launchImageLibrary({
      mediaType: "photo",
      selectionLimit: maxImages, // Respects remaining image slots
    });

    if (result.didCancel || !result.assets?.length) return null;

    const folderPath = `${role}/${userId}`;
    const uploadedImages = [];

    // 🔥 If NOT Fabrices → delete old images (e.g. profile photo replacement)
    if (!isFabrices) {
      const { data: existingFiles } = await supabase.storage
        .from("StitchUserImages")
        .list(folderPath);

      if (existingFiles?.length > 0) {
        const filesToDelete = existingFiles.map(
          (file) => `${folderPath}/${file.name}`
        );
        await supabase.storage
          .from("StitchUserImages")
          .remove(filesToDelete);
      }
    }

    for (let asset of result.assets) {
      if (!asset.uri) continue;

      // ✅ 1. Resize Image (max 800×800, 80% JPEG quality)
      const resizedImage = await ImageResizer.createResizedImage(
        asset.uri,
        800,
        800,
        "JPEG",
        80
      );

      // ✅ 2. Convert resized file to base64
      const base64Data = await RNFS.readFile(resizedImage.uri, "base64");
      const fileBody = Buffer.from(base64Data, "base64");

      const fileName = isFabrices
        ? `fabric-${Date.now()}-${Math.floor(Math.random() * 1000)}.jpg`
        : `profile-${Date.now()}.jpg`;

      const filePath = `${folderPath}/${fileName}`;

      // ✅ 3. Upload optimized image
      const { error } = await supabase.storage
        .from("StitchUserImages")
        .upload(filePath, fileBody, {
          contentType: "image/jpeg",
        });

      if (error) {
        console.error("Upload Error:", error.message);
        continue;
      }

      const { data } = supabase.storage
        .from("StitchUserImages")
        .getPublicUrl(filePath);

      uploadedImages.push({
        publicUrl: data.publicUrl,
        filePath,
      });
    }

    return uploadedImages.length > 0 ? uploadedImages : null;

  } catch (err) {
    console.error("Catch Error:", err);
    return null;
  }
};

export default uploadImageToSupabase;