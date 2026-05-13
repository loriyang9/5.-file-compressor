const { PDFDocument, PDFName, PDFRawStream } = require('pdf-lib');
const pdfLib = require('pdf-lib');
console.log(Object.keys(pdfLib).filter(k => k.toLowerCase().includes('decode')));
