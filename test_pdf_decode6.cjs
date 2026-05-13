const { decodePDFRawStream, PDFName, PDFDict } = require('pdf-lib');
try {
  decodePDFRawStream({ dict: { lookup: () => PDFName.of('DCTDecode') }, contents: new Uint8Array([1, 2, 3]) });
  console.log('Success');
} catch (e) {
  console.log('Error:', e.message);
}
