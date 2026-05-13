import React from 'react';

const options = [
  {
    id: 'light',
    label: '輕度壓縮',
    description: '保留最高畫質與細節',
  },
  {
    id: 'medium',
    label: '中度壓縮',
    description: '畫質與體積的最佳平衡',
  },
  {
    id: 'extreme',
    label: '極度壓縮',
    description: '追求最小檔案體積',
  },
];

export default function CompressionOptions({ selectedLevel, onSelect }) {
  return (
    <div className="w-full mt-6 space-y-3">
      <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">
        選擇壓縮程度
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {options.map((option) => (
          <label
            key={option.id}
            className={`
              relative flex flex-col p-4 cursor-pointer rounded-xl border-2 transition-all duration-200
              ${selectedLevel === option.id 
                ? 'border-blue-500 bg-blue-50/50 shadow-sm' 
                : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50 bg-white'
              }
            `}
          >
            <input
              type="radio"
              name="compressionLevel"
              value={option.id}
              checked={selectedLevel === option.id}
              onChange={() => onSelect(option.id)}
              className="absolute opacity-0 w-0 h-0"
            />
            <div className="flex items-center justify-between mb-1">
              <span className={`font-semibold ${selectedLevel === option.id ? 'text-blue-700' : 'text-slate-700'}`}>
                {option.label}
              </span>
              <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors
                ${selectedLevel === option.id ? 'border-blue-500' : 'border-slate-300'}
              `}>
                {selectedLevel === option.id && (
                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                )}
              </div>
            </div>
            <span className="text-xs text-slate-500">
              {option.description}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
