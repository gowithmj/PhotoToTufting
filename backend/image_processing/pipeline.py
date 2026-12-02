
import cv2
import numpy as np

from image_processing.preprocess import preprocess_image
from image_processing.quantization import quantize_image
from image_processing.cleanup import cleanup_regions
from image_processing.segmentation import segment_image

from image_processing.yarn_matching import (
    load_yarn_palette,
    match_yarn_palette
)

from image_processing.boundaries import generate_boundaries


def process_image(
    image: np.ndarray,
    n_colors: int = 10,
    min_region_size: int = 50,
    max_dimension: int = 1200,
    selected_yarn_ids: list[str] | None = None
):

    # STEP 1: Preprocess photograph
    processed_image = preprocess_image(
        image,
        max_dimension=max_dimension
    )

    # STEP 2: Reduce photograph colours
    quantized_image, source_palette, label_map = quantize_image(
        processed_image,
        n_colors=n_colors
    )

    # STEP 3: Clean small colour regions
    cleaned_map = cleanup_regions(
        label_map,
        min_region_size=min_region_size
    )

    # STEP 4: Generate unique region IDs
    region_map, regions = segment_image(
        cleaned_map,
        min_region_size=min_region_size
    )

    # STEP 5: Load and match selected yarn colours
    yarn_palette = load_yarn_palette(
        selected_yarn_ids=selected_yarn_ids
    )

    matched_palette, yarn_mapping = match_yarn_palette(
        source_palette,
        yarn_palette
    )

    # STEP 6: Generate boundaries
    boundaries = generate_boundaries(
        region_map,
        min_area=1
    )

    # STEP 7: Create lookup tables
    region_lookup = {
        region["region_id"]: region
        for region in regions
    }

    yarn_lookup = {
        item["source_color_id"]: item
        for item in yarn_mapping
    }

    # STEP 8: Attach colour and yarn information
    for boundary in boundaries["boundaries"]:

        region_id = boundary["region_id"]
        region = region_lookup.get(region_id)

        if region is None:
            continue

        colour_id = region["colour_id"]
        yarn = yarn_lookup.get(colour_id)

        boundary["colour_id"] = colour_id

        if yarn is not None:
            boundary["yarn_id"] = yarn["yarn_id"]
            boundary["yarn_name"] = yarn["yarn_name"]
            boundary["yarn_hex"] = yarn["yarn_hex"]

    # STEP 9: Build final yarn-colour preview
    preview = matched_palette[cleaned_map]

    return {
        "processed_image": processed_image,
        "quantized_image": quantized_image,
        "source_palette": source_palette,
        "matched_palette": matched_palette,
        "yarn_mapping": yarn_mapping,
        "cleaned_map": cleaned_map,
        "region_map": region_map,
        "regions": regions,
        "boundaries": boundaries,
        "preview": preview
    }
