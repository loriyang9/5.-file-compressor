const { PDFDocument } = require('pdf-lib');
async function run() {
  const doc = await PDFDocument.create();
  const arr = doc.context.enumerateIndirectObjects();
  console.log('is array?', Array.isArray(arr));
}
run();
