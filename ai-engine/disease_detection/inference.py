"""
FarmMind AI - MobileNetV3 TFLite / Keras Inference & Disease Treatment Mapper
Covers all 22 classes across Cotton, Maize, and Rice with strict crop-filtered inference & 2-view TTA.
"""
from __future__ import annotations

import io
import json
import os
import threading
import time
from functools import lru_cache

import numpy as np
from PIL import Image, ImageOps

AI_ENGINE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(AI_ENGINE_DIR, "models")
INT8_TFLITE_PATH = os.path.join(MODELS_DIR, "farmmind_mobilenetv3_int8.tflite")
FP16_TFLITE_PATH = os.path.join(MODELS_DIR, "farmmind_mobilenetv3_fp16.tflite")
KERAS_PATH = os.path.join(MODELS_DIR, "farmmind_mobilenetv3.keras")
LABELS_PATH = os.path.join(MODELS_DIR, "labels.json")
METRICS_PATH = os.path.join(MODELS_DIR, "training_metrics.json")

DEFAULT_LABELS = [
    "Cotton___Aphids",
    "Cotton___Army_worm",
    "Cotton___Bacterial_Blight",
    "Cotton___Curl_Virus",
    "Cotton___Fusarium_Wilt",
    "Cotton___Healthy",
    "Cotton___Powdery_Mildew",
    "Cotton___Target_spot",
    "Maize___Common_Rust",
    "Maize___Gray_Leaf_Spot",
    "Maize___Healthy",
    "Maize___Northern_Leaf_Blight",
    "Rice___bacterial_leaf_blight",
    "Rice___bacterial_leaf_streak",
    "Rice___bacterial_panicle_blight",
    "Rice___blast",
    "Rice___brown_spot",
    "Rice___dead_heart",
    "Rice___downy_mildew",
    "Rice___hispa",
    "Rice___normal",
    "Rice___tungro",
]

