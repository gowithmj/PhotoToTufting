
import json
import cv2
import numpy as np

from pathlib import Path
from scipy.optimize import linear_sum_assignment


def load_yarn_palette(palette_path=None, selected_yarn_ids=None):
    """
    Load the standard yarn palette.
    Optionally filter it to only the yarn IDs selected by the user.
    """

    if palette_path is None:
        palette_path = (
            Path(__file__).resolve().parent.parent
            / "palettes"
            / "standard_yarn.json"
        )

    with open(palette_path, "r", encoding="utf-8") as file:
        data = json.load(file)

    colors = data.get("colors", [])

    if not colors:
        raise ValueError("Yarn palette is empty.")

    if selected_yarn_ids is not None:
        if not 2 <= len(selected_yarn_ids) <= 18:
            raise ValueError("Select between 2 and 18 yarn colours.")

        if len(set(selected_yarn_ids)) != len(selected_yarn_ids):
            raise ValueError("Duplicate yarn colour selections are not allowed.")

        available_ids = {color["id"] for color in colors}
        unknown_ids = set(selected_yarn_ids) - available_ids

        if unknown_ids:
            raise ValueError(
                f"Unknown yarn IDs: {', '.join(sorted(unknown_ids))}"
            )

        selected_set = set(selected_yarn_ids)
        colors = [
            color for color in colors
            if color["id"] in selected_set
        ]

    yarn_colors = []
    seen_ids = set()

    for color in colors:
        hex_value = color["hex"].lstrip("#")

        if len(hex_value) != 6:
            raise ValueError(f"Invalid HEX colour: {color['hex']}")

        if color["id"] in seen_ids:
            raise ValueError(f"Duplicate yarn ID: {color['id']}")

        seen_ids.add(color["id"])

        red = int(hex_value[0:2], 16)
        green = int(hex_value[2:4], 16)
        blue = int(hex_value[4:6], 16)

        yarn_colors.append({
            "id": color["id"],
            "name": color["name"],
            "hex": color["hex"],
            "bgr": [blue, green, red]
        })

    if not yarn_colors:
        raise ValueError("No yarn colours available.")

    return yarn_colors


def match_yarn_palette(source_palette, yarn_colors):
    """
    Match source colours to the selected yarn palette.
    """

    if source_palette is None or len(source_palette) == 0:
        raise ValueError("Source colour palette is empty.")

    if not yarn_colors:
        raise ValueError("No yarn colours available.")

    source_palette = np.asarray(
        source_palette,
        dtype=np.uint8
    ).reshape(-1, 1, 3)

    yarn_bgr = np.array(
        [color["bgr"] for color in yarn_colors],
        dtype=np.uint8
    )

    source_lab = cv2.cvtColor(
        source_palette,
        cv2.COLOR_BGR2LAB
    ).reshape(-1, 3).astype(np.float32)

    yarn_lab = cv2.cvtColor(
        yarn_bgr.reshape(1, -1, 3),
        cv2.COLOR_BGR2LAB
    ).reshape(-1, 3).astype(np.float32)

    distance_matrix = np.linalg.norm(
        source_lab[:, np.newaxis, :] -
        yarn_lab[np.newaxis, :, :],
        axis=2
    )

    source_count = len(source_lab)
    yarn_count = len(yarn_colors)

    assignments = np.full(source_count, -1, dtype=int)

    if source_count <= yarn_count:
        source_indices, yarn_indices = linear_sum_assignment(
            distance_matrix
        )
        assignments[source_indices] = yarn_indices

    else:
        source_indices, yarn_indices = linear_sum_assignment(
            distance_matrix.T
        )
        assignments[source_indices] = yarn_indices

        for source_index in range(source_count):
            if assignments[source_index] == -1:
                assignments[source_index] = int(
                    np.argmin(distance_matrix[source_index])
                )

    matched_palette = []
    mapping = []

    for source_index, yarn_index in enumerate(assignments):
        selected_yarn = yarn_colors[int(yarn_index)]

        matched_palette.append(selected_yarn["bgr"])

        mapping.append({
            "source_color_id": source_index,
            "yarn_id": selected_yarn["id"],
            "yarn_name": selected_yarn["name"],
            "yarn_hex": selected_yarn["hex"],
            "color_distance": round(
                float(distance_matrix[source_index, yarn_index]),
                2
            )
        })

    return (
        np.array(matched_palette, dtype=np.uint8),
        mapping
    )
