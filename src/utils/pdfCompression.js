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

const compressImageBlob = (blob, quality, scale) => {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(img.width * scale));
      canvas.height = Math.max(1, Math.floor(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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
      const quality = level === 'extreme' ? 0.3 : 0.6;
      const scale = level === 'extreme' ? 0.5 : 0.8;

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
                  const bytes = pdfObject.contents;
                  const blob = new Blob([bytes], { type: 'image/jpeg' });
                  compressedBlob = await compressImageBlob(blob, quality, scale);
                } else if (isFlate) {
                  // Attempt to decode FlateDecode to raw pixels and compress
                  const colorSpaceObj = dict.lookup(PDFName.of('ColorSpace'));
                  // Some ColorSpaces are arrays like [/ICCBased, <ref>]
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
                    
                    const imageData = new ImageData(rgba, width, height);
                    const tempCanvas = document.createElement('canvas');
                    tempCanvas.width = width;
                    tempCanvas.height = height;
                    tempCanvas.getContext('2d').putImageData(imageData, 0, 0);
                    
                    const destCanvas = document.createElement('canvas');
                    destCanvas.width = Math.max(1, Math.floor(width * scale));
                    destCanvas.height = Math.max(1, Math.floor(height * scale));
                    const destCtx = destCanvas.getContext('2d');
                    destCtx.drawImage(tempCanvas, 0, 0, destCanvas.width, destCanvas.height);
                    
                    compressedBlob = await canvasToBlob(destCanvas, quality);
                  }
                }

                if (compressedBlob) {
                  const compressedBytes = new Uint8Array(await compressedBlob.arrayBuffer());
                  
                  // Only replace if it saves space OR if we converted Flate to JPEG (usually massive savings)
                  // But we strictly check the byte length to avoid bloating
                  if (compressedBytes.length < pdfObject.contents.length) {
                    pdfObject.contents = compressedBytes;
                    pdfObject.dict.set(PDFName.of('Length'), pdfDoc.context.obj(compressedBytes.length));
                    
                    // If it was FlateDecode, it's now a JPEG
                    if (isFlate) {
                      pdfObject.dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
                      pdfObject.dict.delete(PDFName.of('DecodeParms'));
                      // Note: we converted ColorSpace to DeviceRGB in the JPEG!
                      pdfObject.dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
                    }

                    // Update dimensions via embedJpg for safety
                    const newImage = await pdfDoc.embedJpg(compressedBytes);
                    const newStream = pdfDoc.context.lookup(newImage.ref);
                    
                    pdfObject.dict.set(PDFName.of('Width'), newStream.dict.get(PDFName.of('Width')));
                    pdfObject.dict.set(PDFName.of('Height'), newStream.dict.get(PDFName.of('Height')));
                    
                    pdfDoc.context.delete(newImage.ref);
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

    // Save with object streams to optimize structure
    let pdfBytes;
    try {
      pdfBytes = await pdfDoc.save({ useObjectStreams: true });
    } catch (saveError) {
      console.warn('Failed to save with object streams, trying normal save', saveError);
      pdfBytes = await pdfDoc.save();
    }
    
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
