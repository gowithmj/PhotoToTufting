export type LocalYarn = {
  id: string;
  name: string;
  hex: string;
};

export type LocalPattern = {
  previewUrl: string;
  outlineUrl: string;
  width: number;
  height: number;
  yarns: LocalYarn[];
};

const MAX_DIMENSION = 960;

function hexToRgb(hex: string) {
  const value = hex.slice(1);
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.src = url;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This phone cannot read the selected image."));
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function createLocalPattern(
  file: File,
  yarns: LocalYarn[],
): Promise<LocalPattern> {
  const image = await loadImage(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) throw new Error("Could not prepare local image processing.");

  canvas.width = width;
  canvas.height = height;
  context.drawImage(image, 0, 0, width, height);

  const imageData = context.getImageData(0, 0, width, height);
  const output = context.createImageData(width, height);
  const labels = new Uint8Array(width * height);
  const rgbYarns = yarns.map((yarn) => hexToRgb(yarn.hex));
  const used = new Set<number>();

  for (let pixel = 0; pixel < labels.length; pixel += 1) {
    const offset = pixel * 4;
    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;

    for (let index = 0; index < rgbYarns.length; index += 1) {
      const [red, green, blue] = rgbYarns[index];
      const distance =
        (imageData.data[offset] - red) ** 2 +
        (imageData.data[offset + 1] - green) ** 2 +
        (imageData.data[offset + 2] - blue) ** 2;

      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    }

    labels[pixel] = closestIndex;
    used.add(closestIndex);
    const [red, green, blue] = rgbYarns[closestIndex];
    output.data[offset] = red;
    output.data[offset + 1] = green;
    output.data[offset + 2] = blue;
    output.data[offset + 3] = 255;
  }

  context.putImageData(output, 0, 0);
  const previewUrl = canvas.toDataURL("image/png");
  const outline = document.createElement("canvas");
  const outlineContext = outline.getContext("2d");

  if (!outlineContext) throw new Error("Could not create the local outline.");

  const legendHeight = Math.max(70, Math.ceil(yarns.length / 4) * 28 + 28);
  outline.width = width;
  outline.height = height + legendHeight;
  outlineContext.fillStyle = "white";
  outlineContext.fillRect(0, 0, outline.width, outline.height);
  const outlineData = outlineContext.createImageData(width, height);

  for (let pixel = 0; pixel < labels.length; pixel += 1) {
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    const isBoundary =
      (x > 0 && labels[pixel - 1] !== labels[pixel]) ||
      (y > 0 && labels[pixel - width] !== labels[pixel]);
    const offset = pixel * 4;
    const colour = isBoundary ? 0 : 255;
    outlineData.data[offset] = colour;
    outlineData.data[offset + 1] = colour;
    outlineData.data[offset + 2] = colour;
    outlineData.data[offset + 3] = 255;
  }

  outlineContext.putImageData(outlineData, 0, 0);
  outlineContext.font = "14px Arial";
  outlineContext.fillStyle = "black";
  [...used].forEach((index, position) => {
    const column = position % 4;
    const row = Math.floor(position / 4);
    const x = 10 + column * (width / 4);
    const y = height + 24 + row * 28;
    outlineContext.fillStyle = yarns[index].hex;
    outlineContext.fillRect(x, y - 14, 16, 16);
    outlineContext.strokeStyle = "black";
    outlineContext.strokeRect(x, y - 14, 16, 16);
    outlineContext.fillStyle = "black";
    outlineContext.fillText(`${position + 1}. ${yarns[index].name}`, x + 22, y);
  });

  return {
    previewUrl,
    outlineUrl: outline.toDataURL("image/png"),
    width,
    height,
    yarns: [...used].map((index) => yarns[index]),
  };
}
