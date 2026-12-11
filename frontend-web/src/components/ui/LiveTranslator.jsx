import { useEffect } from 'react';
import { useFarmMind } from '../../context/FarmMindContext';
import { translateStaticPhrase } from '../../data/translations';
import {
  getCachedSarvamTranslation,
  isSarvamConfigured,
  translateWithSarvam,
} from '../../services/sarvamService';

const ORIGINAL_TEXT_MAP = new WeakMap();
const ORIGINAL_PLACEHOLDER_MAP = new WeakMap();
const INFLIGHT_TEXT = new Map();

function shouldSkipText(raw) {
  const s = String(raw || '').trim();
  if (s.length < 2 || s.length > 260) return true;
  if (/^[\d\s.,:%+\-₹/()•|—–]+$/.test(s)) return true;
  if (/[\u0900-\u097F]/.test(s)) return true; // already Hindi/Marathi Devanagari
  if (/^(https?:\/\/|mailto:|tel:|@)/i.test(s)) return true;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return true;
  if (!/[a-zA-Z]{2,}/.test(s)) return true;
  return false;
}

function shouldSkipElement(el) {
  if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
  const tag = el.tagName;
  if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'SVG', 'PATH'].includes(tag)) {
    return true;
  }
  if (el.closest('[data-no-translate="true"]')) return true;
  return false;
}

function translateFromCacheOrDict(orig, lang) {
  const trimmed = orig.trim();
  const staticHit = translateStaticPhrase(trimmed, lang);
  if (staticHit) {
    return orig.replace(trimmed, staticHit);
  }
  const cachedHit = getCachedSarvamTranslation(trimmed, lang);
  if (cachedHit) {
    return orig.replace(trimmed, cachedHit);
  }
  return null;
}

/**
 * Automatically translates visible UI text and placeholders into the selected language (hi / mr)
 * using the instant offline dictionary first and Sarvam AI cached translation for dynamic text,
 * restoring original English strings cleanly when switching back to 'en'.
 */
export default function LiveTranslator() {
  const { language, isOnline } = useFarmMind();

  useEffect(() => {
    // Observe document.body so React-Bootstrap Portals (<Modal>, <Offcanvas>, tooltips) translate too
    const root = document.body;
    if (!root) return undefined;

    let cancelled = false;
    const pendingRemote = new Set();
    let batchTimer = null;

    const flushRemoteQueue = async () => {
      if (cancelled || language === 'en' || !isOnline || !isSarvamConfigured()) return;
      const items = Array.from(pendingRemote).slice(0, 14);
      pendingRemote.clear();
      if (items.length === 0) return;

      const queue = [...items];
      const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (queue.length > 0 && !cancelled) {
          const phrase = queue.shift();
          if (!phrase) continue;
          const key = `${language}:${phrase}`;
          if (INFLIGHT_TEXT.has(key)) {
            await INFLIGHT_TEXT.get(key);
            continue;
          }
          const task = translateWithSarvam(phrase, 'en', language)
            .catch(() => null)
            .finally(() => INFLIGHT_TEXT.delete(key));
          INFLIGHT_TEXT.set(key, task);
          await task;
        }
      });

      await Promise.all(workers);
      if (!cancelled) {
        applyTree(root);
      }
      if (!cancelled && pendingRemote.size > 0) {
        batchTimer = setTimeout(flushRemoteQueue, 120);
      }
    };

    const processTextNode = (node) => {
      const parent = node.parentElement;
      if (shouldSkipElement(parent)) return;

      const current = node.nodeValue || '';
      if (!ORIGINAL_TEXT_MAP.has(node)) {
        if (shouldSkipText(current)) return;
        ORIGINAL_TEXT_MAP.set(node, current);
      } else {
        // React re-rendered a new English string inside the same text node
        const saved = ORIGINAL_TEXT_MAP.get(node);
        const translatedSaved = language === 'en' ? saved : translateFromCacheOrDict(saved, language);
        if (current !== saved && current !== translatedSaved && !shouldSkipText(current)) {
          ORIGINAL_TEXT_MAP.set(node, current);
        }
      }

      const original = ORIGINAL_TEXT_MAP.get(node);
      if (!original) return;

      if (language === 'en') {
        if (node.nodeValue !== original) {
          node.nodeValue = original;
        }
        return;
      }

      const translated = translateFromCacheOrDict(original, language);
      if (translated) {
        if (node.nodeValue !== translated) {
          node.nodeValue = translated;
        }
      } else if (isSarvamConfigured() && !shouldSkipText(original)) {
        pendingRemote.add(original.trim());
      }
    };

    const processPlaceholders = (scope) => {
      const inputs = scope.querySelectorAll('input[placeholder], textarea[placeholder]');
      for (const inp of inputs) {
        if (shouldSkipElement(inp)) continue;
        const currPh = inp.getAttribute('placeholder') || '';
        if (!ORIGINAL_PLACEHOLDER_MAP.has(inp)) {
          if (shouldSkipText(currPh)) continue;
          ORIGINAL_PLACEHOLDER_MAP.set(inp, currPh);
        }
        const origPh = ORIGINAL_PLACEHOLDER_MAP.get(inp);
        if (!origPh) continue;

        if (language === 'en') {
          if (currPh !== origPh) inp.setAttribute('placeholder', origPh);
        } else {
          const nextPh = translateFromCacheOrDict(origPh, language);
          if (nextPh) {
            if (currPh !== nextPh) inp.setAttribute('placeholder', nextPh);
          } else if (isSarvamConfigured()) {
            pendingRemote.add(origPh.trim());
          }
        }
      }
    };

    const applyTree = (scope) => {
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        processTextNode(node);
      }
      if (scope.nodeType === Node.ELEMENT_NODE) {
        processPlaceholders(scope);
      }
      if (pendingRemote.size > 0 && !batchTimer) {
        batchTimer = setTimeout(() => {
          batchTimer = null;
          flushRemoteQueue();
        }, 80);
      }
    };

    applyTree(root);

    const observer = new MutationObserver((mutations) => {
      if (cancelled) return;
      for (const m of mutations) {
        if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
          processTextNode(m.target);
        } else if (m.type === 'childList') {
          for (const added of m.addedNodes) {
            if (added.nodeType === Node.TEXT_NODE) {
              processTextNode(added);
            } else if (added.nodeType === Node.ELEMENT_NODE) {
              applyTree(added);
            }
          }
        }
      }
      if (pendingRemote.size > 0 && !batchTimer) {
        batchTimer = setTimeout(() => {
          batchTimer = null;
          flushRemoteQueue();
        }, 80);
      }
    });

    observer.observe(root, { childList: true, subtree: true, characterData: true });

    return () => {
      cancelled = true;
      observer.disconnect();
      if (batchTimer) clearTimeout(batchTimer);
    };
  }, [language, isOnline]);

  return null;
}