DISEASE_TREATMENTS = {
    "Cotton___Aphids": {
        "name": "Cotton Aphids",
        "type": "Pest",
        "pathogen": "Tiny sap-sucking insects on tender shoots",
        "symptoms": "Soft top leaves curl up, feel sticky like honey, and start turning black.",
        "chemical": "Mix 5 ml Imidacloprid OR 4 grams Thiamethoxam in one 15-liter water pump and spray on leaves.",
        "organic": "Mix 4 tablespoons (60 ml) Neem Oil in a 15-liter pump and spray, or use homemade Neemastra spray. Keep red ladybird beetles safe because they eat aphids.",
        "precautions": "Spray early in the morning or evening. Do not spray when strong winds are blowing.",
        "fertilizer": "Spray 19-19-19 plant food (75 grams per 15-liter pump) so new shoots grow strong.",
        "rotation": "Plant Tur (pigeon pea) or Jowar next season to break the pest cycle.",
    },
    "Cotton___Army_worm": {
        "name": "Cotton Armyworm",
        "type": "Pest",
        "pathogen": "Leaf-eating caterpillars",
        "symptoms": "Leaves have big ragged holes or look scraped like thin paper windows.",
        "chemical": "Mix 6 grams Emamectin Benzoate OR 5 ml Chlorantraniliprole in one 15-liter spray pump.",
        "organic": "Mix half a liter of homemade Agniastra in a 15-liter pump (or 30 grams organic Bt powder per pump). Hang 5 insect traps per acre.",
        "precautions": "Check under leaves for white egg clusters and spray in the evening when worms come out to eat.",
        "fertilizer": "Do not put extra urea fertilizer right now, as soft green leaves attract more worms.",
        "rotation": "Plough the field deeply in summer and grow Chickpea or Groundnut next.",
    },
    "Cotton___Bacterial_Blight": {
        "name": "Bacterial Blight",
        "type": "Disease",
        "pathogen": "Bacterial leaf infection",
        "symptoms": "Small water-soaked dark brown or black spots between the leaf veins.",
        "chemical": "Mix 40 grams Copper Oxychloride plus 1.5 grams Streptocycline in a 15-liter spray pump.",
        "organic": "Mix 150 grams Pseudomonas bio-powder in a 15-liter pump and spray leaves. Use clean treated seeds next season.",
        "precautions": "Do not walk through or water the field from above while leaves are wet, as water spreads the disease.",
        "fertilizer": "Stop extra urea for now; give 25 kg Potash per acre to make leaves tougher.",
        "rotation": "Grow Soybean or Gram (Harbhara) next season to clean the soil.",
    },
    "Cotton___Curl_Virus": {
        "name": "Cotton Leaf Curl Virus",
        "type": "Disease",
        "pathogen": "Virus spread by tiny whiteflies",
        "symptoms": "Leaves curl strongly like little cups, veins thicken darkly, and plants stay short.",
        "chemical": "Medicine cannot cure the virus directly, so stop the whiteflies spreading it: mix 15 grams Diafenthiuron OR 30 ml Pyriproxyfen in a 15-liter pump.",
        "organic": "Pull out and bury badly curled plants early. Hang 12 yellow sticky traps per acre and spray Neem Oil (60 ml per 15-liter pump).",
        "precautions": "Clear weeds around field borders that shelter whiteflies, and avoid keeping old cotton stalks for a second crop.",
        "fertilizer": "Give a light leaf spray of 19-19-19 plant food (75 grams per pump) with micronutrients to help healthy plants recover.",
        "rotation": "Choose virus-tolerant cotton seeds next year and rotate with Bajra, Jowar, or pulses.",
    },
    "Cotton___Fusarium_Wilt": {
        "name": "Fusarium Wilt",
        "type": "Disease",
        "pathogen": "Root fungus living in soil",
        "symptoms": "Lower leaves turn yellow, droop down, and plants suddenly dry up. Cutting the stem shows brown lines inside.",
        "chemical": "Pour root drench around plant bases: mix 30 grams Carbendazim in 15 liters of water and pour near roots.",
        "organic": "Pour 150 grams Trichoderma powder mixed in 15 liters of water around roots, plus 200 liters Jeevamrut per acre.",
        "precautions": "Drain standing rainwater fast, do not damage roots while weeding, and pull out dead plants.",
        "fertilizer": "Mix well-rotted cow dung compost, Zinc, and Potash into the soil to strengthen roots.",
        "rotation": "Do not grow cotton in that plot for 2 to 3 seasons — plant Maize, Jowar, or Chickpea instead.",
    },
    "Cotton___Healthy": {
        "name": "Healthy Leaf",
        "type": "Healthy",
        "pathogen": "None — leaf looks healthy",
        "symptoms": "Even green leaf with clean veins, no spots, no holes, and no curling.",
        "chemical": "No chemical medicine is needed.",
        "organic": "Give 200 liters Jeevamrut per acre with field water every 15 days to keep soil alive and healthy.",
        "precautions": "Walk the field once a week in the morning to catch pests early.",
        "fertilizer": "Give regular balanced fertilizer according to growth stage.",
        "rotation": "Rotate with Soybean or Chickpea after harvest.",
    },
    "Cotton___Powdery_Mildew": {
        "name": "Powdery Mildew",
        "type": "Disease",
        "pathogen": "White powdery fungus",
        "symptoms": "White chalk-like powder coats the leaves, making them turn yellow.",
        "chemical": "Mix 40 grams Wettable Sulphur OR 15 ml Hexaconazole in a 15-liter spray pump.",
        "organic": "Mix 45 ml Neem Oil with a pinch of baking soda in a 15-liter pump, or spray sour buttermilk mixed with water (1 liter buttermilk in 10 liters water).",
        "precautions": "Do not spray Sulphur if the afternoon weather is hotter than 35 degrees.",
        "fertilizer": "Ensure plants have enough Potash and good air spacing.",
        "rotation": "Grow pulses or Jowar next season.",
    },
    "Cotton___Target_spot": {
        "name": "Target Spot",
        "type": "Disease",
        "pathogen": "Leaf-spot fungus",
        "symptoms": "Round reddish-brown spots with ring patterns inside, causing lower leaves to drop early.",
        "chemical": "Mix 15 ml Azoxystrobin + Difenoconazole fungicide in one 15-liter water pump.",
        "organic": "Mix 75 grams Trichoderma bio-powder in a 15-liter pump and spray lower leaves early.",
        "precautions": "Avoid standing water and keep plants spaced wide enough for air to pass.",
        "fertilizer": "Potash and Boron help stop leaves from dropping early.",
        "rotation": "Plant Maize or Jowar between cotton seasons.",
    },
    "Maize___Common_Rust": {
        "name": "Common Rust",
        "type": "Disease",
        "pathogen": "Rust fungus spread by cool damp air",
        "symptoms": "Small dusty cinnamon-brown raised bumps on both sides of the leaf.",
        "chemical": "Mix 40 grams Mancozeb OR 15 ml Propiconazole in a 15-liter spray pump.",
        "organic": "Mix 75 grams Trichoderma powder OR 45 ml Neem Oil in a 15-liter water pump.",
        "precautions": "Watch the crop closely in cool, misty weather and never spray right before rain.",
        "fertilizer": "Give 10 kg Zinc Sulphate per acre and balanced nutrients to help cobs fill well.",
        "rotation": "Grow Groundnut or Mustard after Maize.",
    },
    "Maize___Gray_Leaf_Spot": {
        "name": "Gray Leaf Spot",
        "type": "Disease",
        "pathogen": "Leaf fungus in damp weather",
        "symptoms": "Long gray or tan rectangular patches running straight along leaf lines.",
        "chemical": "Mix 15 ml Propiconazole OR 15 ml Tebuconazole in one 15-liter spray pump.",
        "organic": "Pluck badly spotted bottom leaves and spray 75 grams Trichoderma bio-powder per 15-liter pump.",
        "precautions": "Clear and burn old sick leaves after harvest so the fungus does not stay in the field.",
        "fertilizer": "Potash and Zinc help slow down brown leaf spots.",
        "rotation": "Grow Soybean or Wheat for 1 to 2 seasons before planting maize again.",
    },
    "Maize___Healthy": {
        "name": "Healthy Leaf",
        "type": "Healthy",
        "pathogen": "None — leaf looks healthy",
        "symptoms": "Strong dark-green leaf with no brown bumps or dried patches.",
        "chemical": "No chemical spray needed.",
        "organic": "Give Jeevamrut and compost when plants reach knee height.",
        "precautions": "Check inside the top leaf funnel every week for tiny armyworm holes.",
        "fertilizer": "Give split fertilizer doses at knee height and before tassels appear.",
        "rotation": "Grow Moong or Gram after harvest to enrich soil.",
    },
    "Maize___Northern_Leaf_Blight": {
        "name": "Northern Leaf Blight",
        "type": "Disease",
        "pathogen": "Leaf blight fungus",
        "symptoms": "Long cigar-shaped gray or tan dead patches stretching across leaves.",
        "chemical": "Mix 40 grams Mancozeb OR 15 ml Azoxystrobin in a 15-liter spray pump.",
        "organic": "Mix 150 grams Pseudomonas bio-powder in a 15-liter pump and spray as soon as first patches appear.",
        "precautions": "Drain rainwater well so leaves do not stay wet all day.",
        "fertilizer": "Avoid late urea doses and give 20 kg Potash per acre.",
        "rotation": "Grow Groundnut or Chickpea next season.",
    },
    "Rice___bacterial_leaf_blight": {
        "name": "Bacterial Leaf Blight",
        "type": "Disease",
        "pathogen": "Bacterial leaf infection",
        "symptoms": "Wavy yellow-to-straw drying stripes starting from the tips and edges of paddy leaves.",
        "chemical": "Mix 40 grams Copper Oxychloride plus 1.5 grams Streptocycline in a 15-liter spray pump.",
        "organic": "Soak 200 grams fresh cow dung in 10 liters water, strain through cloth, and spray — OR mix 150 grams Pseudomonas bio-powder per 15-liter pump.",
        "precautions": "Drain standing paddy water for a few days and stop water from flowing into neighboring healthy plots.",
        "fertilizer": "STOP urea immediately when you see this disease; give 20 kg Potash per acre instead.",
        "rotation": "Grow Black Gram (Urad) or pulses after paddy.",
    },
    "Rice___bacterial_leaf_streak": {
        "name": "Bacterial Leaf Streak",
        "type": "Disease",
        "pathogen": "Bacterial streak infection",
        "symptoms": "Thin dark-green wet streaks between leaf veins with yellow edges.",
        "chemical": "Mix 30 grams Copper Hydroxide plus 1.5 grams Streptocycline in one 15-liter pump.",
        "organic": "Spray 150 grams Pseudomonas bio-powder in a 15-liter pump and remove badly affected clumps.",
        "precautions": "Be gentle while weeding so leaves do not tear and let bacteria enter.",
        "fertilizer": "Give small split Nitrogen doses along with Potash.",
        "rotation": "Grow dryland pulses next season.",
    },
    "Rice___bacterial_panicle_blight": {
        "name": "Bacterial Panicle Blight",
        "type": "Disease",
        "pathogen": "Grain panicle bacteria",
        "symptoms": "Upright empty pale-straw grains with brown bases that fail to fill.",
        "chemical": "Mix 30 ml Kasugamycin OR 40 grams Copper Oxychloride in a 15-liter pump at booting stage.",
        "organic": "Before sowing, soak seeds in warm water (52 degrees) for 10 minutes, and spray Bacillus subtilis bio-powder (75 grams per pump) before ears emerge.",
        "precautions": "Warm nights above 28 degrees and high humidity at flowering increase risk.",
        "fertilizer": "Do not put heavy urea right before ears emerge.",
        "rotation": "Rotate with non-grain pulse crops in the dry season.",
    },
    "Rice___blast": {
        "name": "Rice Blast",
        "type": "Disease",
        "pathogen": "Blast fungus",
        "symptoms": "Diamond-shaped leaf spots with gray centers and dark brown borders.",
        "chemical": "Mix 9 grams Tricyclazole OR 22 ml Isoprothiolane in a 15-liter spray pump.",
        "organic": "Spray 150 grams Pseudomonas bio-powder per 15-liter pump and mix paddy husk ash into the soil.",
        "precautions": "Stop extra urea top-dressing and keep only shallow water (2 to 3 cm) in the field.",
        "fertilizer": "Split Nitrogen into 3 small doses and add Potash to strengthen leaves.",
        "rotation": "Plant Black Gram (Urad) or Lentil after paddy harvest.",
    },
    "Rice___brown_spot": {
        "name": "Brown Spot",
        "type": "Disease",
        "pathogen": "Leaf spot fungus in weak soil",
        "symptoms": "Small round dark-brown sesame-seed-like spots with yellow rings scattered on leaves.",
        "chemical": "Mix 15 ml Propiconazole OR 40 grams Mancozeb in one 15-liter spray pump.",
        "organic": "Mix 75 grams Trichoderma bio-powder in a 15-liter pump and coat seeds before sowing.",
        "precautions": "This usually strikes fields that lack nutrients or moisture — feed the soil first.",
        "fertilizer": "Apply 10 kg Zinc Sulphate plus Potash per acre right away.",
        "rotation": "Grow green manure (Dhaincha) or a pulse crop before the next paddy.",
    },
    "Rice___dead_heart": {
        "name": "Rice Stem Borer (Dead Heart)",
        "type": "Pest",
        "pathogen": "Stem-boring caterpillar",
        "symptoms": "The center shoot dries up straw-yellow and pulls out easily by hand.",
        "chemical": "Broadcast granular medicine into wet paddy: 7.5 kg Cartap OR 4 kg Chlorantraniliprole granules per acre.",
        "organic": "Spray half a liter Agniastra per 15-liter pump, or hang 4 pheromone traps and helpful Trichogramma cards per acre.",
        "precautions": "Snip off tips of paddy seedlings before transplanting to remove hidden eggs.",
        "fertilizer": "Balanced fertilizer and paddy husk ash make stems too hard for borers.",
        "rotation": "Cut paddy stubble low and plough the field right after harvest.",
    },
    "Rice___downy_mildew": {
        "name": "Rice Downy Mildew",
        "type": "Disease",
        "pathogen": "Water-borne nursery fungus",
        "symptoms": "Pale twisted shoots with a white powdery fuzz underneath the leaves.",
        "chemical": "Mix 40 grams Metalaxyl + Mancozeb fungicide in one 15-liter spray pump.",
        "organic": "Pull out stunted plants early and spray Neem Oil (45 ml) + Pseudomonas (100 grams) per 15-liter pump.",
        "precautions": "Do not flood young nurseries right after sowing.",
        "fertilizer": "Give balanced basal NPK and Zinc for strong seedlings.",
        "rotation": "Keep field bunds clear of wild grasses.",
    },
    "Rice___hispa": {
        "name": "Rice Hispa",
        "type": "Pest",
        "pathogen": "Small spiny blue-black beetles",
        "symptoms": "White paper-like scraped lines running along leaves, making the crop look scorched.",
        "chemical": "Mix 30 ml Chlorpyrifos OR 30 ml Quinalphos in one 15-liter spray pump.",
        "organic": "Spray homemade Neemastra (half liter per 15-liter pump) and trim heavily damaged leaf tips.",
        "precautions": "Cut tall grassy weeds around bunds where beetles hide.",
        "fertilizer": "Skip extra urea right now; give a light 19-19-19 leaf spray after pests clear.",
        "rotation": "Plant pulses or oilseeds after paddy harvest.",
    },
    "Rice___normal": {
        "name": "Healthy Leaf",
        "type": "Healthy",
        "pathogen": "None — leaf looks healthy",
        "symptoms": "Clean upright green paddy leaf without diamond spots or yellow tips.",
        "chemical": "No chemical spray needed.",
        "organic": "Give 200 liters Jeevamrut per acre every 15 days for strong roots.",
        "precautions": "Keep shallow water (2 to 3 cm) and check leaves once a week.",
        "fertilizer": "Follow normal fertilizer timing with Zinc Sulphate.",
        "rotation": "Grow Chickpea or Moong after paddy.",
    },
    "Rice___tungro": {
        "name": "Rice Tungro Virus",
        "type": "Disease",
        "pathogen": "Virus spread by green leafhoppers",
        "symptoms": "Plants remain short and leaves turn bright yellow-orange from the tip down.",
        "chemical": "No spray cures the virus once inside — stop the green hoppers fast by mixing 5 ml Imidacloprid OR 4 grams Thiamethoxam in a 15-liter pump.",
        "organic": "Pull out and bury yellow sick plants right away, then spray Neem Oil (60 ml per 15-liter pump) to keep hoppers away.",
        "precautions": "Never transplant yellow sick seedlings from the nursery.",
        "fertilizer": "After removing sick plants, give 15 kg Urea + 10 kg Potash per acre to boost healthy plants.",
        "rotation": "Leave the field resting briefly or grow pulses between paddy crops.",
    },
}

