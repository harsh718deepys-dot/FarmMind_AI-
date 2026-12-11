"""
FarmMind AI - OpenCV Leaf Lesion, Chlorosis & Curl Distortion Severity Estimator
Analyzes leaf imagery via HSV chromatic segmentation + Laplacian structural curl texture.
"""
from __future__ import annotations

import cv2
import numpy as np


def validate_leaf_image(image_bytes: bytes) -> dict:
    """
    Screen uploaded bytes before disease/severity inference so non-plant / out-of-context
    photos (selfies, memes, text screenshots, sky, walls) return a clear rejection error.
    """
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError("Unable to decode uploaded image bytes")

    resized = cv2.resize(bgr, (256, 256), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)

    hue = hsv[:, :, 0]
    sat = hsv[:, :, 1]
    val = hsv[:, :, 2]

    gray_std = float(np.std(gray))
    mean_sat = float(np.mean(sat))
    if gray_std < 12.0 or mean_sat < 14.0:
        return {
            "isValid": False,
            "reason": "Out-of-context or unclear image (too dark, blank, or low detail). Please upload a clear, well-lit Cotton, Maize, or Rice leaf photo.",
            "greenPct": 0.0,
            "plantPct": 0.0,
        }

    green_mask = (hue >= 28) & (hue <= 92) & (sat >= 28) & (val >= 28) & (val <= 245)
    plant_mask = (hue >= 20) & (hue <= 95) & (sat >= 25) & (val >= 25) & (val <= 248)
    blue_magenta_mask = (hue >= 96) & (hue <= 165) & (sat >= 30) & (val >= 25)

    green_pct = float(np.mean(green_mask) * 100.0)
    plant_pct = float(np.mean(plant_mask) * 100.0)
    blue_magenta_pct = float(np.mean(blue_magenta_mask) * 100.0)

    cy1, cy2 = int(256 * 0.18), int(256 * 0.82)
    cx1, cx2 = int(256 * 0.18), int(256 * 0.82)
    center_plant_pct = float(np.mean(plant_mask[cy1:cy2, cx1:cx2]) * 100.0)

    if (green_pct < 6.0 and plant_pct < 12.0) or (center_plant_pct < 8.0 and green_pct < 10.0):
        return {
            "isValid": False,
            "reason": "Out-of-context image detected — no crop leaf foliage was found in this photo. Please capture or upload a close-up photo of a Cotton, Maize, or Rice leaf.",
            "greenPct": round(green_pct, 1),
            "plantPct": round(plant_pct, 1),
        }

    if blue_magenta_pct > 45.0 and green_pct < 18.0:
        return {
            "isValid": False,
            "reason": "Out-of-context background/scene detected instead of a leaf close-up. Please focus your camera directly on the crop leaf.",
            "greenPct": round(green_pct, 1),
            "plantPct": round(plant_pct, 1),
        }

    return {
        "isValid": True,
        "reason": "",
        "greenPct": round(green_pct, 1),
        "plantPct": round(plant_pct, 1),
    }


