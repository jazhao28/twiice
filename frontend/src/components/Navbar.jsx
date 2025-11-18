import React from 'react';

function Navbar({ activeScreen, onChangeScreen }) {
  return (
    <header className="border-b border-slate-800 bg-slate-950/70 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold tracking-wide text-slate-100">
            Clothing Overconsumption Preventer
          </span>
        </div>
        <nav className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => onChangeScreen('upload')}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              activeScreen === 'upload'
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            Upload &amp; Compare
          </button>
          <button
            type="button"
            onClick={() => onChangeScreen('closet')}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              activeScreen === 'closet'
                ? 'bg-slate-200 text-slate-900 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            Closet
          </button>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;
