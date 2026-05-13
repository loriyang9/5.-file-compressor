const { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, PDFDict } = require('pdf-lib');
async function run() {
  const doc = await PDFDocument.create();
  // Let's create a FlateDecoded stream
  const pako = require('pako'); // pdf-lib uses pako internally, or we can just require it if we installed it?
  // Wait, I don't have pako installed directly.
  console.log(decodePDFRawStream.toString());
}
run();
