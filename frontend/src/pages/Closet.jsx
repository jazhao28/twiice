import React from 'react';

function Closet() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8">
      <header>
        <h1 className="text-xl font-semibold text-slate-50">Your Closet</h1>
        <p className="mt-1 text-sm text-slate-400">
          This is a placeholder view. In the future, you can see items you&apos;ve uploaded and
          compare them.
        </p>
      </header>

      <section className="rounded-xl border border-dashed border-slate-700 bg-slate-900/60 px-4 py-8 text-center text-sm text-slate-400">
        No items yet. Upload something on the <span className="font-semibold text-emerald-400">Upload &amp; Compare</span> screen to start building your closet.
      </section>
    </main>
  );
}

export default Closet;
