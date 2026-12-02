
import cv2
import numpy as np
from sklearn.cluster import KMeans


def quantize_image(
    image: np.ndarray,
    n_colors: int = 10,
    max_samples: int = 50000,
    random_state: int = 42
):
    """
    Reduce an image to a fixed number of solid colours.

    Uses K-Means clustering in LAB colour space.

    Returns:
        quantized_image: Image containing reduced colours (BGR).
        palette: Array of selected colours (BGR).
        label_map: Region labels for every pixel.
    """

    if image is None or image.size == 0:
        raise ValueError("Invalid or empty image.")

    if image.ndim != 3 or image.shape[2] != 3:
        raise ValueError("Image must have 3 colour channels (BGR).")

    if n_colors < 2 or n_colors > 18:
        raise ValueError("Choose between 2 and 18 colours.")

    height, width = image.shape[:2]

    # Convert BGR image into LAB colour space.
    lab_image = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)

    pixels = lab_image.reshape(-1, 3).astype(np.float32)

    # Check how many unique colours exist.
    unique_pixels = np.unique(pixels, axis=0)

    if len(unique_pixels) < n_colors:
        raise ValueError(
            f"Image contains only {len(unique_pixels)} unique colours. "
            f"At least {n_colors} are required."
        )

    # Randomly sample pixels to make training faster.
    rng = np.random.default_rng(random_state)

    if len(pixels) > max_samples:
        sample_indices = rng.choice(
            len(pixels),
            size=max_samples,
            replace=False
        )
        training_pixels = pixels[sample_indices]
    else:
        training_pixels = pixels

    # Train K-Means clustering.
    model = KMeans(
        n_clusters=n_colors,
        random_state=random_state,
        n_init=3,
        max_iter=100
    )

    model.fit(training_pixels)

    # Assign every image pixel to its nearest colour cluster.
    labels = model.predict(pixels)

    # Get the representative LAB colours.
    lab_palette = np.clip(
        model.cluster_centers_,
        0,
        255
    ).astype(np.uint8)

    # Convert palette from LAB to BGR.
    palette = cv2.cvtColor(
        lab_palette.reshape(1, n_colors, 3),
        cv2.COLOR_LAB2BGR
    )[0]

    # Replace every pixel with its cluster colour.
    quantized_pixels = palette[labels]

    quantized_image = quantized_pixels.reshape(
        height,
        width,
        3
    )

    label_map = labels.reshape(height, width)

    return quantized_image, palette, label_map
