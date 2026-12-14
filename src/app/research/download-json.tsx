"use client";

export default function DownloadJson({ json }: { json: string }) {
  function download() {
    const blob = new Blob([json], {
      type: "application/json;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "gapradar-synthetic-survey-aggregates.json";

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  return (
    <button
      type="button"
      onClick={download}
      className="inline-block rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
    >
      Download synthetic aggregate JSON
    </button>
  );
}
