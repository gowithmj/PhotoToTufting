import cv2
import numpy as np


def cleanup_regions(
    label_map: np.ndarray,
    min_region_size: int = 50,
    connectivity: int = 8
):
    """
    Remove tiny colour regions by merging them into
    the most common neighbouring colour.

    Returns:
        cleaned_map: Updated colour label map.
    """

    if label_map is None or label_map.size == 0:
        raise ValueError("Invalid or empty label map.")

    if label_map.ndim != 2:
        raise ValueError("Label map must be a 2D array.")

    if min_region_size < 1:
        raise ValueError("Minimum region size must be positive.")

    if connectivity not in (4, 8):
        raise ValueError("Connectivity must be 4 or 8.")

    cleaned_map = label_map.copy()

    kernel = np.ones((3, 3), dtype=np.uint8)

    if connectivity == 4:
        kernel[0, 0] = 0
        kernel[0, 2] = 0
        kernel[2, 0] = 0
        kernel[2, 2] = 0

    # Repeat passes so that small regions can merge progressively.
    max_passes = 10

    for _ in range(max_passes):

        changed = False

        for colour_id in np.unique(cleaned_map):

            mask = (
                cleaned_map == colour_id
            ).astype(np.uint8)

            count, components, stats, _ = (
                cv2.connectedComponentsWithStats(
                    mask,
                    connectivity=connectivity
                )
            )

            for component_id in range(1, count):

                area = int(
                    stats[component_id, cv2.CC_STAT_AREA]
                )

                if area >= min_region_size:
                    continue

                region_mask = (
                    components == component_id
                )

                # Find the surrounding colours.
                expanded = cv2.dilate(
                    region_mask.astype(np.uint8),
                    kernel,
                    iterations=1
                )

                boundary = (
                    (expanded > 0) &
                    (~region_mask)
                )

                neighbours = cleaned_map[boundary]

                if neighbours.size == 0:
                    continue

                # Ignore the current colour.
                neighbours = neighbours[
                    neighbours != colour_id
                ]

                if neighbours.size == 0:
                    continue

                # Select the most common neighbouring colour.
                values, counts = np.unique(
                    neighbours,
                    return_counts=True
                )

                replacement_colour = values[
                    np.argmax(counts)
                ]

                cleaned_map[region_mask] = replacement_colour

                changed = True

        if not changed:
            break

    return cleaned_map
