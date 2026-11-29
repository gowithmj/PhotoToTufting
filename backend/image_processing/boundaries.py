import cv2
import numpy as np


def generate_boundaries(
    region_map: np.ndarray,
    min_area: int = 1,
    simplify_tolerance: float = 1.5
):
    """
    Generate polygon boundaries using existing region IDs.

    Region IDs are preserved from segmentation.
    Pixel area is used instead of contour area
    to avoid losing thin regions.
    """

    if region_map is None or region_map.size == 0:
        raise ValueError("Invalid or empty region map.")

    if region_map.ndim != 2:
        raise ValueError("Region map must be a 2D array.")

    if min_area < 1:
        raise ValueError("Minimum area must be positive.")

    if simplify_tolerance < 0:
        raise ValueError("Simplification tolerance cannot be negative.")

    height, width = region_map.shape

    boundaries = []

    for region_id in np.unique(region_map):

        if region_id == 0:
            continue

        mask = (
            region_map == region_id
        ).astype(np.uint8) * 255

        pixel_area = int(cv2.countNonZero(mask))

        if pixel_area < min_area:
            continue

        contours, hierarchy = cv2.findContours(
            mask,
            cv2.RETR_EXTERNAL,
            cv2.CHAIN_APPROX_SIMPLE
        )

        for contour in contours:

            polygon = cv2.approxPolyDP(
                contour,
                simplify_tolerance,
                True
            )

            points = [
                {
                    "x": int(point[0][0]),
                    "y": int(point[0][1])
                }
                for point in polygon
            ]

            x, y, w, h = cv2.boundingRect(contour)

            boundaries.append({
                "region_id": int(region_id),
                "area": pixel_area,
                "contour_area": float(cv2.contourArea(contour)),
                "geometry_type": (
                    "polygon" if len(points) >= 3 else "line"
                ),
                "bounding_box": {
                    "x": int(x),
                    "y": int(y),
                    "width": int(w),
                    "height": int(h)
                },
                "polygon": points
            })

    return {
        "image_width": int(width),
        "image_height": int(height),
        "total_regions": len(boundaries),
        "boundaries": boundaries
    }