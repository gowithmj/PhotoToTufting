import cv2
import numpy as np


def preprocess_image(
    image: np.ndarray,
    max_dimension: int = 1200
) -> np.ndarray:
    """
    Prepare an uploaded photograph for tufting conversion.

    Steps:
    1. Validate the image.
    2. Resize while maintaining aspect ratio.
    3. Reduce noise.
    """

    if image is None or not isinstance(image, np.ndarray):
        raise ValueError("Invalid image. Please upload a valid photograph.")

    if image.size == 0:
        raise ValueError("The uploaded image is empty.")

    if image.ndim not in (2, 3):
        raise ValueError("Unsupported image format.")

    if image.ndim == 3 and image.shape[2] not in (3, 4):
        raise ValueError("Image must have 3 or 4 channels.")

    height, width = image.shape[:2]

    if height == 0 or width == 0:
        raise ValueError("Image dimensions are invalid.")

    # Resize only when the image exceeds the maximum dimension.
    scale = min(1.0, max_dimension / max(height, width))

    if scale < 1.0:
        new_width = int(width * scale)
        new_height = int(height * scale)

        image = cv2.resize(
            image,
            (new_width, new_height),
            interpolation=cv2.INTER_AREA
        )

    # Convert grayscale to BGR.
    if image.ndim == 2:
        image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)

    # Remove alpha channel if present.
    elif image.shape[2] == 4:
        image = cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)

    # Apply gentle noise reduction.
    processed = cv2.GaussianBlur(
        image,
        (3, 3),
        0
    )

    return processed