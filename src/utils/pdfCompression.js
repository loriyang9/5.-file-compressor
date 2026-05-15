import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, JpegEmbedder } from 'pdf-lib';

/**
 * Convert a canvas to a JPEG Blob at the specified quality.
 */
const canvasToBlob = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob(
    (blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas to Blob failed'));
    },
    'image/jpeg',
    quality
  );
});

/**
 * Convert an image Blob to a JPEG Uint8Array via canvas re-encoding.
 * Canvas always outputs RGB, preserving the original pixel dimensions.
 */
const imageToJpegBytes = (blob, quality) => {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      try {
        const jpegBlob = await canvasToBlob(canvas, quality);
        const arrayBuf = await jpegBlob.arrayBuffer();
        resolve(new Uint8Array(arrayBuf));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
};

/**
 * Convert raw pixel data (from a FlateDecode image) to JPEG bytes via canvas.
 */
const pixelsToJpegBytes = async (rawBytes, width, height, isRGB, quality) => {
  const rgba = new Uint8ClampedArray(width * height * 4);

  if (isRGB) {
    for (let i = 0, j = 0; i < width * height * 3; i += 3, j += 4) {
      rgba[j] = rawBytes[i];
      rgba[j + 1] = rawBytes[i + 1];
      rgba[j + 2] = rawBytes[i + 2];
      rgba[j + 3] = 255;
    }
  } else {
    // Grayscale
    for (let i = 0, j = 0; i < width * height; i++, j += 4) {
      const v = rawBytes[i];
      rgba[j] = v;
      rgba[j + 1] = v;
      rgba[j + 2] = v;
      rgba[j + 3] = 255;
    }
  }

  const imageData = new ImageData(rgba, width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(imageData, 0, 0);

  const jpegBlob = await canvasToBlob(canvas, quality);
  const arrayBuf = await jpegBlob.arrayBuffer();
  return new Uint8Array(arrayBuf);
};

export const compressPdf = async (file, level) => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(arrayBuffer);

    // Remove metadata
    pdfDoc.setTitle('');
    pdfDoc.setAuthor('');
    pdfDoc.setSubject('');
    pdfDoc.setKeywords([]);
    pdfDoc.setProducer('');
    pdfDoc.setCreator('');

    if (level === 'medium' || level === 'extreme') {
      const quality = level === 'extreme' ? 0.3 : 0.6;

      // Phase 1: Collect all image replacements
      const replacements = []; // { ref, jpegBytes }

      const allObjects = pdfDoc.context.enumerateIndirectObjects();

      // Pre-scan: collect refs that are used as SMask by other images.
      // These mask images must not be touched — replacing them would
      // break the transparency of the parent image.
      const smaskRefs = new Set();
      for (const [, obj] of allObjects) {
        if (!(obj instanceof PDFRawStream)) continue;
        const d = obj.dict;
        const st = d.lookup(PDFName.of('Subtype'));
        if (st !== PDFName.of('Image')) continue;
        const sm = d.lookup(PDFName.of('SMask'));
        if (sm) smaskRefs.add(sm.toString());
      }

      for (const [ref, pdfObject] of allObjects) {
        if (!(pdfObject instanceof PDFRawStream)) continue;

        const dict = pdfObject.dict;
        const subtype = dict.lookup(PDFName.of('Subtype'));
        if (subtype !== PDFName.of('Image')) continue;

        // Skip images that ARE masks (ImageMask = true)
        const imageMask = dict.lookup(PDFName.of('ImageMask'));
        if (imageMask && imageMask.value === true) continue;

        // Skip images that are USED AS SMask by another image
        if (smaskRefs.has(ref.toString())) continue;

        // Skip images that HAVE a soft mask (SMask) — these rely on
        // transparency.  Converting to JPEG drops the alpha channel,
        // causing hidden layers (e.g. decorative lines) to bleed through.
        const smask = dict.lookup(PDFName.of('SMask'));
        if (smask) continue;

        // Skip images that HAVE a hard mask (Mask array or ref)
        const mask = dict.lookup(PDFName.of('Mask'));
        if (mask) continue;

        const filter = dict.lookup(PDFName.of('Filter'));
        // Only handle single-filter images (skip filter chains)
        if (!(filter instanceof PDFName)) continue;

        const isDCT = filter === PDFName.of('DCTDecode');
        const isFlate = filter === PDFName.of('FlateDecode');
        if (!isDCT && !isFlate) continue;

        try {
          let jpegBytes;

          if (isDCT) {
            const bytes = pdfObject.contents;

            // Validate JPEG SOI marker
            if (bytes.length < 2 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) continue;

            // Skip CMYK
            const csObj = dict.lookup(PDFName.of('ColorSpace'));
            let csName = csObj;
            if (csObj && csObj.constructor.name === 'PDFArray') {
              csName = csObj.lookup(0);
            }
            if (csName === PDFName.of('DeviceCMYK')) continue;

            const blob = new Blob([bytes], { type: 'image/jpeg' });
            jpegBytes = await imageToJpegBytes(blob, quality);

          } else if (isFlate) {
            const colorSpaceObj = dict.lookup(PDFName.of('ColorSpace'));
            let colorSpace = colorSpaceObj;
            if (colorSpaceObj && colorSpaceObj.constructor.name === 'PDFArray') {
              colorSpace = colorSpaceObj.lookup(0);
            }

            const bpcObj = dict.lookup(PDFName.of('BitsPerComponent'));
            const bpc = bpcObj ? bpcObj.value : undefined;

            if (bpc !== 8) continue;
            if (colorSpace !== PDFName.of('DeviceRGB') && colorSpace !== PDFName.of('DeviceGray')) continue;

            const widthObj = dict.lookup(PDFName.of('Width'));
            const heightObj = dict.lookup(PDFName.of('Height'));
            if (!widthObj || !heightObj) continue;
            const width = widthObj.value || widthObj;
            const height = heightObj.value || heightObj;

            const isRGB = colorSpace === PDFName.of('DeviceRGB');
            const expectedLen = width * height * (isRGB ? 3 : 1);

            const decodedStream = decodePDFRawStream(pdfObject);
            const rawBytes = decodedStream.getBytes();

            if (rawBytes.length < expectedLen) continue;

            jpegBytes = await pixelsToJpegBytes(rawBytes, width, height, isRGB, quality);
          }

          if (jpegBytes && jpegBytes.length < pdfObject.contents.length) {
            replacements.push({ ref, jpegBytes });
          }
        } catch (e) {
          console.warn('Failed to process image, skipping:', e);
        }
      }

      // Phase 2: Apply replacements using JpegEmbedder.
      // JpegEmbedder.embedIntoContext(context, ref) will:
      //   1. Create a properly structured XObject stream with correct
      //      Width, Height, ColorSpace, BitsPerComponent, Filter
      //   2. Call context.assign(ref, stream) to place it at our ref
      // This replaces the old image object at the same ref, so all
      // page content streams automatically use the new image.
      for (const { ref, jpegBytes } of replacements) {
        try {
          const embedder = await JpegEmbedder.for(jpegBytes);
          await embedder.embedIntoContext(pdfDoc.context, ref);
        } catch (e) {
          console.warn('Failed to embed replacement image:', e);
        }
      }
    }

    // Save with standard settings for maximum compatibility
    const pdfBytes = await pdfDoc.save();

    const compressedBlob = new Blob([pdfBytes], { type: 'application/pdf' });
    const compressedFile = new File([compressedBlob], file.name, {
      type: 'application/pdf',
      lastModified: Date.now(),
    });

    return compressedFile;
  } catch (error) {
    console.error('Error compressing PDF:', error);
    throw error;
  }
};
