"""
Stabilized Stage-2 Fine-Tuning & TFLite Export starting from saved farmmind_mobilenetv3.keras.
Uses capped class weights (max 4.0) + gradient clipping so minority Cotton classes stay balanced
without destabilizing MobileNetV3 fine-tuning, and disables XNNPACK during INT8 validation.
"""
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
MODELS_DIR = os.path.join(os.path.dirname(CURRENT_DIR), "models")
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

from data_loader import (
    IMAGE_SIZE,
    create_dataset,
    get_class_names,
    get_class_weights,
    get_file_list_and_labels,
)
from train_and_export import evaluate_keras, export_tflite_models, resolve_split_dir


def evaluate_tflite_safe(tflite_path: str, file_paths: list[str], y_true: np.ndarray, max_eval: int = 500):
    interpreter = tf.lite.Interpreter(
        model_path=tflite_path,
        experimental_op_resolver_type=tf.lite.experimental.OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES,
    )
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


def main():
    split_dir = resolve_split_dir(r"C:\Documents\EDI PROJECT\EDI _1\DATASETS\FarmMind_Split")
    classes = get_class_names(split_dir)
    train_files, _, _ = get_file_list_and_labels("train", split_dir, classes)
    test_files, y_test, _ = get_file_list_and_labels("test", split_dir, classes)

    raw_weights = get_class_weights(split_dir, classes)
    capped_weights = {i: min(4.0, w) for i, w in raw_weights.items()}

    train_ds, n_train, _ = create_dataset("train", split_dir, batch_size=32, augment=True, classes=classes)
    val_ds, n_val, _ = create_dataset("validation", split_dir, batch_size=32, augment=False, classes=classes)
    test_ds, n_test, _ = create_dataset("test", split_dir, batch_size=32, augment=False, classes=classes)

    keras_path = os.path.join(MODELS_DIR, "farmmind_mobilenetv3.keras")
    model = tf.keras.models.load_model(keras_path)

    backbone = next((layer for layer in model.layers if isinstance(layer, tf.keras.Model)), None)
    if backbone is not None:
        backbone.trainable = True
        for layer in backbone.layers[:-35]:
            layer.trainable = False
        # Keep BatchNormalization frozen during low-LR fine-tuning
        for layer in backbone.layers:
            if isinstance(layer, tf.keras.layers.BatchNormalization):
                layer.trainable = False

    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=5e-5, clipnorm=1.0),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )

    best_path = os.path.join(MODELS_DIR, "farmmind_mobilenetv3_best.keras")
    # Seed best_path with current baseline so we never regress
    model.save(best_path)

    pre_val = model.evaluate(val_ds, verbose=0)
    print(f"Baseline val_accuracy before stabilized fine-tune: {pre_val[1]:.4f}")

    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(
            best_path, monitor="val_accuracy", save_best_only=True, initial_value_threshold=float(pre_val[1]), verbose=1
        ),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=1, verbose=1),
    ]

    t0 = time.perf_counter()
    hist = model.fit(train_ds, validation_data=val_ds, epochs=3, class_weight=capped_weights, callbacks=callbacks, verbose=2)

    final_model = tf.keras.models.load_model(best_path)
    final_model.save(keras_path)
    if os.path.isfile(best_path):
        os.remove(best_path)

    keras_metrics = evaluate_keras(final_model, test_ds, y_test)
    print(f"Final Keras Test Metrics: {keras_metrics}")

    fp16_path, int8_path = export_tflite_models(final_model, train_files)
    int8_metrics = evaluate_tflite_safe(int8_path, test_files, y_test, max_eval=500)
    fp16_metrics = evaluate_tflite_safe(fp16_path, test_files, y_test, max_eval=500)
    print(f"TFLite INT8 Metrics: {int8_metrics}")
    print(f"TFLite FP16 Metrics: {fp16_metrics}")

    labels_path = os.path.join(MODELS_DIR, "labels.json")
    with open(labels_path, "w", encoding="utf-8") as f:
        json.dump(classes, f, indent=2)

    report = {
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "datasetDir": split_dir,
        "numClasses": len(classes),
        "classes": classes,
        "splitCounts": {"train": n_train, "validation": n_val, "test": n_test},
        "fineTuneSeconds": round(time.perf_counter() - t0, 1),
        "fineTuneValAccHistory": [round(float(v) * 100.0, 2) for v in hist.history.get("val_accuracy", [])],
        "artifacts": {
            "keras": {"path": keras_path, "sizeMb": round(os.path.getsize(keras_path) / (1024 * 1024), 2)},
            "tflite_fp16": {"path": fp16_path, "sizeMb": round(os.path.getsize(fp16_path) / (1024 * 1024), 2)},
            "tflite_int8": {"path": int8_path, "sizeMb": round(os.path.getsize(int8_path) / (1024 * 1024), 2)},
            "labels": labels_path,
        },
        "evaluation": {
            "keras_fp32": keras_metrics,
            "tflite_int8": int8_metrics,
            "tflite_fp16": fp16_metrics,
        },
    }
    with open(os.path.join(MODELS_DIR, "training_metrics.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print("Saved final models, labels.json, and training_metrics.json!")


if __name__ == "__main__":
    main()
