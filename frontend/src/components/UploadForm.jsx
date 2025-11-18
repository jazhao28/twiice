import React, { useEffect, useState } from 'react';

function UploadForm() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile]);

  const handleFileChange = (event) => {
    const file = event.target.files && event.target.files[0];
    setSelectedFile(file || null);
  };

  const openFilePicker = () => {
    const input = document.getElementById('image-input');
    if (input) {
      input.click();
    }
  };

  return (
    <section className="space-y-4">
      <button
        type="button"
        onClick={openFilePicker}
        className="inline-flex items-center rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 transition"
      >
        Upload Image
      </button>

      <input
        id="image-input"
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="mt-2 flex w-64 h-64 items-center justify-center rounded-xl border border-dashed border-slate-600 bg-slate-900/60 text-xs text-slate-400 overflow-hidden">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Selected clothing item preview"
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <span>Image preview will appear here after upload</span>
        )}
      </div>
    </section>
  );
}

export default UploadForm;