_INTERPRETER_LOCK = threading.Lock()
_CACHED_STATE = {"labels_mtime": 0.0, "labels": None, "model_mtime": 0.0, "interpreter": None, "model_path": None}


def get_labels() -> list[str]:
    if os.path.isfile(LABELS_PATH):
        mtime = os.path.getmtime(LABELS_PATH)
        if _CACHED_STATE["labels"] is None or mtime != _CACHED_STATE["labels_mtime"]:
            with open(LABELS_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list) and data:
                _CACHED_STATE["labels"] = data
                _CACHED_STATE["labels_mtime"] = mtime
                return data
    return DEFAULT_LABELS


def _get_tflite_interpreter():
    import tensorflow as tf

    # Prefer fast XNNPACK-compatible FP16 TFLite (~40ms) on backend server, falling back to INT8
    if os.path.isfile(FP16_TFLITE_PATH):
        model_path = FP16_TFLITE_PATH
        no_delegates = False
    elif os.path.isfile(INT8_TFLITE_PATH):
        model_path = INT8_TFLITE_PATH
        no_delegates = True
    else:
        return None, None

    mtime = os.path.getmtime(model_path)
    if _CACHED_STATE["interpreter"] is None or mtime != _CACHED_STATE["model_mtime"] or _CACHED_STATE["model_path"] != model_path:
        if no_delegates:
            interpreter = tf.lite.Interpreter(
                model_path=model_path,
                experimental_op_resolver_type=tf.lite.experimental.OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES,
            )
        else:
            interpreter = tf.lite.Interpreter(model_path=model_path)
        interpreter.allocate_tensors()
        _CACHED_STATE["interpreter"] = interpreter
        _CACHED_STATE["model_mtime"] = mtime
        _CACHED_STATE["model_path"] = model_path
    return _CACHED_STATE["interpreter"], _CACHED_STATE["model_path"]


