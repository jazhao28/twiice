import React from 'react';
import UploadForm from '../components/UploadForm';

function Home({ onGoToCloset }) {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8">
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold text-slate-50">
          Upload &amp; compare your clothing
        </h1>
        <p className="max-w-xl text-sm text-slate-400">
          Start by uploading a photo of a clothing item you&apos;re thinking about buying. We&apos;ll help
          you compare it to what you already own and avoid overconsumption.
        </p>
      </section>

      <section className="flex flex-col gap-6 md:flex-row">
        <div>
          <UploadForm />
        </div>

        <div className="flex-1 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-400">
          <h2 className="text-sm font-semibold text-slate-100">What happens next?</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>We&apos;ll extract visual features from your upload.</li>
            <li>Then we compare it to items already in your closet.</li>
            <li>You&apos;ll see suggestions that help you avoid duplicates.</li>
          </ul>
          <button
            type="button"
            onClick={onGoToCloset}
            className="mt-4 inline-flex items-center rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800 transition"
          >
            Check Closet
          </button>
        </div>
      </section>
    </main>
  );
}

export default Home;
