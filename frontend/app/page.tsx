
"use client";

import { useState, type ChangeEvent } from "react";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";

type ProcessResult = {
  status: string;
  image_id: string;
  message: string;
  settings: {
    number_of_colours: number;
    minimum_region_size: number;
  };
  image_dimensions: {
    width: number;
    height: number;
  };
  total_regions: number;
  total_yarn_colours: number;
  yarn_mapping: {
    source_color_id: number;
    yarn_id: string;
    yarn_name: string;
    yarn_hex: string;
  }[];
  preview_url: string;
  project_json_url: string;
};

type PreviewMode = "both" | "original" | "processed";

export default function Home() {
  const [image, setImage] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [colors, setColors] = useState(10);
  const [minRegion, setMinRegion] = useState(50);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ProcessResult | null>(null);

  const [previewMode, setPreviewMode] = useState<PreviewMode>("both");
  const [zoom, setZoom] = useState(1);

  function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];

    if (!selectedFile) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(selectedFile.type)) {
      setError("Please upload a JPG, PNG or WEBP image.");
      return;
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      setError("Image must be smaller than 10 MB.");
      return;
    }

    setImage(URL.createObjectURL(selectedFile));
    setFile(selectedFile);
    setFileName(selectedFile.name);
    setError("");
    setResult(null);
    setPreviewMode("both");
    setZoom(1);
  }

  async function processImage() {
    if (!file) {
      setError("Please upload an image first.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(
        `${API_BASE}/process?n_colors=${colors}&min_region_size=${minRegion}`,
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Image processing failed. Please try again."
        );
      }

      setResult(data as ProcessResult);
      setPreviewMode("both");
      setZoom(1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the Python backend."
      );
    } finally {
      setLoading(false);
    }
  }

  function removeImage() {
    if (image) {
      URL.revokeObjectURL(image);
    }

    setImage(null);
    setFile(null);
    setFileName("");
    setResult(null);
    setError("");
    setPreviewMode("both");
    setZoom(1);
  }

  const previewImageClass =
    "max-h-[420px] w-full rounded-lg object-contain transition-transform duration-200";

  return (
    <main className="min-h-screen bg-[#f6f5f1] text-[#252525]">
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-8 py-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            TUFTING<span className="text-orange-500">.</span>STUDIO
          </h1>
          <p className="mt-1 text-xs tracking-widest text-gray-500">
            PHOTO TO TUFTING PATTERN
          </p>
        </div>

        <div className="rounded-full bg-green-50 px-4 py-2 text-sm text-green-700">
          ● Studio Ready
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-10">
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-orange-500">
            Your creative workspace
          </p>

          <h2 className="text-4xl font-bold tracking-tight md:text-5xl">
            Turn photos into
            <br />
            <span className="text-orange-500">tufting patterns.</span>
          </h2>

          <p className="mt-4 max-w-xl text-gray-500">
            Upload your image, choose your yarn colours and create clean,
            editable patterns for your next rug.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-5">
          <div className="space-y-6 lg:col-span-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-lg font-bold">01. Upload Image</h3>
                <span className="text-xs text-gray-400">
                  JPG / PNG / WEBP
                </span>
              </div>

              <label className="flex min-h-[350px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 text-center transition hover:border-orange-400 hover:bg-orange-50">
                {image ? (
                  <img
                    src={image}
                    alt="Uploaded image preview"
                    className="max-h-[320px] max-w-full rounded-lg object-contain"
                  />
                ) : (
                  <>
                    <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-orange-100 text-3xl">
                      ↑
                    </div>

                    <h4 className="text-lg font-semibold">
                      Drop your image here
                    </h4>

                    <p className="mt-2 text-sm text-gray-500">
                      or click to browse your files
                    </p>

                    <span className="mt-5 rounded-lg bg-[#252525] px-6 py-3 text-sm font-semibold text-white">
                      Choose Image
                    </span>
                  </>
                )}

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleImageUpload}
                />
              </label>

              {fileName && (
                <div className="mt-4 flex items-center justify-between rounded-lg bg-green-50 p-3 text-sm">
                  <span className="truncate text-green-800">{fileName}</span>

                  <button
                    onClick={removeImage}
                    className="ml-3 font-semibold text-red-500"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h3 className="mb-6 text-lg font-bold">
                02. Pattern Settings
              </h3>

              <div className="mb-7">
                <label className="mb-3 block text-sm font-semibold">
                  Number of yarn colours
                </label>

                <div className="grid grid-cols-3 gap-3">
                  {[8, 10, 12].map((number) => (
                    <button
                      key={number}
                      onClick={() => setColors(number)}
                      className={`rounded-xl border p-4 font-bold transition ${
                        colors === number
                          ? "border-orange-500 bg-orange-50 text-orange-600"
                          : "border-gray-200 hover:border-gray-400"
                      }`}
                    >
                      {number}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-7">
                <div className="mb-3 flex justify-between">
                  <label className="text-sm font-semibold">
                    Minimum region size
                  </label>

                  <span className="font-bold text-orange-500">
                    {minRegion} px
                  </span>
                </div>

                <input
                  type="range"
                  min="1"
                  max="500"
                  value={minRegion}
                  onChange={(e) => setMinRegion(Number(e.target.value))}
                  className="w-full accent-orange-500"
                />

                <p className="mt-2 text-xs text-gray-400">
                  Controls how small details are handled.
                </p>
              </div>

              <div className="rounded-xl bg-gray-50 p-4">
                <h4 className="mb-2 text-sm font-semibold">Your settings</h4>

                <div className="flex justify-between py-1 text-sm text-gray-500">
                  <span>Yarn colours</span>
                  <span className="font-semibold text-gray-800">
                    {colors}
                  </span>
                </div>

                <div className="flex justify-between py-1 text-sm text-gray-500">
                  <span>Minimum region</span>
                  <span className="font-semibold text-gray-800">
                    {minRegion} px
                  </span>
                </div>
              </div>

              <button
                disabled={!file || loading}
                onClick={processImage}
                className="mt-6 w-full rounded-xl bg-orange-500 py-4 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                {loading ? "Processing image..." : "Process Image →"}
              </button>

              <p className="mt-3 text-center text-xs text-gray-400">
                Maximum image size: 10 MB
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <strong>Processing error:</strong> {error}
          </div>
        )}

        {loading && (
          <div className="mt-8 rounded-xl border border-orange-200 bg-orange-50 p-6 text-center">
            <p className="font-semibold text-orange-700">
              Processing your image...
            </p>
            <p className="mt-2 text-sm text-gray-500">
              Your photo is being converted into tufting regions and matched
              with yarn colours. Please wait.
            </p>
          </div>
        )}

        {result && (
          <section className="mt-12 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-6">
              <p className="text-sm font-semibold uppercase tracking-widest text-green-600">
                Processing completed
              </p>

              <h3 className="mt-2 text-2xl font-bold">
                03. Your Tufting Preview
              </h3>

              <p className="mt-2 text-sm text-gray-500">
                {result.message}
              </p>
            </div>

            {/* Preview controls */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <h4 className="text-lg font-bold">
                Original vs Processed
              </h4>

              <div className="flex flex-wrap gap-2">
                {[
                  { value: "both", label: "Side by Side" },
                  { value: "original", label: "Original" },
                  { value: "processed", label: "Processed" },
                ].map((mode) => (
                  <button
                    key={mode.value}
                    onClick={() =>
                      setPreviewMode(mode.value as PreviewMode)
                    }
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      previewMode === mode.value
                        ? "border-orange-500 bg-orange-50 text-orange-600"
                        : "border-gray-200 bg-white hover:border-gray-400"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Zoom controls */}
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl bg-gray-50 p-4">
              <span className="text-sm font-semibold">Preview zoom</span>

              <button
                onClick={() =>
                  setZoom((current) => Math.max(1, current - 0.1))
                }
                disabled={zoom <= 1}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 font-bold disabled:opacity-40"
              >
                −
              </button>

              <input
                type="range"
                min="1"
                max="2"
                step="0.1"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-32 accent-orange-500"
              />

              <button
                onClick={() =>
                  setZoom((current) => Math.min(2, current + 0.1))
                }
                disabled={zoom >= 2}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 font-bold disabled:opacity-40"
              >
                +
              </button>

              <span className="min-w-12 text-sm font-semibold text-orange-600">
                {Math.round(zoom * 100)}%
              </span>

              <button
                onClick={() => setZoom(1)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold hover:bg-gray-100"
              >
                Reset
              </button>
            </div>

            {/* Image comparison */}
            <div
              className={`grid gap-6 ${
                previewMode === "both" ? "md:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {(previewMode === "both" || previewMode === "original") && (
                <div className="overflow-hidden rounded-xl border border-gray-200">
                  <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
                    <h5 className="font-semibold">Original photograph</h5>
                    <p className="text-xs text-gray-500">
                      Your uploaded image
                    </p>
                  </div>

                  <div className="flex min-h-64 items-center justify-center overflow-auto bg-gray-100 p-3">
                    {image && (
                      <img
                        src={image}
                        alt="Original uploaded photograph"
                        className={previewImageClass}
                        style={{ transform: `scale(${zoom})` }}
                      />
                    )}
                  </div>
                </div>
              )}

              {(previewMode === "both" || previewMode === "processed") && (
                <div className="overflow-hidden rounded-xl border border-gray-200">
                  <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
                    <h5 className="font-semibold">Tufting pattern</h5>
                    <p className="text-xs text-gray-500">
                      Simplified solid-colour design
                    </p>
                  </div>

                  <div className="flex min-h-64 items-center justify-center overflow-auto bg-gray-100 p-3">
                    <img
                      src={`${API_BASE}${result.preview_url}`}
                      alt="Processed tufting pattern"
                      className={previewImageClass}
                      style={{ transform: `scale(${zoom})` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Processing information and yarn palette */}
            <div className="mt-8 grid gap-8 md:grid-cols-2">
              <div>
                <h4 className="mb-3 font-semibold">
                  Processing information
                </h4>

                <div className="space-y-3 rounded-xl bg-gray-50 p-5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Image dimensions</span>
                    <strong>
                      {result.image_dimensions.width} ×{" "}
                      {result.image_dimensions.height}
                    </strong>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-gray-500">Total regions</span>
                    <strong>{result.total_regions}</strong>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-gray-500">Unique yarn colours</span>
                    <strong>
                      {
                        new Set(
                          result.yarn_mapping.map((yarn) => yarn.yarn_id)
                        ).size
                      }
                    </strong>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-gray-500">Selected colours</span>
                    <strong>{result.settings.number_of_colours}</strong>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="mb-3 font-semibold">
                  Matched yarn palette
                </h4>

                <div className="grid grid-cols-2 gap-3">
                  {result.yarn_mapping.map((yarn, index) => (
                    <div
                      key={`${yarn.yarn_id}-${index}`}
                      className="flex items-center gap-2 rounded-lg border border-gray-200 p-2"
                    >
                      <div
                        className="h-8 w-8 shrink-0 rounded-md border border-gray-300"
                        style={{ backgroundColor: yarn.yarn_hex }}
                      />

                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          {yarn.yarn_name}
                        </p>
                        <p className="text-xs text-gray-400">
                          {yarn.yarn_id}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <a
              href={`${API_BASE}${result.project_json_url}`}
              target="_blank"
              rel="noreferrer"
              className="mt-6 block rounded-xl border border-gray-300 px-4 py-3 text-center text-sm font-semibold transition hover:bg-gray-50"
            >
              View Project JSON →
            </a>
          </section>
        )}

        <footer className="mt-12 border-t border-gray-200 pt-6 text-center text-xs text-gray-400">
          TUFTING STUDIO · Built for creative rug makers
        </footer>
      </section>
    </main>
  );
}
