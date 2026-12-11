"""
FarmMind AI - End-to-End MobileNetV3 Training, Evaluation & TFLite Export Script.
Trains MobileNetV3-Large on FarmMind_Split (20 classes: Cotton, Maize, Rice),
evaluates on the held-out test split, and exports:
  - ai-engine/models/farmmind_mobilenetv3.keras
  - ai-engine/models/farmmind_mobilenetv3_int8.tflite (full integer weights + representative dataset)
  - ai-engine/models/farmmind_mobilenetv3_fp16.tflite
  - ai-engine/models/labels.json
  - ai-engine/models/training_metrics.json
"""
import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "1")

import numpy as np
import tensorflow as tf
from sklearn.metrics import accuracy_score, precision_recall_fscore_support

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_ENGINE_DIR = os.path.dirname(CURRENT_DIR)
FARMMIND_ROOT = os.path.dirname(AI_ENGINE_DIR)
MODELS_DIR = os.path.join(AI_ENGINE_DIR, "models")

if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

from data_loader import (
    IMAGE_SIZE,
    create_dataset,
    get_class_names,
    get_class_weights,
    get_file_list_and_labels,
)
from models import build_mobilenet_v3


def resolve_split_dir(explicit_dir: str | None = None) -> str:
    candidates = [
        explicit_dir,
        os.getenv("FARMMIND_DATASET_DIR"),
        os.path.join(FARMMIND_ROOT, "DATASETS", "FarmMind_Split"),
        os.path.abspath(os.path.join(FARMMIND_ROOT, "..", "DATASETS", "FarmMind_Split")),
        os.path.abspath(os.path.join(FARMMIND_ROOT, "..", "..", "EDI_2", "DATASETS", "FarmMind_Split")),
    ]
    for path in candidates:
        if path and os.path.isdir(os.path.join(path, "train")):
            return os.path.abspath(path)
    raise FileNotFoundError(
        "Could not locate FarmMind_Split/train directory. Pass --data-dir explicitly."
    )


def evaluate_keras(model, test_ds, y_true):
    t0 = time.perf_counter()
    probs = model.predict(test_ds, verbose=0)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    preds = np.argmax(probs, axis=1)
    acc = accuracy_score(y_true, preds)
    p, r, f1, _ = precision_recall_fscore_support(y_true, preds, average="macro", zero_division=0)
    return {
        "accuracy_pct": round(float(acc) * 100.0, 2),
        "macro_precision": round(float(p), 4),
        "macro_recall": round(float(r), 4),
        "macro_f1": round(float(f1), 4),
        "avg_latency_ms": round(elapsed_ms / max(1, len(y_true)), 2),
        "samples": int(len(y_true)),
    }


def evaluate_tflite(tflite_path: str, file_paths: list[str], y_true: np.ndarray, max_eval: int = 400):
    interpreter = tf.lite.Interpreter(model_path=tflite_path)
    interpreter.allocate_tensors()
    in_det = interpreter.get_input_details()[0]
    out_det = interpreter.get_output_details()[0]

    n = min(len(file_paths), max_eval)
    rng = np.random.RandomState(42)
    idxs = rng.choice(len(file_paths), size=n, replace=False) if n < len(file_paths) else np.arange(n)

    preds = []
    t0 = time.perf_counter()
    for i in idxs:
        raw = tf.io.read_file(file_paths[i])
        img = tf.image.decode_image(raw, channels=3, expand_animations=False)
        img = tf.image.resize(img, IMAGE_SIZE)
        arr = (tf.cast(img, tf.float32).numpy() / 255.0)[None, ...]
        interpreter.set_tensor(in_det["index"], arr)
        interpreter.invoke()
        out = interpreter.get_tensor(out_det["index"])[0]
        preds.append(int(np.argmax(out)))
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    y_sub = y_true[idxs]
    preds_arr = np.array(preds, dtype=np.int32)
    acc = accuracy_score(y_sub, preds_arr)
    p, r, f1, _ = precision_recall_fscore_support(y_sub, preds_arr, average="macro", zero_division=0)
    return {
        "accuracy_pct": round(float(acc) * 100.0, 2),
        "macro_precision": round(float(p), 4),
        "macro_recall": round(float(r), 4),
        "macro_f1": round(float(f1), 4),
        "avg_latency_ms": round(elapsed_ms / max(1, n), 2),
        "samples": int(n),
    }


