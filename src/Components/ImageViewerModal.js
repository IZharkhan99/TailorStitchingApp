import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Image,
  TouchableOpacity,
  StyleSheet,
  Text,
  FlatList,
  Dimensions,
} from 'react-native';

const { width, height } = Dimensions.get('window');

/**
 * ImageViewerModal
 *
 * Supports a single image (legacy) or an array of images with swipe navigation.
 *
 * Props:
 *  visible    {boolean}         - whether the modal is shown
 *  imageUri   {string}          - single image URI (legacy, kept for compatibility)
 *  images     {string[]}        - array of image URIs (multi-image mode)
 *  initialIndex {number}        - which image to open first (default 0)
 *  onClose    {function}        - called when the user closes the modal
 */
export default function ImageViewerModal({
  visible,
  imageUri,
  images,
  initialIndex = 0,
  onClose,
}) {
  // Normalise: accept either a single imageUri or an images array
  const imageList = images && images.length > 0 ? images : (imageUri ? [imageUri] : []);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  useEffect(() => {
    if (visible) setCurrentIndex(initialIndex);
  }, [visible, initialIndex]);

  if (!imageList.length) return null;

  const isMulti = imageList.length > 1;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.container}>

        {/* Close button */}
        <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={styles.closeBtnText}>✕</Text>
        </TouchableOpacity>

        {/* Image counter */}
        {isMulti && (
          <View style={styles.counter}>
            <Text style={styles.counterText}>{currentIndex + 1} / {imageList.length}</Text>
          </View>
        )}

        {/* Swipeable image list */}
        <FlatList
          data={imageList}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={initialIndex}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onMomentumScrollEnd={e => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / width);
            setCurrentIndex(idx);
          }}
          keyExtractor={(_, idx) => String(idx)}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={1}
              onPress={onClose}
              style={styles.slide}
            >
              <Image
                source={{ uri: item }}
                style={styles.image}
                resizeMode="contain"
              />
            </TouchableOpacity>
          )}
        />

        {/* Dot indicators */}
        {isMulti && (
          <View style={styles.dots}>
            {imageList.map((_, idx) => (
              <View
                key={idx}
                style={[styles.dot, idx === currentIndex && styles.dotActive]}
              />
            ))}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.96)',
    justifyContent: 'center',
  },
  slide: {
    width,
    height,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '80%',
  },
  closeBtn: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    backgroundColor: 'rgba(255,255,255,0.15)',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  counter: {
    position: 'absolute',
    top: 55,
    left: 0,
    right: 0,
    zIndex: 10,
    alignItems: 'center',
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    opacity: 0.8,
  },
  dots: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  dotActive: {
    backgroundColor: '#FFFFFF',
    width: 20,
  },
});
