import json
from pathlib import Path

import numpy as np


def json_safe(value):
    """Convert NumPy values into JSON-compatible values."""

    if isinstance(value, np.ndarray):
        return value.tolist()

    if isinstance(value, np.integer):
        return int(value)

    if isinstance(value, np.floating):
        return float(value)

    if isinstance(value, np.bool_):
        return bool(value)

    if isinstance(value, dict):
        return {
            str(key): json_safe(item)
            for key, item in value.items()
        }

    if isinstance(value, (list, tuple)):
        return [json_safe(item) for item in value]

    return value


def save_project_json(
    image_id,
    image_dimensions,
    settings,
    yarn_mapping,
    regions,
    boundaries,
    output_dir
):
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    project_data = {
        "image_id": image_id,
        "image_dimensions": image_dimensions,
        "settings": settings,
        "total_regions": len(regions),
        "total_yarn_colours": len(yarn_mapping),
        "yarn_mapping": yarn_mapping,
        "regions": regions,
        "boundaries": boundaries
    }

    output_path = output_dir / f"{image_id}_project.json"

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(
            json_safe(project_data),
            file,
            indent=4
        )

    return output_path