@lru_cache(maxsize=1)
def _load_keras_model():
    import tensorflow as tf

    if not os.path.isfile(KERAS_PATH):
        return None
    return tf.keras.models.load_model(KERAS_PATH)


def get_model_status() -> dict:
    metrics = None
    if os.path.isfile(METRICS_PATH):
        with open(METRICS_PATH, "r", encoding="utf-8") as f:
            metrics = json.load(f)
    return {
        "int8Ready": os.path.isfile(INT8_TFLITE_PATH),
        "fp16Ready": os.path.isfile(FP16_TFLITE_PATH),
        "kerasReady": os.path.isfile(KERAS_PATH),
        "labelsCount": len(get_labels()),
        "metrics": metrics,
    }


def _infer_single(interpreter, active_path: str | None, batch_arr: np.ndarray) -> np.ndarray:
    if interpreter is not None:
        in_det = interpreter.get_input_details()[0]
        out_det = interpreter.get_output_details()[0]
        preds = []
        with _INTERPRETER_LOCK:
            for item in batch_arr:
                interpreter.set_tensor(in_det["index"], item[None, ...])
                interpreter.invoke()
                preds.append(interpreter.get_tensor(out_det["index"])[0].copy())
        return np.mean(preds, axis=0)
    keras_model = _load_keras_model()
    if keras_model is None:
        raise RuntimeError("Trained model weights not found in ai-engine/models/.")
    return np.mean(keras_model.predict(batch_arr, verbose=0), axis=0)


