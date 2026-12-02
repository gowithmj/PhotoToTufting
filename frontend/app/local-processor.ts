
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
  totalRegions: number;
  yarns: LocalYarn[];
};

type Region = {
  id: number;
  colour: number;
  area: number;
  centerX: number;
  centerY: number;
};

const MAX_DIMENSION = 960;
const MAX_MERGE_ROUNDS = 20;

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");

  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.src = url;

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new Error("This browser cannot read the selected image."));
    });

    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function findRegions(
  labels: Uint8Array,
  width: number,
  height: number,
): { regionLabels: Int32Array; regions: Region[] } {
  const pixelCount = width * height;
  const regionLabels = new Int32Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  const regions: Region[] = [];

  let nextRegionId = 0;

  for (let start = 0; start < pixelCount; start++) {
    if (regionLabels[start] !== 0) continue;

    const colour = labels[start];
    const regionId = ++nextRegionId;

    let head = 0;
    let tail = 0;
    let sumX = 0;
    let sumY = 0;

    queue[tail++] = start;
    regionLabels[start] = regionId;

    while (head < tail) {
      const current = queue[head++];
      const x = current % width;
      const y = Math.floor(current / width);

      sumX += x;
      sumY += y;

      const neighbours = [
        x > 0 ? current - 1 : -1,
        x < width - 1 ? current + 1 : -1,
        y > 0 ? current - width : -1,
        y < height - 1 ? current + width : -1,
      ];

      for (const next of neighbours) {
        if (
          next >= 0 &&
          regionLabels[next] === 0 &&
          labels[next] === colour
        ) {
          regionLabels[next] = regionId;
          queue[tail++] = next;
        }
      }
    }

    regions.push({
      id: regionId,
      colour,
      area: tail,
      centerX: sumX / tail,
      centerY: sumY / tail,
    });
  }

  return { regionLabels, regions };
}

function mergeSmallRegions(
  labels: Uint8Array,
  width: number,
  height: number,
  minimumSize: number,
): { regionLabels: Int32Array; regions: Region[] } {
  let result = findRegions(labels, width, height);

  if (minimumSize <= 1) return result;

  for (let round = 0; round < MAX_MERGE_ROUNDS; round++) {
    const { regionLabels, regions } = result;

    const smallRegions = regions.filter(
      (region) => region.area < minimumSize,
    );

    if (smallRegions.length === 0) break;

    // Count shared boundaries between neighbouring regions.
    const boundaries = new Map<string, number>();

    function addBoundary(a: number, b: number) {
      if (a === b || a === 0 || b === 0) return;

      const low = Math.min(a, b);
      const high = Math.max(a, b);
      const key = `${low},${high}`;

      boundaries.set(key, (boundaries.get(key) || 0) + 1);
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pixel = y * width + x;
        const current = regionLabels[pixel];

        if (x < width - 1) {
          addBoundary(current, regionLabels[pixel + 1]);
        }

        if (y < height - 1) {
          addBoundary(current, regionLabels[pixel + width]);
        }
      }
    }

    const bestNeighbours = new Map<
      number,
      { target: number; shared: number }
    >();

    for (const [key, shared] of boundaries) {
      const [a, b] = key.split(",").map(Number);

      for (const [source, target] of [
        [a, b],
        [b, a],
      ]) {
        const sourceRegion = regions[source - 1];

        if (!sourceRegion || sourceRegion.area >= minimumSize) {
          continue;
        }

        const currentBest = bestNeighbours.get(source);

        if (!currentBest || shared > currentBest.shared) {
          bestNeighbours.set(source, {
            target,
            shared,
          });
        }
      }
    }

    if (bestNeighbours.size === 0) break;

    // Change each small region to its best neighbouring colour.
    const replacements = new Map<number, number>();

    for (const [source, neighbour] of bestNeighbours) {
      const targetRegion = regions[neighbour.target - 1];

      if (targetRegion) {
        replacements.set(source, targetRegion.colour);
      }
    }

    if (replacements.size === 0) break;

    for (let pixel = 0; pixel < regionLabels.length; pixel++) {
      const replacement = replacements.get(regionLabels[pixel]);

      if (replacement !== undefined) {
        labels[pixel] = replacement;
      }
    }

    // Recalculate connected regions after merging.
    result = findRegions(labels, width, height);
  }

  return result;
}

