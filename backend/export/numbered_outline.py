
import cv2
import numpy as np
from pathlib import Path
import math


def generate_numbered_outline(
    region_map: np.ndarray,
    regions: list,
    yarn_mapping: list,
    output_path: str | Path
):
    """
    Generate a numbered tufting outline.

    Main object occupies most of the page.
    Compact yarn legend is placed in a strip at the bottom.
    Regions using the same yarn colour share one number.
    """

    if region_map is None or region_map.size == 0:
        raise ValueError("Invalid region map.")

    height, width = region_map.shape

    outline = np.full((height, width, 3), 255, dtype=np.uint8)

    yarn_lookup = {
        int(item["source_color_id"]): item
        for item in yarn_mapping
    }

    yarn_numbers = {}
    legend_items = []

    for item in yarn_mapping:
        yarn_id = item["yarn_id"]

        if yarn_id not in yarn_numbers:
            number = len(yarn_numbers) + 1
            yarn_numbers[yarn_id] = number

            legend_items.append({
                "number": number,
                "yarn_id": yarn_id,
                "yarn_name": item["yarn_name"],
                "yarn_hex": item["yarn_hex"]
            })

    # Draw region boundaries and numbers.
    for region in regions:
        region_id = int(region["region_id"])
        colour_id = int(region["colour_id"])

        if colour_id not in yarn_lookup:
            continue

        yarn = yarn_lookup[colour_id]
        number = yarn_numbers[yarn["yarn_id"]]

        mask = (region_map == region_id).astype(np.uint8)

        if not np.any(mask):
            continue

        contours, _ = cv2.findContours(
            mask,
            cv2.RETR_EXTERNAL,
            cv2.CHAIN_APPROX_SIMPLE
        )

        cv2.drawContours(
            outline,
            contours,
            -1,
            (0, 0, 0),
            1
        )

        distance = cv2.distanceTransform(
            mask,
            cv2.DIST_L2,
            5
        )

        _, max_distance, _, max_location = cv2.minMaxLoc(distance)

        center_x, center_y = max_location

        if max_distance < 5:
            continue

        label = str(number)
        font = cv2.FONT_HERSHEY_SIMPLEX

        font_scale = min(
            0.55,
            max(0.25, max_distance / 12)
        )

        thickness = 1

        text_size, _ = cv2.getTextSize(
            label,
            font,
            font_scale,
            thickness
        )

        text_x = int(center_x - text_size[0] / 2)
        text_y = int(center_y + text_size[1] / 2)

        cv2.putText(
            outline,
            label,
            (text_x, text_y),
            font,
            font_scale,
            (0, 0, 0),
            thickness,
            cv2.LINE_AA
        )

    # Compact bottom legend.
    legend_count = len(legend_items)

    columns = min(6, max(1, math.ceil(math.sqrt(legend_count * 2))))
    rows = max(1, math.ceil(legend_count / columns))

    legend_height = max(
        60,
        round(height * 0.10)
    )

    row_height = legend_height / rows
    cell_width = width / columns

    final_image = np.full(
        (height + legend_height, width, 3),
        255,
        dtype=np.uint8
    )

    # Main object uses the full original image area.
    final_image[:height, :width] = outline

    # Thin divider above legend.
    cv2.line(
        final_image,
        (0, height),
        (width, height),
        (0, 0, 0),
        2
    )

    # Draw compact legend entries.
    for index, item in enumerate(legend_items):
        row = index // columns
        column = index % columns

        x = int(column * cell_width + cell_width * 0.04)
        y = int(height + row * row_height + row_height * 0.68)

        number = item["number"]
        yarn_id = item["yarn_id"]
        yarn_name = item["yarn_name"]

        hex_value = item["yarn_hex"].lstrip("#")

        if len(hex_value) != 6:
            continue

        red = int(hex_value[0:2], 16)
        green = int(hex_value[2:4], 16)
        blue = int(hex_value[4:6], 16)

        font = cv2.FONT_HERSHEY_SIMPLEX
        font_scale = max(0.25, min(0.38, width / 3500))
        thickness = 1

        # Number.
        cv2.putText(
            final_image,
            str(number),
            (x, y),
            font,
            font_scale,
            (0, 0, 0),
            thickness,
            cv2.LINE_AA
        )

        # Colour swatch.
        swatch_x = x + 25
        swatch_y = int(y - row_height * 0.55)

        cv2.rectangle(
            final_image,
            (swatch_x, swatch_y),
            (swatch_x + 20, swatch_y + 16),
            (blue, green, red),
            -1
        )

        cv2.rectangle(
            final_image,
            (swatch_x, swatch_y),
            (swatch_x + 20, swatch_y + 16),
            (0, 0, 0),
            1
        )

        # Yarn ID and name.
        text = f"{yarn_id} {yarn_name}"

        cv2.putText(
            final_image,
            text,
            (swatch_x + 27, y),
            font,
            font_scale,
            (0, 0, 0),
            thickness,
            cv2.LINE_AA
        )

    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    success = cv2.imwrite(str(output_path), final_image)

    if not success:
        raise ValueError("Could not save numbered outline.")

    return output_path