def predict_disease(image_bytes: bytes, crop_hint: str | None = None) -> dict:
    """
    Runs 2-view Test-Time Augmentation MobileNetV3 inference (FP16 XNNPACK / INT8 / Keras)
    with strict crop-scoped probability normalization when a target crop is selected.
    """
    labels = get_labels()
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((224, 224))
    img_flip = ImageOps.mirror(img)
    arr1 = np.asarray(img, dtype=np.float32) / 255.0
    arr2 = np.asarray(img_flip, dtype=np.float32) / 255.0
    tta_batch = np.stack([arr1, arr2], axis=0)

    t0 = time.perf_counter()
    interpreter, active_path = _get_tflite_interpreter()
    engine_used = "MobileNetV3 FP16 TFLite" if (active_path and active_path.endswith("_fp16.tflite")) else "MobileNetV3 INT8 TFLite"
    if interpreter is None:
        engine_used = "MobileNetV3 Keras FP32"

    raw_probs = np.asarray(_infer_single(interpreter, active_path, tta_batch), dtype=np.float64)
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 1)

    # Strictly scope candidates & re-normalize probabilities to the farmer's selected crop when specified
    if crop_hint:
        crop_prefix = f"{crop_hint.strip().lower()}___"
        candidate_indices = [i for i, lbl in enumerate(labels) if lbl.lower().startswith(crop_prefix)]
        if candidate_indices:
            crop_sum = float(sum(raw_probs[i] for i in candidate_indices))
            if crop_sum > 1e-6:
                scoped_probs = {i: float(raw_probs[i]) / crop_sum for i in candidate_indices}
            else:
                uniform = 1.0 / len(candidate_indices)
                scoped_probs = {i: uniform for i in candidate_indices}
        else:
            scoped_probs = {i: float(raw_probs[i]) for i in range(len(labels))}
    else:
        scoped_probs = {i: float(raw_probs[i]) for i in range(len(labels))}

    sorted_indices = sorted(scoped_probs.keys(), key=lambda idx: scoped_probs[idx], reverse=True)
    best_idx = sorted_indices[0]

    top_label = labels[best_idx]
    crop_name, raw_class = top_label.split("___", 1)
    confidence_pct = round(float(scoped_probs[best_idx]) * 100.0, 1)

    treatment = DISEASE_TREATMENTS.get(top_label, {
        "name": raw_class.replace("_", " ").title(),
        "type": "Healthy" if "healthy" in raw_class.lower() or "normal" in raw_class.lower() else "Disease",
        "pathogen": "Classified via MobileNetV3",
        "symptoms": "Refer to field scouting guidelines.",
        "chemical": "Consult local KVK / agronomist.",
        "organic": "Jeevamrut / Neem Oil prophylactic spray.",
        "precautions": "Monitor crop weekly.",
        "fertilizer": "Balanced NPK nutrition.",
        "rotation": "Rotate with legume crop.",
    })

    # Top-3 strictly within the same crop (prevents Rice Hispa showing up on a Cotton scan!)
    same_crop_prefix = f"{crop_name.lower()}___"
    same_crop_sorted = [i for i in sorted_indices if labels[i].lower().startswith(same_crop_prefix)]

    top3 = []
    for idx in same_crop_sorted[:3]:
        lbl = labels[idx]
        c_name, d_raw = lbl.split("___", 1)
        meta = DISEASE_TREATMENTS.get(lbl, {})
        top3.append({
            "label": lbl,
            "crop": c_name,
            "name": meta.get("name", d_raw.replace("_", " ").title()),
            "type": meta.get("type", "Disease"),
            "confidence": round(float(scoped_probs[idx]) * 100.0, 1),
        })

    secondary = None
    if len(top3) > 1 and top3[1]["label"] != top_label and top3[1]["confidence"] >= 12.0 and top3[1]["type"] != "Healthy":
        secondary = {
            "name": top3[1]["name"],
            "confidence": top3[1]["confidence"],
            "note": f"Secondary {crop_name} possibility ({top3[1]['confidence']}%) detected on leaf.",
        }

    return {
        "label": top_label,
        "crop": crop_name,
        "name": treatment["name"],
        "type": treatment["type"],
        "pathogen": treatment["pathogen"],
        "confidence": confidence_pct,
        "symptoms": treatment["symptoms"],
        "chemical": treatment["chemical"],
        "organic": treatment["organic"],
        "precautions": treatment["precautions"],
        "fertilizer": treatment["fertilizer"],
        "rotation": treatment["rotation"],
        "secondaryPest": secondary,
        "topPredictions": top3,
        "engine": engine_used,
        "latencyMs": latency_ms,
    }
