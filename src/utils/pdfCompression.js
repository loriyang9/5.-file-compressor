import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';

const canvasToBlob = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob(
    (newBlob) => {
      if (newBlob) resolve(newBlob);
      else reject(new Error('Canvas to Blob failed'));
    },
    'image/jpeg',
    quality
  );
});

/**
 * Re-encode a JPEG blob at a lower quality, preserving original dimensions.
 * Canvas always outputs RGB, so the caller MUST update the PDF dictionary's
 * ColorSpace to DeviceRGB and BitsPerComponent to 8 after using this.
 */
const reencodeJpegBlob = (blob, quality) => {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      try {
        const result = await canvasToBlob(canvas, quality);
        resolve(result);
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
 * Check if a Uint8Array starts with the JPEG SOI marker (0xFF 0xD8).
 */
const isValidJpeg = (bytes) => {
  return bytes.length > 2 && bytes[0] === 0xFF && bytes[1] === 0xD8;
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

      const enumerateObjects = pdfDoc.context.enumerateIndirectObjects();
      
      for (const [ref, pdfObject] of enumerateObjects) {
        if (pdfObject instanceof PDFRawStream) {
          const dict = pdfObject.dict;
          const subtype = dict.lookup(PDFName.of('Subtype'));
          
          if (subtype === PDFName.of('Image')) {
            const filter = dict.lookup(PDFName.of('Filter'));
            
            // Only handle SINGLE filter images.
            // Filter chains (PDFArray with multiple entries) can corrupt data
            // if we only account for one filter.
            if (!(filter instanceof PDFName)) continue;

            const isDCT = filter === PDFName.of('DCTDecode');
            const isFlate = filter === PDFName.of('FlateDecode');

            if (!isDCT && !isFlate) continue;

            // Read original dimensions – we will preserve these exactly
            const widthObj = dict.lookup(PDFName.of('Width'));
            const heightObj = dict.lookup(PDFName.of('Height'));
            if (!widthObj || !heightObj) continue;
            const origWidth = widthObj.value ? widthObj.value : widthObj;
            const origHeight = heightObj.value ? heightObj.value : heightObj;

            try {
              let compressedBlob;

              if (isDCT) {
                // --- JPEG image ---
                const bytes = pdfObject.contents;
                
                // Validate it's actually JPEG data
                if (!isValidJpeg(bytes)) {
                  console.warn('Image marked as DCTDecode but does not start with JPEG SOI marker, skipping');
                  continue;
                }

                // Check ColorSpace – skip CMYK (canvas can't handle it properly)
                const csObj = dict.lookup(PDFName.of('ColorSpace'));
                let csName = csObj;
                if (csObj && csObj.constructor.name === 'PDFArray') {
                  csName = csObj.lookup(0);
                }
                if (csName === PDFName.of('DeviceCMYK')) {
                  console.warn('Skipping CMYK JPEG image – canvas cannot re-encode CMYK');
                  continue;
                }

                const blob = new Blob([bytes], { type: 'image/jpeg' });
                compressedBlob = await reencodeJpegBlob(blob, quality);

              } else if (isFlate) {
                // --- FlateDecode (PNG-like) image ---
                const colorSpaceObj = dict.lookup(PDFName.of('ColorSpace'));
                let colorSpace = colorSpaceObj;
                if (colorSpaceObj && colorSpaceObj.constructor.name === 'PDFArray') {
                  colorSpace = colorSpaceObj.lookup(0);
                }
                
                const bpcObj = dict.lookup(PDFName.of('BitsPerComponent'));
                const bpc = bpcObj ? bpcObj.value : undefined;
                
                // Only handle 8-bit RGB or Grayscale
                if (bpc !== 8) continue;
                if (colorSpace !== PDFName.of('DeviceRGB') && colorSpace !== PDFName.of('DeviceGray')) continue;

                const width = typeof origWidth === 'number' ? origWidth : origWidth;
                const height = typeof origHeight === 'number' ? origHeight : origHeight;
                
                const decodedStream = decodePDFRawStream(pdfObject);
                const rawBytes = decodedStream.getBytes();
                
                // Validate byte count matches expected dimensions
                const isRGB = colorSpace === PDFName.of('DeviceRGB');
                const expectedBytes = width * height * (isRGB ? 3 : 1);
                if (rawBytes.length < expectedBytes) {
                  console.warn(`FlateDecode image data too short (${rawBytes.length} < ${expectedBytes}), skipping`);
                  continue;
                }

                const rgba = new Uint8ClampedArray(width * height * 4);
                
                if (isRGB) {
                  for (let i = 0, j = 0; i < width * height * 3; i += 3, j += 4) {
                    rgba[j] = rawBytes[i];
                    rgba[j+1] = rawBytes[i+1];
                    rgba[j+2] = rawBytes[i+2];
                    rgba[j+3] = 255;
                  }
                } else {
                  for (let i = 0, j = 0; i < width * height; i += 1, j += 4) {
                    const v = rawBytes[i];
                    rgba[j] = v;
                    rgba[j+1] = v;
                    rgba[j+2] = v;
                    rgba[j+3] = 255;
                  }
                }
                
                const imageData = new ImageData(rgba, width, height);
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').putImageData(imageData, 0, 0);
                
                compressedBlob = await canvasToBlob(canvas, quality);
              }

              if (compressedBlob) {
                const compressedBytes = new Uint8Array(await compressedBlob.arrayBuffer());
                
                // Only replace if it actually saves space
                if (compressedBytes.length < pdfObject.contents.length) {
                  // Replace stream contents
                  pdfObject.contents = compressedBytes;
                  pdfObject.dict.set(PDFName.of('Length'), pdfDoc.context.obj(compressedBytes.length));
                  
                  // CRITICAL: Canvas always outputs RGB JPEG.
                  // We MUST update ALL relevant dictionary entries to match:
                  pdfObject.dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
                  pdfObject.dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
                  pdfObject.dict.set(PDFName.of('BitsPerComponent'), pdfDoc.context.obj(8));
                  pdfObject.dict.delete(PDFName.of('DecodeParms'));
                  // Remove SMask/Mask if present – JPEG doesn't support transparency
                  // and stale masks with wrong dimensions will corrupt rendering
                  pdfObject.dict.delete(PDFName.of('SMask'));
                  
                  // Width and Height remain unchanged – they match the canvas output
                  // since we render at original dimensions
                }
              }
            } catch (e) {
              console.warn('Failed to compress an image stream in PDF, skipping', e);
            }
          }
        }
      }
    }

    // Save without object streams for maximum compatibility with
    // cloud storage thumbnail renderers and older PDF viewers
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

