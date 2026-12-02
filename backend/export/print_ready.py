from pathlib import Path

import cv2
import numpy as np
from PIL import Image


DPI = 300

PAPER_SIZES_MM = {
    "A4": (210, 297),
    "A3": (297, 420),
    "A2": (420, 594),
    "A1": (594, 841),
    "A0": (841, 1189),
}


def cm_to_pixels(value: float) -> int:
    return round((value / 2.54) * DPI)


def create_print_image(
    image: np.ndarray,
    width_cm: float,
    height_cm: float,
    output_path: str | Path,
    background=(255, 255, 255),
):
    if width_cm <= 0 or height_cm <= 0:
        raise ValueError("Width and height must be greater than zero.")

    if width_cm > 200 or height_cm > 200:
        raise ValueError("Maximum print dimension is 200 cm.")

    page_width = cm_to_pixels(width_cm)
    page_height = cm_to_pixels(height_cm)

    if page_width * page_height > 100_000_000:
        raise ValueError("Selected print size is too large.")

    source_height, source_width = image.shape[:2]

    # Leave a 1 cm margin around the pattern.
    margin = cm_to_pixels(1)

    available_width = page_width - (2 * margin)
    available_height = page_height - (2 * margin)

    if available_width <= 0 or available_height <= 0:
        raise ValueError("The selected page is too small.")

    # Preserve the original pattern proportions.
    scale = min(
        available_width / source_width,
        available_height / source_height,
    )

    new_width = max(1, round(source_width * scale))
    new_height = max(1, round(source_height * scale))

    resized = cv2.resize(
        image,
        (new_width, new_height),
        interpolation=cv2.INTER_NEAREST,
    )

    page = np.full(
        (page_height, page_width, 3),
        background,
        dtype=np.uint8,
    )

    x = (page_width - new_width) // 2
    y = (page_height - new_height) // 2

    page[
        y:y + new_height,
        x:x + new_width,
    ] = resized

    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    # Save PNG with 300 DPI metadata.
    Image.fromarray(
        cv2.cvtColor(page, cv2.COLOR_BGR2RGB)
    ).save(
        output_path,
        format="PNG",
        dpi=(DPI, DPI),
    )

    return output_path