export async function createLocalPattern(
  file: File,
  yarns: LocalYarn[],
  minimumRegionSize = 50,
): Promise<LocalPattern> {
  if (yarns.length < 2 || yarns.length > 18) {
    throw new Error("Select between 2 and 18 yarn colours.");
  }

  const image = await loadImage(file);

  const scale = Math.min(
    1,
    MAX_DIMENSION /
      Math.max(image.naturalWidth, image.naturalHeight),
  );

  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d", {
    willReadFrequently: true,
  });

  if (!context) {
    throw new Error("Could not prepare local image processing.");
  }

  context.drawImage(image, 0, 0, width, height);

  const imageData = context.getImageData(0, 0, width, height);
  const output = context.createImageData(width, height);

  const pixelCount = width * height;
  const labels = new Uint8Array(pixelCount);
  const rgbYarns = yarns.map((yarn) => hexToRgb(yarn.hex));

  // STEP 1: Match pixels to selected yarn colours.

  for (let pixel = 0; pixel < pixelCount; pixel++) {
    const offset = pixel * 4;

    let closestIndex = 0;
    let closestDistance = Infinity;

    for (let index = 0; index < rgbYarns.length; index++) {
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
  }

  // STEP 2: Merge regions smaller than the selected minimum size.

  const safeMinimumSize = Math.max(
    1,
    Math.floor(minimumRegionSize),
  );

  const { regionLabels, regions } = mergeSmallRegions(
    labels,
    width,
    height,
    safeMinimumSize,
  );

  // STEP 3: Create final processed colour image.

  const used = new Set<number>();

  for (let pixel = 0; pixel < pixelCount; pixel++) {
    const offset = pixel * 4;
    const colourIndex = labels[pixel];

    used.add(colourIndex);

    const [red, green, blue] = rgbYarns[colourIndex];

    output.data[offset] = red;
    output.data[offset + 1] = green;
    output.data[offset + 2] = blue;
    output.data[offset + 3] = 255;
  }

  context.putImageData(output, 0, 0);

  const previewUrl = canvas.toDataURL("image/png");

  // STEP 4: Create numbered outline.

  const usedYarns = [...used]
    .sort((a, b) => a - b)
    .map((index) => yarns[index]);

  const legendColumns = 2;
  const legendRows = Math.ceil(usedYarns.length / legendColumns);
  const legendHeight = Math.max(80, legendRows * 30 + 35);

  const outline = document.createElement("canvas");
  outline.width = width;
  outline.height = height + legendHeight;

  const outlineContext = outline.getContext("2d");

  if (!outlineContext) {
    throw new Error("Could not create the local outline.");
  }

  outlineContext.fillStyle = "#FFFFFF";
  outlineContext.fillRect(0, 0, outline.width, outline.height);

  const outlineData = outlineContext.createImageData(width, height);

  // Draw region boundaries.

  for (let pixel = 0; pixel < pixelCount; pixel++) {
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    const current = regionLabels[pixel];

    const boundary =
      (x > 0 && regionLabels[pixel - 1] !== current) ||
      (x < width - 1 && regionLabels[pixel + 1] !== current) ||
      (y > 0 && regionLabels[pixel - width] !== current) ||
      (y < height - 1 && regionLabels[pixel + width] !== current);

    const offset = pixel * 4;
    const value = boundary ? 0 : 255;

    outlineData.data[offset] = value;
    outlineData.data[offset + 1] = value;
    outlineData.data[offset + 2] = value;
    outlineData.data[offset + 3] = 255;
  }

  outlineContext.putImageData(outlineData, 0, 0);

  // Draw region numbers where there is enough space.

  outlineContext.textAlign = "center";
  outlineContext.textBaseline = "middle";
  outlineContext.font = "bold 11px Arial";

  for (const region of regions) {
    if (region.area < safeMinimumSize) continue;

    outlineContext.fillStyle = "white";
    outlineContext.fillRect(
      region.centerX - 10,
      region.centerY - 7,
      20,
      14,
    );

    outlineContext.fillStyle = "black";
    outlineContext.fillText(
      String(region.id),
      region.centerX,
      region.centerY,
    );
  }

  // STEP 5: Draw yarn colour legend.

  outlineContext.textAlign = "left";
  outlineContext.textBaseline = "alphabetic";
  outlineContext.font = "12px Arial";

  usedYarns.forEach((yarn, index) => {
    const column = index % legendColumns;
    const row = Math.floor(index / legendColumns);

    const x = 10 + column * (width / legendColumns);
    const y = height + 22 + row * 30;

    outlineContext.fillStyle = yarn.hex;
    outlineContext.fillRect(x, y - 13, 16, 16);

    outlineContext.strokeStyle = "black";
    outlineContext.strokeRect(x, y - 13, 16, 16);

    outlineContext.fillStyle = "black";
    outlineContext.fillText(
      `${yarn.id} - ${yarn.name}`,
      x + 23,
      y,
    );
  });

  return {
    previewUrl,
    outlineUrl: outline.toDataURL("image/png"),
    width,
    height,
    totalRegions: regions.length,
    yarns: usedYarns,
  };
}