def export_tflite_models(model, train_files: list[str]):
    os.makedirs(MODELS_DIR, exist_ok=True)

    # 1. FP16 TFLite
    fp16_conv = tf.lite.TFLiteConverter.from_keras_model(model)
    fp16_conv.optimizations = [tf.lite.Optimize.DEFAULT]
    fp16_conv.target_spec.supported_types = [tf.float16]
    fp16_bytes = fp16_conv.convert()
    fp16_path = os.path.join(MODELS_DIR, "farmmind_mobilenetv3_fp16.tflite")
    with open(fp16_path, "wb") as f:
        f.write(fp16_bytes)

    # 2. Full INT8 quantized weights + representative activation calibration (float32 I/O for clean mobile/API integration)
    rng = np.random.RandomState(42)
    rep_indices = rng.choice(len(train_files), size=min(120, len(train_files)), replace=False)

    def representative_dataset():
        for idx in rep_indices:
            raw = tf.io.read_file(train_files[idx])
            img = tf.image.decode_image(raw, channels=3, expand_animations=False)
            img = tf.image.resize(img, IMAGE_SIZE)
            arr = (tf.cast(img, tf.float32).numpy() / 255.0)[None, ...]
            yield [arr]

    int8_conv = tf.lite.TFLiteConverter.from_keras_model(model)
    int8_conv.optimizations = [tf.lite.Optimize.DEFAULT]
    int8_conv.representative_dataset = representative_dataset
    int8_bytes = int8_conv.convert()
    int8_path = os.path.join(MODELS_DIR, "farmmind_mobilenetv3_int8.tflite")
    with open(int8_path, "wb") as f:
        f.write(int8_bytes)

    return fp16_path, int8_path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", type=str, default=None)
    parser.add_argument("--head-epochs", type=int, default=4)
    parser.add_argument("--finetune-epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=32)
    args = parser.parse_args()

    os.makedirs(MODELS_DIR, exist_ok=True)
    split_dir = resolve_split_dir(args.data_dir)
    print(f"Using dataset directory: {split_dir}")

    classes = get_class_names(split_dir)
    num_classes = len(classes)
    print(f"Detected {num_classes} classes: {classes}")

    train_files, _, _ = get_file_list_and_labels("train", split_dir, classes)
    test_files, y_test, _ = get_file_list_and_labels("test", split_dir, classes)
    class_weights = get_class_weights(split_dir, classes)

    train_ds, n_train, _ = create_dataset("train", split_dir, batch_size=args.batch_size, augment=True, classes=classes)
    val_ds, n_val, _ = create_dataset("validation", split_dir, batch_size=args.batch_size, augment=False, classes=classes)
    test_ds, n_test, _ = create_dataset("test", split_dir, batch_size=args.batch_size, augment=False, classes=classes)
    print(f"Split counts -> train={n_train}, val={n_val}, test={n_test}")

    model = build_mobilenet_v3(num_classes=num_classes, variant="large")
    # Locate the backbone inside the functional graph to support 2-stage transfer learning
    backbone = next((layer for layer in model.layers if isinstance(layer, tf.keras.Model)), None)
    if backbone is not None:
        backbone.trainable = False

    keras_path = os.path.join(MODELS_DIR, "farmmind_mobilenetv3.keras")
    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(keras_path, monitor="val_accuracy", save_best_only=True, verbose=1),
        tf.keras.callbacks.EarlyStopping(monitor="val_accuracy", patience=2, restore_best_weights=True, verbose=1),
    ]

    t_start = time.perf_counter()
    print(f"\n--- Stage 1: Training classification head ({args.head_epochs} epochs) ---")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    h1 = model.fit(train_ds, validation_data=val_ds, epochs=args.head_epochs, class_weight=class_weights, callbacks=callbacks, verbose=2)

    if backbone is not None and args.finetune_epochs > 0:
        print(f"\n--- Stage 2: Fine-tuning top 35 layers ({args.finetune_epochs} epochs) ---")
        backbone.trainable = True
        for layer in backbone.layers[:-35]:
            layer.trainable = False
        model.compile(
            optimizer=tf.keras.optimizers.Adam(learning_rate=1e-4),
            loss="sparse_categorical_crossentropy",
            metrics=["accuracy"],
        )
        h2 = model.fit(train_ds, validation_data=val_ds, epochs=args.finetune_epochs, class_weight=class_weights, callbacks=callbacks, verbose=2)
    else:
        h2 = None

    best_model = tf.keras.models.load_model(keras_path)
    best_model.save(keras_path)

    print("\nEvaluating Keras model on full held-out test set...")
    keras_metrics = evaluate_keras(best_model, test_ds, y_test)
    print(f"Keras Test Metrics: {keras_metrics}")

    print("\nExporting FP16 and INT8 TFLite models...")
    fp16_path, int8_path = export_tflite_models(best_model, train_files)
    int8_metrics = evaluate_tflite(int8_path, test_files, y_test, max_eval=500)
    print(f"TFLite INT8 Metrics (500-sample eval): {int8_metrics}")

    labels_path = os.path.join(MODELS_DIR, "labels.json")
    with open(labels_path, "w", encoding="utf-8") as f:
        json.dump(classes, f, indent=2)

    report = {
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "datasetDir": split_dir,
        "numClasses": num_classes,
        "classes": classes,
        "splitCounts": {"train": n_train, "validation": n_val, "test": n_test},
        "trainingSeconds": round(time.perf_counter() - t_start, 1),
        "stage1FinalValAcc": round(float(h1.history["val_accuracy"][-1]) * 100.0, 2),
        "stage2FinalValAcc": round(float(h2.history["val_accuracy"][-1]) * 100.0, 2) if h2 else None,
        "artifacts": {
            "keras": {"path": keras_path, "sizeMb": round(os.path.getsize(keras_path) / (1024 * 1024), 2)},
            "tflite_fp16": {"path": fp16_path, "sizeMb": round(os.path.getsize(fp16_path) / (1024 * 1024), 2)},
            "tflite_int8": {"path": int8_path, "sizeMb": round(os.path.getsize(int8_path) / (1024 * 1024), 2)},
            "labels": labels_path,
        },
        "evaluation": {
            "keras_fp32": keras_metrics,
            "tflite_int8": int8_metrics,
        },
    }

    report_path = os.path.join(MODELS_DIR, "training_metrics.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(f"\nDONE! Saved trained model artifacts and metrics to {MODELS_DIR}")


if __name__ == "__main__":
    main()
