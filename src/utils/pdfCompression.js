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
 * Keeping original dimensions is critical: the PDF page content stream references
 * images via a transformation matrix tied to the original Width/Height.
 * If we shrink the image pixels but the page still draws it at the old size,
 * renderers (especially server-side ones used for cloud storage thumbnails)
 * will stretch, tile, or corrupt the preview.
 */
const reencodeJpegBlob = (blob, quality) => {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(url);
      // Keep original dimensions – only reduce JPEG quality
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
      // Only adjust JPEG quality – NO dimension scaling
      const quality = level === 'extreme' ? 0.3 : 0.6;

      const enumerateObjects = pdfDoc.context.enumerateIndirectObjects();
      
      for (const [ref, pdfObject] of enumerateObjects) {
        if (pdfObject instanceof PDFRawStream) {
          const dict = pdfObject.dict;
          const subtype = dict.lookup(PDFName.of('Subtype'));
          
          if (subtype === PDFName.of('Image')) {
            const filter = dict.lookup(PDFName.of('Filter'));
            let isJpeg = false;
            let isFlate = false;
            
            const checkFilter = (f) => {
              if (f === PDFName.of('DCTDecode')) isJpeg = true;
              if (f === PDFName.of('FlateDecode')) isFlate = true;
            };

            if (filter instanceof PDFName) {
              checkFilter(filter);
            } else if (filter && filter.constructor.name === 'PDFArray') {
              for (let i = 0; i < filter.size(); i++) {
                checkFilter(filter.lookup(i));
              }
            }

            if (isJpeg || isFlate) {
              try {
                let compressedBlob;

                if (isJpeg) {
                  // Re-encode JPEG at lower quality, same dimensions
                  const bytes = pdfObject.contents;
                  const blob = new Blob([bytes], { type: 'image/jpeg' });
                  compressedBlob = await reencodeJpegBlob(blob, quality);
                } else if (isFlate) {
                  // Decode FlateDecode to raw pixels, then encode as JPEG
                  // at original dimensions (no scaling!)
                  const colorSpaceObj = dict.lookup(PDFName.of('ColorSpace'));
                  let colorSpace = colorSpaceObj;
                  if (colorSpaceObj && colorSpaceObj.constructor.name === 'PDFArray') {
                    colorSpace = colorSpaceObj.lookup(0);
                  }
                  
                  const bpcObj = dict.lookup(PDFName.of('BitsPerComponent'));
                  const bpc = bpcObj ? bpcObj.value : undefined;
                  
                  if (bpc === 8 && (colorSpace === PDFName.of('DeviceRGB') || colorSpace === PDFName.of('DeviceGray'))) {
                    const width = dict.lookup(PDFName.of('Width')).value;
                    const height = dict.lookup(PDFName.of('Height')).value;
                    
                    const decodedStream = decodePDFRawStream(pdfObject);
                    const rawBytes = decodedStream.getBytes();
                    
                    const rgba = new Uint8ClampedArray(width * height * 4);
                    const isRGB = colorSpace === PDFName.of('DeviceRGB');
                    
                    if (isRGB) {
                      for (let i = 0, j = 0; i < rawBytes.length; i += 3, j += 4) {
                        rgba[j] = rawBytes[i];
                        rgba[j+1] = rawBytes[i+1];
                        rgba[j+2] = rawBytes[i+2];
                        rgba[j+3] = 255;
                      }
                    } else {
                      // Gray
                      for (let i = 0, j = 0; i < rawBytes.length; i += 1, j += 4) {
                        const v = rawBytes[i];
                        rgba[j] = v;
                        rgba[j+1] = v;
                        rgba[j+2] = v;
                        rgba[j+3] = 255;
                      }
                    }
                    
                    // Render at original dimensions – critical for PDF compatibility
                    const imageData = new ImageData(rgba, width, height);
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    canvas.getContext('2d').putImageData(imageData, 0, 0);
                    
                    compressedBlob = await canvasToBlob(canvas, quality);
                  }
                }

                if (compressedBlob) {
                  const compressedBytes = new Uint8Array(await compressedBlob.arrayBuffer());
                  
                  // Only replace if it actually saves space
                  if (compressedBytes.length < pdfObject.contents.length) {
                    pdfObject.contents = compressedBytes;
                    pdfObject.dict.set(PDFName.of('Length'), pdfDoc.context.obj(compressedBytes.length));
                    
                    // If it was FlateDecode, update filter to DCTDecode (JPEG)
                    if (isFlate) {
                      pdfObject.dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
                      pdfObject.dict.delete(PDFName.of('DecodeParms'));
                      pdfObject.dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
                    }
                    
                    // Width and Height remain unchanged – no update needed
                    // This ensures the page content stream's transformation matrix
                    // stays consistent with the image dimensions
                  }
                }
              } catch (e) {
                console.warn('Failed to compress an image stream in PDF', e);
              }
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

