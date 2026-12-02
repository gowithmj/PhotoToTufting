
"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent,
} from "react";
import { createLocalPattern } from "./local-processor";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";

const YARN_PALETTE = [
  { id: "Y001", name: "White", hex: "#FFFFFF" },
  { id: "Y002", name: "Black", hex: "#202020" },
  { id: "Y003", name: "Light Grey", hex: "#BFBFBF" },
  { id: "Y004", name: "Dark Grey", hex: "#606060" },
  { id: "Y005", name: "Red", hex: "#D62828" },
  { id: "Y006", name: "Orange", hex: "#F77F00" },
  { id: "Y007", name: "Yellow", hex: "#FFD60A" },
  { id: "Y008", name: "Light Green", hex: "#90BE6D" },
  { id: "Y009", name: "Green", hex: "#27864A" },
  { id: "Y010", name: "Dark Green", hex: "#14532D" },
  { id: "Y011", name: "Light Blue", hex: "#90D5FF" },
  { id: "Y012", name: "Blue", hex: "#2878B5" },
  { id: "Y013", name: "Dark Blue", hex: "#173B70" },
  { id: "Y014", name: "Purple", hex: "#8054A2" },
  { id: "Y015", name: "Pink", hex: "#F4A7BB" },
  { id: "Y016", name: "Brown", hex: "#87512D" },
  { id: "Y017", name: "Beige", hex: "#D8C3A5" },
  { id: "Y018", name: "Cream", hex: "#F5E6C8" },
];

type CropRect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

type DragMode =
  | "move"
  | "n"
  | "s"
  | "e"
  | "w"
  | "nw"
  | "ne"
  | "sw"
  | "se";

type YarnMapping = {
  source_color_id: number;
  yarn_id: string;
  yarn_name: string;
  yarn_hex: string;
};

type ProcessResult = {
  status: string;
  image_id: string;
  message: string;
  settings: {
    number_of_colours: number;
    minimum_region_size: number;
    selected_yarn_ids?: string[];
  };
  image_dimensions: {
    width: number;
    height: number;
  };
  total_regions: number;
  total_yarn_colours: number;
  yarn_mapping: YarnMapping[];
  preview_url: string;
  project_json_url: string;
  numbered_outline_url: string;
  is_local?: boolean;
};

type PreviewMode = "both" | "original" | "processed" | "numbered";

async function createCroppedImage(
  imageSrc: string,
  crop: CropRect,
  naturalWidth: number,
  naturalHeight: number
): Promise<Blob> {
  const image = new Image();

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Could not load image."));
    image.src = imageSrc;
  });

  const sx = Math.round(crop.x * naturalWidth);
  const sy = Math.round(crop.y * naturalHeight);
  const sw = Math.round(crop.w * naturalWidth);
  const sh = Math.round(crop.h * naturalHeight);

  if (sw < 2 || sh < 2) {
    throw new Error("Please select a larger crop area.");
  }

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Could not create crop canvas.");
  }

  canvas.width = sw;
  canvas.height = sh;

  context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not create cropped image."));
    }, "image/png");
  });
}

async function loadCanvasImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Could not load pattern image."));
    image.src = src;
  });

  return image;
}

