import React from 'react';
import { Download, CheckCircle2, ArrowRight } from 'lucide-react';

export default function ResultCard({ originalFile, compressedFile, onReset }) {
  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const originalSize = originalFile.size;
  const compressedSize = compressedFile.size;
  const savedSize = originalSize - compressedSize;
  const savedPercentage = originalSize > 0 ? ((savedSize / originalSize) * 100).toFixed(1) : 0;
  
  // Create object URL for download
  const downloadUrl = URL.createObjectURL(compressedFile);

  return (
    <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-sm mt-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center space-x-3 mb-6">
        <div className="bg-green-100 text-green-600 p-2 rounded-full">
          <CheckCircle2 size={24} />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-800">壓縮完成</h3>
          <p className="text-sm text-slate-500 truncate max-w-[200px] sm:max-w-xs" title={originalFile.name}>
            {originalFile.name}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-8 bg-slate-50 p-4 rounded-xl items-center text-center">
        <div>
          <p className="text-xs text-slate-500 mb-1">原始大小</p>
          <p className="text-lg font-semibold text-slate-700">{formatBytes(originalSize)}</p>
        </div>
        <div className="flex justify-center text-slate-300">
          <ArrowRight size={24} />
        </div>
        <div>
          <p className="text-xs text-slate-500 mb-1">壓縮後大小</p>
          <p className="text-lg font-bold text-green-600">{formatBytes(compressedSize)}</p>
        </div>
      </div>

      {savedSize > 0 && (
        <div className="mb-6 text-center">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800">
            節省了 {savedPercentage}% ({formatBytes(savedSize)})
          </span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <a
          href={downloadUrl}
          download={`compressed_${originalFile.name}`}
          className="flex-1 flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded-xl font-medium transition-colors duration-200 shadow-sm shadow-blue-200"
        >
          <Download size={20} />
          <span>下載檔案</span>
        </a>
        <button
          onClick={onReset}
          className="flex-1 py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors duration-200"
        >
          壓縮另一個檔案
        </button>
      </div>
    </div>
  );
}
