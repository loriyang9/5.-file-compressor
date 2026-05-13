import imageCompression from 'browser-image-compression';

const compressionOptions = {
  light: {
    maxSizeMB: 5,
    maxWidthOrHeight: 4096,
    useWebWorker: true,
    initialQuality: 0.9,
  },
  medium: {
    maxSizeMB: 1,
    maxWidthOrHeight: 1920,
    useWebWorker: true,
    initialQuality: 0.7,
  },
  extreme: {
    maxSizeMB: 0.2,
    maxWidthOrHeight: 800,
    useWebWorker: true,
    initialQuality: 0.5,
  },
};

export const compressImage = async (file, level) => {
  const options = compressionOptions[level] || compressionOptions.medium;
  try {
    const compressedFile = await imageCompression(file, options);
    return compressedFile;
  } catch (error) {
    console.error('Error compressing image:', error);
    throw error;
  }
};
