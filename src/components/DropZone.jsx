import React, { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

export default function DropZone({ onFileSelect }) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      validateAndSelectFile(file);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      validateAndSelectFile(file);
    }
  };

  const validateAndSelectFile = (file) => {
    const validTypes = ['image/jpeg', 'image/png', 'application/pdf'];
    if (validTypes.includes(file.type)) {
      onFileSelect(file);
    } else {
      alert('請上傳 JPG, PNG 或 PDF 檔案');
    }
  };

  return (
    <div
      className={`relative w-full p-8 md:p-12 rounded-2xl border-2 border-dashed transition-all duration-300 ease-in-out cursor-pointer group flex flex-col items-center justify-center text-center
        ${isDragging 
          ? 'border-blue-500 bg-blue-50' 
          : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50 bg-white'
        }
      `}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => fileInputRef.current?.click()}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".jpg,.jpeg,.png,.pdf"
        className="hidden"
      />
      
      <div className="mb-4 p-4 rounded-full bg-blue-100 text-blue-600 group-hover:scale-110 transition-transform duration-300">
        <UploadCloud size={40} />
      </div>
      
      <h3 className="text-xl font-semibold text-slate-800 mb-2">
        點擊或拖曳檔案至此
      </h3>
      <p className="text-slate-500 text-sm max-w-xs">
        支援 JPG, PNG, 與 PDF 格式。所有處理皆在您的瀏覽器端完成，確保隱私安全。
      </p>
    </div>
  );
}