def estimate_leaf_severity(image_bytes: bytes, condition_label: str = "") -> dict:
    """
    Decode raw image bytes, isolate leaf silhouette via HSV masks, measure chlorotic/necrotic/
    powdery lesion area, and detect leaf crinkling/curl distortion for viral/sucking-pest scans.
    """
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError("Unable to decode uploaded image bytes")

    resized = cv2.resize(bgr, (256, 256), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)

    hue = hsv[:, :, 0]
    sat = hsv[:, :, 1]
    val = hsv[:, :, 2]

    healthy_mask = (hue >= 28) & (hue <= 92) & (sat >= 28) & (val >= 28) & (val <= 245)
    chlorotic_mask = (hue >= 14) & (hue < 28) & (sat >= 35) & (val >= 40)
    necrotic_mask = ((hue < 14) | (hue > 165)) & (sat >= 28) & (val >= 20) & (val <= 215)
    dark_lesion_mask = (sat >= 18) & (val >= 16) & (val <= 85) & (hue < 38)
    powdery_mask = (sat <= 45) & (val >= 115) & (val <= 242)

    raw_leaf = (healthy_mask | chlorotic_mask | necrotic_mask | dark_lesion_mask).astype(np.uint8) * 255
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    leaf_mask = cv2.morphologyEx(raw_leaf, cv2.MORPH_CLOSE, kernel)
    leaf_mask_bool = leaf_mask > 0

    leaf_pixels = int(np.count_nonzero(leaf_mask_bool))
    total_pixels = int(resized.shape[0] * resized.shape[1])

    if leaf_pixels < 300:
        return {
            "severityPct": 14.0,
            "severityLabel": "Mild",
            "leafCoveragePct": round((leaf_pixels / total_pixels) * 100.0, 1),
            "lesionCount": 0,
            "curlTextureIndex": 0.0,
            "breakdown": {"healthyPct": 86.0, "chlorosisPct": 7.0, "necrosisPct": 7.0, "powderyPct": 0.0},
            "method": "OpenCV HSV + Morphology (low foreground fallback)",
        }

    symptomatic_mask = leaf_mask_bool & (
        chlorotic_mask | necrotic_mask | dark_lesion_mask | powdery_mask
    ) & (~healthy_mask)

    lesion_uint8 = symptomatic_mask.astype(np.uint8) * 255
    lesion_uint8 = cv2.morphologyEx(
        lesion_uint8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    )
    contours, _ = cv2.findContours(lesion_uint8, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    significant_lesions = [c for c in contours if cv2.contourArea(c) >= 12.0]

    chlorotic_pct = (np.count_nonzero(leaf_mask_bool & chlorotic_mask) / leaf_pixels) * 100.0
    necrotic_pct = (np.count_nonzero(leaf_mask_bool & (necrotic_mask | dark_lesion_mask)) / leaf_pixels) * 100.0
    powdery_pct = (np.count_nonzero(leaf_mask_bool & powdery_mask) / leaf_pixels) * 100.0
    chromatic_affected_pct = (np.count_nonzero(lesion_uint8 > 0) / leaf_pixels) * 100.0

    # Structural leaf curl / crinkle distortion metric via Laplacian edge variance inside leaf region
    lap = np.abs(cv2.Laplacian(gray, cv2.CV_64F))
    leaf_lap = lap[leaf_mask_bool]
    curl_energy = float(np.mean(leaf_lap)) if leaf_lap.size else 0.0
    # Normal smooth leaf mean Laplacian ~8-16; crinkled/curled viral/aphid leaf typically >20-45
    curl_severity_est = max(0.0, min(65.0, (curl_energy - 14.0) * 1.4))

    lbl_lower = condition_label.lower()
    is_structural_disease = any(k in lbl_lower for k in ("curl", "aphid", "wilt", "tungro", "worm"))
    if is_structural_disease and chromatic_affected_pct < 10.0:
        affected_pct = max(chromatic_affected_pct, round(max(12.0, curl_severity_est), 1))
    else:
        affected_pct = chromatic_affected_pct

    affected_pct = max(0.0, min(95.0, affected_pct))
    healthy_pct = max(0.0, 100.0 - affected_pct)

    if affected_pct < 3.0:
        label = "None"
    elif affected_pct < 15.0:
        label = "Mild"
    elif affected_pct < 35.0:
        label = "Moderate"
    else:
        label = "Severe"

    return {
        "severityPct": round(float(affected_pct), 1),
        "severityLabel": label,
        "leafCoveragePct": round((leaf_pixels / total_pixels) * 100.0, 1),
        "lesionCount": len(significant_lesions),
        "curlTextureIndex": round(curl_energy, 1),
        "breakdown": {
            "healthyPct": round(float(healthy_pct), 1),
            "chlorosisPct": round(float(chlorotic_pct), 1),
            "necrosisPct": round(float(necrotic_pct), 1),
            "powderyPct": round(float(powdery_pct), 1),
        },
        "method": "OpenCV HSV Chromatic + Laplacian Curl Texture Analysis",
    }
