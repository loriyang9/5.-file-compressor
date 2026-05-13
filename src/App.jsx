import React, { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import DropZone from './components/DropZone';
import CompressionOptions from './components/CompressionOptions';
import ResultCard from './components/ResultCard';
import { compressImage } from './utils/imageCompression';
import { compressPdf } from './utils/pdfCompression';

function App() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [compressionLevel, setCompressionLevel] = useState('medium');
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressedFile, setCompressedFile] = useState(null);

  const handleFileSelect = (file) => {
    setSelectedFile(file);
    setCompressedFile(null); // Reset previous result if any
  };

  const handleCompress = async () => {
    if (!selectedFile) return;

    setIsCompressing(true);
    setCompressedFile(null);

    try {
      let resultFile;
      if (selectedFile.type === 'application/pdf') {
        resultFile = await compressPdf(selectedFile, compressionLevel);
      } else if (selectedFile.type.startsWith('image/')) {
        resultFile = await compressImage(selectedFile, compressionLevel);
      }

      if (resultFile) {
        setCompressedFile(resultFile);
      }
    } catch (error) {
      alert('壓縮過程中發生錯誤，請稍後再試。');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setCompressedFile(null);
    setCompressionLevel('medium');
  };

  return (
    <div className="min-h-screen flex flex-col items-center py-12 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="text-center mb-10 max-w-2xl mx-auto">
        <div className="flex justify-center items-center mb-4">
          <div className="bg-blue-600 p-3 rounded-2xl shadow-lg shadow-blue-200">
            <FileDown className="text-white" size={32} />
          </div>
        </div>
        <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
          極簡檔案壓縮
        </h1>
        <p className="text-lg text-slate-500">
          在您的瀏覽器端安全地壓縮 JPG、PNG 與 PDF 檔案，無須上傳至任何伺服器。
        </p>
      </div>

      {/* Main Container */}
      <div className="w-full max-w-xl mx-auto bg-white/50 backdrop-blur-xl border border-slate-100 rounded-3xl p-6 sm:p-10 shadow-xl shadow-slate-200/50">
        
        {!selectedFile ? (
          <DropZone onFileSelect={handleFileSelect} />
        ) : (
          <div className="space-y-6">
            {/* Selected File Info */}
            <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="flex flex-col truncate pr-4">
                <span className="text-sm font-semibold text-slate-700 truncate">{selectedFile.name}</span>
                <span className="text-xs text-slate-500">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</span>
              </div>
              <button 
                onClick={handleReset}
                className="text-xs font-medium text-slate-400 hover:text-red-500 transition-colors shrink-0"
              >
                移除
              </button>
            </div>

            {/* Compression Options */}
            {!compressedFile && !isCompressing && (
              <>
                <CompressionOptions 
                  selectedLevel={compressionLevel} 
                  onSelect={setCompressionLevel} 
                />
                
                <button
                  onClick={handleCompress}
                  disabled={isCompressing}
                  className="w-full mt-8 bg-slate-900 hover:bg-slate-800 text-white font-semibold py-4 px-6 rounded-xl transition-all duration-200 shadow-md flex items-center justify-center space-x-2 disabled:opacity-70"
                >
                  開始壓縮
                </button>
              </>
            )}

            {/* Loading State */}
            {isCompressing && (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Loader2 className="animate-spin text-blue-600" size={40} />
                <p className="text-slate-600 font-medium">檔案處理中，請稍候...</p>
              </div>
            )}

            {/* Result */}
            {compressedFile && !isCompressing && (
              <ResultCard 
                originalFile={selectedFile} 
                compressedFile={compressedFile} 
                onReset={handleReset} 
              />
            )}
          </div>
        )}
      </div>
      
      {/* Footer */}
      <div className="mt-16 text-center text-slate-400 text-sm">
        <p>設計與開發 by 純前端技術 | 安全、隱私、快速</p>
      </div>
    </div>
  );
}

export default App;
