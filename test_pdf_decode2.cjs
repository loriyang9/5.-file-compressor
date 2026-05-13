const { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } = require('pdf-lib');
async function run() {
  const doc = await PDFDocument.create();
  // We can't easily create a raw stream out of thin air that is FlateDecoded for testing,
  // but let's check what decodePDFRawStream expects and returns.
  console.log(typeof decodePDFRawStream);
}
run();
