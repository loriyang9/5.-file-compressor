const { PDFDocument } = require('pdf-lib');
async function run() {
  const doc = await PDFDocument.create();
  console.log('delete method:', typeof doc.context.delete);
}
run();