async function shuffleLocalPattern(
  current: ProcessResult,
  selectedYarnIds: string[]
): Promise<ProcessResult> {
  if (!current.is_local) {
    throw new Error("Shuffle is available for locally generated patterns.");
  }

  const currentMapping = current.yarn_mapping;

  if (currentMapping.length < 2) {
    throw new Error("Your pattern needs at least 2 used yarn colours to shuffle.");
  }

  const selectedYarns = selectedYarnIds
    .map((id) => YARN_PALETTE.find((yarn) => yarn.id === id))
    .filter(
      (yarn): yarn is (typeof YARN_PALETTE)[number] => Boolean(yarn)
    );

  if (selectedYarns.length < 2) {
    throw new Error("Please select at least 2 yarn colours.");
  }

  if (selectedYarns.length < currentMapping.length) {
    throw new Error("Please select enough yarn colours for this pattern.");
  }

  const shuffled = [...selectedYarns];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const newColours = shuffled.slice(0, currentMapping.length);

  const sameMapping = currentMapping.every(
    (old, index) => old.yarn_id === newColours[index].id
  );

  if (sameMapping) {
    [newColours[0], newColours[1]] = [
      newColours[1],
      newColours[0],
    ];
  }

  const newMapping: YarnMapping[] = currentMapping.map(
    (old, index) => ({
      source_color_id: old.source_color_id,
      yarn_id: newColours[index].id,
      yarn_name: newColours[index].name,
      yarn_hex: newColours[index].hex,
    })
  );

  const previewImage = await loadCanvasImage(current.preview_url);
  const colourCanvas = document.createElement("canvas");

  colourCanvas.width = previewImage.naturalWidth;
  colourCanvas.height = previewImage.naturalHeight;

  const colourContext = colourCanvas.getContext("2d", {
    willReadFrequently: true,
  });

  if (!colourContext) {
    throw new Error("Could not create shuffled colour preview.");
  }

  colourContext.drawImage(previewImage, 0, 0);

  const imageData = colourContext.getImageData(
    0,
    0,
    colourCanvas.width,
    colourCanvas.height
  );

  const sourceColours = currentMapping.map((yarn, index) => ({
    r: parseInt(yarn.yarn_hex.slice(1, 3), 16),
    g: parseInt(yarn.yarn_hex.slice(3, 5), 16),
    b: parseInt(yarn.yarn_hex.slice(5, 7), 16),
    target: newMapping[index],
  }));

  for (let pixel = 0; pixel < imageData.data.length; pixel += 4) {
    const r = imageData.data[pixel];
    const g = imageData.data[pixel + 1];
    const b = imageData.data[pixel + 2];

    let closestDistance = Infinity;
    let replacement: YarnMapping | null = null;

    for (const source of sourceColours) {
      const distance =
        (r - source.r) ** 2 +
        (g - source.g) ** 2 +
        (b - source.b) ** 2;

      if (distance < closestDistance) {
        closestDistance = distance;
        replacement = source.target;
      }
    }

    if (replacement && closestDistance < 10000) {
      imageData.data[pixel] = parseInt(
        replacement.yarn_hex.slice(1, 3),
        16
      );
      imageData.data[pixel + 1] = parseInt(
        replacement.yarn_hex.slice(3, 5),
        16
      );
      imageData.data[pixel + 2] = parseInt(
        replacement.yarn_hex.slice(5, 7),
        16
      );
    }
  }

  colourContext.putImageData(imageData, 0, 0);

  const newPreviewUrl = colourCanvas.toDataURL("image/png");

  const outlineImage = await loadCanvasImage(
    current.numbered_outline_url
  );

  const outlineCanvas = document.createElement("canvas");
  outlineCanvas.width = outlineImage.naturalWidth;
  outlineCanvas.height = outlineImage.naturalHeight;

  const outlineContext = outlineCanvas.getContext("2d");

  if (!outlineContext) {
    throw new Error("Could not update the numbered outline.");
  }

  outlineContext.drawImage(outlineImage, 0, 0);

  const scale =
    outlineCanvas.width / current.image_dimensions.width;

  const imageHeight = Math.round(
    current.image_dimensions.height * scale
  );

  const legendHeight = outlineCanvas.height - imageHeight;

  outlineContext.fillStyle = "#FFFFFF";
  outlineContext.fillRect(
    0,
    imageHeight,
    outlineCanvas.width,
    legendHeight
  );

  outlineContext.font = "12px Arial";
  outlineContext.textAlign = "left";
  outlineContext.textBaseline = "alphabetic";

  newMapping.forEach((yarn, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);

    const x = 10 + column * (outlineCanvas.width / 2);
    const y = imageHeight + 22 + row * 30;

    outlineContext.fillStyle = yarn.yarn_hex;
    outlineContext.fillRect(x, y - 13, 16, 16);

    outlineContext.strokeStyle = "#000000";
    outlineContext.strokeRect(x, y - 13, 16, 16);

    outlineContext.fillStyle = "#000000";
    outlineContext.fillText(
      `${yarn.yarn_id} - ${yarn.yarn_name}`,
      x + 23,
      y
    );
  });

  const newOutlineUrl = outlineCanvas.toDataURL("image/png");

  const projectUrl = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            image_id: current.image_id,
            settings: current.settings,
            yarn_mapping: newMapping,
          },
          null,
          2
        ),
      ],
      { type: "application/json" }
    )
  );

  return {
    ...current,
    message: "Pattern colours shuffled successfully.",
    yarn_mapping: newMapping,
    total_yarn_colours: newMapping.length,
    preview_url: newPreviewUrl,
    numbered_outline_url: newOutlineUrl,
    project_json_url: projectUrl,
  };
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [croppedFile, setCroppedFile] = useState<File | null>(null);
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);
  const [filename, setFilename] = useState("");

  const [selectedYarnIds, setSelectedYarnIds] = useState<string[]>(
    YARN_PALETTE.slice(0, 10).map((yarn) => yarn.id)
  );

  const [minRegionSize, setMinRegionSize] = useState(50);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [previousResult, setPreviousResult] =
    useState<ProcessResult | null>(null);

  const [previewMode, setPreviewMode] = useState<PreviewMode>("both");
  const [zoom, setZoom] = useState(100);

  const [printPaperSize, setPrintPaperSize] = useState("A4");
  const [printPreviewType, setPrintPreviewType] = useState<
    "colour" | "outline"
  >("colour");

  const [printOrientation, setPrintOrientation] = useState<
    "portrait" | "landscape"
  >("portrait");

  const [customWidthCm, setCustomWidthCm] = useState("30");
  const [customHeightCm, setCustomHeightCm] = useState("40");

  const paperDimensionsCm: Record<string, [number, number]> = {
    A4: [21, 29.7],
    A3: [29.7, 42],
    A2: [42, 59.4],
    A1: [59.4, 84.1],
    A0: [84.1, 118.9],
  };

  const selectedDimensions: [number, number] =
    printPaperSize === "CUSTOM"
      ? [
          Math.max(Number(customWidthCm) || 1, 1),
          Math.max(Number(customHeightCm) || 1, 1),
        ]
      : paperDimensionsCm[printPaperSize] || [21, 29.7];

  const printPageWidth =
    printOrientation === "landscape"
      ? selectedDimensions[1]
      : selectedDimensions[0];

  const printPageHeight =
    printOrientation === "landscape"
      ? selectedDimensions[0]
      : selectedDimensions[1];

  const [isProcessing, setIsProcessing] = useState(false);
  const [isReplacing, setIsReplacing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [isCropOpen, setIsCropOpen] = useState(false);

  const [cropRect, setCropRect] = useState<CropRect>({
    x: 0.1,
    y: 0.1,
    w: 0.8,
    h: 0.8,
  });

  const [naturalSize, setNaturalSize] = useState({
    width: 0,
    height: 0,
  });

  const cropFrameRef = useRef<HTMLDivElement>(null);

  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startRect: CropRect;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageUrlRef = useRef<string | null>(null);
  const croppedUrlRef = useRef<string | null>(null);

  const displayImage = croppedPreview || image;

  const uniqueYarnMapping = result
    ? result.yarn_mapping.filter(
        (yarn, index, array) =>
          array.findIndex(
            (item) => item.yarn_id === yarn.yarn_id
          ) === index
      )
    : [];

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    return () => {
      if (imageUrlRef.current) {
        URL.revokeObjectURL(imageUrlRef.current);
      }

      if (croppedUrlRef.current) {
        URL.revokeObjectURL(croppedUrlRef.current);
      }
    };
  }, []);

  function getPreviewUrl(url: string) {
    if (
      url.startsWith("data:") ||
      url.startsWith("blob:") ||
      url.startsWith("http://") ||
      url.startsWith("https://")
    ) {
      return url;
    }

    return `${API_BASE}${url}`;
  }

  function clearCropPreview() {
    if (croppedUrlRef.current) {
      URL.revokeObjectURL(croppedUrlRef.current);
      croppedUrlRef.current = null;
    }

    setCroppedFile(null);
    setCroppedPreview(null);
  }

  function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];

    if (!selectedFile) return;

    setError("");
    setSuccess("");
    setResult(null);
    setPreviousResult(null);

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
    ];

    if (!allowedTypes.includes(selectedFile.type)) {
      setError("Please upload a JPG, PNG, WEBP, HEIC or HEIF image.");
      event.target.value = "";
      return;
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      setError("Image size must be less than 10 MB.");
      event.target.value = "";
      return;
    }

    if (imageUrlRef.current) {
      URL.revokeObjectURL(imageUrlRef.current);
    }

    clearCropPreview();

    const imageUrl = URL.createObjectURL(selectedFile);
    imageUrlRef.current = imageUrl;

    setFile(selectedFile);
    setImage(imageUrl);
    setFilename(selectedFile.name);
    setIsCropOpen(false);

    setCropRect({
      x: 0.1,
      y: 0.1,
      w: 0.8,
      h: 0.8,
    });
  }

  function removeImage() {
    if (imageUrlRef.current) {
      URL.revokeObjectURL(imageUrlRef.current);
      imageUrlRef.current = null;
    }

    clearCropPreview();

    setFile(null);
    setImage(null);
    setFilename("");
    setResult(null);
    setPreviousResult(null);
    setError("");
    setSuccess("");
    setIsCropOpen(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleYarnSelection(yarnId: string) {
    setError("");
    setSuccess("");

    if (selectedYarnIds.includes(yarnId)) {
      if (selectedYarnIds.length <= 2) {
        setError("Please select at least 2 yarn colours.");
        return;
      }

      setSelectedYarnIds((current) =>
        current.filter((id) => id !== yarnId)
      );
      return;
    }

    if (selectedYarnIds.length >= 18) {
      setError("You can select a maximum of 18 yarn colours.");
      return;
    }

    setSelectedYarnIds((current) => [...current, yarnId]);
  }

  function openCropTool() {
    if (!image) return;

    setCropRect({
      x: 0.1,
      y: 0.1,
      w: 0.8,
      h: 0.8,
    });

    setError("");
    setIsCropOpen(true);
  }

  function beginCropDrag(
    event: PointerEvent<HTMLDivElement>,
    mode: DragMode
  ) {
    event.preventDefault();
    event.stopPropagation();

    const frame = cropFrameRef.current;
    if (!frame) return;

    const bounds = frame.getBoundingClientRect();

    dragRef.current = {
      mode,
      startX: (event.clientX - bounds.left) / bounds.width,
      startY: (event.clientY - bounds.top) / bounds.height,
      startRect: { ...cropRect },
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveCropDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dragRef.current || !cropFrameRef.current) return;

    const bounds = cropFrameRef.current.getBoundingClientRect();

    const currentX =
      (event.clientX - bounds.left) / bounds.width;

    const currentY =
      (event.clientY - bounds.top) / bounds.height;

    const dx = currentX - dragRef.current.startX;
    const dy = currentY - dragRef.current.startY;

    const start = dragRef.current.startRect;
    const mode = dragRef.current.mode;
    const minSize = 0.04;

    let left = start.x;
    let top = start.y;
    let right = start.x + start.w;
    let bottom = start.y + start.h;

    if (mode === "move") {
      left = Math.max(0, Math.min(1 - start.w, start.x + dx));
      top = Math.max(0, Math.min(1 - start.h, start.y + dy));

      setCropRect({
        ...start,
        x: left,
        y: top,
      });

      return;
    }

    if (mode.includes("w")) {
      left = Math.max(
        0,
        Math.min(right - minSize, start.x + dx)
      );
    }

    if (mode.includes("e")) {
      right = Math.min(
        1,
        Math.max(left + minSize, start.x + start.w + dx)
      );
    }

    if (mode.includes("n")) {
      top = Math.max(
        0,
        Math.min(bottom - minSize, start.y + dy)
      );
    }

    if (mode.includes("s")) {
      bottom = Math.min(
        1,
        Math.max(top + minSize, start.y + start.h + dy)
      );
    }

    setCropRect({
      x: left,
      y: top,
      w: right - left,
      h: bottom - top,
    });
  }

  function endCropDrag() {
    dragRef.current = null;
  }

  async function applyCrop() {
    if (!image || !naturalSize.width || !naturalSize.height) {
      setError("Please wait for the image to load.");
      return;
    }

    try {
      setError("");
      setSuccess("");

      const blob = await createCroppedImage(
        image,
        cropRect,
        naturalSize.width,
        naturalSize.height
      );

      const newFile = new File(
        [blob],
        `${filename.replace(/\.[^/.]+$/, "")}-cropped.png`,
        { type: "image/png" }
      );

      if (croppedUrlRef.current) {
        URL.revokeObjectURL(croppedUrlRef.current);
      }

      const previewUrl = URL.createObjectURL(blob);
      croppedUrlRef.current = previewUrl;

      setCroppedFile(newFile);
      setCroppedPreview(previewUrl);
      setResult(null);
      setPreviousResult(null);
      setIsCropOpen(false);

      setSuccess(
        "Crop applied. Your cropped image is ready to process."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not crop image."
      );
    }
  }

  async function handleShuffleColours() {
    if (!result) return;

    try {
      setError("");
      setSuccess("");

      const selectedIds =
        result.settings.selected_yarn_ids || selectedYarnIds;

      const shuffledResult = await shuffleLocalPattern(
        result,
        selectedIds
      );

      setPreviousResult(result);
      setResult(shuffledResult);

      setSuccess("Colours shuffled successfully!");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not shuffle colours."
      );
    }
  }

  function handleUndoShuffle() {
    if (!previousResult) return;

    setResult(previousResult);
    setPreviousResult(null);
    setSuccess("Previous colour arrangement restored.");
  }

  async function processImage() {
    const imageToProcess = croppedFile || file;

    if (!imageToProcess) {
      setError("Please upload an image first.");
      return;
    }

    if (
      selectedYarnIds.length < 2 ||
      selectedYarnIds.length > 18
    ) {
      setError("Please select between 2 and 18 yarn colours.");
      return;
    }

    setIsProcessing(true);
    setError("");
    setSuccess("");
    setResult(null);
    setPreviousResult(null);

    try {
      const yarns = selectedYarnIds.map((id) => {
        const yarn = YARN_PALETTE.find((item) => item.id === id);

        if (!yarn) {
          throw new Error("A selected yarn colour is unavailable.");
        }

        return yarn;
      });

      const localPattern = await createLocalPattern(
        imageToProcess,
        yarns,
        minRegionSize
      );

      const imageId = crypto.randomUUID();

      const yarnMapping: YarnMapping[] = localPattern.yarns.map(
        (yarn, index) => ({
          source_color_id: index,
          yarn_id: yarn.id,
          yarn_name: yarn.name,
          yarn_hex: yarn.hex,
        })
      );

      const projectUrl = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                image_id: imageId,
                yarn_mapping: yarnMapping,
              },
              null,
              2
            ),
          ],
          { type: "application/json" }
        )
      );

      setResult({
        status: "success",
        image_id: imageId,
        message: "Pattern generated on this device.",
        settings: {
          number_of_colours: selectedYarnIds.length,
          minimum_region_size: minRegionSize,
          selected_yarn_ids: selectedYarnIds,
        },
        image_dimensions: {
          width: localPattern.width,
          height: localPattern.height,
        },
        total_regions: localPattern.totalRegions,
        total_yarn_colours: localPattern.yarns.length,
        yarn_mapping: yarnMapping,
        preview_url: localPattern.previewUrl,
        project_json_url: projectUrl,
        numbered_outline_url: localPattern.outlineUrl,
        is_local: true,
      });

      setPreviewMode("both");
      setZoom(100);
      setSuccess("Pattern generated on this device. No upload was needed.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setIsProcessing(false);
    }
  }

  async function replaceYarnColour(
    oldYarnId: string,
    newYarnId: string
  ) {
    if (!result || oldYarnId === newYarnId || result.is_local) return;

    setIsReplacing(oldYarnId);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`${API_BASE}/replace-colour`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          image_id: result.image_id,
          old_yarn_id: oldYarnId,
          new_yarn_id: newYarnId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || data.message || "Could not replace yarn colour."
        );
      }

      setResult((current) => {
        if (!current) return current;

        const cacheVersion = Date.now();

        return {
          ...current,
          yarn_mapping: data.yarn_mapping,
          total_yarn_colours: data.total_yarn_colours,
          preview_url: `${data.preview_url}?v=${cacheVersion}`,
          project_json_url: data.project_json_url,
          numbered_outline_url: `${data.numbered_outline_url}?v=${cacheVersion}`,
          message: data.message || current.message,
        };
      });

      setSuccess(`${oldYarnId} has been replaced with ${newYarnId}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not replace colour."
      );
    } finally {
      setIsReplacing(null);
    }
  }

  function renderProcessedImage() {
    if (!result) return null;

    return (
      <img
        src={getPreviewUrl(result.preview_url)}
        alt="Processed tufting pattern"
        className="max-h-[650px] max-w-full object-contain"
        style={{ width: `${zoom}%` }}
      />
    );
  }

  const handles: {
    mode: DragMode;
    className: string;
  }[] = [
    { mode: "nw", className: "-left-2 -top-2 cursor-nwse-resize" },
    { mode: "n", className: "left-1/2 -top-2 -translate-x-1/2 cursor-ns-resize" },
    { mode: "ne", className: "-right-2 -top-2 cursor-nesw-resize" },
    { mode: "e", className: "-right-2 top-1/2 -translate-y-1/2 cursor-ew-resize" },
    { mode: "se", className: "-bottom-2 -right-2 cursor-nwse-resize" },
    { mode: "s", className: "-bottom-2 left-1/2 -translate-x-1/2 cursor-ns-resize" },
    { mode: "sw", className: "-bottom-2 -left-2 cursor-nesw-resize" },
    { mode: "w", className: "-left-2 top-1/2 -translate-y-1/2 cursor-ew-resize" },
  ];

  return (
    <main
      suppressHydrationWarning
      className="min-h-screen bg-gray-950 px-4 py-8 text-white sm:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <header className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-purple-400">
            TUFTING.STUDIO
          </p>

          <h1 className="text-3xl font-bold sm:text-4xl">
            Photo to Tufting Studio
          </h1>

          <p className="mt-2 text-gray-400">
            Turn your photos into solid-colour tufting patterns.
          </p>
        </header>

        {error && (
          <div className="mb-5 rounded-lg border border-red-700 bg-red-950/60 p-4 text-red-200">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg border border-green-700 bg-green-950/50 p-4 text-green-200">
            {success}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <section className="space-y-6">
            {/* UPLOAD IMAGE */}
            <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
              <h2 className="mb-4 text-xl font-semibold">
                1. Upload image
              </h2>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                onChange={handleImageUpload}
                className="hidden"
              />

              {!image ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-xl border-2 border-dashed border-gray-600 px-4 py-10 text-center hover:border-purple-400 hover:bg-gray-800"
                >
                  <span className="block text-3xl">＋</span>
                  <span className="mt-2 block font-medium">
                    Upload your image
                  </span>
                  <span className="mt-1 block text-sm text-gray-400">
                    JPG, PNG, WEBP, HEIC or HEIF · Maximum 10 MB
                  </span>
                </button>
              ) : (
                <div>
                  <div className="overflow-hidden rounded-xl bg-gray-800">
                    <img
                      src={displayImage || ""}
                      alt="Uploaded image"
                      className="max-h-64 w-full object-contain"
                    />
                  </div>

                  <p className="mt-3 break-all text-sm text-gray-300">
                    {croppedFile ? croppedFile.name : filename}
                  </p>

                  {croppedFile && (
                    <p className="mt-1 text-xs text-green-400">
                      Cropped image selected for processing
                    </p>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={openCropTool}
                      className="rounded-lg bg-purple-700 px-3 py-2 text-sm font-medium hover:bg-purple-600"
                    >
                      Crop image
                    </button>

                    <button
                      type="button"
                      onClick={removeImage}
                      className="rounded-lg bg-gray-700 px-3 py-2 text-sm font-medium hover:bg-gray-600"
                    >
                      Remove image
                    </button>
                  </div>

                  {croppedFile && (
                    <button
                      type="button"
                      onClick={() => {
                        clearCropPreview();
                        setResult(null);
                        setPreviousResult(null);
                        setSuccess("Original image restored.");
                      }}
                      className="mt-2 w-full rounded-lg border border-gray-600 px-3 py-2 text-sm hover:bg-gray-800"
                    >
                      Reset crop
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 w-full rounded-lg border border-gray-600 px-3 py-2 text-sm hover:bg-gray-800"
                  >
                    Choose another image
                  </button>
                </div>
              )}
            </div>

            {/* YARN SELECTION */}
            <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
              <h2 className="mb-2 text-xl font-semibold">
                2. Choose yarn colours
              </h2>

              <p className="mb-4 text-sm text-gray-400">
                Select the exact yarn colours you want to use.
              </p>

              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm text-gray-300">
                  Selected colours
                </span>

                <span className="rounded-full bg-purple-700 px-3 py-1 text-sm font-semibold">
                  {selectedYarnIds.length} / 18
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {YARN_PALETTE.map((yarn) => {
                  const isSelected = selectedYarnIds.includes(yarn.id);

                  return (
                    <button
                      key={yarn.id}
                      type="button"
                      onClick={() => handleYarnSelection(yarn.id)}
                      className={`rounded-lg border p-2 text-left transition ${
                        isSelected
                          ? "border-purple-400 bg-purple-950/50"
                          : "border-gray-700 bg-gray-800 hover:border-gray-500"
                      }`}
                    >
                      <span
                        className="mb-2 block h-7 w-full rounded border border-gray-500"
                        style={{ backgroundColor: yarn.hex }}
                      />

                      <span className="block text-xs font-semibold">
                        {yarn.id}
                      </span>

                      <span className="block truncate text-xs text-gray-400">
                        {yarn.name}
                      </span>

                      <span className="mt-1 block text-xs">
                        {isSelected ? "✓ Selected" : "Select"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="mt-3 text-xs text-gray-500">
                Minimum 2 colours · Maximum 18 colours
              </p>
            </div>

            {/* PROCESSING SETTINGS */}
            <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
              <h2 className="mb-4 text-xl font-semibold">
                3. Processing settings
              </h2>

              <div className="flex items-center justify-between">
                <label className="text-sm text-gray-300">
                  Minimum region size
                </label>

                <span className="font-semibold text-purple-300">
                  {minRegionSize}
                </span>
              </div>

              <input
                type="range"
                min="1"
                max="300"
                value={minRegionSize}
                onChange={(event) =>
                  setMinRegionSize(Number(event.target.value))
                }
                className="mt-4 w-full accent-purple-500"
              />

              <p className="mt-2 text-xs text-gray-500">
                Higher values remove more small regions. Lower values preserve more detail.
              </p>

              <button
                type="button"
                onClick={processImage}
                disabled={!file || isProcessing}
                className="mt-6 w-full rounded-xl bg-purple-600 px-5 py-3 font-semibold hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isProcessing
                  ? "Processing image..."
                  : "Generate on this device"}
              </button>
            </div>
          </section>

          {/* PATTERN PREVIEW */}
          <section className="min-w-0 space-y-6">
            <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
              <div className="mb-5">
                <h2 className="text-xl font-semibold">
                  Pattern preview
                </h2>

                <p className="mt-1 text-sm text-gray-400">
                  Your generated tufting design will appear here.
                </p>
              </div>

              {!result ? (
                <div className="flex min-h-[350px] items-center justify-center rounded-xl border border-dashed border-gray-700 bg-gray-950 p-6 text-center">
                  <div>
                    <div className="mb-3 text-5xl">🧶</div>

                    <p className="font-medium text-gray-300">
                      Your pattern will appear here
                    </p>

                    <p className="mt-2 text-sm text-gray-500">
                      Upload an image and generate it on this device.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* SHUFFLE COLOURS */}
                  <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handleShuffleColours}
                      disabled={!result.is_local || isProcessing}
                      className="flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-4 text-base font-bold text-white shadow-lg hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="text-xl">🔀</span>
                      Shuffle Colours
                    </button>

                    <button
                      type="button"
                      onClick={handleUndoShuffle}
                      disabled={!previousResult}
                      className="flex items-center justify-center gap-2 rounded-xl border border-gray-600 bg-gray-800 px-5 py-4 text-base font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="text-xl">↶</span>
                      Undo Shuffle
                    </button>
                  </div>

                  {/* PREVIEW MODE BUTTONS */}
                  <div className="mb-4 flex flex-wrap gap-2">
                    {(
                      ["both", "original", "processed", "numbered"] as PreviewMode[]
                    ).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPreviewMode(mode)}
                        className={`rounded-lg px-3 py-2 text-sm capitalize ${
                          previewMode === mode
                            ? "bg-purple-600 text-white"
                            : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                        }`}
                      >
                        {mode === "both"
                          ? "Both images"
                          : mode === "original"
                            ? "Original"
                            : mode === "processed"
                              ? "Processed"
                              : "Outline with legend"}
                      </button>
                    ))}
                  </div>

                  {/* ZOOM CONTROLS */}
                  {previewMode !== "numbered" && (
                    <div className="mb-4 flex items-center gap-3">
                      <span className="text-sm text-gray-400">
                        Zoom
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setZoom((value) => Math.max(25, value - 25))
                        }
                        className="rounded bg-gray-800 px-3 py-1 hover:bg-gray-700"
                      >
                        −
                      </button>

                      <span className="min-w-12 text-center text-sm">
                        {zoom}%
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setZoom((value) => Math.min(200, value + 25))
                        }
                        className="rounded bg-gray-800 px-3 py-1 hover:bg-gray-700"
                      >
                        +
                      </button>

                      <button
                        type="button"
                        onClick={() => setZoom(100)}
                        className="rounded bg-gray-800 px-3 py-1 text-sm hover:bg-gray-700"
                      >
                        Reset
                      </button>
                    </div>
                  )}

                  {/* IMAGE PREVIEWS */}
                  <div className="overflow-auto rounded-xl bg-gray-950 p-3">
                    {previewMode === "both" && (
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <p className="mb-2 text-center text-sm text-gray-400">
                            Original image
                          </p>

                          <div className="flex min-h-48 items-center justify-center overflow-auto rounded-lg bg-gray-900 p-2">
                            <img
                              src={displayImage || ""}
                              alt="Original uploaded image"
                              className="max-h-[500px] max-w-full object-contain"
                              style={{ width: `${zoom}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <p className="mb-2 text-center text-sm text-gray-400">
                            Tufting pattern
                          </p>

                          <div className="flex min-h-48 items-center justify-center overflow-auto rounded-lg bg-gray-900 p-2">
                            {renderProcessedImage()}
                          </div>
                        </div>
                      </div>
                    )}

                    {previewMode === "original" && (
                      <div className="flex justify-center">
                        <img
                          src={displayImage || ""}
                          alt="Original uploaded image"
                          className="max-h-[650px] max-w-full object-contain"
                          style={{ width: `${zoom}%` }}
                        />
                      </div>
                    )}

                    {previewMode === "processed" && (
                      <div className="flex justify-center">
                        {renderProcessedImage()}
                      </div>
                    )}

                    {previewMode === "numbered" && (
                      <div>
                        <img
                          src={getPreviewUrl(result.numbered_outline_url)}
                          alt="Tufting outline with yarn colour legend"
                          className="mx-auto max-h-[750px] max-w-full object-contain"
                        />

                        <p className="mt-3 text-center text-xs text-gray-400">
                          The yarn legend lists the colours used in the pattern.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* IMAGE INFORMATION */}
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg bg-gray-800 p-3">
                      <p className="text-xs text-gray-400">Image width</p>
                      <p className="mt-1 font-semibold">
                        {result.image_dimensions.width}px
                      </p>
                    </div>

                    <div className="rounded-lg bg-gray-800 p-3">
                      <p className="text-xs text-gray-400">Image height</p>
                      <p className="mt-1 font-semibold">
                        {result.image_dimensions.height}px
                      </p>
                    </div>

                    <div className="rounded-lg bg-gray-800 p-3">
                      <p className="text-xs text-gray-400">Regions</p>
                      <p className="mt-1 font-semibold">
                        {result.total_regions}
                      </p>
                    </div>

                    <div className="rounded-lg bg-gray-800 p-3">
                      <p className="text-xs text-gray-400">Yarn colours</p>
                      <p className="mt-1 font-semibold">
                        {result.total_yarn_colours}
                      </p>
                    </div>
                  </div>

                  {/* PRINT PREVIEW */}
                  <div className="mt-6 rounded-2xl border border-gray-700 bg-gray-900 p-4">
                    <h3 className="mb-3 text-lg font-semibold">
                      Print Preview
                    </h3>

                    <div className="mb-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintPreviewType("colour")}
                        className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                          printPreviewType === "colour"
                            ? "bg-blue-700 text-white"
                            : "bg-gray-700 text-gray-300"
                        }`}
                      >
                        Colour Pattern
                      </button>

                      <button
                        type="button"
                        onClick={() => setPrintPreviewType("outline")}
                        className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                          printPreviewType === "outline"
                            ? "bg-green-700 text-white"
                            : "bg-gray-700 text-gray-300"
                        }`}
                      >
                        Outline with legend
                      </button>
                    </div>

                    <div className="flex justify-center rounded-xl bg-gray-800 p-5">
                      <div
                        className="relative flex items-center justify-center overflow-hidden bg-white shadow-xl"
                        style={{
                          width: "100%",
                          maxWidth: "320px",
                          aspectRatio: `${printPageWidth} / ${printPageHeight}`,
                        }}
                      >
                        <img
                          src={
                            printPreviewType === "colour"
                              ? getPreviewUrl(result.preview_url)
                              : getPreviewUrl(result.numbered_outline_url)
                          }
                          alt={
                            printPreviewType === "colour"
                              ? "Colour pattern print preview"
                              : "Numbered outline print preview"
                          }
                          className="h-[calc(100%-24px)] w-[calc(100%-24px)] object-contain"
                        />
                      </div>
                    </div>

                    <p className="mt-3 text-center text-xs text-gray-400">
                      {printPageWidth} cm × {printPageHeight} cm · {printOrientation}
                    </p>
                  </div>

                  {/* PRINT SETTINGS AND DOWNLOADS */}
                  <div className="mt-6 rounded-2xl border border-gray-700 bg-gray-900 p-4">
                    <h3 className="mb-4 text-lg font-semibold">
                      Print-Ready Pattern
                    </h3>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm">
                          Paper Size
                        </label>

                        <select
                          value={printPaperSize}
                          onChange={(e) => setPrintPaperSize(e.target.value)}
                          className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
                        >
                          <option value="A4">A4</option>
                          <option value="A3">A3</option>
                          <option value="A2">A2</option>
                          <option value="A1">A1</option>
                          <option value="A0">A0</option>
                          <option value="CUSTOM">Custom Size</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-2 block text-sm">
                          Orientation
                        </label>

                        <select
                          value={printOrientation}
                          onChange={(e) =>
                            setPrintOrientation(
                              e.target.value as "portrait" | "landscape"
                            )
                          }
                          className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
                        >
                          <option value="portrait">Portrait</option>
                          <option value="landscape">Landscape</option>
                        </select>
                      </div>
                    </div>

                    {printPaperSize === "CUSTOM" && (
                      <div className="mt-4 grid grid-cols-2 gap-4">
                        <div>
                          <label className="mb-2 block text-sm">
                            Width (cm)
                          </label>

                          <input
                            type="number"
                            min="1"
                            max="200"
                            value={customWidthCm}
                            onChange={(e) => setCustomWidthCm(e.target.value)}
                            className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-sm">
                            Height (cm)
                          </label>

                          <input
                            type="number"
                            min="1"
                            max="200"
                            value={customHeightCm}
                            onChange={(e) => setCustomHeightCm(e.target.value)}
                            className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
                          />
                        </div>
                      </div>
                    )}

                    <p className="mt-3 text-xs text-gray-400">
                      Print quality: 300 DPI. Pattern proportions are preserved.
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <a
                        href={result.preview_url}
                        download="tufting_colour_pattern.png"
                        className="rounded-xl bg-blue-700 px-4 py-3 text-center text-sm font-semibold hover:bg-blue-600"
                      >
                        Download Print Colour PNG
                      </a>

                      <a
                        href={result.numbered_outline_url}
                        download="tufting_numbered_outline.png"
                        className="rounded-xl bg-green-700 px-4 py-3 text-center text-sm font-semibold hover:bg-green-600"
                      >
                        Download Print Outline PNG
                      </a>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* YARN COLOUR MAPPING */}
            {result && (
              <>
                <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
                  <h2 className="mb-2 text-xl font-semibold">
                    Yarn colour mapping
                  </h2>

                  <p className="mb-4 text-sm text-gray-400">
                    These are the yarn colours used in your pattern.
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {uniqueYarnMapping.map((yarn) => (
                      <div
                        key={yarn.yarn_id}
                        className="rounded-xl border border-gray-700 bg-gray-800 p-3"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="h-10 w-10 shrink-0 rounded-lg border border-gray-500"
                            style={{ backgroundColor: yarn.yarn_hex }}
                          />

                          <div className="min-w-0">
                            <p className="font-semibold">{yarn.yarn_id}</p>
                            <p className="truncate text-sm text-gray-400">
                              {yarn.yarn_name}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3">
                          <label className="mb-1 block text-xs text-gray-400">
                            Replace with another yarn colour
                          </label>

                          <select
                            value={yarn.yarn_id}
                            disabled={isReplacing !== null || result.is_local}
                            onChange={(event) =>
                              replaceYarnColour(
                                yarn.yarn_id,
                                event.target.value
                              )
                            }
                            className="w-full rounded-lg border border-gray-600 bg-gray-950 px-3 py-2 text-sm text-white disabled:opacity-50"
                          >
                            {YARN_PALETTE.map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.id} - {option.name}
                              </option>
                            ))}
                          </select>

                          {isReplacing === yarn.yarn_id && (
                            <p className="mt-1 text-xs text-purple-300">
                              Replacing colour...
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* PROJECT INFORMATION */}
                <div className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
                  <h2 className="mb-3 text-xl font-semibold">
                    Project information
                  </h2>

                  <div className="space-y-2 text-sm text-gray-300">
                    <p>
                      <span className="text-gray-500">Image ID:</span>{" "}
                      <span className="break-all">{result.image_id}</span>
                    </p>

                    <p>
                      <span className="text-gray-500">Selected colours:</span>{" "}
                      {result.total_yarn_colours}
                    </p>

                    <p>
                      <span className="text-gray-500">Total regions:</span>{" "}
                      {result.total_regions}
                    </p>

                    <p>
                      <span className="text-gray-500">
                        Minimum region size:
                      </span>{" "}
                      {result.settings.minimum_region_size}
                    </p>
                  </div>

                  <a
                    href={result.project_json_url}
                    download={`${result.image_id}_project.json`}
                    className="mt-5 inline-flex rounded-lg bg-purple-700 px-4 py-3 text-sm font-semibold hover:bg-purple-600"
                  >
                    Download project JSON
                  </a>
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {/* FREE RECTANGLE CROP WINDOW */}
      {isCropOpen && image && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/90 p-3 sm:p-6">
          <div className="my-auto w-full max-w-4xl rounded-2xl border border-gray-700 bg-gray-900 p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">
                  Free crop selection
                </h2>

                <p className="mt-1 text-sm text-gray-400">
                  Drag inside the box to move it. Drag any corner or edge to resize it.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCropOpen(false)}
                className="rounded-lg bg-gray-800 px-3 py-2 hover:bg-gray-700"
              >
                ✕
              </button>
            </div>

            <div className="flex max-h-[65vh] min-h-[250px] items-center justify-center overflow-auto rounded-xl bg-black p-3">
              <div
                ref={cropFrameRef}
                className="relative inline-block max-w-full touch-none select-none"
                onPointerMove={moveCropDrag}
                onPointerUp={endCropDrag}
                onPointerCancel={endCropDrag}
              >
                <img
                  src={image}
                  alt="Image to crop"
                  draggable={false}
                  onLoad={(event) => {
                    setNaturalSize({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    });
                  }}
                  className="block max-h-[60vh] max-w-full object-contain"
                />

                <div
                  className="pointer-events-none absolute inset-0 bg-black/60"
                  style={{
                    clipPath: `polygon(
                      0% 0%, 100% 0%, 100% 100%, 0% 100%,
                      0% 0%,
                      ${cropRect.x * 100}% ${cropRect.y * 100}%,
                      ${cropRect.x * 100}% ${(cropRect.y + cropRect.h) * 100}%,
                      ${(cropRect.x + cropRect.w) * 100}% ${(cropRect.y + cropRect.h) * 100}%,
                      ${(cropRect.x + cropRect.w) * 100}% ${cropRect.y * 100}%,
                      ${cropRect.x * 100}% ${cropRect.y * 100}%
                    )`,
                  }}
                />

                <div
                  onPointerDown={(event) =>
                    beginCropDrag(event, "move")
                  }
                  className="absolute cursor-move border-2 border-white"
                  style={{
                    left: `${cropRect.x * 100}%`,
                    top: `${cropRect.y * 100}%`,
                    width: `${cropRect.w * 100}%`,
                    height: `${cropRect.h * 100}%`,
                  }}
                >
                  <div className="pointer-events-none absolute inset-0 border border-dashed border-black/70" />

                  {handles.map((handle) => (
                    <div
                      key={handle.mode}
                      onPointerDown={(event) =>
                        beginCropDrag(event, handle.mode)
                      }
                      className={`absolute z-10 h-4 w-4 rounded-sm border-2 border-purple-700 bg-white ${handle.className}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-gray-400">
                Selected area: {Math.round(cropRect.w * 100)}% wide ×{" "}
                {Math.round(cropRect.h * 100)}% high
              </p>

              <button
                type="button"
                onClick={() =>
                  setCropRect({
                    x: 0,
                    y: 0,
                    w: 1,
                    h: 1,
                  })
                }
                className="rounded-lg border border-gray-600 px-3 py-2 text-sm hover:bg-gray-800"
              >
                Select full image
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsCropOpen(false)}
                className="rounded-xl border border-gray-600 px-4 py-3 font-medium hover:bg-gray-800"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={applyCrop}
                disabled={!naturalSize.width || !naturalSize.height}
                className="rounded-xl bg-purple-600 px-4 py-3 font-semibold hover:bg-purple-500 disabled:opacity-50"
              >
                Apply crop
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
