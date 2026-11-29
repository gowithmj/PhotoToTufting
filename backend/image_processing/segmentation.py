import cv2
import numpy as np


def segment_image(
    label_map: np.ndarray,
    min_region_size: int = 30
):
    """
    Identify connected colour regions in a quantized image.

    Each connected region receives a unique region ID.

    Returns:
        region_map: Image containing unique region IDs.
        regions: Metadata about each detected region.
    """

    if label_map is None or label_map.size == 0:
        raise ValueError("Invalid or empty label map.")

    if label_map.ndim != 2:
        raise ValueError("Label map must be a 2D array.")

    if min_region_size < 1:
        raise ValueError("Minimum region size must be positive.")

    height, width = label_map.shape

    region_map = np.zeros(
        (height, width),
        dtype=np.int32
    )

    regions = []
    next_region_id = 1

    unique_labels = np.unique(label_map)

    for colour_id in unique_labels:

        colour_mask = (
            label_map == colour_id
        ).astype(np.uint8)

        count, component_map, stats, centroids = (
            cv2.connectedComponentsWithStats(
                colour_mask,
                connectivity=8
            )
        )

        for component_id in range(1, count):

            area = int(
                stats[component_id, cv2.CC_STAT_AREA]
            )

            if area < min_region_size:
                continue

            x = int(
                stats[component_id, cv2.CC_STAT_LEFT]
            )

            y = int(
                stats[component_id, cv2.CC_STAT_TOP]
            )

            w = int(
                stats[component_id, cv2.CC_STAT_WIDTH]
            )

            h = int(
                stats[component_id, cv2.CC_STAT_HEIGHT]
            )

            region_mask = (
                component_map == component_id
            )

            region_map[region_mask] = next_region_id

            regions.append({
                "region_id": next_region_id,
                "colour_id": int(colour_id),
                "area": area,
                "bounding_box": {
                    "x": x,
                    "y": y,
                    "width": w,
                    "height": h
                },
                "centroid": {
                    "x": float(centroids[component_id][0]),
                    "y": float(centroids[component_id][1])
                }
            })

            next_region_id += 1

    return region_map, regions